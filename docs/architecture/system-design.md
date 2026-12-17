# System design for review

Build the first release around one measurable outcome. A learner discovers an original exercise, edits Python in the browser, gets feedback on an example, submits for grading, and sees the result in both their history and track progress. Anyone can read the track, hints and editorial. A signed-in learner can save work and spend execution capacity. These are proposals for our platform. The [research inventory](../research/feature-inventory.md) describes the public behavior that informed them.

## Boundaries and deployment

```text
Browser ── HTTPS ── same-origin ingress
                    ├── pages and assets ── Next.js / TypeScript
                    └── /api/v1 ─────────── FastAPI / Python ── PostgreSQL
                                             │                   ▲
                                             └── OIDC provider   │ lease / finalize
Next.js server ── read-only public API calls ──► FastAPI          │
                                                     trusted judge controller
                                                     on dedicated worker hosts
                                                                │ one case in,
                                                                │ bounded output back
                                                     ephemeral gVisor sandbox
                                                     + pinned Python image
```

| Unit | Responsibility | Boundary |
| --- | --- | --- |
| Next.js App Router | Render public tracks, exercises and lessons. Load interactive practice, editor and account components on demand. | Public server components call FastAPI through an internal address. The browser uses the same-origin API. Server-rendered public data can be shared across visitors. |
| FastAPI modular monolith | Catalog, session, learner and judging modules own validation, authorization and transactions. Pydantic response models generate OpenAPI and a TypeScript client in CI. | The API role can enqueue work and read public results. HTTP handlers do not launch learner processes. [FastAPI features](https://fastapi.tiangolo.com/features/) |
| PostgreSQL | One transactional store for publications, identity, learner state and queued jobs. Keep private grading material in a restricted schema. | Separate grants for API, judge, publisher and migrations. Hosted database on a private network, with encrypted storage, backups and tested point-in-time restore. |
| Judge controller | Claims work, applies server-defined limits, sends one case at a time to a sandbox, compares normalized output and commits the verdict. | A dedicated worker subnet may reach the DB via narrowly granted procedures. The guest has no DB access. Only the host supervisor can launch a sandbox. |
| Docker and GitHub Actions | Package web, API, controller and language runtime separately. Run CI with disposable Postgres and trusted fixtures. Promote the tested images by digest. | CI runners, application hosts and production judge hosts have distinct credentials and lifecycles. Production learner submissions run exclusively on the judge pool. |

## Frontend routes and ownership

| Proposed route | Composition and data |
| --- | --- |
| `/`, `/tracks/[slug]` | Server-rendered catalog and ordered topic content. A client search form stores filters in the URL. TopicGroup and ProblemRow render the list. A separate owner request overlays bookmarks and progress. |
| `/tracks/[slug]/map` | Use track topics and advisory prerequisite edges from the same catalog. Selecting a node opens TopicPanel with the same ProblemRow. A text list supports keyboard navigation and small screens. |
| `/exercises/[slug]?track=…` | ProblemReader, Hints and Editorial use public revision data. The client workspace owns the language, selected example, pending execution ID and draft state. The optional track parameter sets return navigation only. |
| `/me/history` | Owner-only paged results with mode, problem, revision, time and outcome. Open an attempt to read its verdict and view its submitted source during retention. A separate resume action opens the exercise and loads the current saved draft. |
| `/courses/[slug]/[lesson]` | Follow-on reader combines a sectioned outline, lesson body, linked exercises, completion control and next lesson in course order. |

Load Monaco, its language worker and its model only on the exercise route in the browser. Key the model by problem revision and language, dispose it on change, and keep draft state outside the editor so switching panels preserves text. Bundle workers on our origin. Offer a labeled plain-text editor for mobile or assistive technology, a stacked narrow layout, keyboard-accessible controls and a live feedback region. Announce terminal results once. Render learner output as escaped text. [Next.js server and client components](https://nextjs.org/docs/app/getting-started/server-and-client-components) · [Monaco editor and browser support](https://github.com/microsoft/monaco-editor)

The learner can edit before sign-in. Stash that guest draft in tab-scoped session storage across the provider redirect, then offer to restore it if a server draft exists. Clear it on import, discard or sign-out. Signed-in saves carry a version precondition. A conflict keeps the local buffer and offers both versions. A refresh can resume polling an owner-scoped execution by ID. Cache public published content by revision, invalidate the current-slug and track views on publish, and use private, no-store responses for user state and auth.

When a newer exercise revision appears, offer the learner their earlier drafts by problem and language. Keep the current draft intact until the learner chooses an earlier buffer and saves it with the current draft's version precondition.

## Authentication and authorization

Use one managed OpenID Connect provider with authorization code flow and PKCE S256. FastAPI starts login with a random state, nonce, verifier and a short-lived browser-binding cookie. Store a one-use transaction, restrict return destinations to local allowlisted routes and exchange the code server-side. The callback verifies browser binding, state, nonce, issuer, audience, signature and expiry using a maintained OIDC library. Bind the account to the unique issuer/subject pair. Provider emails can change and are unsuitable as account keys. Discard provider tokens after identity verification. [OpenID Connect Core](https://openid.net/specs/openid-connect-core-1_0.html) · [OAuth security best current practice](https://www.rfc-editor.org/rfc/rfc9700.html)

Issue an opaque random session cookie with the `__Host-` prefix, Secure, HttpOnly, SameSite=Lax and Path=/. Store a digest, rotate at login, expire on idle and absolute deadlines, and revoke on logout. Return a session-bound CSRF token from the private session resource. Require it in a header plus an exact Origin check for authenticated browser mutations. Derive owner IDs from the session. Look up each draft, bookmark and execution under that owner. Publishing uses a restricted operator identity through a future import command. Public read responses explicitly select published fields.

## Isolated execution

1. **Admit.** The API checks the session, CSRF token, published revision, language allowlist, source byte limit and mode. A sample run references published examples. A submission selects the revision's entire grading suite on the server. Reserve quota and insert one queued row atomically with its idempotency key. PostgreSQL resolves a replay before checking current availability. For a new request, it selects a heartbeat less than 20 seconds old matching the owner-selected protocol and image policy in `judge.admission`. Paused admission or missing capacity returns HTTP 503 without creating a job.
2. **Claim.** The controller probes gVisor before advertising capacity. It claims only jobs matching its protocol and image with `FOR UPDATE SKIP LOCKED`, increments the attempt, issues a fresh 45-second lease and commits before execution. Retries retain the revision, protocol and image. Legacy claim and heartbeat signatures select Protocol 1. The current controller explicitly uses Protocol 2.
3. **Execute.** A dedicated host starts a clean, non-root gVisor sandbox from the approved image for each case. Run Python with a fixed entry point. Stream only the source and current JSON input into the guest. The trusted controller holds expected values and compares one bounded JSON result outside the guest. A private case necessarily exposes its input to the executing program. Fresh sandboxes, disabled networking and aggregate-only submission feedback limit disclosure across cases and to the browser.
4. **Constrain.** Deny network interfaces beyond isolated loopback, cloud metadata, host mounts, devices, credentials, privilege escalation and the Docker socket. Use a read-only root, bounded temporary storage, dropped capabilities and host-enforced CPU, memory, PID, wall-time and output limits. A host watchdog kills the entire sandbox on timeout, lost lease or excess output and cleans its resources. If isolation or limits cannot be applied, fail the job closed. [gVisor security model](https://gvisor.dev/docs/architecture_guide/security/) · [Docker resource constraints](https://docs.docker.com/engine/containers/resource_constraints/)
5. **Finalize.** Only the controller holding an unexpired lease can write the terminal verdict and release capacity. Sample results may contain bounded diagnostics for public inputs. A graded result exposes a coarse verdict with no case payloads, guest output, timings per case or hidden-case counts. Only an accepted submission contributes solved credit. Infrastructure failures receive bounded retries, then a distinct system-error verdict. Learner errors are terminal. A reaper handles expired leases and abandoned work. See [state transitions and constraints](database-schema.md).

Protocol 2 uses Python, a 32 KiB source limit, 256 MiB memory with zero additional swap, one CPU, 16 MiB temporary storage, two seconds per case after the adapter handshake, 8 KiB combined output per case and a 30-second grading budget. The host cgroup allows 64 tasks including gVisor threads. The guest separately enforces soft and hard `RLIMIT_NPROC` values of 64. The original Protocol 1 ceiling of 16 host tasks prevented startup on the acceptance VM. The larger synthetic process-exhaustion test allowance applies exclusively to that test. See the [judge runbook](../../judge/README.md#reproduce-and-record-dedicated-host-verification).

The queue allows one active job and ten new admissions per rolling minute per account, with ten active jobs across the pool. The controller selects gVisor explicitly. The separate Judge0 adapter is exercised with synthetic HTTP responses in offline tests.

For the first adapter, stdin is one UTF-8 JSON value followed by a newline. Require exit code zero and one complete JSON value on stdout. Compare typed values recursively, preserving array order and ignoring object-key order. Pilot fixtures use integers, strings, booleans, null, arrays and objects. Reject duplicate keys and values outside that domain. Counts, byte limits and nesting depth bound parsing in the trusted comparator. A nonzero exit or malformed output produces a runtime error. A valid unequal value produces a wrong answer. Charge learner execution time only after the sandbox is ready. Provisioning failures and host outages follow the infrastructure retry policy.

## Decisions and trade-offs

| Decision for review | Why it fits the pilot | When to reconsider |
| --- | --- | --- |
| Modular API with a separate judge deployment | One transaction can admit a job and persist its source. Team members can deploy and scale hostile-code execution independently of user-facing handlers. | Split catalog or learner services only when ownership, release cadence or measured load warrants it. |
| PostgreSQL queue and bounded client polling | Durable retries and history reuse one store. Polling resumes after navigation. Polls and lease churn add read/write load. | Consider a broker on sustained queue contention, or server-sent events when waiting clients dominate read load. |
| A sandbox per case on dedicated hosts | A compromised learner process sees one case and no reusable filesystem. This incurs startup cost, especially for short exercises. | Benchmark cold start and containment. A managed judge or microVM pool is an option if operations or runtime compatibility dominate. Ordinary Docker packaging alone shares the host kernel. |
| Free original content and a single Python runtime | One end-to-end path makes grading, accessibility and content quality testable. | Add languages after validating independent adapters. Add courses next. Paid access, discussion, competition and AI need separate product decisions. |

## Deployment and operations

Treat the judge as a release dependency for both Run and Submit. Use the same admission and isolation path for both. Public examples describe the visibility of the fixtures. Execution in either mode requires a session. Distribute production private fixtures through a publisher-only input to the database. Public repositories, starter files, language images and frontend artifacts may contain synthetic test fixtures used by CI. Production private cases belong exclusively in restricted storage and the trusted controller's processing path.

Use Docker Compose for local web, API and database development. A deterministic judge stub exercises UI states in developer and CI environments. The real-runtime integration suite runs on disposable, isolated Linux workers with the production sandbox configuration. Deploy behind TLS ingress, keep secrets in a managed secret store and restrict network routes by service role. Render Markdown with raw HTML disabled and sanitize any allowed embeds.

Pull request CI runs the Python suite against disposable PostgreSQL and checks frontend tests, lint, build and types. Browser regression, production artifact inspection and live containment require separate evidence. A future rollout must preserve the previous worker and image for pending jobs. Use the [protocol admission and rollback procedure](../../judge/README.md#queue-compatibility-and-rollout).

Monitor oldest queued job, lease recoveries, verdict mix, rejected admissions, database saturation and cleanup failures. Use request and execution IDs to correlate events. Logs omit source, provider tokens, case data and learner output. Drain a worker before image rotation. If cleanup fails, quarantine the host. Restore a backup into an isolated environment and reconcile queued/running jobs before resuming dispatch. Retention and review gates are specified in the [schema](database-schema.md) and [roadmap](../implementation-roadmap.md).

For point-in-time disaster recovery, fence old API and worker connections before reopening a restored database. Invalidate restored sessions and pending sign-in flows, clear old leases, and finish restored pending jobs as `system_error` before admitting new work. Preserve recovered terminal verdicts. This pilot policy favors a learner-initiated retry over silently rerunning jobs from the recovery snapshot. Verdicts committed after the selected recovery point may be lost. Document the recovery point and verify this behavior during the restore drill.
