"""One fresh runsc container per case. The controller alone compares expected output."""
import hashlib
import json
import os
import re
import selectors
import stat
from pathlib import Path
import subprocess
import time
from uuid import uuid4

from .comparison import classify
from .provider import InfrastructureError, LIMIT, Result

IMAGE = re.compile(r"[a-z0-9][a-z0-9./:_-]*@sha256:[0-9a-f]{64}\Z")
DOCKER = ["/usr/bin/docker", "--host", "unix:///var/run/docker.sock"]
READY = b"adapter-ready\n"
GUEST = """import json, sys
print("adapter-ready", flush=True)
source = json.loads(sys.stdin.readline())
exec(compile(source, "solution.py", "exec"), {"__name__": "__main__"})
"""


def command(args, timeout=4):
    try:
        return subprocess.run(args, check=True, timeout=timeout, capture_output=True,
                              env={"PATH": "/usr/bin:/bin", "LANG": "C"}).stdout
    except (OSError, subprocess.SubprocessError):
        raise InfrastructureError("worker command failed") from None


def _execute(image, source, case_input, deadline):
    if not IMAGE.fullmatch(image):
        raise InfrastructureError("digest required")
    name = "learning-case-" + uuid4().hex
    options = ["create", "--name", name, "--label", "learning.judge=case", "--runtime=runsc",
               "--network=none", "--ipc=private", "--shm-size=1m", "--cgroupns=private", "--read-only",
               "--tmpfs=/tmp:rw,noexec,nosuid,nodev,size=16m", "--user=65534:65534",
               "--cap-drop=ALL", "--security-opt=no-new-privileges", "--pids-limit=64",
               "--memory=256m", "--memory-swap=256m", "--cpus=1", "--log-driver=none",
               "--ulimit=nofile=64:64", "--ulimit=core=0:0", "--ulimit=nproc=64:64", "--pull=never", "-i",
               "--entrypoint=/usr/local/bin/python3", image, "-I", "-B", "-u", "-c", GUEST]
    # Survives controller death. Arm before creating the guest, even during provisioning.
    command(["/usr/bin/systemd-run", "--quiet", "--unit=" + name, "--collect",
             "--on-active=15s", "--timer-property=AccuracySec=100ms", *DOCKER, "rm", "-f", name])
    proc = None
    try:
        command(DOCKER + options)
        proc = subprocess.Popen(DOCKER + ["start", "-ai", name], stdin=subprocess.PIPE,
                                stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                env={"PATH": "/usr/bin:/bin", "LANG": "C"})
        outcome, output = exchange(proc, source, case_input, deadline)
        if outcome:
            return Result(outcome)
        state = json.loads(command(DOCKER + ["inspect", "-f", "{{json .State}}", name]))
        if not isinstance(state, dict) or type(state.get("ExitCode")) is not int:
            raise InfrastructureError("invalid Docker exit metadata")
        if type(state.get("OOMKilled", False)) is not bool or not isinstance(state.get("Error", ""), str):
            raise InfrastructureError("invalid Docker state metadata")
        if state.get("Error") or state.get("Status") != "exited":
            raise InfrastructureError("Docker did not confirm exit")
        if state.get("OOMKilled"):
            return Result("memory_limit")
        if state["ExitCode"] != 0:
            return Result("runtime_error")
        if proc.returncode:
            raise InfrastructureError
        return Result("completed", output)
    finally:
        try:
            if proc:
                proc.kill()
                for stream in (proc.stdin, proc.stdout, proc.stderr):
                    if stream:
                        stream.close()
                proc.wait(timeout=2)
        finally:
            command(DOCKER + ["rm", "-f", name])


class GVisor:
    def __init__(self, image):
        self.image = image

    def start(self, source, case_input, deadline):
        try:
            return _execute(self.image, source, case_input, deadline)
        except (OSError, ValueError, KeyError, TypeError, subprocess.SubprocessError):
            raise InfrastructureError("local execution failed") from None

    def probe(self):
        try:
            verify(self.image)
        except (OSError, ValueError, KeyError, TypeError, subprocess.SubprocessError):
            raise InfrastructureError("local readiness check failed") from None


def run_case(image, source, case_input, expected, deadline):
    """Compatibility entry point for the protocol 1 host verification suite."""
    result = GVisor(image).start(source, case_input, deadline)
    if result.outcome == "completed":
        return classify(result.stdout, expected)
    return result.outcome, None


def exchange(proc, source, case_input, job_deadline):
    """Read bounded streams concurrently, charging wall time after the trusted handshake."""
    payload = memoryview((json.dumps(source) + "\n" + json.dumps(case_input) + "\n").encode())
    ready = False
    stdout = bytearray()
    total = 0
    deadline = min(job_deadline, time.monotonic() + 6)
    with selectors.DefaultSelector() as selector:
        for stream in (proc.stdout, proc.stderr):
            selector.register(stream, selectors.EVENT_READ)
        while selector.get_map():
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                if not ready and time.monotonic() < job_deadline:
                    raise InfrastructureError
                return "time_limit", None
            for key, _ in selector.select(remaining):
                stream = key.fileobj
                if stream is proc.stdin:
                    try:
                        n = os.write(stream.fileno(), payload[:4096])
                        payload = payload[n:]
                    except BrokenPipeError:
                        payload = b""
                    if not payload:
                        selector.unregister(stream)
                        stream.close()
                        proc.stdin = None
                    continue
                data = os.read(stream.fileno(), 4096)
                if not data:
                    selector.unregister(stream)
                    continue
                total += len(data)
                if stream is proc.stdout:
                    stdout.extend(data)
                if not ready and stdout == READY:
                    ready = True
                    stdout.clear()
                    total -= len(READY)
                    deadline = min(job_deadline, time.monotonic() + 2)
                    os.set_blocking(proc.stdin.fileno(), False)
                    selector.register(proc.stdin, selectors.EVENT_WRITE)
                if total > LIMIT:
                    if not ready:
                        raise InfrastructureError
                    return "output_limit", None
        if not ready:
            raise InfrastructureError
        try:
            proc.wait(timeout=max(0.05, deadline - time.monotonic()))
        except subprocess.TimeoutExpired:
            return "time_limit", None
        return None, bytes(stdout)


def verify(image):
    if not IMAGE.fullmatch(image):
        raise InfrastructureError("configure a pinned Python image")
    info = json.loads(command(DOCKER + ["info", "--format", "{{json .}}"]))
    if info.get("CgroupVersion") != "2" or "runsc" not in info.get("Runtimes", {}):
        raise InfrastructureError("runsc and cgroup v2 required")
    if not all(info.get(key) for key in ("MemoryLimit", "SwapLimit", "CpuCfsQuota", "PidsLimit")):
        raise InfrastructureError("resource controls unavailable")
    # Verify what the daemon dispatches when given --runtime=runsc. A runtime
    # registered under that name with a different binary must not open admission.
    entry = info["Runtimes"]["runsc"]
    runtime = Path(entry.get("path") or "")
    digest = os.environ.get("JUDGE_RUNSC_SHA256", "")
    if not runtime.is_absolute() or not re.fullmatch("[a-f0-9]{64}", digest) or entry.get("runtimeArgs"):
        raise InfrastructureError("configure a pinned runsc executable with default arguments")
    real = runtime.resolve(strict=True)
    for path in (real, *real.parents):
        metadata = path.stat()
        if metadata.st_uid != 0 or metadata.st_mode & (stat.S_IWGRP | stat.S_IWOTH):
            raise InfrastructureError("runtime must be administrator-controlled")
    with real.open("rb") as stream:
        if hashlib.file_digest(stream, "sha256").hexdigest() != digest:
            raise InfrastructureError("runsc digest mismatch")
    config = json.loads(command(DOCKER + ["image", "inspect", "-f", "{{json .Config}}", image]))
    if config.get("Volumes"):
        raise InfrastructureError("runtime declares writable volumes")
    probe = """import os, socket, json, resource
assert os.getuid() == 65534 and os.statvfs('/').f_flag & os.ST_RDONLY
assert resource.getrlimit(resource.RLIMIT_NPROC) == (64, 64)
assert {n for _, n in socket.if_nameindex()} <= {'lo'}
assert not os.path.exists('/var/run/docker.sock')
print(json.dumps(7))"""
    if run_case(image, probe, {}, 7, time.monotonic() + 12)[0] != "passed":
        raise InfrastructureError("isolation probe failed")
