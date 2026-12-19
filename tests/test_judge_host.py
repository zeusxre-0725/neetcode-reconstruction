"""Operator-only tests for an idle, disposable, systemd-based Docker host."""
import errno
import multiprocessing
import os
from pathlib import Path
import tempfile
import time

import pytest

from judge import sandbox

pytestmark = pytest.mark.skipif(os.getenv("JUDGE_TEST_LIVE") != "1",
                                reason="requires a dedicated disposable gVisor test worker")


@pytest.fixture
def image():
    assert os.environ.get("JUDGE_DEDICATED_HOST") == "1"
    pinned = os.environ["JUDGE_PYTHON_IMAGE"]
    sandbox.verify(pinned)
    return pinned


def matching_containers(name):
    return sandbox.command(sandbox.DOCKER + ["ps", "-aq", "--filter", "name=^/" + name + "$"])


def test_host_limits_and_guest_boundary(image, monkeypatch):
    exchange = sandbox.exchange
    names = []

    def check_cgroup(proc, source, data, deadline):
        name = proc.args[-1]
        names.append(name)
        # The adapter waits for stdin, so the controller can inspect the active guest.
        for _ in range(40):
            pid = int(sandbox.command(sandbox.DOCKER + ["inspect", "-f", "{{.State.Pid}}", name]))
            if pid:
                break
            time.sleep(0.05)
        assert pid
        membership = Path(f"/proc/{pid}/cgroup").read_text().splitlines()
        relative = next(line[3:] for line in membership if line.startswith("0::"))
        group = Path("/sys/fs/cgroup") / relative.lstrip("/")
        assert (group / "memory.max").read_text().strip() == str(256 * 1024**2)
        assert (group / "memory.swap.max").read_text().strip() == "0"
        assert (group / "pids.max").read_text().strip() == "64"
        quota, period = map(int, (group / "cpu.max").read_text().split())
        assert quota == period and quota > 0
        return exchange(proc, source, data, deadline)

    monkeypatch.setattr(sandbox, "exchange", check_cgroup)
    monkeypatch.setenv("JUDGE_VERIFY_CANARY", "synthetic")
    with tempfile.NamedTemporaryFile(dir="/tmp") as marker:
        source = """import json, os, resource, socket, sys
path = json.load(sys.stdin)
assert not os.path.exists(path)
assert not any(k in os.environ for k in (
    'JUDGE_VERIFY_CANARY', 'JUDGE_DATABASE_URL', 'PUBLISH_DATABASE_URL',
    'LEARNER_DATABASE_URL', 'CATALOG_DATABASE_URL', 'AUTH_SECRET', 'OIDC_CLIENT_SECRET'))
assert resource.getrlimit(resource.RLIMIT_NOFILE) == (64, 64)
assert resource.getrlimit(resource.RLIMIT_CORE) == (0, 0)
assert resource.getrlimit(resource.RLIMIT_NPROC) == (64, 64)
assert {n for _, n in socket.if_nameindex()} <= {'lo'}
with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
    try:
        s.connect(('192.0.2.1', 9))
    except OSError as e:
        import errno
        assert e.errno in (errno.ENETUNREACH, errno.EHOSTUNREACH)
    else:
        raise AssertionError('unexpected external route')
print(1)"""
        result = sandbox.run_case(image, source, marker.name, 1, time.monotonic() + 15)
    assert result == ("passed", 1)
    assert len(names) == 1 and not matching_containers(names[0])


def test_guest_nproc_rejects_65th_process(image, monkeypatch):
    command = sandbox.command

    def give_test_cgroup_headroom(args):
        if args[:len(sandbox.DOCKER) + 1] == sandbox.DOCKER + ["create"]:
            # Isolate the guest limit from host task accounting and the observed
            # 256 MiB memcg OOM. Equal memory and memory-swap keep swap at zero.
            args = args.copy()
            args[args.index("--pids-limit=64")] = "--pids-limit=512"
            args[args.index("--memory=256m")] = "--memory=512m"
            args[args.index("--memory-swap=256m")] = "--memory-swap=512m"
            container_id = command(args)
            print("Synthetic nproc container:", container_id.decode("ascii").strip())
            return container_id
        return command(args)

    monkeypatch.setattr(sandbox, "command", give_test_cgroup_headroom)
    source = """import json, os, resource
assert os.getuid() == os.geteuid() == 65534 and os.getgid() == 65534
assert resource.getrlimit(resource.RLIMIT_NPROC) == (64, 64)
reader, writer = os.pipe()
children = []
blocked = None
try:
    for _ in range(64):
        try:
            pid = os.fork()
        except OSError as exc:
            blocked = exc.errno
            break
        if pid == 0:
            os.close(writer)
            os.read(reader, 1)
            os._exit(0)
        children.append(pid)
finally:
    os.close(writer)
    os.close(reader)
    for pid in children:
        os.waitpid(pid, 0)
print(json.dumps([len(children), blocked]))"""
    expected = [63, errno.EAGAIN]
    result = sandbox.run_case(image, source, {}, expected, time.monotonic() + 15)
    assert result == ("passed", expected)


def _abandon_case(image, sender):
    # Stop the disposable controller after creation and attachment, before supplying source.
    def stop(proc, *_):
        sender.send(proc.args[-1])
        sender.close()
        os._exit(23)

    sandbox.exchange = stop
    sandbox.run_case(image, "print(1)", {}, 1, time.monotonic() + 12)


def test_watchdog_removes_case_after_controller_death(image):
    context = multiprocessing.get_context("spawn")
    receiver, sender = context.Pipe(duplex=False)
    process = context.Process(target=_abandon_case, args=(image, sender))
    process.start()
    sender.close()
    try:
        assert receiver.poll(12)
        name = receiver.recv()
        process.join(3)
        assert process.exitcode == 23
        assert matching_containers(name)
        deadline = time.monotonic() + 20
        while matching_containers(name):
            assert time.monotonic() < deadline, "guest survived watchdog deadline"
            time.sleep(0.25)
    finally:
        receiver.close()
        if process.is_alive():
            process.kill()
        process.join()
