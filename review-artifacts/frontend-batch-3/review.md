# Fieldwork · Frontend Batch 3 review

Local branch `frontend/batch-3-dashboard` has a clean working tree. No push, deployment or merge.

- Commit `3e76808eb3c8494ea7ceb5b8aef6caa0b04b5dac`
- Parent `3d10fdc1b3f5749423c30bca237e46a31fa58764`

## Learner experience

- New `/dashboard` offers guest onboarding, a published exercise, featured track progress and the latest run or submission for signed-in learners.
- New `/explore` describes ten domains. Programming foundations links to Sensor Basics when published. Other domains are planned. Unmapped tracks appear separately.
- Updated `/tracks/[slug]` and `/tracks/[slug]/map` include completion filters, topic prerequisites and recommendations. The return link from `/exercises/[slug]` retains the track, filters and Explore context. The practice library remains at `/`.

## Verification

Lint and TypeScript passed. All 28 Node tests passed. Chromium passed 13 Batch 1, eight Batch 2 and five new learning journeys. Layout checks included 320, 390, 768 and 1440 px. Next.js 16.4.5 production build passed. The isolation scanner checked 238 files including 14 traces. The built client excluded fixture credential and identity markers. With the backend unavailable, production Dashboard and Explore returned HTTP 200 and the development reference returned 404. The generated DOMPurify module matched the installed distribution.

The browser journeys used development fixtures. They do not establish real authentication, persistence or execution.

## Limits

Recommendations consider the first page of exercises in the first nonempty track among four. Discovery searches one page of eight tracks at a time. Completion filters apply to loaded rows. Reopening a recent exercise does not restore an exact draft or revision. Sign-in from the new routes returns to the library. See `web/LEARNING.md` for proposed domain and path metadata, global search, saved activity, lesson completion, enrollment, completion filtering and cross-domain progress contracts.

## Changed files

```
M	web/DEVELOPMENT.md
A	web/LEARNING.md
A	web/app/dashboard/dashboard.css
A	web/app/dashboard/page.tsx
A	web/app/explore/domains.ts
A	web/app/explore/explore.module.css
A	web/app/explore/page.tsx
M	web/app/layout.tsx
M	web/app/style.css
A	web/components/dashboard.tsx
M	web/components/session.tsx
M	web/components/shell.tsx
M	web/components/track-page.tsx
M	web/components/track.tsx
A	web/lib/explore-catalog.ts
M	web/lib/types.ts
M	web/lib/workflow.ts
A	web/tests/browser/learning.py
M	web/tests/catalog.test.mjs
```

## Synthetic screenshots

### Dashboard, signed in · desktop dark

![Dashboard, signed in · desktop dark](screenshots/dashboard-desktop-dark.png)

### Guest dashboard · mobile dark

![Guest dashboard · mobile dark](screenshots/dashboard-mobile-dark.png)

### Explore · desktop light

![Explore · desktop light](screenshots/explore-desktop-light.png)

### Roadmap · mobile light

![Roadmap · mobile light](screenshots/roadmap-mobile-light.png)
