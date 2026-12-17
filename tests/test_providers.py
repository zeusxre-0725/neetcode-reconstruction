import base64
import json
import time

import httpx
import pytest

from judge.__main__ import grade
from judge.judge0 import Judge0
from judge.provider import InvalidResponse, RateLimited, Unavailable

TOKEN = "1357a144-a49f-42cf-90eb-19fedd44c347"


def client(monkeypatch, replies):
    monkeypatch.setenv("JUDGE0_RAPID_API_KEY", "synthetic-key")
    calls = []

    def handle(request):
        assert request.url.host == "judge0-ce.p.rapidapi.com"
        assert request.headers["X-RapidAPI-Key"] == "synthetic-key"
        if request.method == "POST":
            body = json.loads(request.content)
            assert base64.b64decode(body["source_code"]) == b"print(0)"
            assert json.loads(base64.b64decode(body["stdin"])) == {"n": 4}
            assert "expected_output" not in body and "expected" not in body
        calls.append(request.method)
        return replies.pop(0)

    return Judge0(transport=httpx.MockTransport(handle)), calls


def submission():
    return httpx.Response(201, json={"token": TOKEN})


def terminal(stdout=b"0", stderr=b"", status=3):
    return httpx.Response(200, json={"status_id": status, "exit_code": 0,
        "stdout": base64.b64encode(stdout).decode(), "stderr": base64.b64encode(stderr).decode()})


def job(expected=0):
    return {"mode": "submit", "source": "print(0)", "fixtures": [{"input": {"n": 4}, "expected": expected}]}


@pytest.mark.parametrize("reply,expected,verdict", [
    (terminal(), 0, "accepted"), (terminal(), 1, "wrong_answer"),
    (terminal(status=11), 0, "runtime_error"), (terminal(status=5), 0, "time_limit"),
    (terminal(stderr=b"x"*8192), 0, "output_limit"),
])
def test_worker_grades_remote_result(monkeypatch, reply, expected, verdict):
    provider, calls = client(monkeypatch, [submission(), reply])
    with provider:
        assert grade(job(expected), provider, lambda: True) == (verdict, None)
    assert calls == ["POST", "GET"]


@pytest.mark.parametrize("reply,kind", [
    (httpx.Response(429, headers={"Retry-After": "3"}), RateLimited),
    (httpx.Response(503), Unavailable), (httpx.Response(200, content=b"{"), InvalidResponse),
    (httpx.Response(201, json={"token": "bad"}), InvalidResponse),
])
def test_create_errors_are_never_replayed(monkeypatch, reply, kind):
    provider, calls = client(monkeypatch, [reply])
    with provider, pytest.raises(kind):
        grade(job(), provider, lambda: True)
    assert calls == ["POST"]


@pytest.mark.parametrize("row", [{"status_id":13}, {"status_id":4}, {"status_id":3},
    {"status_id":3, "exit_code":1, "stdout":"MA==", "stderr":None},
    {"status_id":3, "exit_code":0, "stdout":"!", "stderr":None}])
def test_invalid_results_cannot_accept(monkeypatch, row):
    provider, _ = client(monkeypatch, [submission(), httpx.Response(200, json=row)])
    with provider, pytest.raises((InvalidResponse, Unavailable)):
        grade(job(), provider, lambda: True)


def test_poll_retry_after_and_fencing(monkeypatch):
    from judge.provider import InfrastructureError

    provider, calls = client(monkeypatch, [submission(), httpx.Response(429, headers={"Retry-After":"2"}),
                                           httpx.Response(200, json={"status_id":2}), terminal()])
    sleeps = []
    monkeypatch.setattr(time, "sleep", sleeps.append)
    with provider:
        assert grade(job(), provider, lambda: True) == ("accepted", None)
    assert sleeps == [2, 1] and calls == ["POST", "GET", "GET", "GET"]

    provider, calls = client(monkeypatch, [submission(), httpx.Response(503)])
    renewals = iter([True, False])
    with provider, pytest.raises(InfrastructureError, match="lease unavailable"):
        grade(job(), provider, lambda: next(renewals))
    assert calls == ["POST", "GET"]


def test_poll_budget(monkeypatch):
    from judge.provider import DeadlineExceeded

    provider, calls = client(monkeypatch, [submission(), httpx.Response(503, headers={"Retry-After":"60"})])
    with provider, pytest.raises(DeadlineExceeded):
        grade(job(), provider, lambda: True)
    assert calls == ["POST", "GET"]


def test_redirect_is_not_followed(monkeypatch):
    provider, calls = client(monkeypatch, [httpx.Response(307, headers={"Location":"https://example.org"})])
    with provider, pytest.raises(InvalidResponse):
        grade(job(), provider, lambda: True)
    assert calls == ["POST"]


def test_gvisor_contract_and_cleanup(monkeypatch):
    from unittest.mock import Mock
    from judge import sandbox

    commands = []
    def command(args):
        commands.append(args)
        if "inspect" in args:
            return b'{"Status":"exited","ExitCode":0}'

    monkeypatch.setattr(sandbox, "command", command)
    proc = Mock(returncode=0)
    monkeypatch.setattr(sandbox.subprocess, "Popen", lambda *args, **kwargs: proc)
    monkeypatch.setattr(sandbox, "exchange", lambda *args: (None, b"0"))
    provider = sandbox.GVisor("python@sha256:" + "0"*64)
    assert grade(job(), provider, lambda: True) == ("accepted", None)
    watchdog, create, inspect, cleanup = commands
    assert watchdog[0] == "/usr/bin/systemd-run" and "--on-active=15s" in watchdog
    assert [arg for arg in create if arg.startswith("--user=")] == ["--user=65534:65534"]
    assert [arg for arg in create if arg.startswith("--pids-limit=")] == ["--pids-limit=64"]
    for flag in ("--runtime=runsc", "--read-only", "--network=none",
                 "--cap-drop=ALL", "--security-opt=no-new-privileges", "--memory=256m",
                 "--memory-swap=256m", "--cpus=1", "--log-driver=none",
                 "--ipc=private", "--cgroupns=private", "--shm-size=1m", "--pull=never",
                 "--tmpfs=/tmp:rw,noexec,nosuid,nodev,size=16m"):
        assert flag in create
    assert sorted(arg for arg in create if arg.startswith("--ulimit=")) == [
        "--ulimit=core=0:0", "--ulimit=nofile=64:64", "--ulimit=nproc=64:64",
    ]
    assert cleanup[-3:] == ["rm", "-f", inspect[-1]]
    proc.kill.assert_called_once()


def test_synthetic_probe(monkeypatch):
    monkeypatch.setenv("JUDGE0_RAPID_API_KEY", "synthetic-key")
    def respond(request):
        return submission() if request.method == "POST" else terminal(b"(3, 11, 2)\n")
    with Judge0(transport=httpx.MockTransport(respond)) as provider:
        provider.probe()


def test_provider_cannot_supply_grading_verdict():
    from judge.provider import Result
    with pytest.raises(InvalidResponse):
        Result("accepted")


def test_normal_poll_emits_no_sensitive_logs(monkeypatch, caplog):
    import logging
    caplog.set_level(logging.DEBUG)
    provider, _ = client(monkeypatch, [submission(), terminal()])
    with provider:
        assert grade(job(), provider, lambda: True) == ("accepted", None)
    assert all(value not in caplog.text for value in (TOKEN, "synthetic-key", "print(0)", '{"n": 4}'))


def test_retry_after_http_date():
    from datetime import datetime, timedelta, timezone
    from email.utils import format_datetime
    from judge.judge0 import retry_delay
    future = datetime.now(timezone.utc) + timedelta(seconds=10)
    assert 8 <= retry_delay(format_datetime(future, usegmt=True)) <= 10


def test_elapsed_remote_budget_is_infrastructure_failure(monkeypatch):
    from judge.provider import DeadlineExceeded
    provider, calls = client(monkeypatch, [])
    clock = iter([0, 31, 31])
    monkeypatch.setattr(time, "monotonic", lambda: next(clock))
    with provider, pytest.raises(DeadlineExceeded):
        grade(job(), provider, lambda: True)
    assert calls == []


def test_protocol_one_keeps_its_original_job_timeout(monkeypatch):
    from judge.sandbox import GVisor
    clock = iter([0, 31])
    monkeypatch.setattr(time, "monotonic", lambda: next(clock))
    assert grade(job(), GVisor("unused"), lambda: True, deadline_is_verdict=True) == ("time_limit", None)


@pytest.mark.parametrize("code", [None, False, True, "0", 0.0, [], {}, 0, 1])
def test_docker_exit_code_must_be_an_integer(monkeypatch, code):
    from unittest.mock import Mock
    from judge import sandbox
    from judge.provider import InfrastructureError

    def command(args):
        if "inspect" in args:
            return json.dumps({"Status": "exited", "ExitCode": code}).encode()

    monkeypatch.setattr(sandbox, "command", command)
    monkeypatch.setattr(sandbox.subprocess, "Popen", Mock(return_value=Mock(returncode=0)))
    monkeypatch.setattr(sandbox, "exchange", lambda *args: (None, b"0"))
    provider = sandbox.GVisor("python@sha256:" + "0"*64)
    if type(code) is int:
        expected = "accepted" if code == 0 else "runtime_error"
        assert grade(job(), provider, lambda: True) == (expected, None)
    else:
        with pytest.raises(InfrastructureError):
            grade(job(), provider, lambda: True)


@pytest.mark.parametrize("status", [3, 5, 11])
def test_observed_combined_overflow_takes_precedence(monkeypatch, status):
    reply = terminal(b"0" * 4096, b"x" * 4097, status)
    provider, _ = client(monkeypatch, [submission(), reply])
    with provider:
        assert grade(job(), provider, lambda: True) == ("output_limit", None)


@pytest.mark.parametrize("expire_at,expected_calls", [
    ("dispatch", []),
    ("start", ["start"]),
    ("poll", ["start", "poll"]),
    ("sleep", ["start", "poll", "sleep"]),
    ("renew", ["start", "poll", "sleep", "renew"]),
])
def test_absolute_deadline_at_blocking_boundaries(monkeypatch, expire_at, expected_calls):
    from judge.provider import DeadlineExceeded, Pending, Result, execute

    calls = []
    now = 30 if expire_at == "dispatch" else 0

    def record(operation):
        nonlocal now
        calls.append(operation)
        if operation == expire_at:
            now = 30

    class Provider:
        def start(self, *args):
            record("start")
            return self

        def poll(self, deadline):
            record("poll")
            if expire_at == "poll" or calls.count("poll") > 1:
                return Result("completed", b"0")
            return Pending()

    def renew():
        record("renew")
        return True

    monkeypatch.setattr(time, "monotonic", lambda: now)
    monkeypatch.setattr(time, "sleep", lambda seconds: record("sleep"))
    with pytest.raises(DeadlineExceeded):
        execute(Provider(), "", {}, 30, renew)
    assert calls == expected_calls


def test_twentieth_pending_poll_has_no_sleep_or_renewal(monkeypatch):
    from unittest.mock import Mock
    from judge.provider import DeadlineExceeded, Pending, execute

    provider, renew, sleep = Mock(), Mock(return_value=True), Mock()
    monkeypatch.setattr(time, "monotonic", lambda: 0)
    monkeypatch.setattr(time, "sleep", sleep)
    provider.start.return_value.poll.return_value = Pending()
    with pytest.raises(DeadlineExceeded):
        execute(provider, "", {}, 60, renew)
    assert provider.start.return_value.poll.call_count == 20
    assert sleep.call_count == renew.call_count == 19


def test_protocol_one_timeout_during_case_retains_feedback(monkeypatch):
    from judge.provider import Result

    now = 0
    class Provider:
        def start(self, source, case_input, deadline):
            nonlocal now
            now = deadline + 1
            return Result("time_limit")

    monkeypatch.setattr(time, "monotonic", lambda: now)
    sample = job()
    sample["mode"] = "sample"
    sample["fixtures"][0]["id"] = "public"
    assert grade(sample, Provider(), lambda: True, deadline_is_verdict=True) == (
        "time_limit", [{"caseId": "public", "outcome": "time_limit"}])


@pytest.mark.parametrize("outcome", ["accepted", "system_error"])
def test_rejected_finalization_is_logged_without_sensitive_data(caplog, outcome):
    from unittest.mock import Mock
    from judge.__main__ import finish

    db = Mock()
    db.execute.return_value.fetchone.return_value = {"finish": False}
    lease = ("synthetic-job", "synthetic-secret-token")
    finish(db, lease, outcome, None)
    db.execute.assert_called_once_with("SELECT judge.finish(%s,%s,%s,%s)", (*lease, outcome, None))
    assert "finalization rejected" in caplog.text
    assert all(value not in caplog.text for value in lease)


def test_exact_output_limit_allows_valid_result(monkeypatch):
    provider, _ = client(monkeypatch, [submission(), terminal(b"0", b"x" * 8191)])
    with provider:
        assert grade(job(), provider, lambda: True) == ("accepted", None)


@pytest.mark.parametrize("row", [
    {"status_id": 5, "stdout": None},
    {"status_id": 11, "stdout": "!", "stderr": None},
    {"status_id": 8, "stdout": None, "stderr": None},
])
def test_inconclusive_terminal_output_fails_closed(monkeypatch, row):
    provider, _ = client(monkeypatch, [submission(), httpx.Response(200, json=row)])
    with provider, pytest.raises(InvalidResponse):
        grade(job(), provider, lambda: True)


def test_finalization_database_error_is_sanitized(caplog):
    from unittest.mock import Mock
    import psycopg
    from judge.__main__ import finish
    from judge.provider import InfrastructureError

    db = Mock()
    db.execute.side_effect = psycopg.OperationalError("synthetic-private-detail")
    with pytest.raises(InfrastructureError, match="finalization unavailable"):
        finish(db, ("job", "lease"), "system_error", None)
    assert "could not be confirmed" in caplog.text
    assert "synthetic-private-detail" not in caplog.text
    db.execute.assert_called_once()


def test_worker_probes_before_advertising_and_claims_protocol_two(monkeypatch):
    from unittest.mock import MagicMock
    from judge import __main__ as worker

    events = []
    db = MagicMock()
    db.__enter__.return_value = db

    def execute(query, params=()):
        events.append((query, params))
        if 'claim' in query:
            raise StopIteration

    db.execute.side_effect = execute
    monkeypatch.setattr(worker.psycopg, "connect", lambda *args, **kwargs: db)
    monkeypatch.setattr(worker.GVisor, "probe", lambda self: events.append(("probe", ())))
    with pytest.raises(StopIteration):
        worker.serve("image", "unused")
    assert [query for query, _ in events] == [
        "SET ROLE judge_worker", "probe", "SELECT judge.reap()", "SELECT judge.heartbeat(%s,%s,%s)",
        "SELECT * FROM judge.claim(%s,%s)", "SELECT judge.offline(%s)",
    ]
    assert events[3][1][1:] == ("image", 2)
    assert events[4][1] == ("image", 2)


@pytest.mark.parametrize("removal_fails", [False, True])
def test_start_eof_before_handshake_still_removes_exact_case(monkeypatch, removal_fails):
    import os
    from contextlib import ExitStack
    from unittest.mock import Mock
    from judge import sandbox

    calls = []

    def command(args):
        calls.append(args)
        if removal_fails and args[:len(sandbox.DOCKER) + 1] == sandbox.DOCKER + ["rm"]:
            raise sandbox.InfrastructureError("removal failed")
        return b""

    with ExitStack() as streams:
        proc = Mock(returncode=125)
        for channel in ("stdout", "stderr"):
            reader, writer = os.pipe()
            os.close(writer)
            setattr(proc, channel, streams.enter_context(os.fdopen(reader, "rb")))
        monkeypatch.setattr(sandbox, "command", command)
        start = Mock(return_value=proc)
        monkeypatch.setattr(sandbox.subprocess, "Popen", start)
        with pytest.raises(sandbox.InfrastructureError) as error:
            sandbox.GVisor("test@sha256:" + "a" * 64).start("print(1)", {}, time.monotonic() + 12)

    watchdog, create, remove = calls
    name = create[create.index("--name") + 1]
    assert remove == sandbox.DOCKER + ["rm", "-f", name]
    assert watchdog[-len(remove):] == remove
    assert start.call_args.args[0] == sandbox.DOCKER + ["start", "-ai", name]
    proc.wait.assert_called_once_with(timeout=2)
    if removal_fails:
        assert str(error.value) == "removal failed"
