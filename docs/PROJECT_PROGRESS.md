# Fieldwork project progress

Checkpoint on 19 December 2026. Batch 9 started from verified main at `7ecdb6b36d2f1580434c4da54c890f71149b7c1c`. Main advanced to `8a9b5b42ac4c119f7af43c976316e555596ee2ba` during implementation. Batch 9 keeps its original base for review. Source integration, local verification, operator acceptance and deployment are separate milestones.

| Work | Status and evidence |
| --- | --- |
| Frontend 1–6 | Merged through PR #11. Development fixtures, design system, discovery, coding workspace, foundational lessons and release hardening. |
| D1 guest foundation | Merged in PR #12. [Local packaging and acceptance checks](../deploy/guest/README.md) exist. No new Azure resources provisioned for this stage. |
| Protocol 2 | Merged through [PR #15](https://github.com/zeusxre-0725/neetcode-reconstruction/pull/15) at `8a9b5b42ac4c119f7af43c976316e555596ee2ba` on 19 December. [Main CI passed](https://github.com/zeusxre-0725/neetcode-reconstruction/actions/runs/50463686317). Migration 005 supports both protocols and selects Protocol 1 initially. The new worker claims Protocol 2. The [documented acceptance](https://github.com/zeusxre-0725/neetcode-reconstruction/blob/8a9b5b42ac4c119f7af43c976316e555596ee2ba/judge/README.md) covers a specific disposable setup. No production admission or deployment verified or authorized. |
| Batch 7 | Merged through PR #13 at `079c0881e9dff24a1cd798045c33c323a1c4513b`. Eight Foundations lessons and seven [concept labs](../web/CURRICULUM.md) make 15 published interactive lesson routes. |
| Batch 8 | Merged through [PR #14](https://github.com/zeusxre-0725/neetcode-reconstruction/pull/14) at `7ecdb6b36d2f1580434c4da54c890f71149b7c1c` on 18 December. [Main CI passed](https://github.com/zeusxre-0725/neetcode-reconstruction/actions/runs/50294858240). The 15 lessons contain 46 checks. Two practice assessments have eight distinct checks each, for 62 activities across eight interaction types. Local evidence is independent of lesson completion and coding credit. |
| Batch 9 | Implemented locally on `frontend/batch-9-curriculum-architecture`. The [preliminary map](../web/COMPETENCIES.md) covers 22 domains, 44 subdomains, 66 modules and 270 competencies. 15 have published material and 255 are planned. The graph has 301 required and 245 recommended links, 10 curated paths and eight planned projects. Published lesson and activity counts are unchanged. Local verification covered 116 Node tests, lint, TypeScript, production build and isolation, 270 skill pages, all templates, 63 Chromium journeys and 68 automated accessibility scans. Pending independent review, CI and merge. Undeployed. |
| Backend Milestone 2A | Developer-reported plan for multi-exercise publishing and curriculum integration. [Proposed contract](../web/EXERCISE_MAPPING.md) preserves Quiet Spell. Dispatch Order is tentative and unpublished. The existing queue lab maps to `ds-worklists`. FIFO implementation maps to planned `ds-fifo`. No new API or exercise shipped here. |
| D2 | Paused by the product owner at resource selection and cost verification. Proposal unapproved. |
| D3–D6 | Pending. |

## Resume deployment here

Resume at D2 with both owners. Verify the exact eligible Azure SKU, region, disk, private reviewer connectivity, networking charges, student benefits and all other costs against the **₹0 out-of-pocket** limit. Obtain joint approval before provisioning. Real authentication and learner execution remain unauthorized for deployment. Follow the [D2 checklist](../deploy/guest/README.md) and [staging gates](../web/STAGING.md). Keep private HTTPS, reviewer certificates, disposable catalog data and denial of real authentication and execution, including direct API requests. Leave the dedicated judge untouched. [Beta acceptance](../web/BETA.md) still requires release-specific evidence and separate two-account verification.

## Proposed education roadmap

| Batch | Planned work |
| --- | --- |
| 10 | Programming and data structures and algorithms expansion |
| 11 | Personalized learning paths |
| 12 | Computer systems |
| 13 | Databases and computer networks |
| 14 | Software engineering and guided projects |
| 15+ | Advanced CS domains |
