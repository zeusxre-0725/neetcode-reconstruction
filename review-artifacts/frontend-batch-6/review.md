# Fieldwork frontend release review · Batch 6

16 December 2026 · Local candidate `06c5f76906c9c106498bf3afa7a73512bedaaad1` on `frontend/batch-6-release-readiness` from main `283b8e0392f0aec4a2551f6de072457e06020b1f` (includes Batch 5). Only review artifacts are published here.

**Restricted guest staging — conditional GO for preparation.** Before admitting reviewers, approve the candidate and prove private HTTPS access, disabled real sign-in and denied learner execution on every path, including direct API access. Keep access closed if any gate is unverified.

**Authenticated beta and real execution — NO-GO.** The backend owner reports gVisor installed, process limits corrected, Protocol 2 implemented with new admissions off by default and 97 backend regression passes. Four mandatory live gVisor tests and coordinated end-to-end security verification remain open. No VM, real account, live execution or deployment was used here.

[Resume on Dashboard](screenshots/dashboard.png) · [Build a sequence in dark mode](screenshots/build-sequence.png) · [Mobile lesson objectives](screenshots/mobile-lesson.png)

These are original Chromium captures from development-only guest or synthetic sessions. The review excludes real identities, private code, test cases, logs, callback URLs and credentials.

## Findings and fixes in priority order

1. **Draft loss and uncertain execution.** Preserve early guest edits, compare competing drafts, warn on unsafe refresh and ordinary in-app links, retain text after a failed save, and offer recovery for expiry or unavailable workers. Block a new attempt when its retry key cannot be stored safely. Bound the initial polling delay and stop polling on exit. History now returns to the validated track or roadmap with filters.
2. **Production failures.** A dynamic lesson lookup could reject a slug after streaming committed a 200 status. Eight explicit routes now share one reader, with a route-to-curriculum regression test. Unknown lessons fail before streaming. Practice lookups can finish separately from the reader and dashboard. Errors show public recovery messages, retry and a path back to lessons.
3. **Learning clarity.** Dashboard highlights the next lesson. Resetting local progress updates both the meter and list immediately. Objectives precede mobile activities. All eight lessons have transfer tasks. Reviewed predictions, explanations and example transitions including empty and duplicate arrays, sorted inputs and search limits. Variables and Loops now offer keyboard-operated ordering, hints, undo and restart using bounded predefined steps. Reading marks are browser-local, scoped by account or guest, and confer no mastery or graded credit. The server remains authoritative for Python practice.
4. **Reflow and loading.** Header and catalog controls wrap under enlarged text. The workspace chooses mobile text mode before mounting the editor. Desktop Monaco, themes and fallback remain available.

**Limits and follow-up.** Guest drafts depend on tab storage. Browser history traversal, process loss or mobile termination can bypass warnings. Copy important edits and confirm saves. A missing dynamic exercise showed the correct unavailable page in fixtures but can still stream HTTP 200. Check rendered content, and consider early route resolution if status-based monitoring is required. Cross-device lesson sync remains future work.

## Evidence

- Lint passed on 64 TypeScript files. TypeScript, production build and all 47 Node tests passed (41 existing and 6 new). No dependency changes.
- Chromium 156 passed 40 existing journeys (13 regression, 8 design, 5 learning, 8 workspace, 6 curriculum) and 7 new release journeys. Fixtures covered guest discovery through prediction, resume and practice, plus synthetic progress, edit, save, reload, sample, submission, queued/running/final states, history and return to track. One POST per intended action. Recovery included empty catalog, unavailable worker, conflicts, expired session, network loss, blocked storage, invalid exercise, interrupted navigation and stale marks.
- Local production with an unreachable API served all eight lessons and supported stepping. Three unknown lesson paths returned 404 with noindex, and the development showcase returned 404. The unavailable workspace hid internal diagnostics, retried the request and offered working lesson navigation. Real API data, persistent saves and deployment controls remain unverified.
- Repeat testing caught two timing problems. A mobile reload could expose an unchecked editor toggle before the mobile default took effect. The control now appears only after selection of the initial mode. All eight workspace journeys passed on rerun. Ten additional immediate mobile reloads retained guest text without loading Monaco. A smoke test also saw a transient duplicate during streaming. It now waits for the offline session response and checks for exactly one visible simulation per lesson. The production smoke checks then passed four consecutive times.
- Artifact inspection passed across 280 production files including 23 deployment traces. No tested synthetic identity, mock or private-case markers were found in client scripts. Production mock rejection, escaped output and sanitizer checks passed. Built and served Monaco sanitizer matched DOMPurify 3.5.1 byte for byte. Next.js 16.4.5, Monaco 0.56.0, loader, workers, sanitizer preparation, API contracts, CSRF, OIDC and backend are unchanged. Construction never evaluates learner code.
- At 320, 390, 768, 1024 and 1440 px, checked light and dark layouts, plus system changes, keyboard navigation, skip link, focus, dialogs, tabs, splitters, feedback and reduced motion. Checked 200% text at 640–1440 px and simulated 2× pinch zoom with keyboard stepping. Fixed overflow reproduced at 640 and 768 px. Chromium supported container units and queries, color mixing, :has() and dynamic viewport height.
- Axe-core 4.14.1 reported zero violations for the selected WCAG tags (`wcag2a`, `wcag2aa`, `wcag21aa`, `wcag22aa`) across 10 representative pages in both themes, using the text editor for workspace scans. This does not establish compliance. Firefox and WebKit were unavailable and engine downloads returned HTTP 403. Physical Safari, touch, desktop zoom and screen reader checks are outstanding.

## Performance

| Measure | Starting frontend | Candidate |
|---|---:|---:|
| All Next static JS, bytes | 1,135,633 | 1,145,731 |
| Dashboard decoded JS, bytes | 503,202 | 505,845 |
| Dashboard first contentful paint / load, ms | 112 / 164.4 | 144 / 188 |
| Binary search decoded JS, bytes | 506,846 | 511,399 |
| Binary search first contentful paint / load, ms | 144 / 175.3 | 156 / 194.4 |
| Step to next animation frame, ms | 3.7 | 3.2 |
| Mobile text editor Monaco requests / decoded bytes | 9 / 4,163,894 | 0 / 0 |

Sequential localhost production runs, five fresh Chromium contexts per route, 1440 × 900, median timings, upstream unavailable. The Batch 5 web tree matched the starting revision. Both routes made one session request and no Monaco requests. Median shift sum without recent input was zero through the short observation window. Static JS grew 10,098 bytes. Both pages loaded more slowly in this final sample. Timing varied between runs, so remeasure under representative network and API latency before drawing conclusions. The separate mobile comparison used a 390 px development fixture and resource timing after the text editor appeared. Browser checks verified that execution polling and the lesson playback timer stop on navigation. No field performance data was collected.

## Staging guide

1. Use a clean approved checkout, Node 22.20+ and npm (local checks used Node 24.22.3). From `web/`, keep `FIELDWORK_MOCK` unset at build and runtime. Run `npm ci`, `npm run lint`, `npm test`, `npm run test:artifacts -- --build` (includes production build), `npm run typecheck` and `python3 tests/browser/production.py` with Chromium and Playwright. Keep matching server, assets, dependencies, build ID and rollback revision.
2. Set server-only `API_INTERNAL_URL` to the private FastAPI origin without a path. For a same-host proxy run `npm run start -- --hostname 127.0.0.1 --port 3000`. Restrict HTTPS ingress, preserve original Origin, cookies, CSRF, draft preconditions, idempotency headers, redirects and separate Set-Cookie headers. Avoid caching private data or logging sensitive requests.
3. Prove access and execution restrictions before opening the origin. Check guest session, tracks, lessons, exercise recovery, static modules, worker paths, sanitizer, account errors and the two 404 boundaries. Never submit code as a health probe. For future identity testing, the backend owner must match `APP_ORIGIN` to the HTTPS origin and route `/api/v1/auth/callback` directly to FastAPI before Next. Verify log redaction with a synthetic marker.
4. For leakage, unexpected admissions, loss of edits or critical failures, close access. Restore the previous verified server, assets and upstream configuration together and repeat probes. Keep identity and execution locked. Full runbook is in `web/STAGING.md` in the local candidate.

## Private beta checklist

- [ ] Record release owner, revision, CI results, access controls and rollback evidence.
- [ ] Obtain all four live gVisor results and backend security approval. Verify every admission path.
- [ ] In an authorized rehearsal, check callback routing, sign-in/out, expiry, CSRF, two-account isolation, durable drafts, conflicts, unavailable capacity, verdicts, private-case protection and credit.
- [ ] Review NVDA or VoiceOver announcements, physical Safari, Firefox, WebKit, zoom and touch editing.
- [ ] Publish privacy, retention and deletion guidance. Provide monitored private feedback with a named incident contact and sanitized reporting instructions.
- [ ] Explain the eight lessons, planned domains, local marks, Python practice, draft limits and execution availability before invitations. See `web/BETA.md` in the local candidate.

## Changed files

```text
A	web/BETA.md
M	web/CURRICULUM.md
M	web/DEVELOPMENT.md
M	web/LEARNING.md
A	web/STAGING.md
M	web/app/dashboard/dashboard.css
M	web/app/dashboard/page.tsx
M	web/app/error.tsx
M	web/app/exercises/[slug]/page.tsx
A	web/app/learn/arrays/page.tsx
A	web/app/learn/binary-search/page.tsx
A	web/app/learn/conditions/page.tsx
M	web/app/learn/learn.css
A	web/app/learn/linear-search/page.tsx
A	web/app/learn/loops/page.tsx
M	web/app/learn/page.tsx
R068	web/app/learn/[slug]/page.tsx	web/app/learn/reader.tsx
A	web/app/learn/time-complexity/page.tsx
A	web/app/learn/traversal/page.tsx
A	web/app/learn/variables/page.tsx
M	web/app/me/history/page.tsx
M	web/app/not-found.tsx
M	web/app/shell.css
M	web/app/style.css
M	web/components/catalog.tsx
M	web/components/dashboard.tsx
A	web/components/learn/construction.tsx
M	web/components/learn/progress.tsx
M	web/components/results.tsx
A	web/components/use-draft-warning.ts
M	web/components/workspace.tsx
M	web/lib/api.ts
A	web/lib/draft-storage.ts
M	web/lib/learn/content.ts
M	web/lib/learn/foundations.ts
M	web/lib/workflow.ts
A	web/tests/browser/production.py
A	web/tests/browser/release.py
A	web/tests/release.test.mjs
```
