"""The trusted comparator enforces the adapter's bounded JSON domain."""
import pytest

from judge.sandbox import classify


@pytest.mark.parametrize("output,expected,verdict", [
    (b"0\n", 0, "passed"), (b"true", 1, "wrong_answer"),
    (b'{"b":[2],"a":1}', {"a": 1, "b": [2]}, "passed"),
    (b'{"a":0,"a":1}', {"a": 1}, "runtime_error"),
    (b"NaN", 0, "runtime_error"), (b"3.0", 3, "runtime_error"),
    (b"0 0", 0, "runtime_error"), (b"x"*8193, 0, "output_limit"),
    (b"["*100 + b"]"*100, [], "runtime_error"),
])
def test_classify(output, expected, verdict):
    assert classify(output, expected)[0] == verdict


def test_grade_retains_only_public_case_feedback(monkeypatch):
    from judge import __main__ as worker

    # Deterministic test comparator. No interpreter or sandbox is launched.
    from judge.provider import Result
    from judge.sandbox import GVisor
    provider = GVisor("")
    monkeypatch.setattr(provider, "start", lambda source, case, deadline: Result("completed", b"0"))
    fixtures = [{"id": "example", "input": {}, "expected": 0}]
    job = {"mode": "sample", "source": "print(0)", "fixtures": fixtures}
    assert worker.grade(job, provider, lambda: True) == (
        "sample_passed", [{"caseId": "example", "outcome": "passed", "actual": 0}])
    job.update(mode="submit", fixtures=[*fixtures, {"input": {"hidden": 1}, "expected": 2}])
    assert worker.grade(job, provider, lambda: True) == ("wrong_answer", None)
    with pytest.raises(worker.InfrastructureError):
        worker.grade(job, provider, lambda: False)


def test_dedicated_host_policy(monkeypatch):
    import sys
    from judge import __main__ as worker
    monkeypatch.setattr(sys, "argv", ["judge", "--verify"])
    monkeypatch.delenv("JUDGE_DEDICATED_HOST", raising=False)
    assert worker.main() == 1


def test_live_gvisor_on_disposable_worker():
    import os
    import time
    from judge.sandbox import run_case, verify

    if os.environ.get("JUDGE_TEST_LIVE") != "1":
        pytest.skip("requires a dedicated disposable gVisor test worker")
    assert os.environ["JUDGE_DEDICATED_HOST"] == "1"
    image = os.environ["JUDGE_PYTHON_IMAGE"]
    verify(image)
    def case(source):
        return run_case(image, source, {"n": 4}, 8, time.monotonic() + 12)[0]
    assert case("import json,sys; print(2*json.load(sys.stdin)['n'])") == "passed"
    assert case("print(2)") == "wrong_answer"
    assert case("print('x'*9000)") == "output_limit"
    assert case("from time import sleep; sleep(3)") == "time_limit"
    assert case("open('/tmp/test-marker','w').close(); print(8)") == "passed"
    assert case("import os; assert not os.path.exists('/tmp/test-marker'); print(8)") == "passed"
