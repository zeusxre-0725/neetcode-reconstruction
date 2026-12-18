# Fieldwork project progress

Checkpoint on 18 December 2026. Batch 8 base on main at `079c0881e9dff24a1cd798045c33c323a1c4513b`. A merged change is in source control. Local verification, operator acceptance and deployment are separate milestones.

| Work | Status and evidence |
| --- | --- |
| Frontend 1–6 | Merged through PR #11. Development fixtures, design system, discovery, coding workspace, foundational lessons and release hardening. |
| D1 guest foundation | Merged in PR #12. [Local packaging and acceptance checks](../deploy/guest/README.md) exist. No new Azure resources provisioned for this stage. |
| Protocol 2 | Backend acceptance was reported separately. Main at this checkpoint still requires protocol 1 in `migrations/004_execution.sql`. No Protocol 2 integration verified on main. |
| Batch 7 | Merged through PR #13 at `079c0881e9dff24a1cd798045c33c323a1c4513b`. Eight Foundations lessons and seven [concept labs](../web/CURRICULUM.md) make 15 published interactive lesson routes. |
| Batch 8 | Implemented locally on `frontend/batch-8-learning-assessments`. The 15 lessons contain 46 checked activities, including 21 new tasks. Two separate practice assessments have eight original tasks each, for 62 checks overall. Local practice evidence and review are independent of lesson completion and exercise credit. Local verification passed 105 Node tests, 58 Chromium journeys, 52 automated accessibility scans, lint, type checking and production isolation. Awaiting owner review. Unmerged, undeployed and without release acceptance. |
| D2 | Paused by the product owner at resource selection and cost verification. Proposal unapproved. |
| D3–D6 | Pending. |

## Resume deployment here

Resume at D2 with both owners. Verify the exact eligible Azure SKU, region, disk, private reviewer connectivity, networking charges, student benefits and all other costs against the **₹0 out-of-pocket** limit. Obtain joint approval before provisioning. Real authentication and learner execution remain unauthorized for deployment. Follow the [D2 checklist](../deploy/guest/README.md) and [staging gates](../web/STAGING.md). Keep private HTTPS, reviewer certificates, disposable catalog data and denial of real authentication and execution, including direct API requests. Leave the dedicated judge untouched. [Beta acceptance](../web/BETA.md) still requires release-specific evidence and separate two-account verification.

## Proposed education roadmap

| Batch | Planned work |
| --- | --- |
| 9 | Complete CS curriculum architecture and competency graph |
| 10 | Programming and data structures and algorithms expansion |
| 11 | Personalized learning paths |
| 12 | Computer systems |
| 13 | Databases and computer networks |
| 14 | Software engineering and guided projects |
| 15+ | Advanced CS domains |
