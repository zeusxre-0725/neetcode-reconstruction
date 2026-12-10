# Batch 1 preservation and security integration handoff

**Preserved locally** in `zeusxre-0725/neetcode-reconstruction` on `frontend/cloud-development` as `f8fbf7c7af58ec7786baa6791bc25d32e3b8488e`. Its parent and the upstream `origin/frontend/cloud-development` are both `13a3f2fa63c9c5d35ebf50314b2eebd0a97e591d`. The commit contains 29 files, 1,567 insertions and 33 deletions. Git reports a clean working tree and one local commit ahead of upstream. The remote branch still points to the base commit.

## Scope review

The 16 modified and 13 newly added paths match the completed Batch 1 review inventory. The work covers frontend fixtures, regression tests, two UI fixes, launch/build configuration and developer instructions. The review found no real credential, local environment file, screenshot, temporary artifact, generated editor asset, backend implementation, migration or judge change in the commit. The fixed fixture token is synthetic. The artifact tests intentionally contain fake secret canaries. The index passed `git diff --cached --check` before commit. This preservation pass did not install dependencies or execute either branch's asset generator.

## Full committed inventory

| Change | Path | Reason |
|---|---|---|
| Modified | `README.md` | Point contributors to the frontend development guide. |
| Modified | `web/.gitignore` | Exclude the mock Next development build directory. |
| Added | `web/DEVELOPMENT.md` | Document launch modes, scenarios, checks, limitations and branch synchronization. |
| Modified | `web/app/exercises/[slug]/page.tsx` | Build the back link from the originating list or map and its filters. |
| Modified | `web/app/layout.tsx` | Display the fixture indicator on pages served in mock mode. |
| Modified | `web/app/style.css` | Style the fixture indicator. |
| Modified | `web/components/results.tsx` | Resolve sample labels from stable case IDs. |
| Modified | `web/components/track-page.tsx` | Use the shared parser for track search parameters. |
| Modified | `web/components/track.tsx` | Carry view and filters through track, map and exercise links. |
| Modified | `web/components/workspace.tsx` | Supply published examples to the result component for case identification. |
| Added | `web/dev/dev-mock.mjs` | Launch and stop the isolated fixture and Next dev processes and invoke the existing Monaco preparation entry point. |
| Added | `web/dev/fixture-api.mjs` | Start the development-only loopback fixture listener. |
| Added | `web/dev/fixtures/catalog.ts` | Supply deterministic public exercises, topics, examples and filtered catalog responses. |
| Added | `web/dev/fixtures/http.ts` | Implement fixture HTTP validation, errors, caching and pagination. |
| Added | `web/dev/fixtures/learner.ts` | Simulate owner drafts, conflicts, execution transitions, history and progress in memory. |
| Added | `web/dev/fixtures/server.ts` | Route fixture API requests and implement explicit scenario and synthetic session selection. |
| Modified | `web/lib/proxy.ts` | Separate fixture cookies, write tokens and upstream request markers from real requests. |
| Modified | `web/lib/server.ts` | Use the selected upstream for server rendering and add the fixture marker for mock reads. |
| Added | `web/lib/upstream.ts` | Select the real or reserved fixture upstream and validate mode configuration. |
| Modified | `web/lib/workflow.ts` | Share validated filters, local return destinations and case-ID label lookup. |
| Added | `web/next.config.mjs` | Guard mock launches by Next phase and give mock development a separate output directory. |
| Modified | `web/package.json` | Add dev:mock, test:browser and test:artifacts npm scripts. |
| Added | `web/scripts/check-production-artifacts.mjs` | Inspect production outputs, public assets and traces for fixture markers, private paths and secret canaries. |
| Modified | `web/scripts/lint.mjs` | Extend the existing lint scope to fixture TypeScript. |
| Added | `web/tests/browser/regression.py` | Exercise desktop and mobile flows, prepare local editor assets and optionally capture screenshots. |
| Modified | `web/tests/catalog.test.mjs` | Cover return navigation, query handling and sample identity. |
| Added | `web/tests/fixture-contract.test.mjs` | Exercise fixture API shapes, replay, ETags, progress and verdicts. |
| Added | `web/tests/fixture-safety.test.mjs` | Check production gating, proxy isolation, blocked outbound operations and artifact scanner controls. |
| Modified | `web/tsconfig.json` | Include generated Next route types for the mock development output. |

## Security overlap

Compared against the published `feature/frontend-security-remediation` tip `5f2ca269c6104a1cb25436f3ee90fa8ea5ea8d01`, inspecting Git objects without changing the checkout. Its common ancestor with Batch 1 is `13a3f2f`. Relative to the inspected main tip `802031336c87821d6b0bc42757e52ef99256c123`, remediation changes four paths. The CI workflow visible in the wider comparison from the common ancestor already belongs to main.

| Area | Batch 1 | Integration consequence |
|---|---|---|
| Package manifest | Only three scripts added in `web/package.json`. | Sole shared path. Remediation separately pins Next 16.4.5, adds DOMPurify 3.5.1 and esbuild 0.28.2, and overrides Monaco's DOMPurify dependency. The two patches touch different sections. |
| Lockfile and dependency installation | No change to `web/package-lock.json`, installation commands or dependency declarations. | Retain the remediation lockfile. Batch 1's scripts require no npm dependency resolution. |
| Editor component and Monaco configuration | No edit to `web/components/code-editor.tsx`, loader, worker configuration or editor options. The workspace edit only supplies example metadata to the results panel. | Retain remediation's ESM editor, stylesheet and worker URL configuration. Test desktop Monaco and mobile plain-text editing. |
| Editor asset generation | No edit to `web/scripts/prepare-editor.mjs` or the existing predev/prebuild hooks. The new mock launcher and browser runner invoke that script; the artifact scanner reads its output. | Both callers must use the security branch's esbuild implementation, which replaces the generated directory and copies the locked sanitizer. Run asset-producing checks sequentially in a shared checkout. |
| Generated/vendored assets and DOMPurify | No generated or vendored Monaco files in the commit and no sanitizer source, dependency or override edits. Previous builds created ignored local output in `web/public/monaco/`. | Rebuild from the patched lockfile. Generated output from the old checkout is unsuitable as integration evidence. |
| Next configuration | Added `web/next.config.mjs` and mock type paths, ignore rule and upstream routing. No config-file overlap with the inspected security branch. | Verify the phase guard, webpack dev startup and route-type generation on Next 16.4.5. |
| Frontend CI | No change to `.github/workflows/`. Added local commands and extended the lint script. | The inherited CI runs npm ci, tests, lint, build and typecheck. Run browser and artifact checks explicitly on the combined candidate. |

## Recommended integration after coordination

1. Confirm the approved remediation SHA with its owner. If it has landed on main, start a separate integration branch at that main tip. Otherwise start the integration branch at the approved remediation tip. Keep the preserved frontend branch as a recovery point.
2. Apply the single Batch 1 commit to the integration branch with `git cherry-pick f8fbf7c7af58ec7786baa6791bc25d32e3b8488e`. If resolving the manifest, retain the remediation dependency sections and overrides and add the three Batch 1 scripts. Confirm the lockfile, editor loader and preparation script match the approved security versions.
3. In a fresh integration checkout run `npm ci` in `web/`. Check the resolved Next, Monaco, DOMPurify and esbuild versions with `npm ls next monaco-editor dompurify esbuild`. Run lint, unit tests, `npm run test:artifacts -- --build`, typecheck and browser regressions. Verify that `public/monaco/purify.es.mjs` matches the locked DOMPurify module and that the rebuilt editor JS, CSS and workers load. Check real and fixture modes and the production mock guard.
4. Review the combined diff against the remediation tip and run the remediation owner's security checks. Publish the integration candidate for review only after coordination. Combined-version compatibility is pending that later run.

## Requested Git output before staging

### `git status --short --branch`

```text
## frontend/cloud-development...origin/frontend/cloud-development
 M README.md
 M web/.gitignore
 M web/app/exercises/[slug]/page.tsx
 M web/app/layout.tsx
 M web/app/style.css
 M web/components/results.tsx
 M web/components/track-page.tsx
 M web/components/track.tsx
 M web/components/workspace.tsx
 M web/lib/proxy.ts
 M web/lib/server.ts
 M web/lib/workflow.ts
 M web/package.json
 M web/scripts/lint.mjs
 M web/tests/catalog.test.mjs
 M web/tsconfig.json
?? web/DEVELOPMENT.md
?? web/dev/
?? web/lib/upstream.ts
?? web/next.config.mjs
?? web/scripts/check-production-artifacts.mjs
?? web/tests/browser/
?? web/tests/fixture-contract.test.mjs
?? web/tests/fixture-safety.test.mjs
```

### `git branch -vv`

```text
* frontend/cloud-development 13a3f2f [origin/frontend/cloud-development] feat: implement learning platform MVP foundation
  work                       13a3f2f feat: implement learning platform MVP foundation
```

### `git diff --stat`

```text
 README.md                         |  2 ++
 web/.gitignore                    |  1 +
 web/app/exercises/[slug]/page.tsx |  9 +++---
 web/app/layout.tsx                |  4 ++-
 web/app/style.css                 |  8 +++++
 web/components/results.tsx        |  8 +++--
 web/components/track-page.tsx     | 10 ++-----
 web/components/track.tsx          | 10 +++----
 web/components/workspace.tsx      |  2 +-
 web/lib/proxy.ts                  | 12 ++++++--
 web/lib/server.ts                 |  9 ++++--
 web/lib/workflow.ts               | 62 +++++++++++++++++++++++++++++++++++++--
 web/package.json                  |  3 ++
 web/scripts/lint.mjs              |  2 +-
 web/tests/catalog.test.mjs        | 36 ++++++++++++++++++++++-
 web/tsconfig.json                 |  4 ++-
 16 files changed, 149 insertions(+), 33 deletions(-)
```

### `git diff --name-status`

```text
M	README.md
M	web/.gitignore
M	web/app/exercises/[slug]/page.tsx
M	web/app/layout.tsx
M	web/app/style.css
M	web/components/results.tsx
M	web/components/track-page.tsx
M	web/components/track.tsx
M	web/components/workspace.tsx
M	web/lib/proxy.ts
M	web/lib/server.ts
M	web/lib/workflow.ts
M	web/package.json
M	web/scripts/lint.mjs
M	web/tests/catalog.test.mjs
M	web/tsconfig.json
```

### `git diff --cached --name-status`

No output. The index was empty.

### `git ls-files --others --exclude-standard`

```text
web/DEVELOPMENT.md
web/dev/dev-mock.mjs
web/dev/fixture-api.mjs
web/dev/fixtures/catalog.ts
web/dev/fixtures/http.ts
web/dev/fixtures/learner.ts
web/dev/fixtures/server.ts
web/lib/upstream.ts
web/next.config.mjs
web/scripts/check-production-artifacts.mjs
web/tests/browser/regression.py
web/tests/fixture-contract.test.mjs
web/tests/fixture-safety.test.mjs
```

## Final status

```text
## frontend/cloud-development...origin/frontend/cloud-development [ahead 1]
```
