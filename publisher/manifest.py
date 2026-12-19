"""Read and verify authored data without loading code named by a manifest."""

import json
import warnings
from pathlib import Path

from .registry import resolve
from .validation import ManifestError, bounded_text, decode_json, fields, integer, prose, slug


DEFAULT_MANIFEST = Path(__file__).with_name("quiet-spell.json")
MAX_BYTES = 256 * 1024
# Temporary authoring ceiling for the sequential 30-second job (see README).
MAX_COMBINED_CASES = 9
ROOT_FIELDS = {
    "slug", "version", "title", "difficulty", "track", "topic", "position",
    "statement_md", "hints", "editorial_md", "provenance", "reference",
    "starters", "examples", "private_cases",
}


def load_manifest(path=DEFAULT_MANIFEST):
    with Path(path).open("rb") as source:
        raw = source.read(MAX_BYTES + 1)
    if len(raw) > MAX_BYTES:
        raise ManifestError("manifest exceeds 256 KiB")
    return decode_json(raw)


def validate_cases(cases, label, exercise, seen):
    for position, case in enumerate(cases, start=1):
        case_label = f"{label} case {position}"
        fields(case, {"input", "expected"}, case_label)
        sample = case["input"]
        exercise.validate_input(sample, case_label)
        exercise.validate_output(sample, case["expected"], case_label)
        line = (json.dumps(sample, sort_keys=True, separators=(",", ":")) + "\n").encode("ascii")
        if len(line) > 16384:
            raise ManifestError(f"input too large in {case_label}")
        if line in seen:
            raise ManifestError(f"duplicate input in {case_label}")
        seen.add(line)
        yield case_label, case, line


def verify_answer(exercise, label, case, line):
    try:
        raw = exercise.reference_output(line)
        if not isinstance(raw, bytes) or len(raw) > 4096:
            raise ManifestError("invalid reference response")
        actual = decode_json(raw)
        exercise.validate_output(case["input"], actual, label)
    except Exception:
        # Never propagate reference exceptions or the bytes they may contain.
        raise ManifestError(f"invalid trusted reference output for {label}") from None
    if json.dumps(actual, sort_keys=True) != json.dumps(case["expected"], sort_keys=True):
        raise ManifestError(f"trusted reference disagrees with {label}")


def validate_manifest(data):
    fields(data, ROOT_FIELDS, "manifest")
    fields(data["track"], {"slug", "title"}, "track")
    fields(data["topic"], {"slug", "title", "position"}, "topic")
    for item in (data, data["track"], data["topic"]):
        slug(item["slug"])
        prose(item["title"], 200, "title")
    for value in (data["version"], data["position"], data["topic"]["position"]):
        integer(value, 1, 2**31 - 1, "version or position")
    if data["difficulty"] not in ("easy", "medium", "hard"):
        raise ManifestError("invalid difficulty")
    for key in ("statement_md", "editorial_md"):
        prose(data[key], 32768, key)
    prose(data["provenance"], 4096, "provenance")
    if not isinstance(data["hints"], list) or not 1 <= len(data["hints"]) <= 16:
        raise ManifestError("hints must contain between one and sixteen entries")
    for hint in data["hints"]:
        prose(hint, 2048, "hint")
    exercise = resolve(data["slug"], data["reference"])
    fields(data["starters"], {"python"}, "starters")
    source = data["starters"]["python"]
    bounded_text(source, 32768, "Python starter")
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", SyntaxWarning)
            warnings.simplefilter("ignore", DeprecationWarning)
            # Compile as a standalone module and discard the code object.
            compile(source, "<starter>", "exec", dont_inherit=True)
    except (SyntaxError, ValueError, RecursionError, OverflowError):
        raise ManifestError("invalid Python starter syntax") from None

    for label, limit in (("examples", 10), ("private_cases", 64)):
        suite = data[label]
        if not isinstance(suite, list) or not 1 <= len(suite) <= limit:
            raise ManifestError(f"{label} must contain between 1 and {limit} cases")
    if len(data["examples"]) + len(data["private_cases"]) > MAX_COMBINED_CASES:
        raise ManifestError(f"submission suite exceeds {MAX_COMBINED_CASES} combined examples and private cases")

    seen = set()
    cases = list(validate_cases(data["examples"], "examples", exercise, seen))
    cases.extend(validate_cases(data["private_cases"], "private_cases", exercise, seen))
    # Direct Python callers can supply dictionaries without going through the file loader.
    if len(json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode("utf-8")) > MAX_BYTES:
        raise ManifestError("manifest exceeds 256 KiB")
    for label, case, line in cases:
        verify_answer(exercise, label, case, line)
