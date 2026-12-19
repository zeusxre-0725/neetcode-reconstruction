# Dedicated Python judge

The API admits a sample or submission when a trusted controller has reported readiness within 20 seconds. It pins the Python image digest and selected execution protocol in the queued row. With an empty worker pool, a new run receives HTTP 503 and creates no execution. Existing attempts remain accessible. Sample results contain selected public case feedback. Submissions run the published examples and all private cases for the pinned revision, and expose one verdict.

## Queue compatibility and rollout

The independent Protocol 2 acceptance covered one disposable split-machine setup with synthetic Quiet Spell accounts and fixtures. The host suite passed 15 checks and eight grading jobs returned their expected verdicts. Cleanup accounted for all 28 case containers. This evidence applies to that source and runtime configuration. Deployment and production admission require separate review.

Before upgrading an existing database at 004, record the current worker profiles, queue counts and a recovery point. Apply [005](../migrations/005_execution_protocol.sql) as the schema owner during a window that allows for table locks and constraint validation. Check that the migration committed before starting a Protocol 2 worker.

Migration 005 preserves existing execution rows, payloads, lease tokens and history. Pre-upgrade heartbeats and the original claim signature remain Protocol 1. The corrected worker always advertises and claims Protocol 2, after its startup probe. Both protocols use the same grading deadline and public verdicts. Retries keep their image and protocol. An existing request key is resolved before admission selection, even while new admissions are paused.

The schema owner controls the single row in `judge.admission`. The upgrade initially admits only Protocol 1. Before switching, inventory pending work using counts only. Keep old workers on a host verified for the original 16-task host limit. On this VM that limit previously rejected startup. If there is no compatible worker, pause new admissions and preserve those jobs. Existing lease expiry, retry and terminal system_error rules still apply. Never relabel an attempt.

```sql
SELECT protocol, image, state, count(*) FROM learner.execution GROUP BY protocol, image, state;
SELECT protocol, image FROM judge.admission;
-- Pause new jobs while continuing to serve existing jobs and request-key replays.
UPDATE judge.admission SET protocol=NULL, image=NULL WHERE singleton;
```

Only after the dedicated host passes the full live suite, start the trusted Protocol 2 worker for the approved image. Use a separate worker credential available only to verified controllers. In the intended database, the owner can switch new admissions using psql with `-v ON_ERROR_STOP=1 -v verified_image=<approved-repository@sha256:digest>` and the following transaction. Expect one updated row. No fresh matching heartbeat means zero rows and no switch.

```sql
UPDATE judge.admission SET protocol=2, image=:'verified_image'
WHERE singleton AND EXISTS (SELECT FROM judge.capacity WHERE protocol=2 AND image=:'verified_image'
                            AND seen_at>clock_timestamp()-interval '20 seconds');
```

To roll back, pause admissions or switch to a verified Protocol 1 pool with `UPDATE judge.admission SET protocol=1, image=NULL WHERE singleton;`. Keep the Protocol 2 worker and schema until admitted Protocol 2 work, including retries, has drained. Historical jobs keep their identities and original limits. The production API and frontend use the existing enqueue signature throughout.

## Host preparation

Use a dedicated disposable Linux machine with cgroup v2, memory and swap limits, PID and CPU controllers, systemd, and a local Docker daemon. Install a reviewed gVisor release and register its absolute binary path under the Docker runtime name `runsc` with default arguments. Record the SHA-256 from the reviewed binary release. The worker checks that digest, resource-controller support and root ownership of the resolved executable and its parent directories. Install the controller separately from the API and its publisher. Place the Docker socket and transient systemd timer permission exclusively on the trusted controller host.

Pre-pull a reviewed Python 3 image by repository digest with `/usr/local/bin/python3`, no declared volumes, credentials or private fixtures. Supply the same digest to all active workers while draining older queued work. Each protocol fixes the guest interpreter, adapter, comparison and limits. A change to those semantics requires a new protocol version.

Follow the [database setup or upgrade instructions](../README.md#install-and-migrate). Provision a separate restricted login with membership in the `judge_worker` NOLOGIN role. Its only runtime grants are the claim, heartbeat, offline, reap, renew and finish operations in the judge schema. Configure the DSN through the service secret manager. Use encrypted database transport and restrict the dedicated host's network access to the required database and administrative services.

Set these variables in the service environment.

| Variable | Value |
| --- | --- |
| `JUDGE_DATABASE_URL` | Private database connection for the worker login |
| `JUDGE_PYTHON_IMAGE` | Pre-pulled image in `repository@sha256:<64 hex characters>` form |
| `JUDGE_RUNSC_SHA256` | SHA-256 of the reviewed gVisor executable |
| `JUDGE_DEDICATED_HOST` | `1` after the operator verifies dedicated host placement |

Run the [complete host verification](#reproduce-and-record-dedicated-host-verification) before starting a controller. The host checks require the three host variables and synthetic fixtures. Supply the database connection only to the worker service.

The startup probe runs a fixed program through the same container entry point as a submission. It checks an unprivileged UID, read-only root, isolated network interfaces and absence of the daemon socket. Each case uses a fresh runsc container, disabled networking, dropped capabilities, a read-only image and bounded tmpfs, memory, CPU and processes. A transient systemd timer forcibly removes the guest if its controller dies. The controller counts stdout and stderr together, stops at 8 KiB, and times learner code after the trusted interpreter starts. Guest stdout, stderr, source and private case values stay out of worker logs.

The tests cover correct and incorrect programs, excessive output, wall timeout, fresh temporary storage, host cgroup settings, guest process limits and watchdog cleanup. Measure cold starts and behavior under concurrent load separately before opening pilot admissions.

## Queue recovery

Deploy the service under a supervisor with bounded restart backoff. A runtime/probe failure closes the worker, removes its readiness record when the database is reachable and requeues an owned attempt until its third claim. A lost peer's readiness expires automatically. Controllers reap expired leases and discard stale completions. Owner polling, history and admission also close pending attempts older than five minutes if there is no live lease. Source can be expired by the database operator by deleting payload rows for terminal jobs after the agreed retention interval. Clearing their sample feedback preserves the verdict, history and progress.

The offline suite tests the trusted comparator and uses controlled verdicts for PostgreSQL queue transitions. Synthetic heartbeats belong only in disposable test databases. Keep `JUDGE_TEST_LIVE` unset for offline tests.

## Reproduce and record dedicated-host verification

Use an idle disposable host with systemd as PID 1 and a unified cgroup v2 hierarchy mounted at `/sys/fs/cgroup`. Run the verifier on the host in the host PID and cgroup namespaces. Stop the controller service and use a database with synthetic exercises for the subsequent learner walkthrough. The runtime-only checks need no database. Keep the API, OIDC credentials, publisher, source checkout with private content, and learner traffic off this machine. The checkout for verification can use the synthetic repository fixtures.

1. Record the OS image, architecture, kernel, Docker Engine and systemd package versions, reviewed runsc release and binary checksum, Python image repository digest, and Git commit. Reuse these inputs to repeat a run. Provide a host account authorized to use the local Docker socket and create transient system timer units. Docker access is host-administrator-equivalent.
2. Install the approved Docker Engine and systemd packages. Install the approved architecture-specific runsc executable at `/usr/local/sbin/runsc` with owner root and mode 0755. Verify its independently approved SHA-256. Merge the following entry into the Docker daemon configuration and restart Docker on this disposable host.

   ```json
   {"runtimes":{"runsc":{"path":"/usr/local/sbin/runsc"}}}
   ```

3. Set `JUDGE_PYTHON_IMAGE` and `JUDGE_RUNSC_SHA256` from the review record. Inspect the image build and environment for credentials. Pre-pull the exact digest with `/usr/bin/docker --host unix:///var/run/docker.sock pull "$JUDGE_PYTHON_IMAGE"`. Confirm dedicated placement before exporting `JUDGE_DEDICATED_HOST=1`.
4. In the repository root, install the controller and test dependencies and run the verification script. Its exit status covers preflight, the opt-in tests and the final container count. Keep the log with the pinned host inventory. A failed or skipped live check leaves the host unverified.

   ```sh
   python3 -m venv .venv
   . .venv/bin/activate
   python -m pip install -r requirements-test.txt
   umask 077
   log=$(mktemp "$HOME/judge-verification.XXXXXXXX")
   sh judge/verify-host.sh > "$log" 2>&1
   ```

Require exit status zero, the expected commit and runtime pins, all four live tests marked passed, zero skips and an empty final container inventory. Pytest can return success when checks are skipped. The four live tests cover the basic sandbox, host limits and guest boundary, guest process exhaustion, and controller death. Keep the log private.

The suite checks effective memory, swap, PID and CPU settings through the active container process's **host cgroup**. It checks file descriptor and core limits, the absence of a known host file and credential variables, missing external routes, fresh scratch space, time and output limits, and cleanup after a disposable controller exits. Cgroup readback demonstrates configured kernel limits. OOM verdict attribution, CPU throttling and host PID cgroup exhaustion under load still require validation on the chosen host. Credential canaries cover specific paths and names. Image provenance, daemon configuration, host patch level and the controller's database credentials remain part of the trusted boundary.

Ordinary cases and the readiness probe use a host PID cgroup limit of 64. The kernel counts host tasks, including runtime threads charged to the case cgroup. On the verification VM a restricted sandbox failed to start at 16 and used 26 host tasks while idle at 64. Inside the guest, the interpreter runs as `65534:65534` with soft and hard `RLIMIT_NPROC` of 64 for that user. Host task counts do not translate directly into guest process counts.

The ordinary live test reads `pids.max` from the host cgroup and both nproc values from the guest, then requires the case to finish successfully. A separate synthetic test gives only its own container a host PID limit of 512 and a 512 MiB memory limit with zero additional swap. At 256 MiB, the kernel killed the gVisor sentry while the synthetic workload was holding forked children. The extra memory isolates the guest process-limit check; ordinary cases and readiness still use 256 MiB. It requires 63 successful children, `EAGAIN` on the next fork, and cleanup of the children. Demonstrating exhaustion of the ordinary host limit requires separate evidence from the host PID controller.

## Browser-to-judge acceptance run

1. Start the database, publisher, API and HTTPS frontend using the repository README. Start with a fresh learner and an empty worker pool. Open Sensor Basics in Practice, select Quiet Spell, sign in and save a draft. Try both Run sample and Submit. After any previous heartbeat expires, both actions must return 503 and history must stay empty.
2. After the host gate passes, provision a separate login in the database with `CREATE ROLE judge_service LOGIN IN ROLE judge_worker;` and set its password interactively with `\password judge_service`. Provide the worker DSN through the service secret manager with TLS server verification. Launch `python -m judge` on the worker with all four service variables. A successful probe allows the controller to heartbeat and claim work. In the disposable acceptance database, have the schema owner select the verified Protocol 2 image using the guarded update above. Confirm exactly one row changed and verify the selected pair before submitting work.
3. Run a selected public example. The same-origin Next.js proxy forwards the authenticated POST to `/api/v1/executions` with CSRF and an idempotency key. The API atomically queues the source, revision, image and selection in PostgreSQL. The browser polls `GET /api/v1/executions/{id}`. The worker claims a lease, starts a fresh guest per case, compares output in the trusted controller, and finalizes using the lease token. A passing sample should display public feedback and zero solved.
4. Submit a correct, independently authored solution twice with distinct request keys. Each submission should show one aggregate verdict. History should show two accepted submissions, and `GET /api/v1/me/tracks/sensor-basics/progress` should contain one solved exercise UUID. Reopen both `/tracks/sensor-basics` and `/tracks/sensor-basics/map`. Both should show that exercise solved and the same count. Retrying a single request key with its original body should return the original job ID.
5. If a controller dies after admission, its heartbeat can remain fresh for up to 20 seconds. A real job can therefore exist during loss of capacity. Its lease expires, retries are fenced, and exhausted or abandoned work ends with `system_error`. History retains the actual job. An infrastructure failure must never produce an accepted verdict. Record status codes, job IDs, aggregate verdicts and counts only. Omit credentials, submitted source and case data.

## Stage 2 execution providers

The production controller selects gVisor explicitly in `serve`. Setting a Judge0 key cannot change admission, claims, or execution routing. The serving path still requires the dedicated-host confirmation and pinned image and Protocol 2 limits. The Judge0 entry point runs one fixed synthetic readiness probe independently of the queue.

| File | Responsibility |
|---|---|
| New `judge/provider.py` | Defines the provider and execution-handle protocols, bounded poll loop, execution outcomes, and infrastructure exceptions. |
| New `judge/comparison.py` | Compares completed stdout with the application's expected JSON using the original comparison rules. |
| Updated `judge/sandbox.py` | Implements gVisor start and readiness. Start synchronously runs and cleans up a guest, then returns a completed handle. Existing verification callers retain their per-case helper. |
| New `judge/judge0.py` | Implements the standalone RapidAPI CE adapter, in-memory polling handle, and synthetic CLI probe. |
| Updated `judge/__main__.py` | Selects gVisor for production and grades normalized execution results. |
| Updated `tests/test_execution_worker.py`, new `tests/test_providers.py` | Exercise the grader, isolation arguments, provider contract, synthetic HTTP responses, output validation, deadlines, retries and lease loss. |
| Updated `judge/README.md` | Documents selection, independent runs, verification and release limits. |

A provider exposes `probe()` and `start(source, case_input, deadline)`. Start returns an execution handle. Its `poll(deadline)` yields a pending delay or a terminal result. The only success outcome is program completion with stdout. The grader selects a learner verdict using its local expected answer. Infrastructure failures interrupt grading and enter the existing fenced error path. The handle has no database or renewal callback. The application owns renewal between polls and PostgreSQL checks the lease again on finalization. The controller checks the returned boolean and logs a fixed warning if PostgreSQL rejects the write. A database error is logged as unconfirmed. Neither path retries an unfenced write or logs job data or the lease token.

The cloud adapter fixes the HTTPS host to `judge0-ce.p.rapidapi.com` and Python language ID to 92. It requests separate base64 streams, exit code and status. The probe also checks the executing Python version. Creation is attempted once. Retriable GET failures use the same token, honoring numeric or HTTP-date Retry-After within the deadline. Polling stops at 20 attempts or the job deadline, with per-I/O timeouts of at most four seconds. The shared loop checks its monotonic deadline before dispatch and polling, on return from start and poll, and after sleep and renewal before polling again. A synchronous operation may return late, but its late success is discarded. The twentieth pending response ends polling immediately. The gVisor controller treats an exhausted grading budget as a time limit. The standalone adapter treats a provider deadline as an infrastructure failure. Authentication and configuration failures, rate limiting, unavailability, invalid responses and exhausted deadlines have distinct exception types. Keep transport wire tracing and body capture disabled on any host handling submission traffic.

### Independent verification

For offline provider regression, install `requirements-test.txt` and use the synthetic HTTP mocks.

```sh
python -m pytest -q tests/test_providers.py
```

The separate `python -m judge.judge0` probe makes an external request and may consume billable quota. It requires separate authorization, an active subscription and a service credential. It runs independently of worker readiness and grading.

### Verification and release limits

The offline suite covers lease fencing, protocol compatibility, retries, comparison, output bounds, failure handling and learner credit. The four dedicated-host checks skip in ordinary CI. Use the host procedure above to collect separate runtime evidence.

Judge0 returns stdout and stderr after execution. For recognized program outcomes, the adapter decodes both streams and reports output_limit when their observed sum exceeds 8,192 bytes, including after a Python exception or timeout. Missing or malformed stream fields and ambiguous file-size signals without observed overflow produce infrastructure failures. A short response cannot establish whether upstream output was truncated. The requested 32 KB file limit applies to files created or modified by the program. The published API provides no guarantee of an execution-time combined-stream cutoff for the subscribed endpoint. Production grading continues to use gVisor. [Judge0 submission attributes](https://ce.judge0.com/docs)

A crash after the remote service accepts a create can lose either the response or its in-memory token. A replacement worker could then submit the same case again while the first execution runs or incurs charges. Lease fencing protects local verdicts and progress, but cannot undo a remote create. Cloud production use requires durable dispatch intent, token persistence and resume-by-token, plus an explicit recovery policy for an accepted create whose token was never recorded. Commercial runtime, reliability, pricing, memory attribution and retention also remain unverified.

A future rollout needs separate approval. First verify the commercial profile and terms using synthetic data. Then version and persist the provider/profile and grading budget on each job, add lease-fenced per-case dispatch recovery, and make admission select a healthy matching profile. Canary new work only. Drain existing jobs on their original gVisor profile. Roll back by routing new admissions to a verified gVisor pool while draining jobs under their original profile. The current schema and worker support production gVisor only.
