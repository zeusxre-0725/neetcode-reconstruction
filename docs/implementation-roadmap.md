# Implementation roadmap for review

**Current scope: the approved published exercise catalog.** Later slices require a separate approval. The first implementation milestone is slice 1, a read-only published exercise. The first learner-facing milestone is an authenticated, graded attempt with durable progress visible from both entry points.

## What to review

| Review material | Decision it supports |
| --- | --- |
| [Feature inventory](research/feature-inventory.md) and [observations](research/observations.md) | Agree on the learning loop and which capabilities have direct public evidence. |
| [System design](architecture/system-design.md) | Review single-provider sign-in, Python-only grading, a modular API, dedicated judge hosts and a sandbox per test case. |
| [Database schema](architecture/database-schema.md) | Confirm revision pinning, private-case access, retained solved credit and the proposed 30-day source/diagnostic retention. |
| [API design](architecture/api-design.md) | Confirm guest reads, owner-only execution and drafts, sample versus graded feedback, failure handling and replay semantics. |

Proposed pilot content is one original track with two topics and three exercises. That is enough to test filtering, prerequisites, progress totals and returning to a draft. Start the first slice with a sensor exercise that asks for the longest consecutive spell of readings at or below a threshold. Write examples covering an empty sequence, an all-quiet sequence and a tie. Authors supply the specification, tests, reference implementation and explanation independently, with provenance recorded at publication.

## Small delivery slices after approval

**First implementation milestone.** On an empty PostgreSQL instance, run the migration and publisher twice. The result must be one published track (`sensor-basics`), one topic and one original exercise (`quiet-spell`). Serve the track index, track detail, track's ordered problems, exercise and editorial via the five public FastAPI catalog reads. Verify a trusted reference program against public and synthetic private fixtures. The acceptance evidence is a repeatable PostgreSQL integration run covering the public responses, non-disclosure, and publication checks below. Frontend rendering, provider integration and learner execution belong to later slices.

Each slice can be reviewed independently. “Done” below specifies the evidence needed to accept that future change.

| Slice | Deliverable and dependency | Acceptance check |
| --- | --- | --- |
| 1. Publish one exercise | Set up a minimal FastAPI package, PostgreSQL migration and public track/problem reads. Freeze the Python starter with the revision and verify the JSON contract using the trusted reference program, a public example and a synthetic private fixture. Runtime image pinning belongs to slice 6. Publish the frozen revision under one track membership. | A fresh database returns that exercise. An unpublished exercise returns 404. Incomplete fixtures fail publication. The public JSON and OpenAPI models exclude private cases and runtime configuration. |
| 2. Browse and navigate | Add a Next.js/TypeScript track list, topic panel and problem reader using the generated client. Add another topic and two exercises. | Filtering, back navigation and a copied URL restore the intended list. Graph and text navigation select the same member. Keyboard and narrow-screen checks reach each exercise. |
| 3. Sign in and bookmark | Add OIDC login, session lifecycle and an idempotent bookmark. Introduce owner-scoped progress reads with empty and bookmarked states. | A real staging provider completes the redirect. Replayed state, mismatched browser binding and foreign private resources fail. Signing out revokes the session. |
| 4. Write and resume | Add lazy-loaded Monaco, the text fallback, explicit draft versioning and tab-local recovery across sign-in. | A second browser can resume after sign-in. Concurrent saves yield a 412 while both buffers remain recoverable. Public reader routes load without the editor bundle. |
| 5. Queue a sample using a stub | Implement the execution resource, per-owner admission, leased queue, polling and result panel. Restrict the stub to development/test. | An identical retry produces one job. Concurrent distinct admissions respect quota. A lost lease and stale completion produce one terminal result. A passing sample leaves solved count at zero. |
| 6. Run one public example in isolation | Provision a dedicated test worker and a pinned Python image. Integrate the trusted comparator and gVisor on a disposable Linux host. | A correct and an incorrect fixture return the expected public feedback. Verify network policy, read-only filesystem, resource ceilings, cleanup and fail-closed startup with controlled fixtures. Measure cold-start cost. |
| 7. Grade a submission and revisit progress | Execute the frozen private suite, record terminal submission verdicts and expose owner history and accepted progress. | A constant answer can pass one sample and fail the suite. Reopening an attempt shows its submitted source even after the draft changes. A correct program earns credit once across repeated submissions and overlapping test tracks. A new revision leaves old jobs pinned to their original fixtures. Responses and logs omit hidden values and guest output from grading. |
| 8. Release a limited pilot | Add least-privilege GitHub Actions release jobs, image promotion, a pool cap, alerts, load tests, backup restore and worker-drain procedures. | Stage a deploy with a job in flight, recover from a worker loss and restore a test database. Confirm retention cleanup preserves verdicts. Record latency, failure rate and peak safe concurrency before opening admissions. |
| 9. Add an original short course | After the practice pilot, publish a section, two lessons and a linked exercise. Add course navigation and owner completion endpoints. | A learner can complete a lesson, open its exercise, return to the outline and see one completion. Repeating the action keeps the count at one. |

The public catalog and membership work in slices 1–2 can be reviewed before provisioning any execution host. Slices 5–7 deliberately progress from a simulated response to one isolated public case and then to private grading. Opening public execution depends on the isolation and operational checks in slices 6–8.

For the shortest path to the first learning loop, build the ordered topic list and simple roadmap entry with the same exercise first. In slice 3 prioritize the session and owner identity. In slice 4 prioritize one editor and preserving its buffer through sign-in. Bookmark filtering, graphical map polish and cross-device draft recovery can land after slice 7 within the pilot. Gate learner execution on a real isolated-worker test before spending time polishing the editor.

For the slice 1 integration test, stage one additional unpublished exercise in a published track. Read the list, topic counts, track total and both exercise URLs. Only the published member should appear or contribute to a count. Then publish the staged exercise while a client holds a first-page cursor from a multi-row test fixture. A fresh request should see the new count, and continuing with the old cursor should return `409 catalog_changed`. Run the reads with the API database role so the test also checks the actual grants.

## Pilot acceptance and decisions

- **Judge boundary.** Run controlled fixtures through both modes on the actual pilot worker configuration. Verify that the guest lacks egress, host mounts, daemon access and credentials, output and time are bounded, and a killed guest leaves no processes or files for the next case. With the API database role, verify that reading private cases and writing a terminal verdict are denied. A broken sandbox configuration must close admission or produce an infrastructure error with zero solved credit.
- **Revision and recovery.** Save a draft on one device and publish a new revision. On a second device the same learner can find the prior source and copy it explicitly, and a second account cannot retrieve it. In a restore drill with pending and terminal jobs, verify session invalidation, rejection of old worker results, closure of recovered pending jobs and preservation of recovered terminal credit.

- **Learner journey.** In staging, browse without an account, enter a draft, sign in, bookmark, run the selected example, submit, reload, and resume from history. Verify the same credit on the list and the roadmap, and verify that a second account sees its own state.
- **Failure journey.** Lose the create response, retry the original key, interrupt a worker after it claims the job, and republish the exercise during the retry. The original job should finish once against its pinned revision. A new job on a stale revision should return an actionable conflict.
- **Operational target for review.** With ten concurrent learners on the pilot fixtures, target a p95 public catalog response below 500 ms and p95 sample feedback below five seconds end to end. Record queue wait separately. These are proposed staging targets, with no measured performance baseline yet.
- **Decisions by slice.** Review the pilot scope and feedback policy with the architecture. Identify the original content reviewer for slice 1, choose the OIDC provider for slice 3, and select hosting and an operator for the judge before slice 6. Ratify retention and execution limits before collecting learner submissions.
- **Later scope.** Additional runtimes, video, paid plans, AI feedback, social features and competitive play remain separate candidates. Review pilot usage and operating cost before planning them.
