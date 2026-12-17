# Private beta acceptance

Keep invitations closed until the release owner records an owner, date, revision and evidence for each gate. Use [restricted staging](STAGING.md) and the [D2 gates](../deploy/guest/README.md) first.

## Before restricted staging

- [ ] Approve the candidate, review CI and production isolation results, prepare the previous release and name an incident contact.
- [ ] Demonstrate HTTPS and restricted access at the actual origin. Keep real identity and learner execution disabled. Verify that unauthorized direct API requests cannot bypass the restriction.
- [ ] Run the staging smoke checks. Confirm the eight foundation lessons, seven concept labs, planned domains, current Python practice and manual browser-local reading marks are presented accurately.

## Before inviting authenticated learners

- [ ] Backend reports 15/15 canonical gVisor checks passed, including all four mandatory live tests. Independently validate the evidence against the exact release source, runtime and image. Confirm admission and emergency shutdown policy. Worker-backed two-account end-to-end verification remains pending. Guest staging never connects to this worker.
- [ ] Demonstrate database restore, reconciled pending jobs, invalidated restored sessions, monitoring, cost controls and rollback before retaining learner data.
- [ ] Verify callback routing and log redaction with synthetic identity data. Test sign-in, logout, expiry, CSRF and isolation across two accounts on the deployed origin.
- [ ] Demonstrate save, reload in another session, conflicting saves, failed saves and guest handoff with disposable drafts. Confirm recovery advice when storage is blocked.
- [ ] With separate authorization, verify unavailable capacity, queuing, retries, public samples, submissions, verdicts, attempt history and server-authoritative credit. Confirm no private tests reach the browser.
- [ ] Manually check focus order and announcements with NVDA or VoiceOver, zoom, reduced motion, touch editing and real device Safari. Retest Firefox and WebKit. Resolve barriers or record an approved workaround before inviting affected learners.
- [ ] Publish an approved privacy notice covering identity, code and submission retention, device storage, deletion and support. Tell guests who share a browser how to reset marks and close draft tabs.
- [ ] Provide a monitored private feedback channel and escalation owner. Ask for steps, browser, time and a sanitized screenshot. Exclude source, account details, callback URLs, credentials and raw logs. No analytics integration is required.
- [ ] Send a short orientation explaining the available curriculum, practice language, manual completion, limits of draft recovery and execution availability. Start with a small invited group and pause enrollment for a security incident or reproducible data loss.
