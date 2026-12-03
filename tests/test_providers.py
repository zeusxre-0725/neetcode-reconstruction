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
    for flag in ("--runtime=runsc", "--read-only", "--network=none", "--user=65534:65534",
                 "--cap-drop=ALL", "--security-opt=no-new-privileges", "--memory=256m",
                 "--memory-swap=256m", "--pids-limit=16", "--cpus=1", "--log-driver=none"):
        assert flag in create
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
    assert grade(job(), GVisor("unused"), lambda: True, protocol_one=True) == ("time_limit", None)
