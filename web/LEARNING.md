# Learning pages and API boundaries

All API paths below are relative to `/api/v1`. FastAPI remains the source of catalog and learner data.

## What the pages can show today

- **Dashboard** previews four public tracks in catalog order. For the first with exercises, it suggests the first exercise on the first page (default 25) without a known solve. If the page is exhausted it links to the track. Only a matching solved and positive total from the progress response earns a completion message.
- **Personalization** waits for a signed-in session. `GET /me/tracks/{slug}/progress` supplies the featured track meter and solved problem IDs. Missing or failed data leaves the meter hidden and the recommendation generic. `GET /me/executions?limit=1` supplies the latest sample or submission. Reopening follows the current exercise link, with no guarantee of the original revision, draft or continued publication.
- **Explore** pairs editorial descriptions in `app/explore/domains.ts` with public `GET /tracks` results. Only Sensor Basics has a curated association. Other tracks remain discoverable separately. Planned domains have no destinations. A search checks the current page of up to eight tracks, requesting `GET /tracks/{slug}` for topic titles. A planned-only search skips catalog calls.
- **Roadmaps** show published topics in order, edges as prerequisites, and a suggested first eligible topic. Sensor Basics has a short editorial objective. Signed-in topic counts and exercise status require a matching catalog version. In a successful snapshot the API lists only submitted problems, so missing items are unattempted. Only accepted submissions earn solved credit. The public problems query handles title, topic and difficulty. Completion applies to loaded pages locally. Explore and completion parameters stay in UI links.
- **Sign-in** from Dashboard or Explore uses the existing default return to the practice library. Neither route is on the backend return allowlist. No authentication configuration changes are required to use these pages.

## Backend coordination proposals

These contracts are suggestions for future work. The frontend makes no requests to them. Personal routes would require owner isolation and writes would require the existing CSRF protections.

| Capability | Learner need | Minimal proposed contract |
| --- | --- | --- |
| Domain metadata | Keep publication and domain grouping accurate as the catalog grows | `GET /domains` returns entries with slug, title, description and publication status. Add `domainSlugs` to track summaries. |
| Path metadata | Show maintained goals for every path | Add optional `description` and `objectives: string[]` to track detail. |
| Catalog-wide discovery | Find matches across all track pages | Add `search` (track or topic title) and `domain` to `GET /tracks`, binding cursors to both. |
| Last learning activity | Resume the most recent saved work even without a run | `GET /me/learning/last` returns null or kind, problemSlug, revisionId, language and updatedAt for the last visible activity. |
| Lesson completion | Track reading independently of solved exercises | `GET /me/courses/{slug}/progress` returns completed lesson IDs. Idempotent `PUT /me/courses/{slug}/lessons/{id}/completion` records completion. |
| Enrollment | Resume a chosen course across devices | `GET /me/enrollments` returns course slugs and enrollment dates. Idempotent `PUT /me/enrollments/{slug}` enrolls the owner. |
| Cross-domain progress | Count shared exercises once in overall progress | `GET /me/progress` returns solved and total counts overall and by domain slug, deduplicating visible problem IDs within each scope. |
| Completion search | Filter before pagination | `GET /me/tracks/{slug}/problems` accepts the public filters plus status (unattempted, attempted or solved) and returns an owner-bound cursor page. |
