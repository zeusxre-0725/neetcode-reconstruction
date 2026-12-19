# Fieldwork · Batch 9 curriculum review

**Decision requested** — Review the curriculum architecture, prerequisite choices, interface and proposed publishing contract. The application commit stays local. This report and the 12 synthetic screenshots are the only Batch 9 additions to the review branch.

| Reference | Revision |
| --- | --- |
| Application | `frontend/batch-9-curriculum-architecture` · `76938df5a998d9859da95ef9c5b367cbabdc0ed4` |
| Base and only parent | `7ecdb6b36d2f1580434c4da54c890f71149b7c1c` · [Batch 8 PR #14](https://github.com/zeusxre-0725/neetcode-reconstruction/pull/14), merged 18 December 2026 · [CI passed](https://github.com/zeusxre-0725/neetcode-reconstruction/actions/runs/50294858240) |
| Main observed during work | `8a9b5b42ac4c119f7af43c976316e555596ee2ba` · [PR #15](https://github.com/zeusxre-0725/neetcode-reconstruction/pull/15), merged 19 December 2026 · [CI passed](https://github.com/zeusxre-0725/neetcode-reconstruction/actions/runs/50463686317) |

## What to try

Open **Browse the curriculum** from Dashboard or follow the curriculum link in Explore. Search for **FIFO**. Compare the published Stacks and queues lab with the planned implementation objective. Open **Binary search**, select the recommended linear search skill, then try the text list of connections. Compare the beginner path with the incomplete backend path. Inspect the proposed acceptance criteria for an HTTP server.

| Curriculum inventory | Count |
| --- | ---: |
| Preliminary domains | 22 |
| Named subdomains | 44 |
| Curriculum modules | 66 |
| Competencies | 270 |
| With published material | 15 |
| Planned | 255 |
| Required prerequisite edges | 301 |
| Recommended prerequisite edges | 245 |
| Authored related links | 174 |
| Explicit extensions | 9 |
| Isolated competencies | 0 |
| Published interactive lessons | 15 including seven labs |
| Distinct published checks | 62 across eight interaction types |
| Lesson checks | 46 |
| Assessment checks | 16 |
| Module practice assessments | 2 |
| Curated learning paths | 10 |
| Planned project briefs | 8 |

The initial map spans mathematics and programming through systems, data, engineering, AI, interaction and professional practice. Each skill includes a concrete demonstration, a practical use and a misconception to guard against. Requirements are about abilities. A learner may already know them. Related links and recommendations do not lock access. The topological sort considers only required links. The planner inserts missing requirements before their first use, including across domains, and avoids repeated steps. Only the beginner template has published resources throughout. No project offers a completion or grading action.

The curriculum adapter reads existing IDs and activity versions. For example, the knowledge concept `bisect` maps to `alg-bisect`, the ability to trace inclusive bounds. Its existing lesson, prediction, debugging check, trace and assessment retain their identities. The graph does not rewrite local progress. New curriculum routes use the existing default sign-in destination for Explore. No new auth flow, API calls, grading actions, arbitrary code execution or raw HTML were introduced.

The server validates the typed graph and serves filtered projections. Searches accept 100 characters and display 12 results per page. A map shows at most 12 adjacent skills with labeled connections and a keyboard-accessible text alternative. No graph library, client-side graph payload or paid service is needed. The competency guide in `web/COMPETENCIES.md` covers authorship, version changes, evidence sources and possible future personalization.

### Research limits

Reviewed MIT OCW 6.006 and 6.042J course sources on GitHub, OSSU's plan and guidance, an English mirror of Teach Yourself CS, and Monzo's engineering framework. They informed sequencing, breadth and observable engineering behaviors. The contributor guide pins the source revisions. Proxy restrictions prevented direct review of the ACM/IEEE-CS/AAAI CS2023 report, ACM recommendations, MIT degree chart, original OCW and Teach Yourself CS sites, IEEE Computer Society and UK capability framework. The map is preliminary, with no claim of degree equivalence.

## Backend coordination

Main advanced after the worktree was created. PR #15 changed 17 files and has no file overlap with the 31 application changes. The application commit retains the original parent. No rebase, merge or combined-runtime test took place. After owner approval, compare the then-current main against this parent and run independent PR checks against the integrated tree. Coordinate any conflict with the backend owner before updating the branch.

The merged worker advertises and claims Protocol 2. Migration 005 supports both protocols and initially selects Protocol 1. The repository records acceptance in a specific disposable setup. This review verified source and CI only. No operator admission, live sandbox check or deployment was performed. The existing restricted guest stack still denies execution and real authentication.

**Milestone 2A** is a backend plan for multi-exercise publishing. `web/EXERCISE_MAPPING.md` proposes a public, versioned, many-to-many mapping. The existing reader remains the sole source of practice candidates. Its two Quiet Spell links yield `prog-branch` and `ds-sum`. The slug locates a candidate. Only the public catalog can provide the stable problem ID and independent revision. Test coverage includes two skills per problem, two problems per skill, missing IDs and revision rollover. A future publisher-owned snapshot should replace the reader adapter for both views. Keeping two authoritative mapping lists would make withdrawals unreliable.

**Dispatch Order** is tentative and absent from the published catalog references. The existing `stacks-queues` concept and lab teach `ds-worklists` for tracing FIFO and LIFO removal. The new planned `ds-fifo` competency targets implementation, duplicate labels, draining and refilling. Its prerequisites are `ds-worklists` and `prog-iteration`. The existing formative `stacks-queues-dispatch` activity and `l-undo` assessment item remain unchanged. Confirm the specification, publication, stable ID, revision and withdrawal behavior before linking a graded exercise.

Formative evidence stays in the browser, separated by guest or account. It can be cleared or edited. Missing history carries no negative inference. Only backend-accepted coding results establish exercise credit. No new backend endpoint, publisher change, migration, judge integration or dependency change ships with this work.

## Verification

| Local check | Evidence |
| --- | --- |
| Node | 105 passing tests on the exact base. 116 passing on the candidate. Includes invalid graphs, self references, cycles, duplicate IDs, missing references, deep chains, wide fan-out, lifecycle, mapping, legacy progress and revision changes. |
| Chromium 156 | 63 journeys passed. 13 regression, eight design system, five discovery, eight workspace, six lessons, seven release, four laboratory, seven activities and five curriculum checks. All 15 lessons and both assessments exercised with synthetic data. |
| Curriculum | All 270 production skill paths returned the expected heading and diagram. All 10 path selections and eight project selections rendered. Browser tests cover keyboard and touch, graph and text navigation, filters, empty states, paging, reduced motion, existing evidence and absence of curriculum writes. |
| Accessibility | 68 axe-core 4.14.1 scans passed under the selected WCAG A and AA tags. 20 release, 16 lab, 16 activity and 16 curriculum scans. Eight new views also checked at 320, 390, 768, 1024 and 1440 CSS pixels with default and doubled text, in both light and dark system preferences. The design suite covers explicit theme changes. |
| Toolchain | Lint found zero issues in 121 TypeScript files. TypeScript passed. A transient concurrent typecheck read generated files while a mock server restarted. It passed on rerun and in isolated production builds. |
| Production | Build, unavailable upstream handling, mock isolation and served sanitizer checks passed. Artifact inspection covered 357 production files including 39 deployment traces. The planned FIFO marker was absent from static JavaScript. |
| Release boundary | The exact local commit was packaged and its archive checksum verified. Loopback checks passed on direct API, Next.js and local HTTPS ingress, including client certificate denial, guest-only reads, identity isolation, the denial matrix, packaged guest lesson and editor, logs and served DOMPurify. Monaco assets matched the base byte for byte. Peak sampled aggregate service RSS was 322.4 MiB. This is a local observation only. No Azure, firewall or systemd enforcement was evaluated. |

**Findings from verification.** A domain grid overflowed with enlarged text in the first run. The corrected grid lets columns shrink and links wrap. One route limitation remains. An unknown competency renders the unavailable page with robots noindex and no map or resource controls. The production server sent HTTP 200 because the shared layout streamed before the lookup. Restricting generated parameters did not change this behavior in the dynamic layout. The unused experiment was removed. Invalid explicit lesson and assessment paths still return HTTP 404. Revisit status handling before relying on HTTP status alone for indexing or monitoring.

The automated scans do not establish full accessibility conformance. Firefox and WebKit Playwright binaries were absent. There were no physical-device, screen-reader or other assistive-technology runs. No real account, execution, cloud infrastructure or production deployment was used.

## Performance

Compared the exact application parent to the packaged candidate with production Next.js on loopback. Both used the same lockfile, a deliberately unreachable API, 1440 × 900 Chromium and fresh contexts. Warmed both servers and alternated order across two blocks of eight pairs per route. Sizes are decoded bytes. These local timings include the failure UI and omit network latency experienced by real learners.

| Metric | Base | Candidate |
| --- | ---: | ---: |
| Static JS, all routes | 1,232,940 | 1,236,480 |
| Static CSS, all routes | 51,197 | 56,607 |
| Dashboard decoded JS | 506,249 | 506,384 |
| Dashboard CSS | 24,903 | 24,903 |
| Dashboard first contentful paint median | 136 ms | 138 ms |
| Dashboard load median | 175.85 ms | 186.95 ms |
| Binary search decoded JS | 531,967 | 532,217 |
| Binary search CSS | 35,271 | 35,271 |
| Binary search first contentful paint median | 164 ms | 154 ms |
| Binary search load median | 205.70 ms | 200.15 ms |
| Simulation step median | 2.75 ms | 2.80 ms |
| Prediction feedback median | 16.6 ms | 16.6 ms |

Dashboard transferred 135 extra JS bytes with the same ten scripts. Binary search transferred 250 extra bytes and one additional script, from 13 to 14. Both routes had zero median layout shift, one session read and no Monaco requests. The median within-pair load changes were +7.05 ms for the dashboard and +5.0 ms for binary search. A difference between two medians need not equal the median of paired differences.

The dashboard load change varied across blocks. Its first two paired median differences were −1.4 and +18.1 ms. After restarting both servers, another 16 dashboard pairs gave medians of 186.35 ms on the base and 178.85 ms on the candidate, with a paired median difference of −1.4 ms. Pooling all 32 dashboard pairs gave 179.8 and 181.0 ms, respectively. The initial slowdown did not reproduce consistently. No architecture changes were made for timing noise.

For the new curriculum there is no prior route to compare. After two warm-ups, 12 fresh contexts ran an available-only binary search query, opened its graph and followed the linear search link. Timings run from the Playwright click through verification of the expected visible content. The first trial encountered an ambiguous selector during streaming. The recorded series waited for the initial page to settle and targeted visible controls.

| Action | Median | Range |
| --- | ---: | ---: |
| Filter and show one result | 133.5 ms | 116.8–183.4 ms |
| Open the graph | 90.3 ms | 67.4–119.4 ms |
| Follow a neighbor | 69.0 ms | 60.5–87.5 ms |

Five direct loads per new route gave median first contentful paint and load of 160 and 194 ms for Browse, 156 and 179.5 ms for Binary search detail. Each loaded 480,673 JS bytes and 27,663 CSS bytes. This is a local baseline for future reviews.

## Review images

Captured from the isolated Chromium guest fixture with synthetic data. Views are cropped to the feature under review. The report excludes logs, test inputs from private sources, storage records, credentials, learner identities and build products. All 12 PNGs were checked for duplicate content, metadata, visible text and OCR matches. The only alerts were misread filter controls and the word “session” in the terminal project description.

| View | What to check |
| --- | --- |
| [Curriculum overview](screenshots/01-overview.png) | Available material and domain counts |
| [Data structures](screenshots/02-domain.png) | Domain context and module navigation |
| [Algorithms module](screenshots/03-module.png) | Four published skills and prerequisite summaries |
| [Binary search detail](screenshots/04-detail.png) | Objective, application, misconception and resources |
| [Relationship map](screenshots/05-graph.png) | Required, recommended, related and extension labels |
| [Planned FIFO implementation](screenshots/06-planned.png) | Separate application objective and links to preparation |
| [FIFO search](screenshots/07-search.png) | One available result and one planned result |
| [Beginner path](screenshots/08-path.png) | Core and optional steps, with lesson links |
| [Project brief](screenshots/09-project.png) | Milestones, deliverables and acceptance criteria |
| [Mobile module navigation](screenshots/10-mobile-navigation.png) | Filters and module selection in dark mode |
| [Mobile connections](screenshots/11-mobile-map.png) | Text labels and stacked navigation |
| [Available filter](screenshots/12-available.png) | Published content and bounded paging |

## Next decisions

1. Review the 31-file candidate independently before allowing any application push. Repeat verification against the latest integration base. No Batch 9 CI has run.
2. For Batch 10, prioritize programming fluency, tests for empty and duplicate input, FIFO implementation, hash tables and tree traversal. Use a trace, a prediction, a construction task and a transfer example before adding new graded links. Confirm the backend contract first. Leave comprehensive personalization for Batch 11.
3. D2 stays paused at joint confirmation of the exact Azure SKU, region, disk, private reviewer connectivity, networking charges, student benefits and ₹0 out-of-pocket coverage. D3–D6 remain pending. Real learner authentication and execution remain unauthorized.

## Changed-file inventory

The app diff contains 31 entries. A indicates an added file and M indicates a modification. The review images and report live only on the documentation branch.

```text
M	docs/PROJECT_PROGRESS.md
A	web/COMPETENCIES.md
M	web/CURRICULUM.md
M	web/DEVELOPMENT.md
A	web/EXERCISE_MAPPING.md
M	web/LEARNING.md
M	web/app/dashboard/page.tsx
A	web/app/explore/curriculum/browse/page.tsx
A	web/app/explore/curriculum/curriculum.css
A	web/app/explore/curriculum/layout.tsx
A	web/app/explore/curriculum/page.tsx
A	web/app/explore/curriculum/paths/page.tsx
A	web/app/explore/curriculum/projects/page.tsx
A	web/app/explore/curriculum/shared.tsx
A	web/app/explore/curriculum/skill/[id]/page.tsx
M	web/app/explore/page.tsx
M	web/components/session.tsx
M	web/components/shell.tsx
A	web/lib/learn/curriculum/applied.ts
A	web/lib/learn/curriculum/core.ts
A	web/lib/learn/curriculum/exercises.ts
A	web/lib/learn/curriculum/graph.ts
A	web/lib/learn/curriculum/index.ts
A	web/lib/learn/curriculum/infrastructure.ts
A	web/lib/learn/curriculum/scale.ts
A	web/lib/learn/curriculum/schema.ts
A	web/lib/learn/curriculum/software.ts
A	web/lib/learn/curriculum/templates.ts
A	web/tests/browser/competencies.py
M	web/tests/browser/production.py
A	web/tests/competencies.test.mjs
```
