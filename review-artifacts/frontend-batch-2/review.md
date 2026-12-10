# Frontend Batch 2 review

The catalog, practice lists, roadmaps, exercise workspace and attempt history now share a responsive shell, accessible controls and a light/dark palette. This is a local review commit in `zeusxre-0725/neetcode-reconstruction`.

| Git reference | Value |
|---|---|
| Branch | `frontend/batch-2-design-system` |
| Batch 1 parent | `f8fbf7c7af58ec7786baa6791bc25d32e3b8488e` |
| Batch 2 commit | `89d9b3e7c98a2e2a7fede15cbda27a79c627a5e4` |

## Design and implementation

The root layout reads a validated, first-party appearance cookie and renders the selected theme in the initial HTML. System mode follows the device through CSS, including live changes. The native Appearance select works by keyboard and updates the document immediately.

The semantic tokens in `web/app/tokens.css` distinguish the canvas, surfaces, text, borders, focus, status and interactive states. The light canvas is slate white (#f6f7fa) with deep indigo actions (#4c46a9). The dark canvas is charcoal (#161b25) with lavender actions (#b6afff). Local sans-serif type at 15px and a 1.55 line height supports reading. Monospace distinguishes code and metadata. A 4px spacing scale, 5px control corners and 8px panel corners carry through the routes.

The shell keeps Practice library, Roadmaps, My history and account actions together. Desktop browsing uses a rail. At widths up to 760px a modal drawer takes its place. Exercises also use the drawer on desktop so the statement and editor can sit side by side. The panels stack below the workspace breakpoint. The catalog diagram explains how tracks, topics and exercises relate. Roadmap filters and back links retain their Batch 1 context.

The shared inventory includes buttons, named icon buttons with native title hints, inputs, selects, cards, status and difficulty badges, page and section headers, progress meters, empty states, feedback alerts, loading indicators and decorative skeletons. The reader uses manual-activation tabs. The shell uses a native dialog with focus return. The development showcase at `/dev/components` exercises these styles using the same primitives as the application. Its form only changes its display parameters.

## Verification

| Check | Result |
|---|---|
| Frontend lint | 36 TypeScript files checked, zero findings |
| TypeScript | `tsc --noEmit` passed |
| Node | All 25 existing tests passed |
| Batch 1 browser regressions | All 13 existing desktop/mobile journeys passed |
| New browser coverage | All eight design-system journeys passed on Chromium 156.0.8078.79 |
| Production | Next.js 16.2.12 webpack build passed. The isolation check scanned 253 production files including 12 deployment traces |
| Showcase boundary | Development renders the component reference. A direct GET against the production server returned HTTP 404 and the missing-page UI |
| Scope | All changes are under `web/`. The original frontend branch still points to the Batch 1 base. All 151 generated Monaco files match the checkout baseline by SHA-256 |

The existing browser suite covers browsing, filtered return navigation, draft persistence and conflicts, sample identity, queued/running/final verdicts, history, progress, and error, empty, and loading states. The new suite checks explicit theme selection and reload, OS changes, server-rendered preferences with JavaScript disabled, keyboard navigation and focus return, editing and submission, and viewport overflow. Builds and browser services used isolated source copies so their preparation hooks could run without rewriting checkout assets.

## Accessibility and limits

The skip link moves focus into main content. The drawer focuses its close button, wraps focus in both directions, supports Escape and returns focus to its trigger. Reader tabs support arrows, Home/End, Enter and Space. Text labels accompany semantic status colors. Visible focus styles and reduced-motion tokens apply across the shared UI. The browser suite exercised 320px, 390px, 768px and 1440px layouts.

Selected WCAG relative-luminance contrast ratios from the declared tokens are listed below. These measurements cover the specified pairs.

| Foreground / background | Light | Dark |
|---|---:|---:|
| Body / canvas | 15.26 | 14.30 |
| Secondary text / panel | 6.39 | 7.99 |
| Accent / panel | 7.62 | 7.65 |
| Focus ring / panel | 6.47 | 8.41 |
| Strong control border / panel | 3.15 | 4.11 |

The browser tests used synthetic data in desktop and mobile Chromium. Independent assistive-technology testing, physical-device testing, Safari and Firefox remain open. The dual-theme palette uses modern CSS `light-dark()`. Persistent appearance requires cookies and makes the root layout request-dependent. Monaco keeps its fixed dark theme. The plain-text editor follows the application theme.

The focused checks surfaced two issues during implementation. Rapid keyboard close and reopen could lose the drawer state, so closure now updates React state in the same event as the native dialog. At 320px the appearance control extended 4px beyond the viewport. Smaller header gaps keep every control visible. Both cases passed the final browser run.

## Security integration follow-up

The dependency manifests, Next configuration, editor wrapper, asset preparation, fixture infrastructure and API contracts are outside this diff. Compatibility with the other developer’s upgraded dependencies and rebuilt assets still requires testing on the approved integration commit. Once coordinated, rerun lint, type checking, Node tests, production build and isolation checks, both browser suites, and the production showcase 404. In the integrated workspace, exercise Monaco startup and worker loading, switching between Monaco and plain text, draft preservation and submission. Real OIDC and grading require the backend integration environment.

## Browser screenshots

The links open full-page screenshots from the same four routes with the guest fixture. Batch 1 supplied a single shell palette. Batch 2 captures both system-resolved palettes. Desktop viewports measured 1440 × 900 and mobile viewports measured 390 × 844.

| Page and viewport | Batch 1 | Batch 2 light | Batch 2 dark |
|---|---|---|---|
| Catalog · desktop | [Before](before/catalog-desktop.png) | [Light](after/catalog-desktop-light.png) | [Dark](after/catalog-desktop-dark.png) |
| Catalog · mobile | [Before](before/catalog-mobile.png) | [Light](after/catalog-mobile-light.png) | [Dark](after/catalog-mobile-dark.png) |
| Roadmap · desktop | [Before](before/roadmap-desktop.png) | [Light](after/roadmap-desktop-light.png) | [Dark](after/roadmap-desktop-dark.png) |
| Roadmap · mobile | [Before](before/roadmap-mobile.png) | [Light](after/roadmap-mobile-light.png) | [Dark](after/roadmap-mobile-dark.png) |
| Workspace · desktop | [Before](before/workspace-desktop.png) | [Light](after/workspace-desktop-light.png) | [Dark](after/workspace-desktop-dark.png) |
| Workspace · mobile | [Before](before/workspace-mobile.png) | [Light](after/workspace-mobile-light.png) | [Dark](after/workspace-mobile-dark.png) |
| History · desktop | [Before](before/history-desktop.png) | [Light](after/history-desktop-light.png) | [Dark](after/history-desktop-dark.png) |
| History · mobile | [Before](before/history-mobile.png) | [Light](after/history-mobile-light.png) | [Dark](after/history-mobile-dark.png) |

## Complete changed-file list

| Change | Path |
|---|---|
| Added | `web/DESIGN.md` |
| Modified | `web/DEVELOPMENT.md` |
| Added | `web/app/dev/[reference]/page.tsx` |
| Added | `web/app/dev/[reference]/reference.css` |
| Modified | `web/app/error.tsx` |
| Modified | `web/app/exercises/[slug]/page.tsx` |
| Modified | `web/app/layout.tsx` |
| Modified | `web/app/loading.tsx` |
| Modified | `web/app/me/history/page.tsx` |
| Modified | `web/app/not-found.tsx` |
| Added | `web/app/shell.css` |
| Modified | `web/app/style.css` |
| Added | `web/app/tokens.css` |
| Modified | `web/components/catalog.tsx` |
| Modified | `web/components/history.tsx` |
| Modified | `web/components/results.tsx` |
| Modified | `web/components/shell.tsx` |
| Added | `web/components/tabs.tsx` |
| Added | `web/components/theme-preference.ts` |
| Added | `web/components/theme.tsx` |
| Modified | `web/components/track.tsx` |
| Added | `web/components/ui.tsx` |
| Modified | `web/components/workspace.tsx` |
| Added | `web/tests/browser/design_system.py` |
