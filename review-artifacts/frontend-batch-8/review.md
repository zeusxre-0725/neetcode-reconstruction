# Fieldwork · Batch 8 learning activities and assessment review

18 December 2026 · Local candidate for educational and source review

| Reference | Value |
| --- | --- |
| Application branch | `frontend/batch-8-learning-assessments` · local only |
| Base | `079c0881e9dff24a1cd798045c33c323a1c4513b` · Batch 7 merge through PR #13 |
| Candidate | `72103e5272a220ca8461b18e337c71d6009af670` · one commit, 33 changed files |
| Delivery | Only this report and 11 synthetic guest screenshots on `docs/review-artifacts` |

## Learner journey

Choose **Practice a concept** on the dashboard for a direct link into a lesson, or **Review previous mistakes** for recent retries, hints and errors. The review page at `/learn/review` offers direct prerequisite links and explains why an activity resurfaced. The full list also shows first and latest outcomes, attempts and date. A later success leaves the first outcome visible. No overall mastery or ability score is computed.

Both module overviews offer an untimed local practice assessment. Use the task map to move freely, check an answer, ask for a hint, leave and return. Valid submissions stay available for inspection. Completing the set opens explanations, concept links and retries for individual tasks. Starting another round retains activity history. Clearing practice history removes both rounds and all practice records for the current profile, independently of reading marks and server exercise credit.

| Module | Lesson checks | Separate assessment | Examples of transfer |
| --- | ---: | ---: | --- |
| Programming Foundations | 24 across eight lessons | 8 at `/learn/assessments/foundations` | Parking change, ice alerts, pump cycles, grid offsets, refunds, partial logs, locker sizing, pixel reads |
| Concept Labs · From calls to collections | 22 across seven lessons | 8 at `/learn/assessments/labs` | Billing returns, recursive digits, cart aliases, spare capacity, tail repair, undo history, race ties, recursion progress |

**62 distinct checks.** Each lesson has three, except stacks and queues with four. The 46 in-lesson checks combine 22 existing predictions/reasoning questions, three existing sequences and 21 new checks. The 16 separate assessment prompts put the combined count two above the approximate 60 target. Simulations, reading marks and open-ended self-checks are excluded.

## Educational and implementation decisions

The 37 new tasks comprise six predictions, seven debugging repairs, four partial orders, two constructions, four code completions, five classifications, three comparisons and six transfer decisions. Activities declare a concept, objective, difficulty, version, feedback, three progressive hints and an application beyond the example. The catalog joins them to lesson prerequisites and original check IDs. Existing lesson routes and simulation controls are retained.

- Debugging requires both the faulty line and a repair. Completion selects from explicit alternatives. All snippets are rendered as text.
- Ordering checks only required dependencies. The parking meter can receive two independent inputs in either order. The printer queue accepts three legal histories leading to the requested final state. Underflow and extra moves are refused. Undo retains up to 24 reorderings.
- Classification explains a specific mismatch. A misconception tag describes evidence for that answer only. The sorting comparison uses counted operations under an explicit cost model, checked against the existing simulation.
- The pure validator checks unique IDs, known concepts, version and bounds, answer shapes, ordering cycles and reachable targets. Choices use integer indices. No learner code, dynamic evaluation, HTML injection or judge calls are needed.
- Local practice records keep first/latest outcomes, hint and retry evidence, a last practice timestamp, optional authored mistake tag and up to 999 counted attempts. Retrying remains possible at the cap. One round per module saves only checked indices, hint positions and cursor, with an ordered version stamp. Unsubmitted edits may be lost on navigation.
- Guest and hashed account namespaces are separate. Session errors and unavailable storage permit in-memory work without guest import. Unknown or incompatible entries and oversized records are ignored. Local data is inspectable and editable. Shared browsers, clearing storage and competing tab writes limit durability. No secure grading, verified qualification or cross-device synchronization is provided.

## Verification

| Check | Local result |
| --- | --- |
| Node | 105/105, including the existing 81. Covered every authored key and incorrect example, alternative orders and operation paths, bounds, misconception IDs, versions and invalid records. |
| Chromium | 58/58 journeys. Regression 13, design system 8, learning 5, workspace 8, curriculum 6, release 7, labs 4, activities 7. |
| Practice journeys | Exercised every lesson, all 21 added lesson activities and all 16 assessment tasks. Covered keyboard submission, incomplete and wrong responses, hint progression, retry, undo, resume, review, reset, blocked storage, session failure, two synthetic account switches and guest separation. Request guards observed no learner API writes or execution requests during lesson and assessment submissions. |
| Responsive and accessibility | 52 automated axe-core 4.14.1 scans with no reported violations under the selected WCAG A/AA rules. The 20 release and 16 lab scans were joined by 16 new scans across eight routes in light and dark. The new matrix exercised 80 route, theme and width combinations at 320, 390, 768, 1024 and 1440 CSS pixels, with an additional 200% root text-size pass checking activity components. |
| Keyboard and touch | Tested visible focus, native radio controls, reorder buttons, status and error semantics, feedback focus, retry, reduced motion and emulated mobile taps. An early 1024px enlarged-text check exposed ordering overflow. The assessment grid now stacks based on available container width. The rerun passed. |
| Build | Lint found zero issues in 104 TypeScript files. Type checking, production build and isolation scan passed. The scan checked 333 files, including 34 Next.js deployment traces. Production returned 200 on review and both assessments with unavailable identity and 404 on the unknown assessment and three unknown lesson URLs. |
| Editor and sanitizer | The generated Monaco directory compared byte-for-byte with the base. The served sanitizer matched locked DOMPurify 3.5.1. SHA-256 `28fc777156fb3fcd565e6cd6521743b8928191517ea795c8a86913bfd1c8b8d7`. |
| D1 | Passed on the packaged commit. Archive checksum, five API rejection cases, denial matrix on direct API, Next and private ingress, missing and unlisted certificate rejection, Chromium guest lesson and editor, catalog-only PostgreSQL, served sanitizer and log checks. This was an isolated loopback run with disposable data. Azure firewall rules, systemd enforcement and hosted operation remain unverified. |

The browser suites used local synthetic accounts and guest fixtures. A layout-test expectation initially treated a complete prearranged order as blank. The corrected check expects three recorded orders and separates browser contexts by theme. A concurrent TypeScript run saw generated route files being refreshed by the development server. The subsequent check and isolated production checks passed.

No Firefox or WebKit Playwright engines were installed. No physical phones, manual screen-reader sessions, real accounts or external learner trials were used. The scans and interaction tests cannot establish full accessibility or educational efficacy.

## Controlled production comparison

Chromium 156 on loopback, light theme at 1440 × 900. Both revisions used the same Node runtime, locked dependencies, production servers and an unreachable upstream. Two warm-ups per route and revision preceded two balanced blocks of eight pairs. Each navigation used a fresh browser context. Build order and route order alternated. No Monaco files were loaded on either route.

Times are milliseconds. Load uses the navigation load event. FCP is first contentful paint. Interactions end at the next animation frame after the click, with the expected state or feedback asserted. Resource sizes are decoded bytes, including scripts fetched by the 400 ms settling point. The paired column is the median of candidate minus base for each pair, which can differ from the difference between the two medians.

| Route and measure | Base median | Batch 8 median | Paired change |
| --- | ---: | ---: | ---: |
| /dashboard · FCP | 134.00 | 138.00 | +8.00 |
| /dashboard · load | 188.00 | 186.10 | -3.25 |
| /dashboard · JS bytes | 506,181.00 | 506,249.00 | +68.00 |
| /dashboard · CSS bytes | 24,738.00 | 24,903.00 | +165.00 |
| /dashboard · HTML bytes | 19,792.00 | 20,512.00 | +720.00 |
| /dashboard · initial layout shift sum | 0.00 | 0.00 | +0.00 |
| /learn/binary-search · FCP | 160.00 | 184.00 | +10.00 |
| /learn/binary-search · load | 197.50 | 224.25 | +12.20 |
| /learn/binary-search · simulation step | 3.55 | 3.15 | -0.10 |
| /learn/binary-search · existing prediction feedback | 16.65 | 16.70 | +0.10 |
| /learn/binary-search · JS bytes | 512,167.00 | 531,963.00 | +19,796.00 |
| /learn/binary-search · CSS bytes | 30,194.00 | 35,271.00 | +5,077.00 |
| /learn/binary-search · HTML bytes | 28,138.00 | 41,414.00 | +13,276.00 |
| /learn/binary-search · initial layout shift sum | 0.00 | 0.00 | +0.00 |

The new binary-search boundary check returned feedback at a median of 17.70 ms. It has no base equivalent.

Across all production routes, static JavaScript grew from 1,177,253 to 1,232,937 bytes (+55,684, +4.7%). Static CSS went from 45,955 to 51,197 bytes (+5,242). These totals cover the whole build. An individual visit loads a subset.

Dashboard load was slower in seven of 16 pairs. On binary search, the original paired load difference reversed between eight-pair blocks (−18.3 and +23.8 ms). A separate 16-pair lesson-only repeat found median load of 210.0 ms on base and 197.55 ms on Batch 8, with a paired change of −6.6 ms, slower in seven pairs. FCP changed from 160 to 148 ms in that repeat. Existing prediction feedback was 16.6 ms on both builds. Across all 32 lesson pairs, exactly 16 loaded more slowly. A consistent timing regression was not established.

The payload increase was repeatable. Binary search fetched one more script, 19,796 more decoded JS bytes, 5,077 more CSS bytes and 13,276 more HTML bytes. The practice code includes a 20,839-byte shared chunk with validation and evidence logic. The server supplies the current tasks and a compact evidence allowlist. Dashboard JS grew by 68 decoded bytes. Monitor lesson payloads on lower-powered devices and constrained connections before adding more task types. Local timings with an unavailable account service do not measure hosted or authenticated performance.

## Review screenshots

Captured from Chromium on loopback with synthetic guest state. These are original component or section captures. The mobile image uses touch emulation. No account pages, credentials, hidden exercise data, environment files, raw traces or build outputs are included.

| Interaction | What to inspect |
| --- | --- |
| [Prediction](screenshots/01-prediction.png) | Assignment overwrite and transfer feedback |
| [Debugging](screenshots/02-debugging.png) | Faulty loop guard and replacement |
| [Ordering](screenshots/03-order.png) | Restore a paused traversal with independent steps |
| [Construction](screenshots/04-construction.png) | Queue target, live state and arrival history in dark mode |
| [Completion](screenshots/05-completion.png) | Choose a final array index |
| [Classification](screenshots/06-classification.png) | Identity, equality and mutation |
| [Comparison](screenshots/07-comparison.png) | Count comparisons and swaps under a cost model |
| [Assessment](screenshots/08-assessment.png) | Resumed round, task map and first hint |
| [Results](screenshots/09-results.png) | Eight explanations, including a mistake to revisit |
| [Learning review](screenshots/10-review.png) | Review filters, prerequisites and two local rounds |
| [Mobile](screenshots/11-mobile-dark.png) | Touch queue construction in dark mode |

## Release and curriculum limits

The application branch stays local for review. No application PR, CI run, merge or deployment occurred. No dependency, authentication, API, migration, execution protocol, judge, workflow or deployment implementation changed. Main at the base still requires protocol 1 in `migrations/004_execution.sql`. Backend acceptance reported elsewhere cannot establish Protocol 2 integration here.

D1 remains merged. D2 stays paused for both owners to verify Azure SKU, region, disk, private connectivity, networking charges, student benefits and ₹0 out-of-pocket coverage before any provisioning decision. D3–D6 remain pending. Real authentication and learner execution remain unauthorized for deployment.

For Batch 9, map the current objective and activity IDs to explicit competency nodes, distinguish required from suggested prerequisites, and validate graph references and content migrations. Review alternative answers with educators and test comprehension with learners before introducing broader personalization in Batch 11. No graph or personalized ranking ships in this batch.

## Application inventory

| Change | File |
| --- | --- |
| Modified | `docs/PROJECT_PROGRESS.md` |
| Modified | `web/CURRICULUM.md` |
| Modified | `web/DEVELOPMENT.md` |
| Modified | `web/app/dashboard/dashboard.css` |
| Modified | `web/app/dashboard/page.tsx` |
| Added | `web/app/learn/activities.css` |
| Added | `web/app/learn/assessments/foundations/page.tsx` |
| Added | `web/app/learn/assessments/labs/page.tsx` |
| Modified | `web/app/learn/lab-reader.tsx` |
| Modified | `web/app/learn/labs/page.tsx` |
| Modified | `web/app/learn/layout.tsx` |
| Modified | `web/app/learn/page.tsx` |
| Modified | `web/app/learn/reader.tsx` |
| Added | `web/app/learn/review/page.tsx` |
| Added | `web/components/learn/activity.tsx` |
| Added | `web/components/learn/assessment.tsx` |
| Modified | `web/components/learn/construction.tsx` |
| Added | `web/components/learn/evidence.tsx` |
| Modified | `web/components/learn/prediction.tsx` |
| Added | `web/components/learn/review.tsx` |
| Added | `web/lib/learn/activities/catalog.ts` |
| Added | `web/lib/learn/activities/engine.ts` |
| Added | `web/lib/learn/activities/evidence.ts` |
| Added | `web/lib/learn/activities/foundations.ts` |
| Added | `web/lib/learn/activities/labs.ts` |
| Modified | `web/lib/learn/labs.ts` |
| Added | `web/tests/activity-engine.test.mjs` |
| Added | `web/tests/activity-evidence.test.mjs` |
| Added | `web/tests/activity-foundations.test.mjs` |
| Added | `web/tests/activity-labs.test.mjs` |
| Added | `web/tests/browser/activities.py` |
| Modified | `web/tests/browser/production.py` |
| Modified | `web/tests/release.test.mjs` |
