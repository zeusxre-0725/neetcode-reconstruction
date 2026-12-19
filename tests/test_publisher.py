"""Credential-free publishing contract, including hostile authored input."""
from dataclasses import FrozenInstanceError, replace
import json
import subprocess
import sys

import pytest

from judge.comparison import classify
from publisher import ManifestError, load_manifest, prepare_manifest, publish
from publisher.manifest import MAX_BYTES


def test_quiet_spell_golden_manifest(manifest):
    canonical, digest = prepare_manifest(manifest)
    assert digest == "493b32e69ddad4c9bca782ab43e36d796493e30aac23b617d7674d62bed934fa"
    assert json.loads(canonical) == manifest


@pytest.mark.parametrize("slug,reference", [
    ("another", "quiet-spell"), ("staged", "staged"), ("test-only", "test-only"),
    ("dispatch-order", "quiet-spell"), ("quiet-spell", "dispatch-order"),
    ("quiet-spell", "publisher.reference"), ("quiet-spell", "../reference.py"),
    ("quiet-spell", []), ("quiet-spell", None), ("quiet-spell", "os.system('exit')"),
])
def test_reject_unregistered_pairs_before_database_access(manifest, slug, reference):
    with pytest.raises(ManifestError, match="reference"):
        publish(None, dict(manifest, slug=slug, reference=reference))


@pytest.mark.parametrize("raw", [
    b'{"input":{"k":1,"k":2}}', b'{"n":NaN}', b'{"n":1.0}', b'{"n":-Infinity}',
    b'\xff', b'[' * 40 + b']' * 40, b' ' * MAX_BYTES + b'1',
])
def test_strict_file_decode(tmp_path, raw):
    path = tmp_path / "invalid.json"
    path.write_bytes(raw)
    with pytest.raises(ManifestError):
        load_manifest(path)


@pytest.mark.parametrize("key,value", [
    ("hints", []), ("hints", ["answer"] * 17), ("statement_md", "<img>"),
    ("title", "a\x00"), ("editorial_md", "\udfff"), ("title", "é" * 101),
    ("version", True), ("position", 2**31), ("provenance", " "),
    ("starters", {"python": "if !!!"}), ("starters", {"python": "x" * 32769}),
    ("starters", {"python": "pass", "ruby": "pass"}),
])
def test_reject_invalid_common_fields(manifest, key, value):
    with pytest.raises(ManifestError):
        prepare_manifest(dict(manifest, **{key: value}))


def test_in_memory_manifest_budget(manifest):
    # Quotes double in serialized JSON. Keep all field and fixture counts valid.
    manifest.update(statement_md='"' * 32768, editorial_md='"' * 32768,
                    hints=['"' * 2048] * 16, starters={"python": "#" + '"' * 32767})
    with pytest.raises(ManifestError, match="256 KiB"):
        prepare_manifest(manifest)


@pytest.mark.parametrize("source", [
    "return 1", "break", "continue", "yield 1", "await work()",
    "def duplicate(x, x): pass", "def scope():\n    nonlocal missing",
])
def test_starter_must_compile_as_a_module(manifest, source):
    manifest["starters"]["python"] = source + "  # starter-canary"
    with pytest.raises(ManifestError, match="invalid Python starter") as exc:
        prepare_manifest(manifest)
    assert "starter-canary" not in str(exc.value)


def test_starter_byte_limit_and_no_execution(manifest):
    source = "raise AssertionError('must never run')\n#"
    source += "é" * ((32768 - len(source)) // 2)
    source += " " * (32768 - len(source.encode()))
    manifest["starters"]["python"] = source
    prepare_manifest(manifest)
    manifest["starters"]["python"] += "x"
    with pytest.raises(ManifestError, match="32768 bytes"):
        prepare_manifest(manifest)


@pytest.mark.parametrize("public", [1, 4, 8])
def test_combined_submission_budget(manifest, public):
    cases = [{"input": {"readings": [n], "threshold": 0}, "expected": 0} for n in range(1, 11)]
    manifest.update(examples=cases[:public], private_cases=cases[public:9])
    prepare_manifest(manifest)
    manifest["private_cases"].append(cases[9])
    with pytest.raises(ManifestError, match="9 combined"):
        prepare_manifest(manifest)


def test_dispatch_over_budget_rejected_before_reference(dispatch, monkeypatch):
    from publisher import registry

    spec = registry.EXERCISES["dispatch-order"]
    guarded = replace(spec, reference_output=lambda _: pytest.fail("over-budget suite reached reference"))
    monkeypatch.setattr(registry, "EXERCISES", registry.build_registry(guarded))
    dispatch["examples"].append({"input": {"events": [13]}, "expected": {"stack": [], "queue": []}})
    with pytest.raises(ManifestError, match="9 combined"):
        prepare_manifest(dispatch)


@pytest.mark.parametrize("suite,limit", [("examples", 10), ("private_cases", 64)])
def test_suite_bounds_and_duplicate_inputs(manifest, suite, limit):
    first = manifest[suite][0]
    with pytest.raises(ManifestError, match="must contain"):
        prepare_manifest(dict(manifest, **{suite: [first] * (limit + 1)}))
    with pytest.raises(ManifestError, match="duplicate"):
        prepare_manifest(dict(manifest, **{suite: [first, first]}))


def test_private_input_cannot_repeat_public_input(manifest):
    sample = manifest["examples"][0]
    manifest["private_cases"] = [dict(sample, input=dict(reversed(sample["input"].items())))]
    with pytest.raises(ManifestError, match="duplicate"):
        prepare_manifest(manifest)


@pytest.mark.parametrize("readings,threshold,expected", [
    ([True], 1, 1), ([0], False, 1), ([0], 1, True), ([], 0, 1),
    ([0] * 1001, 0, 1001), ([1000001], 0, 0), ([], -1000001, 0),
])
def test_quiet_spell_bounds(manifest, readings, threshold, expected):
    manifest["examples"] = [{"input": {"readings": readings, "threshold": threshold}, "expected": expected}]
    with pytest.raises(ManifestError):
        prepare_manifest(manifest)


def test_quiet_spell_inclusive_bounds(manifest):
    manifest["examples"] = [{"input": {"readings": [-1000000, 1000000] * 500, "threshold": 1000000},
                             "expected": 1000}]
    prepare_manifest(manifest)


def test_verify_cli_needs_no_credentials_and_never_runs_starter(tmp_path, manifest):
    flag = tmp_path / "executed"
    manifest["starters"]["python"] = f"open({str(flag)!r}, 'w').close()"
    path = tmp_path / "authored.json"
    command = [sys.executable, "-B", "-m", "publisher", "--verify", str(path)]
    path.write_text(json.dumps(manifest))
    result = subprocess.run(command, env={}, capture_output=True, text=True)
    assert result.returncode == 0 and "quiet-spell" in result.stdout
    assert not flag.exists()
    manifest["private_cases"][0]["expected"] = 0
    path.write_text(json.dumps(manifest))
    result = subprocess.run(command, env={}, capture_output=True, text=True)
    assert result.returncode == 1 and "private_cases case 1" in result.stderr
    assert "-921381" not in result.stdout + result.stderr
    assert not flag.exists()


def test_registry_is_closed_and_immutable():
    from publisher.registry import EXERCISES, build_registry

    quiet = EXERCISES["quiet-spell"]
    with pytest.raises(TypeError):
        EXERCISES["another"] = quiet
    with pytest.raises(FrozenInstanceError):
        quiet.slug = "another"
    with pytest.raises(ValueError):
        build_registry(quiet, quiet)
    with pytest.raises(ValueError):
        build_registry(quiet, replace(quiet, slug="another"))


@pytest.mark.parametrize("output", [
    b'{"stack":[true],"queue":[1]}', b'{"stack":[1.0],"queue":[1]}',
    b'{"stack":[1],"queue":[],"queue":[1]}', b'{"stack":[1],"queue":[1],"extra":1}',
    b'{"stack":[1],"queue":[0]}', b'{"stack":[1],"queue":[1]}' + b" " * 4096,
    b'\xff', b'{}{}', b'NaN', b'{"stack":[],"queue":[]}', b'{"stack":[1],"queue":[2]}',
])
def test_malformed_or_wrong_reference_output_fails_closed(dispatch, monkeypatch, output):
    from publisher import registry

    spec = registry.EXERCISES["dispatch-order"]
    broken = replace(spec, reference_output=lambda _: output)
    monkeypatch.setattr(registry, "EXERCISES", registry.build_registry(broken))
    dispatch["examples"] = [{"input": {"events": [1, 0]}, "expected": {"stack": [1], "queue": [1]}}]
    with pytest.raises(ManifestError):
        prepare_manifest(dispatch)


@pytest.mark.parametrize("events,stack,queue", [
    ([], [], []), ([0, 0, 0], [], []), ([4, 2], [], []), ([7, 0], [7], [7]),
    ([9, 6, 2, 0, 0, 0], [2, 6, 9], [9, 6, 2]),
    ([4, 7, 4, 0, 0, 8, 0, 0], [4, 7, 8, 4], [4, 7, 4, 8]),
    ([0, -99, 99, 0, -4, 0, 0, 0], [99, -4, -99], [-99, 99, -4]),
    ([-99, 99] * 125 + [0] * 250, [99, -99] * 125, [-99, 99] * 125),
])
def test_dispatch_vectors_and_judge_comparison(dispatch, events, stack, queue):
    from publisher.registry import EXERCISES

    sample = {"events": events}
    expected = {"stack": stack, "queue": queue}
    dispatch["examples"] = [{"input": sample, "expected": expected}]
    prepare_manifest(dispatch)
    output = EXERCISES["dispatch-order"].reference_output(json.dumps(sample).encode() + b"\n")
    assert classify(output, expected) == ("passed", expected)


@pytest.mark.parametrize("events", [True, None, "", [1] * 501, [100], [-100], [False], [1.0], ["1"], [[]]])
def test_dispatch_bad_events(dispatch, events):
    dispatch["examples"] = [{"input": {"events": events}, "expected": {"stack": [], "queue": []}}]
    with pytest.raises(ManifestError):
        prepare_manifest(dispatch)


@pytest.mark.parametrize("answer", [
    1, [], {"stack": [1]}, {"stack": [1], "queue": [1], "other": []},
    {"stack": [True], "queue": [1]}, {"stack": [1], "queue": [1.0]},
    {"stack": [0], "queue": [1]}, {"stack": [], "queue": [1]}, {"stack": [1], "queue": "1"},
    {"stack": [1], "queue": [100]}, {"stack": [2], "queue": [1]},
])
def test_dispatch_bad_expected(dispatch, answer):
    dispatch["examples"] = [{"input": {"events": [1, 0]}, "expected": answer}]
    with pytest.raises(ManifestError):
        prepare_manifest(dispatch)


def test_exercise_contracts_are_independent(manifest, dispatch):
    for exercise, other in ((manifest, dispatch), (dispatch, manifest)):
        prepare_manifest(exercise)
        with pytest.raises(ManifestError):
            prepare_manifest(dict(exercise, private_cases=other["private_cases"]))


def test_invalid_private_input_rejected_before_any_reference(manifest, monkeypatch):
    from publisher import registry

    def unexpected_call(_):
        pytest.fail("called the reference before checking all input bounds")

    quiet = replace(registry.EXERCISES["quiet-spell"], reference_output=unexpected_call)
    monkeypatch.setattr(registry, "EXERCISES", registry.build_registry(quiet))
    manifest["private_cases"][-1]["input"]["threshold"] = False
    with pytest.raises(ManifestError, match="threshold"):
        prepare_manifest(manifest)


def test_reference_exceptions_do_not_disclose_inputs(manifest, monkeypatch):
    from publisher import registry

    def failed(line):
        raise RuntimeError(f"sensitive reference diagnostic {line!r}")

    quiet = replace(registry.EXERCISES["quiet-spell"], reference_output=failed)
    monkeypatch.setattr(registry, "EXERCISES", registry.build_registry(quiet))
    with pytest.raises(ManifestError) as failure:
        prepare_manifest(manifest)
    assert "sensitive" not in str(failure.value) and "readings" not in str(failure.value)


def test_all_registered_fixtures_match_the_judge(manifest, dispatch):
    from publisher.registry import EXERCISES

    for doc in (manifest, dispatch):
        spec = EXERCISES[doc["slug"]]
        for case in doc["examples"] + doc["private_cases"]:
            line = (json.dumps(case["input"]) + "\n").encode()
            output = spec.reference_output(line)
            assert classify(output, case["expected"])[0] == "passed"
