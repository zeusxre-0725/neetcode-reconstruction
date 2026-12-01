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
