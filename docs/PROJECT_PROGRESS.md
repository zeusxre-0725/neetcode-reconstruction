# Fieldwork project progress

Checkpoint on 17 December 2026. Main at `5cc7f1481df26af8df1b76da465f6d21e4605164`. A merged change is in source control. Local verification, operator acceptance and deployment are separate milestones.

| Work | Status and evidence |
| --- | --- |
| Frontend 1–6 | Merged through PR #11. Development fixtures, design system, discovery, coding workspace, foundational lessons and release hardening. |
| D1 guest foundation | Merged in PR #12. [Local packaging and acceptance checks](../deploy/guest/README.md) exist. No new Azure resources provisioned for this stage. |
| Protocol 2 | Backend developer reports verified acceptance. Integration was reported in progress. Main at this checkpoint still requires protocol 1 in `migrations/004_execution.sql`. No Protocol 2 integration verified on main. |
| Batch 7 | Seven [concept labs](../web/CURRICULUM.md) implemented on `frontend/batch-7-advanced-visualization`. Local checks passed with 81 Node tests, 51 Chromium journeys, lint, type checking, production build and artifact scan. Awaiting application review, unmerged and undeployed. |
| D2 | Paused by the product owner at resource selection and cost verification. Proposal unapproved. |
| D3–D6 | Pending. |

## Resume deployment here

Resume at D2 with both owners. Verify the exact eligible Azure SKU, region, disk, private connectivity and all associated charges against the **₹0 out-of-pocket** limit. Obtain approval before provisioning. Follow the [D2 checklist](../deploy/guest/README.md) and [staging gates](../web/STAGING.md). Keep private HTTPS, reviewer certificates, disposable catalog data and denial of real authentication and execution, including direct API requests. Leave the dedicated judge untouched. [Beta acceptance](../web/BETA.md) still requires release-specific evidence and separate two-account verification.

## Proposed education roadmap

| Batch | Planned work |
| --- | --- |
| 8 | Learning activities, quizzes and assessment engine |
| 9 | Complete CS curriculum architecture and competency graph |
| 10 | Programming and data structures and algorithms expansion |
| 11 | Personalized learning paths |
| 12 | Computer systems |
| 13 | Databases and computer networks |
| 14 | Software engineering and guided projects |
| 15+ | Advanced CS domains |
