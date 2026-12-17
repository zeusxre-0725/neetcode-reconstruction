# Proposed PostgreSQL schema

This is the logical schema for the [system design](system-design.md). It describes our platform. UUIDs identify entities, slugs are human-facing identifiers, positions are positive integers and timestamps use `timestamptz` in UTC. A primary key is shown as PK, a unique constraint as UQ and a foreign key as FK. Columns are required unless marked optional or described as populated during a state transition.

## Identity and ownership

| Table | Keys and fields | Integrity and lifecycle |
| --- | --- | --- |
| `account` | `id` PK, `display_name`, `created_at` | Lock this row for per-account execution admission. Owners come from the validated session. |
| `identity` | PK `(issuer, subject)`, `account_id` FK → account | Concurrent first login must resolve to one identity and account in one transaction. |
| `login_flow` | `state_digest` PK, `browser_binding_digest`, `nonce`, encrypted `pkce_verifier`, `return_path`, `expires_at` | Atomically consume once after checking the bound browser and expiry. Proposed TTL ten minutes. Purge expired rows. |
| `session` | `token_digest` PK, `account_id` FK, `created_at`, `last_seen_at`, `expires_at`, optional `revoked_at` | Index account and expiry. Pilot policy is 24 hours idle and seven days absolute. A keyed digest of the browser session token in a separate key domain can supply the CSRF token. |

## Published material and study order

| Table | Keys and fields | Integrity and use |
| --- | --- | --- |
| `problem` | `id` PK, `slug` UQ, optional `published_revision_id` | Stable identity across tracks and revisions. A composite FK `(id, published_revision_id)` references `problem_revision(problem_id, id)`. A null pointer means absent from the public catalog. |
| `problem_revision` | `id` PK, `problem_id` FK, `version`, `title`, `difficulty`, `statement_md`, `hints` ordered JSON string array, `editorial_md`, `provenance`, optional `published_at` | UQ `(problem_id, version)` and `(problem_id, id)`. Difficulty is easy, medium or hard. Publication freezes content, starters and test cases. Admission pins a runtime to each job. |
| `revision_language` | PK `(revision_id, language)`, `starter_source` | Expose the language and starter to clients. The queue selects the runtime at admission. |
| `example_case` | `id` PK, `revision_id` FK, `position`, `input` JSONB, `expected` JSONB | UQ `(revision_id, position)` and `(revision_id, id)`. Public examples may appear in statements and sample results. |
| `judge_private.test_case` | `id` PK, `revision_id` FK, `position`, `input` JSONB, `expected` JSONB | UQ `(revision_id, position)`. Accessible to the controller and publisher. Kept outside public ORM relationships and API-role grants. |
| `track` | `id` PK, `slug` UQ, `title`, `catalog_version`, optional `published_at` | Increment version on membership, order, prerequisite or displayed problem metadata changes. Used for list cursors and cache invalidation. |
| `topic` | `id` PK, `slug` UQ, `title` | Stable across tracks. |
| `track_topic` | PK `(track_id, topic_id)` with FKs, `position` | UQ `(track_id, position)`. Defines the default linear route. |
| `track_problem` | PK `(track_id, problem_id)`, `topic_id`, `position` | FK to problem and composite FK to track_topic. UQ `(track_id, topic_id, position)`. A problem has one display group per track and can appear in many tracks. |
| `topic_edge` | PK `(track_id, prerequisite_id, next_id)` | Each endpoint has a composite FK to track_topic on the same track. Reject self-edges and validate acyclicity under a track lock on every graph change. Edges guide study order. |

The publisher validates authorship or license provenance, content markup, JSON fixtures, at least one example and private case, and a tested adapter for every supported language. Under a transaction, freeze the revision and children, switch the current pointer, and increment affected track versions. All content and relationship edits go through the publisher. Enforce freeze and publication invariants in the database using restricted grants and guarded writes. Keep referenced revisions available to history and in-flight jobs. A grading change always creates a new revision.

**Public visibility.** An exercise can be staged in a track before its first revision is ready. For every public exercise read, join the problem's current pointer to its own revision and require a publication timestamp. Track reads also require a published track. Use this same visible membership for problem rows, per-topic counts, the total and the denominator of learner progress. Publishing or withdrawing an exercise updates the pointer and advances every affected track version in the same transaction. Read the version and page of rows from one database snapshot so a response cannot carry an old cursor alongside new membership.

## Learner work and the queue

| Table | Keys and fields | Integrity and use |
| --- | --- | --- |
| `bookmark` | PK `(account_id, problem_id)`, both FKs, `created_at` | Idempotent set or remove. Independent of completion. |
| `draft` | PK `(account_id, revision_id, language)`, `source`, `version`, `updated_at` | FK to account and revision_language. First save creates version 1. Later writes compare and increment version atomically. |
| `execution` | `id` PK, `account_id` FK, `problem_id`, `revision_id`, `language`, `image`, `protocol`, `mode`, `request_key`, `request_hash`, `state`, optional `verdict`, `created_at`, optional `finished_at` | FK `(revision_id, language)` pins the starter language. UQ `(account_id, request_key)`. Mode is sample or submit. The same row is the job and long-lived history entry. |
| `execution_payload` | `execution_id` PK/FK, `source`, `sample_case_ids` ordered UUID array | Insert with the execution. Sample requests store a nonempty, unique subset of that revision's public examples, validated against example_case. Submissions store an empty selection. |
| `execution` queue columns | `attempt` default 0, `available_at`, optional `lease_token`, `lease_expires_at` | Running rows require both lease fields. Queued and finished rows clear both. Finished requires a verdict and finish time. State and verdict checks reject invalid combinations. |
| `learner.execution.cases` | Optional JSONB array | Only finished samples can retain bounded feedback for the selected public cases. Graded submissions expose one verdict. |
| `judge.capacity` | Worker UUID, image digest, protocol, last heartbeat | The controller advertises its matching runtime after a successful probe. |
| `judge.admission` | Singleton, nullable protocol and image | The schema owner can pause new jobs with a null protocol. Protocol 2 requires a pinned image. Protocol 1 permits a null image selector. |

**Progress is a query.** A problem is solved if the owner has any finished submit with verdict `accepted` for any revision of that problem. A submit without an acceptance is attempted, even while pending. A sample by itself leaves the problem unattempted. Join that owner-scoped set of distinct problem IDs to the current track membership for totals and per-topic counts. Count each member once regardless of attempts or overlapping tracks. Bookmarks are a separate join. Historical acceptances carry forward on a revision update. A materially different exercise gets a new problem ID.

**Admission and retries.** Acquire the account row lock, look up the request key, then check quota and create the execution plus payload in the same transaction. An exact replay returns the existing ID. Reusing a key with different normalized input fails. The request hash covers mode, revision, language, exact source bytes and the ordered example selection. Use a partial unique index on account for states queued/running as a backstop for the one-active-job rule. Count newly created executions in the rolling-minute window under the same lock.

| Transition | Guard and transaction |
| --- | --- |
| queued → running | Claim an eligible row by available time then ID under a short skip-locked transaction. Increment attempt, issue a fresh unpredictable lease token and set expiry. |
| running → running | Renew only with current token and unexpired lease, using database time. The host enforces the job deadline independently. |
| running → queued | On retryable infrastructure failure or expired lease, clear lease and requeue with bounded backoff. A stale controller cannot finalize. |
| running → finished | Match state, token and unexpired lease. Atomically write allowed result rows and terminal verdict. If no row matches, discard the entire result. |
| queued/running → finished with system_error | A reaper handles overdue queued work or exhausted recovery after three claims. For running work, require expiry or ownership. Stop dispatch on a systemic isolation failure. |

Sample success is `sample_passed`. Submit success is `accepted`. Both modes can finish as `wrong_answer`, `runtime_error`, `time_limit`, `memory_limit`, `output_limit` or `system_error`. Interpreter syntax and invalid JSON output errors map to `runtime_error`. No worker can overwrite a finished verdict.

Enforce the mode/verdict combinations with a database constraint. Give the API role a restricted enqueue operation that always creates a queued row with a null verdict. Reserve terminal writes and sample-result inserts for guarded judge operations. This prevents an API-side persistence bug from issuing solved credit directly. The separately privileged disaster-recovery operation may close restored pending work with `system_error` after old writers are fenced.

**Indexes.** Index execution by `(account_id, created_at DESC, id DESC)` for history/quota, `(available_at, id) WHERE state='queued'` for claims, and lease expiry for running rows. A partial index on `(account_id, problem_id)` for accepted submissions supports solved queries. Index revision by problem, track_problem by problem and track_topic by topic. Start with bounded title filtering within a track. Profile before adding a text index.

## Follow-on course slice

| Table | Keys and constraints |
| --- | --- |
| `course` | `id` PK, `slug` UQ, `title`, `summary`, optional `published_at`. |
| `course_section` | `id` PK, `course_id` FK, `title`, `position`, UQ `(course_id, position)`. |
| `lesson` | `id` PK, `section_id` FK, globally unique `slug`, `title`, `position`, `body_md`, `provenance`, optional `published_at`. UQ `(section_id, position)`. |
| `lesson_problem` | PK `(lesson_id, problem_id)` with FKs, `position`, UQ `(lesson_id, position)`. |
| `lesson_completion` | PK `(account_id, lesson_id)` with FKs, `completed_at`. Explicit self-reported completion. Count only currently published lessons for the course denominator. |

## Retention, recovery and migration

Proposed defaults for review: purge execution payloads and detailed sample results 30 days after terminal state. Retain verdicts, timestamps, request hashes and revision references for the account lifetime so history, idempotency and solved credit survive source expiry. Drafts remain until replaced or account deletion. Show when diagnostics have expired. Cascade account deletion through learner-owned data and sessions after revocation and cancellation/draining of active work. Content deletion is restricted while referenced. Apply a documented backup expiry schedule as part of deployment.

Apply numbered SQL migrations in order on new databases. Apply only pending migrations to existing installations. [Migration 005](../../migrations/005_execution_protocol.sql) expands the execution constraint and adds protocol-aware capacity and admission. Existing jobs and legacy worker calls retain Protocol 1. The initial policy selects Protocol 1, and reapplying 005 preserves a subsequent selection or pause.

Roll back by pausing new admissions or selecting a verified compatible pool. Keep the expanded schema and drain retries with workers matching their original protocol and digest. Preserve historical rows and lease tokens. [Queue compatibility and rollout](../../judge/README.md#queue-compatibility-and-rollout)
