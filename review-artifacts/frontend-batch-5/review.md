# Fieldwork · Batch 5 interactive learning review

Application branch `frontend/batch-5-interactive-learning`, local commit `a76cfb6d1ff29e9adec7a0b4db523a6a92f56ebf` on `38ae9ba1592908be9a1073bb52a75d5125e36396`. Only this report and six synthetic guest screenshots are published here.

## Programming Foundations — From Program State to Algorithms

Open `/learn` for the eight-lesson module, estimated at 63 minutes. Explore searches lesson titles and Dashboard can resume a local lesson. The reader at `/learn/[slug]` pairs each prediction with an editable experiment, feedback, a transfer task and a self-check. Conditions and traversal link to Quiet Spell when published.

| Lesson | Model |
| --- | --- |
| Variables and program state | Compare a saved count with a changing backlog |
| Conditions and decisions | Test an inclusive cutoff |
| Loops and iteration | Count seats and inspect termination |
| Arrays and indexing | Select a cell and inspect optional fixed-width byte offsets |
| Array traversal and accumulated state | Trace signed inventory changes |
| Linear search | Find the earliest hit |
| Binary search | Narrow sorted intervals and stop at a matching midpoint |
| Understanding time complexity | Compare five growth functions on labeled log scales |

Typed versioned blocks separate authored content from pure bounded simulations. A shared stepper replays snapshots, cancels the timer on exit and resets on input edits. The growth chart has a numeric table. Predictions use exact choices and integer answers. The engine runs no learner code and sends no judge requests.

## Verification and limits

- Lint found zero issues across 53 TypeScript files. Type checking passed. All 41 Node tests passed, including 13 new checks.
- Chromium passed 13 workflow, 8 design, 5 discovery, 8 workspace and 6 curriculum journeys using synthetic fixtures. Checks covered keyboard control, reduced motion, themes, invalid inputs, timer cleanup, storage isolation, reset and practice handoff. All nine Learn pages fit 320, 390, 768, 1024 and 1440 px. Rounding SVG coordinates fixed a hydration warning without changing growth calculations.
- The production build and isolation scan passed across 250 files including 16 deployment traces. The development reference returned 404. Both built and served Monaco sanitizer files matched DOMPurify 3.5.1 byte for byte. Dependency versions, editor assets, backend and OIDC security are unchanged.
- Production lessons remained interactive with the catalog offline. Unknown slugs returned 404 in development. The streamed production response returned HTTP 200 with the unavailable page, no activity and a noindex directive.
- Completion is a manual browser-local mark. Guests share a browser profile. Signed-in users have separate keys. Inputs and answers are transient. Exercise credit stays server-authoritative. The proposals in `web/LEARNING.md` cover published content versions, owner-scoped progress and validated activity checkpoints. Live identity, execution, cross-device storage and assistive technology testing remain outside this verification.

## Screenshots

Captured in Chromium using the existing development guest fixture. Each PNG retains its original resolution.

[Module overview](screenshots/module-overview.png) · [Desktop lesson](screenshots/lesson-desktop.png) · [Mobile lesson](screenshots/lesson-mobile.png) · [Binary search](screenshots/binary-search.png) · [Prediction feedback](screenshots/prediction-feedback.png) · [Dashboard](screenshots/dashboard-learning.png)

## Application files

```text
A	web/CURRICULUM.md
M	web/DEVELOPMENT.md
M	web/LEARNING.md
M	web/app/dashboard/dashboard.css
M	web/app/dashboard/page.tsx
M	web/app/explore/domains.ts
M	web/app/explore/page.tsx
A	web/app/learn/[slug]/page.tsx
A	web/app/learn/layout.tsx
A	web/app/learn/learn.css
A	web/app/learn/page.tsx
A	web/components/learn/growth-chart.tsx
A	web/components/learn/lab.tsx
A	web/components/learn/prediction.tsx
A	web/components/learn/progress.tsx
M	web/components/session.tsx
M	web/components/shell.tsx
A	web/lib/learn/content.ts
A	web/lib/learn/foundations.ts
A	web/lib/learn/progress.ts
A	web/lib/learn/simulation.ts
A	web/tests/browser/curriculum.py
A	web/tests/curriculum.test.mjs
```
