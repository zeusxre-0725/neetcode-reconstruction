# Batch 1 frontend review

The cloud frontend branch now supports working on catalog navigation, editor states, drafts, history and progress without external identity or grading services. Run `npm run dev:mock -- guest` from `web/`. For the accepted-submission journey, restart with `npm run dev:mock -- accepted`. See `web/DEVELOPMENT.md` for all twelve scenarios, normal HTTPS mode, synchronization and checks.

## Implementation

Both server-rendered pages and the browser proxy use the same explicitly selected upstream. Normal mode uses FastAPI. Mock mode starts a loopback fixture service with its own process-local learner state, passes the child only its development environment setting, and displays a banner. Replays, ETags, HTTP failures, polling and case IDs follow the Fieldwork interface. Synthetic source is stored as text. Sample success contributes zero solved credit. A canned accepted submission marks the exercise solved only in the demo learner's memory.

Exercise links now carry the originating list or roadmap and its allowed filters. Returning through the back link restores that context even after reopening a copied URL. Sample feedback resolves the selected example using its case ID. Historical results without matching revision metadata use a neutral label.

## Verification

- Lint checked 31 TypeScript files with zero findings. All 25 Node tests passed and the TypeScript check passed.
- The production webpack build passed. The production scan covered 268 files including 11 Next.js deployment traces. It checked known synthetic markers, harmless secret canaries, private-key patterns and private dependency paths. Tests included positive controls to verify detection.
- Production build and start configurations rejected mock mode. The fixture completed the draft and execution tests with outbound connections and subprocesses blocked. The proxy removes real browser cookies from fixture requests, discards fixture cookies and rejects cross-mode write tokens.
- Normal-mode public catalog, guest session, exercise rendering and protected-history HTTP 401 were checked with the production frontend against real FastAPI and PostgreSQL.
- Chromium 156 passed the following 13 scenario/device journeys. Desktop and mobile refer to Chromium viewports. The runner starts fresh synthetic state per journey.

- guest / desktop
- guest / mobile
- signed-in / desktop
- draft-conflict / desktop
- draft-conflict / mobile
- accepted / desktop
- accepted / mobile
- grading-unavailable / desktop
- grading-unavailable / mobile
- auth-unavailable / desktop
- delayed / desktop
- empty / desktop
- catalog-error / desktop

## Screenshots

| State | Desktop | Mobile |
|---|---|---|
| Roadmap | [Desktop](screenshots/roadmap-desktop.png) | [Mobile](screenshots/roadmap-mobile.png) |
| Workspace | [Desktop](screenshots/workspace-desktop.png) | [Mobile](screenshots/workspace-mobile.png) |
| Draft conflict | [Desktop](screenshots/draft-conflict-desktop.png) | [Mobile](screenshots/draft-conflict-mobile.png) |
| Grading unavailable | [Desktop](screenshots/grading-unavailable-desktop.png) | [Mobile](screenshots/grading-unavailable-mobile.png) |
| Accepted | [Desktop](screenshots/accepted-desktop.png) | [Mobile](screenshots/accepted-mobile.png) |

## Branch and limits

The local and remote frontend branch point to `13a3f2f`. Local tracking now resolves to `origin/frontend/cloud-development`. The updated `origin/main` tip `8020313` includes two later commits adding CI. Batch 1 is in the working tree for review. Developer documentation includes the safe fetch procedure for fresh single-branch checkouts.

The browser fixtures simulate one learner per launch and advance jobs on polling. Restarting clears in-memory writes. Real OIDC redirects, cross-account privacy, database durability and execution by Judge0 or gVisor require separate integration verification. The browser suite requires Python Playwright, Chromium, and free loopback ports 3011 and 43119. No new npm dependencies were required.

## Files added

- `web/DEVELOPMENT.md`
- `web/dev/dev-mock.mjs`
- `web/dev/fixture-api.mjs`
- `web/dev/fixtures/catalog.ts`
- `web/dev/fixtures/http.ts`
- `web/dev/fixtures/learner.ts`
- `web/dev/fixtures/server.ts`
- `web/lib/upstream.ts`
- `web/next.config.mjs`
- `web/scripts/check-production-artifacts.mjs`
- `web/tests/browser/regression.py`
- `web/tests/fixture-contract.test.mjs`
- `web/tests/fixture-safety.test.mjs`

## Files modified

- `README.md`
- `web/.gitignore`
- `web/app/exercises/[slug]/page.tsx`
- `web/app/layout.tsx`
- `web/app/style.css`
- `web/components/results.tsx`
- `web/components/track-page.tsx`
- `web/components/track.tsx`
- `web/components/workspace.tsx`
- `web/lib/proxy.ts`
- `web/lib/server.ts`
- `web/lib/workflow.ts`
- `web/package.json`
- `web/scripts/lint.mjs`
- `web/tests/catalog.test.mjs`
- `web/tsconfig.json`

## Suggested pull request

**Title** · Add isolated frontend fixtures and regression coverage for the learning workspace

**Description** · Add opt-in development scenarios for catalog, session, draft and execution states. Preserve roadmap filters on exercise return and label sample results by case ID. Cover both desktop and mobile workflows, verify fixture isolation in production builds, and document how to switch between fixture and real FastAPI development.
