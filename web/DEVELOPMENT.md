# Frontend development

Run the commands in this guide from `web/` with Node 22.20 or later and npm. Run `npm ci` on a fresh checkout. Codex Cloud's prepared checkout already has the lockfile dependencies, system Chromium and the Python Playwright package.

## Independent development

```sh
npm run dev:mock -- guest
```

Open the local frontend on **http://127.0.0.1:3011**. Every page displays **Development mock API · Synthetic data**. The command prepares Monaco, starts a loopback fixture service on port 43119 and starts Next with a separate build directory. Stop it with Ctrl+C before selecting another scenario. Leave `API_INTERNAL_URL` unset when starting mock mode. An inherited value pointing to a real service causes startup to fail. For example, use `env -u API_INTERNAL_URL npm run dev:mock -- draft-conflict` in a shell shared with backend work.

| Scenario | What to try |
|---|---|
| `guest` (default) | Open Sensor Basics from Practice or Roadmaps. Filter by Reading Streams, Easy and “quiet”. Open Quiet Spell, edit the starter, then reload the same tab. Use Hard difficulty to see empty search results. |
| `empty` / `catalog-error` | Open Practice or Roadmaps to see an empty catalog or a retriable service failure. |
| `delayed` | Open My history to see the pending session state before the guest prompt. Each fixture request waits 1.5 seconds. |
| `auth-unavailable` | Open My history to see the session error and retry control. |
| `signed-in` | Open Quiet Spell as Demo Learner. Save a draft and reload. Two tabs can save different copies to exercise a real ETag conflict in memory. |
| `draft-conflict` | Edit the seeded draft and save. The fixture simulates another writer updating the saved copy. Compare both buffers, choose a version, save and reload. |
| `accepted` | Select Example 2, run the sample, and return to the track to see zero solved. Submit to receive an accepted verdict, then inspect History and the track progress. |
| `rejected`, `runtime-error`, `time-limit` | Submit to receive `wrong_answer`, `runtime_error`, or `time_limit`. Samples use selected public examples and return `sample_passed`. |
| `grading-unavailable` | Submit or run a sample. The API returns HTTP 503 and a retry delay. The editor keeps the source, history stays empty, and progress stays at zero. |

Each launch creates a deterministic catalog, one shared demo identity in the signed-in scenarios and fresh in-memory storage. Drafts, previous request IDs and submissions belong to that process. Tabs with the same browser origin can retain guest text and last-viewed IDs in sessionStorage. Use a fresh browser tab or profile for a clean walkthrough. Sign-out switches the fixture process to guest. Restart it to select a synthetic identity again.

## Design system

See [the design guide](DESIGN.md) for tokens, the responsive shell and keyboard controls. Open `/dev/components` on a development server to inspect the shared components. To check both themes and save screenshots, stop the mock server and run this from `web/`:

```sh
python3 tests/browser/design_system.py --screenshots /tmp/fieldwork-design
```

This suite starts its own development services. Run it separately from the existing browser suite because both use the same loopback ports.

## Normal backend development

Start PostgreSQL and the FastAPI catalog using the root README or the saved cloud startup instructions. Then run:

```sh
API_INTERNAL_URL=http://127.0.0.1:8010 npm run dev -- --experimental-https \
  --experimental-https-key ../certificates/fieldwork-local.key \
  --experimental-https-cert ../certificates/fieldwork-local.pem
```

This command uses the prepared cloud certificate paths and internal API port. The documented standalone backend defaults to port 8000. Open the normal frontend on **https://localhost:3000** with the local certificate trusted. Keep `FIELDWORK_MOCK` unset. Public browsing needs catalog data. Real sign-in expects the backend developer's configured development OIDC provider and matching HTTPS origin/callback. Live submissions require a ready worker. Cloud restarts may require restarting all three processes. Network access to localhost here is local to the cloud computer.

## How the two modes connect

Both server-rendered pages and the browser's same-origin proxy use `lib/upstream.ts`. The normal path targets FastAPI. An explicitly selected development process pins both paths to the fixture listener. The fixture child receives only its development environment setting. The proxy drops browser cookies on fixture requests, discards fixture Set-Cookie responses, and rejects the fixture CSRF token on the real upstream path. The synthetic session does not produce a credential. Production configuration rejects the fixture flag and reserved port.

The server in `dev/fixtures/` uses public synthetic examples, the existing frontend types and the current Fieldwork HTTP shapes. Sample results carry public case IDs. Submission responses contain a verdict. A queued attempt advances on detail reads and stays replayable with its idempotency key. Only a finished, accepted synthetic submission contributes to the in-memory solved count. The simulator treats source as text; its state machine never evaluates solutions, contacts a worker or writes to the catalog.

The fixture covers the UI's single-owner workflow. OIDC redirects, multi-account isolation, worker timing, retention/expiry, private grading, and cross-process persistence require integration tests with real services. No direct Judge0 contract exists in the frontend. When the backend developer supplies a provider or worker, run the same user journeys in normal mode against a disposable backend. Verify cookies/CSRF, poll responses, returned case IDs, history, and progress using FastAPI's actual OpenAPI contract. Provider or worker-specific settings belong on the backend.

## Verification

```sh
npm run lint
npm test
npm run test:artifacts -- --build
npm run typecheck
npm run test:browser -- --screenshots /tmp/fieldwork-screenshots
python3 tests/browser/design_system.py
python3 tests/browser/learning.py --screenshots /tmp/fieldwork-learning
python3 tests/browser/workspace.py --screenshots /tmp/fieldwork-workspace
python3 tests/browser/curriculum.py --screenshots /tmp/fieldwork-curriculum
python3 tests/browser/release.py --screenshots /tmp/fieldwork-release
python3 tests/browser/labs.py
python3 tests/browser/activities.py --screenshots /tmp/fieldwork-activities
python3 tests/browser/competencies.py --screenshots /tmp/fieldwork-competencies
python3 tests/browser/journey.py
python3 tests/browser/production.py
cmp public/monaco/purify.es.mjs node_modules/dompurify/dist/purify.es.mjs
```

The artifact command runs the production build with harmless secret canaries and scans the emitted server, static and public files and deployment traces. `npm run build` and `npm run test:artifacts` run those stages separately. Type checking uses route types produced by Next. The artifact check detects the named canaries, known fixture markers, private-key material patterns and traced private paths. Review new data sources and environment variables when changing the boundary.

Run the ten development browser suites sequentially. The competency suite accepts an optional `--axe /path/to/axe.min.js` for eight routes in both themes. See [Interactive curriculum](CURRICULUM.md) for lesson authoring, simulation safety and local progress. Each development suite starts its own Next and fixture processes and closes them afterward. See [Learning pages and API boundaries](LEARNING.md) for dashboard, discovery and progress behavior. Leave ports 3011 and 43119 free. It uses Python 3 with Playwright and a locally installed Chromium executable; the original five suites support `--chromium /path/to/chromium` to override the detected path. Omit `--screenshots` for assertions only. The desktop and mobile checks exercise real browser interactions with synthetic API responses. Real identity, durable storage and execution require separate integration evidence.

The activities suite covers all new lesson and assessment responses, keyboard and touch input, error feedback, isolation, history, resets, stalled storage and responsive layouts. It also accepts the optional axe script. The labs suite checks discovery, controls, prediction retry, account isolation, construction and layout. It also accepts the optional axe script. The release suite uses the existing accepted fixture and synthetic guest views. Pass `--axe /path/to/axe.min.js` for additional local axe-core checks. This optional test asset stays outside the project and production bundle. The production suite starts an existing build on loopback port 3196 with an unreachable API. It checks recovery, status codes, editor isolation and sanitizer bytes. It also prints five-run medians from new Chromium contexts. Load timing is the navigation load event. Shift totals cover initial loading through 400 ms after session failure and first paint. Step timing ends at the next animation frame. These local checks do not predict hosted performance.

See [restricted staging](STAGING.md) and the [beta checklist](BETA.md) before scheduling a rollout.

## Exercise recovery and feedback

Guest edits use tab session storage keyed by revision and language. After sign-in, compare a differing guest buffer with the saved draft. Authenticated learners should save before navigating. A successful conditional write saves the submitted snapshot. Later edits remain unsaved. A stale ETag prompts comparison with the latest server copy. Unsaved edits prompt on ordinary in-app links and request the browser unload warning. Back/forward navigation, a browser crash or a mobile process exit may bypass it. When tab storage is unavailable, copy guest edits before leaving. Execution requires a safely recorded retry key. After an uncertain response, check history before retrying. Save failures keep the editor open for explicit retry. History links open owner-scoped attempts and the current exercise revision.

Run sample sends a public case ID. Match returned cases by ID and render JSON as text. Only an accepted graded submission earns credit. The execution API provides states, verdicts and optional sample details. Separate compiler diagnostics, timing and memory measurements would require backend support. Retain the local ESM loader, its workers and the patched sanitizer. Check the built sanitizer with the command above after the production build.

## Synchronize the frontend branch

From the checkout, inspect `git status -sb` first. The repaired checkout tracks both main and the frontend branch. If a new cloud checkout fetches only main, add the missing mapping once:

```sh
git config --get-all remote.origin.fetch
git remote set-branches --add origin frontend/cloud-development
git fetch origin
```

Use `git switch frontend/cloud-development` if the local branch exists, or `git switch --track origin/frontend/cloud-development` to create it. With the frontend branch checked out:

```sh
git branch --set-upstream-to=origin/frontend/cloud-development
git rev-parse --abbrev-ref '@{u}'
git rev-list --left-right --count 'HEAD...@{u}'
```

With a clean tree, `git pull --ff-only` takes new frontend commits when a fast-forward is possible. If both sides have commits, inspect the divergence before integrating. To bring backend changes into the frontend branch when ready, fetch and review `git log HEAD..origin/main`, then merge `origin/main` on the frontend branch and run the checks above. Keep local edits and use a normal pull request for review.
