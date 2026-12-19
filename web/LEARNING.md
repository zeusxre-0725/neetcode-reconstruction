# Learning pages and API boundaries

All API paths below are relative to `/api/v1`. FastAPI remains the source of published practice and graded learner data.

## What the pages can show today

- **Learn** serves [Programming Foundations](CURRICULUM.md) at `/learn` and Concept labs at `/learn/labs`. Both use explicit lesson routes at `/learn/[slug]`. Dashboard offers a local resume link per module only when a valid browser record identifies remaining work. Explore can match lesson titles even when the practice catalog is offline.
- **Dashboard** previews four public tracks in catalog order. For the first with exercises, it suggests the first exercise on the first page (default 25) without a known solve. If the page is exhausted it links to the track. Only a matching solved and positive total from the progress response earns a completion message.
- **Personalization** waits for a signed-in session. `GET /me/tracks/{slug}/progress` supplies the featured track meter and solved problem IDs. Missing or failed data leaves the meter hidden and the recommendation generic. `GET /me/executions?limit=1` supplies the latest sample or submission. Reopening follows the current exercise link, with no guarantee of the original revision, draft or continued publication.
- **Curriculum** at `/explore/curriculum` is a [server-rendered skill index](COMPETENCIES.md). The dashboard and Explore link to it. It reuses published course identities and has no learner writes. Planned skills have descriptions and connections. The [exercise proposal](EXERCISE_MAPPING.md) keeps their status separate from graded practice.
- **Explore** pairs editorial descriptions in `app/explore/domains.ts` with public `GET /tracks` results. Only Sensor Basics has a curated association. Other tracks remain discoverable separately. Planned practice groups have no track destinations. A search checks the current page of up to eight tracks, requesting `GET /tracks/{slug}` for topic titles. A planned-only search skips catalog calls.
- **Roadmaps** show published topics in order, edges as prerequisites, and a suggested first eligible topic. Sensor Basics has a short editorial objective. Signed-in topic counts and exercise status require a matching catalog version. In a successful snapshot the API lists only submitted problems, so missing items are unattempted. Only accepted submissions earn solved credit. The public problems query handles title, topic and difficulty. Completion applies to loaded pages locally. Explore and completion parameters stay in UI links.
- **Sign-in** from Dashboard, Explore or Learn uses the existing default return to the practice library. These routes are outside the allowlist. The practice library is on the backend return allowlist. No authentication configuration changes are required to use these pages.

## Release behavior

The dashboard streams the practice overview independently of the lesson entry. The lesson reader isolates optional practice links so a slow catalog cannot hold up the activity. The objectives precede the activities in reading order. Reset clears the meter and the lesson marks together. Ordered instruction activities provide feedback only. The My attempts link carries validated track and filter context back to the originating roadmap or practice list. The existing execution and session endpoints remain authoritative. See the [beta gates](BETA.md) before enabling real learner access.

## Backend coordination proposals

These contracts are suggestions for future work. The frontend makes no requests to them. Personal routes would require owner isolation and writes would require the existing CSRF protections.

| Capability | Learner need | Minimal proposed contract |
| --- | --- | --- |
| Domain metadata | Keep publication and domain grouping accurate as the catalog grows | `GET /domains` returns entries with slug, title, description and publication status. Add `domainSlugs` to track summaries. |
| Path metadata | Show maintained goals for every path | Add optional `description` and `objectives: string[]` to track detail. |
| Catalog-wide discovery | Find matches across all track pages | Add `search` (track or topic title) and `domain` to `GET /tracks`, binding cursors to both. |
| Last learning activity | Resume the most recent saved work even without a run | `GET /me/learning/last` returns null or kind, problemSlug, revisionId, language and updatedAt for the last visible activity. |
| Module versions | Identify compatible content | `GET /modules/{slug}` returns the published module ID, content version and ordered stable lesson and activity IDs. |
| Lesson progress | Resume self-reported marks across devices | `GET /me/modules/{slug}/progress` returns a version, last lesson ID, completed IDs and ETag. Idempotent `PUT` with `If-Match` replaces or clears the record. Reject stale writes and unknown IDs. |
| Activity checkpoints | Reconstruct an experiment | Optionally include activity ID, model version, bounded input values and step index per lesson. Validate against the published schema and recompute the trace. Discard incompatible checkpoints. |
| Enrollment | Resume a chosen course across devices | `GET /me/enrollments` returns course slugs and enrollment dates. Idempotent `PUT /me/enrollments/{slug}` enrolls the owner. |
| Cross-domain progress | Count shared exercises once in overall progress | `GET /me/progress` returns solved and total counts overall and by domain slug, deduplicating visible problem IDs within each scope. |
| Completion search | Filter before pagination | `GET /me/tracks/{slug}/problems` accepts the public filters plus status (unattempted, attempted or solved) and returns an owner-bound cursor page. |
