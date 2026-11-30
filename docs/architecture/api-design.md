# Proposed API contracts

These routes belong to our platform. The browser requests actually observed on NeetCode are recorded in [research observation E7](../research/observations.md#e7-what-the-browser-requested). Our proposed base path is `/api/v1`. FastAPI owns the OpenAPI contract. Next.js uses generated TypeScript types and a small same-origin fetch client.

## Conventions

Use JSON, UTF-8, UUID resource IDs and RFC 3339 UTC timestamps. Slugs identify public pages. Reject unrecognized write fields. Collections return `{items, nextCursor}` where paginated. A cursor is opaque, authenticated and bound to filters and ordering. Default limit 25, maximum 100. Track cursors carry the catalog version and position tuple. An obsolete catalog cursor gets `409 catalog_changed` and the client restarts the list. History uses descending `(createdAt,id)` keyset pagination.

Public reads expose allowlisted published content. Private reads and auth responses use `Cache-Control: private, no-store`. Authenticated browser writes require the session cookie, a matching `Origin` and an `X-CSRF-Token` header. Resolve ownership server-side. A missing or foreign private object yields the same 404 response.

## Session and catalog

| Method and route | Access | Input → success |
| --- | --- | --- |
| `GET /auth/login` | Guest | Optional local `returnTo` → 302 to the configured OIDC provider. Issue transient browser-binding cookie. |
| `GET /auth/callback` | Bound sign-in transaction | Validate callback `code` and `state`, complete PKCE exchange and identity checks → session cookie and 303 to stored local destination. Invalid/consumed flow → 400. Provider cancellation returns the user to sign-in with a recoverable message. |
| `GET /session` | Any | 200 `{user:null}` for guests or `{user:{id,displayName},csrfToken}` for signed-in users. |
| `POST /auth/logout` | Owner | Revoke session, expire cookie → 204. A subsequent session read returns the guest state. |
| `GET /tracks` | Public | Cursor and limit → page of published `{slug,title,problemCount}` summaries, ordered by slug. |
| `GET /tracks/{slug}` | Public | 200 `{slug,title,catalogVersion,topics:[{id,slug,title,position,problemCount}],edges:[{fromTopicId,toTopicId}]}`. |
| `GET /tracks/{slug}/problems` | Public | Optional `q` (case-insensitive title substring), `topic` slug, `difficulty`, cursor, limit → rows ordered by topic position, problem position, then ID. Each includes `id,slug,title,difficulty,topicId`. |
| `GET /problems/{slug}` | Public | 200 `{id,slug,revisionId,title,difficulty,statementMd,hints,examples,languages}`. Examples contain `id,input,expected`. Languages contain `id,starterSource`. |
| `GET /problems/{slug}/editorial` | Public | 200 `{revisionId,bodyMd}` for the current authored explanation. The reader displays it on request. |

Only published content belongs in shared caches. Use ETags on public reads and invalidate current-slug responses after publish. Recheck revision identity before combining a newly fetched editorial with an older open exercise.

An unknown or unpublished problem slug returns the same 404 for the statement and editorial. A staged exercise contributes zero rows and zero count to every public track response until publication commits. When a publication changes a track between page requests, the next request with the old cursor returns `409 catalog_changed`.

## Learner state

| Method and route | Access | Input → success |
| --- | --- | --- |
| `GET /me/tracks/{slug}/progress` | Owner | 200 `{catalogVersion,total,solved,starred,topics,items}`. Each topic includes its ID, total and solved count. Items are sparse `{problemId,status,bookmarked}` for track members with a submit or bookmark. Missing items default to unattempted and unbookmarked. |
| `PUT /me/bookmarks/{problemId}` · `DELETE /me/bookmarks/{problemId}` | Owner | Set or clear a bookmark, including repeated requests → 204. An unknown problem → 404. |
| `GET /me/drafts/{revisionId}/{language}` | Owner | 200 `{source,updatedAt}` + strong ETag, or 404 for a missing draft. |
| `GET /me/problems/{problemId}/drafts` | Owner | Return `{items,nextCursor}` with `{revisionId,versionNumber,language,updatedAt}` for this owner's drafts on the problem, including earlier published revisions. Here `versionNumber` is the problem revision number. Order by revision number descending, then language. Fetch source separately after selection. |
| `PUT /me/drafts/{revisionId}/{language}` | Owner | `{source}` ≤32 KiB. Create with `If-None-Match: *` → 201. Replace using the last `If-Match` → 200. Both return the same draft shape and new ETag. Missing precondition → 428, stale → 412. |
| `GET /me/executions` | Owner | Optional `problemId,mode,cursor,limit` → page of `{id,problemId,problemSlug,revisionId,language,mode,state,verdict,createdAt,finishedAt}`. |
| `GET /executions/{id}/source` | Owner | 200 `{revisionId,language,source}` returns the learner's exact input source for that attempt, read-only. Once payload retention expires, return 410 `source_expired`. Check ownership before reporting expiry. |

Saving a draft is available for an exercise revision that has been published, including a superseded revision. A never-published revision returns 404. Only the current revision accepts a new execution. A learner who opens a revised exercise can view older drafts and explicitly copy one into the current editor. The usual create or replace precondition applies when saving that copy.

Progress statuses are `unattempted`, `attempted` and `solved`. The order of precedence and aggregation is defined in the [schema](database-schema.md). The first release can request all sparse progress for one bounded track. To show only bookmarks or solved problems, intersect the membership with progress **before** paginating. For this personal view use `GET /me/tracks/{slug}/problems` with the public list filters plus optional `bookmarked=true` or `status=solved|attempted|unattempted`. Return the same ordered row shape augmented with status and bookmarked. Refresh the progress overlay after terminal submission or a bookmark change.

## Code execution

**Create.** `POST /executions` is owner-only. Require a client-generated UUID in `Idempotency-Key`. The request carries a current published revision, a supported language, exact source text and one mode. For `sample`, require 1–10 distinct public example IDs from that revision, in requested order. For `submit`, omit `sampleCaseIds`. The server chooses the complete suite. A request cannot select a runtime image, limits, files or private tests.

Example sample request for our fictional sensor exercise. Its selected example contains readings above a threshold, so the expected longest quiet spell is zero. IDs below illustrate the wire format.

```http
POST /api/v1/executions HTTP/1.1
Content-Type: application/json
Idempotency-Key: 81f64415-c70c-4e10-adf9-bc37d6123c45
X-CSRF-Token: <session-bound token>
Origin: https://learn.example
Cookie: __Host-session=<opaque session>

{
  "mode": "sample",
  "revisionId": "c2a66987-67f8-49b9-b122-0e80f3ed62b1",
  "language": "python",
  "source": "print(0)",
  "sampleCaseIds": ["bd404aab-20ff-4e37-86bd-6dcdf66a0201"]
}
```

After committing the job, return `202 Accepted`, a `Location` header for the execution, and a suggested polling delay in `Retry-After` seconds. Response fields below form the common envelope for create, replay and detail.

```json
{
  "id": "1055f692-e2bc-40e9-b6e2-f101c66cc081",
  "mode": "sample",
  "state": "queued",
  "verdict": null,
  "finishedAt": null
}
```

**Read.** `GET /executions/{id}` returns the owner's current execution with 200. Poll after the suggested delay, back off to five seconds while pending, pause in the background, and stop at `finished`. Refreshing the page or retrying a timed-out create reuses the ID or the same key. A repeated identical POST returns 202 if pending or 200 if finished, with the same Location. Validate ownership, payload shape and hash before replay. Resolve a matching key before new-job quota or current-revision checks so a retry still works after publication changes.

For a finished sample, return the case IDs, outcomes and bounded public feedback. For a successful sample the detail could read as follows.

```json
{
  "id": "1055f692-e2bc-40e9-b6e2-f101c66cc081",
  "mode": "sample",
  "state": "finished",
  "verdict": "sample_passed",
  "finishedAt": "2026-12-01T09:12:31Z",
  "detailsAvailable": true,
  "cases": [
    {
      "caseId": "bd404aab-20ff-4e37-86bd-6dcdf66a0201",
      "outcome": "passed",
      "actual": 0
    }
  ]
}
```

A graded submission has the same envelope with `mode:"submit"` and a terminal verdict, such as `accepted` or `wrong_answer`. Omit the cases array and diagnostics for every submit verdict. For expired sample diagnostics, return `detailsAvailable:false` and omit cases. Infrastructure failure yields `system_error` without solved credit. A terminal job always reads as HTTP 200, including a failed learner solution. Transport errors and grading outcomes serve different purposes.

## Errors and capacity

Use `{error:{code,message,requestId}}` with an optional allowlisted field-error list. Keep engine exceptions, source, secrets and private-case data out of responses and logs.

| HTTP | Example code | Client action |
| --- | --- | --- |
| 400 / 422 | `invalid_login` / `invalid_input` | Restart sign-in or correct the field. Reject unknown languages, modes and example IDs. |
| 401 / 403 | `sign_in_required` / `csrf_failed` | Keep the editor buffer. Sign in or refresh the session/CSRF token. |
| 404 | `not_found` | Show unavailable resource. |
| 409 | `revision_changed`, `idempotency_conflict`, `catalog_changed` | For changed content preserve the old draft and offer the new revision. For a changed submission body start a new request with a fresh key. |
| 412 / 428 | `draft_conflict` / `precondition_required` | Fetch the latest draft and resolve the conflict. |
| 413 | `source_too_large` | Reduce UTF-8 source bytes. Limits apply before queue admission. |
| 429 / 503 | `quota_exceeded` / `judge_unavailable` | Honor Retry-After. An admission rejection creates no job. After an ambiguous network failure, retry the original payload with the same key. |

## Follow-on course contract

| Method and route | Access and result |
| --- | --- |
| `GET /courses` | Public page of published course summaries in slug order. |
| `GET /courses/{slug}` | Public course with ordered sections, their published lesson summaries and linked exercise slugs. |
| `GET /courses/{slug}/lessons/{lessonSlug}` | Public lesson belonging to that published course, with body, exercise links and previous/next slugs. |
| `GET /me/courses/{slug}/progress` | Owner sees published lesson count, completed count and completed lesson IDs. |
| `PUT /me/lessons/{lessonId}/completion` · `DELETE /me/lessons/{lessonId}/completion` | Owner marks or clears completion on a published lesson. Both are idempotent and return 204. |

Worker claims, lease renewal and result finalization use restricted database operations inside the trust boundary. The HTTP surface contains no worker callback or public grading-suite endpoint.
