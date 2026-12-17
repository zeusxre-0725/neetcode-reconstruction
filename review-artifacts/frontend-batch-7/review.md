# Fieldwork · Batch 7 review

17 December 2026 · Ready for application review. No deployment or application push.

| Item | Evidence |
| --- | --- |
| Local branch | `frontend/batch-7-advanced-visualization` |
| Application commit | `dc7e912026d0857efd113ace4691f4729e1d1b22` |
| Verified main base and sole parent | `5cc7f1481df26af8df1b76da465f6d21e4605164` (D1 merged through PR #12) |
| Scope | 51 files, 2,337 insertions and 48 deletions. Frontend learning code, route discovery, tests and documentation only. |
| Entry | Learn → Explore concept labs or Explore → Data structures and algorithms. Dashboard offers a separate lab resume link. |

## Review the learning experience

[Module overview](screenshots/labs.png) · [Prediction feedback](screenshots/prediction.png) · [Mobile lesson](screenshots/mobile.png)

Each lab combines a short mental model, objectives, prerequisite, time estimate, guided experiment, two retryable reasoning checks, a model detail, a transfer task with a reasoning check, a summary and navigation. The seven labs total 81 estimated minutes. The estimates have not been timed with learners.

| Lesson and screenshot | Try this | What to look for |
| --- | --- | --- |
| [Functions](screenshots/functions.png) | Pause at step 5 of Picnic for four. | The nested call doubles its own n to 8. The caller still has 4. Follow both returns. |
| [Recursion](screenshots/recursion.png) | Compare Four rows, Wrong base and Missing base. | The correct chain reaches zero. An early zero result drops a seat. A missing stop freezes at seven open calls with no invented result. |
| [References](screenshots/references.png) | Toggle Share and Copy, then compare the two equality tests after rebinding. | Python names can share a list. Symbolic labels track identity independent of value. The copy is shallow and examples contain integers. |
| [Dynamic arrays](screenshots/dynamic-arrays.png) | Compare a full buffer with one spare slot. | Resizing copies data before a shift. Insertion and deletion move in opposite directions. Doubling is a teaching policy. |
| [Linked lists](screenshots/linked-lists.png) | Inspect D before A points to it. Delete the only node in a separate run. | The new link preserves B. Removing the last node clears both endpoints. Insertions use the fixed value 7. |
| [Stacks and queues](screenshots/stacks-queues.png) | Replay 5, 3, 0 and then build the target states. | Zero requests a removal. The stack returns 3 and the queue returns 5. Only one of the 24 construction orders reaches both targets. |
| [Sorting](screenshots/sorting.png) | At step 7 inspect Selection sort. Compare the two tickets with priority 3. | Selection changes their order. Bubble and adjacent-swap insertion preserve ties. Count numeric comparisons and exchanges separately. A finished lane holds its result. |

The ten PNGs are original Chromium captures from the local optimized frontend with a browser-supplied synthetic guest session. Desktop experiments are element captures from a 1440-pixel viewport, mobile is a full 390-pixel-wide page. The feedback image follows an incorrect answer, a retry and a correct answer. Visual inspection covered the public teaching material and synthetic values. No learner accounts, private exercises, raw traces, credentials or environment files are included.

## Audit and engineering decisions

The eight foundation routes already used explicit lesson entries, typed content, deterministic traces, prediction feedback, ordered construction and account-scoped reading marks. The previous stepper recomputed its small trace during playback, represented one current instruction and lacked a timeline, frame stacks and concurrent comparisons. A narrow screen also leaves little room for side-by-side code and state.

Fieldwork keeps those routes, the original schema and the original marks. The new module has a separate versioned outline. It shares prediction and construction validation, progress controls and a single cancellable playback hook with Foundations. A lab-specific reader pairs authored content with a bounded state renderer. Only the new routes need the studio. A memoized trace drives timeline, current operation, counters, explanation, visible highlights and pseudocode. Edits rewind and pause. A restart keeps edited data. Advances use one timeout and no autoplay. All diagrams use semantic HTML and CSS. Linear tiles, named frames, explicit destination IDs, tree levels and graph adjacency are reusable primitives. Tree and graph support has model tests only, with no dedicated published lesson.

Original Fieldwork choices include tracing two meanings of n in a picnic calculation, comparing early and absent recursion stops on the theatre example, pairing identity and equality counters, the two-policy construction challenge and an algorithm selector over synchronized lanes. Python Tutor, VisuAlgo and Algorithm Visualizer each returned HTTP 403 through this environment. No live interaction study or borrowed implementation is claimed.

The entry point accepts only predefined models. It validates input length, choices and integer ranges before dispatch. Lists allow up to six signed two-digit integers, or eight job events. The renderer admits at most 160 snapshots, eight lanes per snapshot and sixteen tiles per lane. Trace generation is itself bounded by problem size and explicit depth guards. No learner source is evaluated or sent to a judge. All strings render as text. No changes were made to dependency manifests, Monaco preparation, authentication, APIs, migrations, Protocol 2, worker infrastructure, deployment code or CI.

Progress stores manual reading marks and the last location by module and owner in this browser. Guests sharing a profile share guest marks. Account keys use the existing digest scheme. Inputs and quiz attempts stay in memory. Answer keys exist in client activity data, separate from the presented question. They cannot support secure grading. No mastery, durable enrollment or exercise credit is inferred. The preliminary domain map and activity evidence categories are in `web/CURRICULUM.md`.

## Verification

- **81/81 Node tests** passed, comprising the original 47 and 34 new tests. Coverage includes call and return transitions, depth limits, aliases, buffer costs, empty and singleton structures, duplicates, invalid inputs, replay, tree and graph constraints, prerequisites and scoped records. Additional finite-input checks covered 10,000 function input pairs, 21 recursion settings, 420 array configurations, 42 reference cases and 1,093 sorting lists of length zero to six over −1, 0 and 1.
- **51/51 Chromium journeys** passed. The original 47 comprised 13 regression, 8 design system, 5 learning, 8 workspace, 6 curriculum and 7 release journeys. Four new journeys covered timeline and timer cleanup, prediction retry, dashboard continuation and account changes, mobile comparison and construction, and layout. The original suites ran before the final lab-only accessibility adjustments. The expanded lab suite passed after those adjustments.
- **Accessibility** included native keyboard controls, reduced motion, touch emulation, five widths (320, 390, 768, 1024 and 1440) and both themes. The new overview and all seven labs passed 80 layout combinations. Axe-core 4.14.1 reported no violations under the selected WCAG A/AA tags in 16 new and 20 existing page/theme scans. The original release suite also checked 200% text. A repeated-operation announcement gap was fixed by including step, line and per-sort status. Symbolic arrows and unused slots have text equivalents. This is automated evidence. Real screen-reader use, real devices and learner comprehension remain unverified. Playwright Firefox and WebKit executables were unavailable.
- **Build** passed lint across 92 TypeScript files, type checking and Next.js production compilation. The production isolation check scanned 318 files including 31 deployment traces. Local and served Monaco sanitizer bytes matched the locked DOMPurify distribution. The offline smoke check reached all fifteen lessons, confirmed disabled developer pages, checked three HTTP 404 routes, tested unavailable workspace recovery and verified no editor load on measured learning routes.

## Local performance

Five-run Chromium medians, fresh contexts at 1440 × 900, loopback production server with unavailable upstream. Times are milliseconds. Step measures click to next animation frame. Decoded JavaScript counts requested script resources. Measured initial layout shift was zero on each route. The base was built separately from the verified Git revision. Local scheduling, compilation caches and concurrent tests can affect time comparisons.

| Page | First contentful paint | Load event | Decoded JS bytes | Step |
| --- | ---: | ---: | ---: | ---: |
| Base dashboard | 176 | 210.8 | 505,843 | — |
| Candidate dashboard | 216 | 290.6 | 506,181 | — |
| Base binary search | 176 | 211.5 | 511,397 | 3.2 |
| Candidate binary search | 172 | 271.4 | 512,169 | 6.0 |
| Candidate functions | 224 | 262.6 | 532,666 | 4.4 |
| Candidate sorting | 200 | 247.7 | 532,666 | 5.8 |

All static JavaScript increased from 1,145,719 to 1,177,248 bytes (+31,529, about 2.75%). The dashboard and binary-search load medians rose by 79.8 and 59.9 ms in this run. Dashboard paint also slowed by 40 ms. Repeat under controlled conditions before attributing those differences to a specific change. All lab models currently share one module. Consider splitting by route if the curriculum grows.

A Node microbenchmark used 50 warmups and 500 measured calls per model. Rebuilding a six-value reverse sorting trace of 42 scenes took 0.040 ms median and 0.148 ms at the 95th percentile. Six-row recursion took 0.014 ms median for 35 scenes. These figures exclude the browser and painting. They do not predict hosted performance.

## Restricted guest verification and resume point

The unchanged D1 packaging script rebuilt the clean commit offline with cached locked dependencies. The archive checksum passed. The independent rebuild measured 1,177,260 static JS bytes. Its dashboard median load was 328.3 ms, binary search 189.2 ms, functions 221.5 ms and sorting 184.1 ms. The dashboard slowdown deserves follow-up. The binary-search slowdown did not repeat. Functions and sorting advanced in 3.2 and 3.4 ms respectively.

Local Linux acceptance passed five unsafe startup rejections, denial of missing and unlisted client certificates, guest reads, identity isolation and the denial matrix at the API, Next and Nginx listeners. Packaged Chromium smoke covered the variables lesson and Monaco editor. The served sanitizer matched and the synthetic marker was absent from captured logs. The test used temporary certificates, loopback services and a disposable socket-only PostgreSQL catalog. Warm sampled RSS totaled about 267 MiB and peak sampled aggregate RSS was 298.8 MiB. These are local observations only. No Azure, host firewall, service isolation, systemd restart, pricing, production learner storage or live judge verification is implied.

| Local package evidence | Value |
| --- | --- |
| Node, npm, Python, Chromium | 24.22.3, 11.19.1, 3.12.14, 156.0.8078.79 |
| Next build ID | `HS6i_fO3YJnim0-aLJobs` |
| Archive SHA-256 | `b99ce56112f73fcb96f7b6c351dcd293bd5fc68dc1a7733e646cd4fce989526d` |
| npm lock SHA-256 | `73698ad092e6f4a9a9378632baf802861fe8c51037fcf019b3565158bceea281` |
| D1 runtime lock SHA-256 | `dbaa6999f2dab35892485808f3f3186d85b62a6beba76f4e880f7408a2c19315` |
| Monaco sanitizer SHA-256 | `28fc777156fb3fcd565e6cd6521743b8928191517ea795c8a86913bfd1c8b8d7` |

D1 is merged. D2 remains paused at joint resource selection and cost verification. Confirm the exact SKU, region, disk, private connectivity and all charges against ₹0 out of pocket before any approval. D3–D6 remain pending. No resources were provisioned. Real authentication and learner execution remain unauthorized. The backend developer reports Protocol 2 acceptance. The reviewed main migration still constrains execution to Protocol 1. Integration and the worker-backed two-account rehearsal remain separate work.

## Recommendations for Batch 8

First test whether learners can explain the differences between scope and lifetime, aliasing and equality, and stability and speed after changing examples. Observe navigation with assistive technology and on smaller devices. Long comparisons require vertical scrolling on phones. Consider a compact current-line summary near playback. Use versioned question variants tied to objectives and record misconception-specific feedback only with explicit data and privacy rules. Separate ungraded retries from any future verified assessment. No assessment service or recommendation system was started.

## Complete application inventory

A denotes an addition and M a modification relative to the base.

```text
A	docs/PROJECT_PROGRESS.md
M	web/BETA.md
M	web/CURRICULUM.md
M	web/DEVELOPMENT.md
M	web/LEARNING.md
M	web/app/dashboard/page.tsx
M	web/app/explore/domains.ts
M	web/app/explore/page.tsx
A	web/app/learn/dynamic-arrays/page.tsx
A	web/app/learn/functions/page.tsx
A	web/app/learn/lab-reader.tsx
A	web/app/learn/labs/page.tsx
A	web/app/learn/linked-lists/page.tsx
M	web/app/learn/page.tsx
A	web/app/learn/recursion/page.tsx
A	web/app/learn/references/page.tsx
A	web/app/learn/sorting/page.tsx
A	web/app/learn/stacks-queues/page.tsx
A	web/app/learn/studio.css
M	web/components/learn/lab.tsx
M	web/components/learn/prediction.tsx
M	web/components/learn/progress.tsx
A	web/components/learn/studio.tsx
A	web/components/learn/use-playback.ts
M	web/lib/learn/content.ts
A	web/lib/learn/dynamic-arrays-lesson.ts
A	web/lib/learn/dynamic-arrays.ts
A	web/lib/learn/functions-lesson.ts
A	web/lib/learn/functions.ts
A	web/lib/learn/labs.ts
A	web/lib/learn/linked-lists-lesson.ts
A	web/lib/learn/linked-lists.ts
A	web/lib/learn/models.ts
A	web/lib/learn/recursion-lesson.ts
A	web/lib/learn/recursion.ts
A	web/lib/learn/references-lesson.ts
A	web/lib/learn/references.ts
A	web/lib/learn/sorting-lesson.ts
A	web/lib/learn/sorting.ts
A	web/lib/learn/stacks-queues-lesson.ts
A	web/lib/learn/stacks-queues.ts
A	web/lib/learn/studio.ts
A	web/tests/browser/labs.py
M	web/tests/browser/production.py
A	web/tests/calls.test.mjs
A	web/tests/labs.test.mjs
A	web/tests/objects.test.mjs
M	web/tests/release.test.mjs
A	web/tests/sorting.test.mjs
A	web/tests/structures.test.mjs
A	web/tests/studio.test.mjs
```
