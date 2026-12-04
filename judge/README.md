# Dedicated Python judge

The API admits a sample or submission when a trusted controller has reported readiness within 20 seconds. It pins the Python image digest and version 1 execution protocol in the queued row. With an empty worker pool, a new run receives HTTP 503 and creates no execution. Existing attempts remain accessible. Sample results contain selected public case feedback. Submissions run the published examples and all private cases for the pinned revision, and expose one verdict.

## Host preparation

Use a dedicated disposable Linux machine with cgroup v2, memory and swap limits, PID and CPU controllers, systemd, and a local Docker daemon. Install a reviewed gVisor release and register its absolute binary path under the Docker runtime name `runsc` with default arguments. Record the SHA-256 from the reviewed binary release. The worker checks that digest, resource-controller support and root ownership of the resolved executable and its parent directories. Install the controller separately from the API and its publisher. Place the Docker socket and transient systemd timer permission exclusively on the trusted controller host.

Pre-pull a reviewed Python 3 image by repository digest with `/usr/local/bin/python3`, no declared volumes, credentials or private fixtures. Supply the same digest to all active workers while draining older queued work. The version 1 protocol fixes the guest interpreter, adapter, comparison and limits. A change to those semantics requires a new protocol version.

Apply the numbered migrations with the database schema owner. Provision a separate restricted login with membership in the `judge_worker` NOLOGIN role. Its only runtime grants are the claim, heartbeat, reap, renew and finish operations in the judge schema. Configure the DSN through the service secret manager. Use encrypted database transport and restrict the dedicated host's network access to the required database and administrative services.

Set these variables in the service environment.

| Variable | Value |
| --- | --- |
| `JUDGE_DATABASE_URL` | Private database connection for the worker login |
| `JUDGE_PYTHON_IMAGE` | Pre-pulled image in `repository@sha256:<64 hex characters>` form |
| `JUDGE_RUNSC_SHA256` | SHA-256 of the reviewed gVisor executable |
| `JUDGE_DEDICATED_HOST` | `1` after the operator verifies dedicated host placement |

From the repository root with its Python requirements installed, verify the host and exercise the live fixtures before starting the controller.

```sh
python -m judge --verify
JUDGE_TEST_LIVE=1 python -m pytest -q tests/test_execution_worker.py
python -m judge
```

The startup probe runs a fixed program through the same container entry point as a submission. It checks an unprivileged UID, read-only root, isolated network interfaces and absence of the daemon socket. Each case uses a fresh runsc container, disabled networking, dropped capabilities, a read-only image and bounded tmpfs, memory, CPU and processes. A transient systemd timer forcibly removes the guest if its controller dies. The controller counts stdout and stderr together, stops at 8 KiB, and times learner code after the trusted interpreter starts. Guest stdout, stderr, source and private case values stay out of worker logs.

The live test covers good and bad solutions, excessive output, wall timeout and fresh temporary storage. Validate host-enforced memory, PID and CPU accounting on the chosen release, review daemon/runtime configuration, exercise worker death and recovery and measure cold starts before opening pilot admissions. The development workspace lacks access to the Docker daemon and a configured gVisor runtime. Live containment and performance therefore require the dedicated host.

## Queue recovery

Deploy the service under a supervisor with bounded restart backoff. A runtime/probe failure closes the worker, removes its readiness record when the database is reachable and requeues an owned attempt until its third claim. A lost peer's readiness expires automatically. Controllers reap expired leases and discard stale completions. Owner polling, history and admission also close pending attempts older than five minutes if there is no live lease. Source can be expired by the database operator by deleting payload rows for terminal jobs after the agreed retention interval. Clearing their sample feedback preserves the verdict, history and progress.

The normal test suite uses a test-only deterministic comparator and real PostgreSQL queue transitions. Its synthetic verdicts never advertise worker readiness in a running application.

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
   sh judge/verify-host.sh > "$HOME/judge-verification.log" 2>&1
   ```

The suite checks effective memory, swap, PID and CPU settings through the active container process's **host cgroup**. It checks file descriptor and core limits, the absence of a known host file and credential variables, missing external routes, fresh scratch space, time and output limits, and cleanup after a disposable controller exits. Cgroup readback demonstrates configured kernel limits. OOM verdict attribution, CPU throttling and PID exhaustion under load still require validation on the chosen host. Credential canaries cover specific paths and names. Image provenance, daemon configuration, host patch level and the controller's database credentials remain part of the trusted boundary.

## Browser-to-judge acceptance run

1. Start the database, publisher, API and HTTPS frontend using the repository README. Start with a fresh learner and an empty worker pool. Open Sensor Basics in Practice, select Quiet Spell, sign in and save a draft. Try both Run sample and Submit. After any previous heartbeat expires, both actions must return 503 and history must stay empty.
2. After the host gate passes, provision a separate login in the database with `CREATE ROLE judge_service LOGIN IN ROLE judge_worker;` and set its password interactively with `\password judge_service`. Provide the worker DSN through the service secret manager with TLS server verification. Launch `python -m judge` on the worker with all four service variables. A successful probe allows the controller to heartbeat and claim work.
3. Run a selected public example. The same-origin Next.js proxy forwards the authenticated POST to `/api/v1/executions` with CSRF and an idempotency key. The API atomically queues the source, revision, image and selection in PostgreSQL. The browser polls `GET /api/v1/executions/{id}`. The worker claims a lease, starts a fresh guest per case, compares output in the trusted controller, and finalizes using the lease token. A passing sample should display public feedback and zero solved.
4. Submit a correct, independently authored solution twice with distinct request keys. Each submission should show one aggregate verdict. History should show two accepted submissions, and `GET /api/v1/me/tracks/sensor-basics/progress` should contain one solved exercise UUID. Reopen both `/tracks/sensor-basics` and `/tracks/sensor-basics/map`. Both should show that exercise solved and the same count. Retrying a single request key with its original body should return the original job ID.
5. If a controller dies after admission, its heartbeat can remain fresh for up to 20 seconds. A real job can therefore exist during loss of capacity. Its lease expires, retries are fenced, and exhausted or abandoned work ends with `system_error`. History retains the actual job. An infrastructure failure must never produce an accepted verdict. Record status codes, job IDs, aggregate verdicts and counts only. Omit credentials, submitted source and case data.
