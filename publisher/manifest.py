"""Read and verify authored data without loading code named by a manifest."""

import ast
import json
import re
from pathlib import Path

from .reference import reference_output


class ManifestError(ValueError):
    pass


DEFAULT_MANIFEST = Path(__file__).with_name("quiet-spell.json")
MAX_BYTES = 256 * 1024
ROOT_FIELDS = {
    "slug", "version", "title", "difficulty", "track", "topic", "position",
    "statement_md", "hints", "editorial_md", "provenance", "reference",
    "starters", "examples", "private_cases",
}


def unique_keys(pairs):
    value = {}
    for key, item in pairs:
        if key in value:
            raise ManifestError("duplicate JSON object field")
        value[key] = item
    return value


def reject_number(_value):
    raise ManifestError("only finite integers are supported")


def load_manifest(path=DEFAULT_MANIFEST):
    with Path(path).open("rb") as source:
        raw = source.read(MAX_BYTES + 1)
    if len(raw) > MAX_BYTES:
        raise ManifestError("manifest exceeds 256 KiB")
    return json.loads(
        raw.decode("utf-8"), object_pairs_hook=unique_keys,
        parse_float=reject_number, parse_constant=reject_number,
    )


def fields(value, names, label):
    if not isinstance(value, dict) or value.keys() != names:
        raise ManifestError(f"unexpected or missing fields in {label}")


def integer(value, minimum, maximum, label):
    if type(value) is not int or not minimum <= value <= maximum:
        raise ManifestError(f"{label} must be an integer from {minimum} to {maximum}")


def bounded_text(value, limit, label):
    if (not isinstance(value, str) or not value.strip()
            or len(value.encode("utf-8")) > limit):
        raise ManifestError(f"{label} must contain text within {limit} bytes")
    if any(ord(c) < 32 and c not in "\n\t" for c in value):
        raise ManifestError(f"invalid control character in {label}")


def prose(value, limit, label):
    bounded_text(value, limit, label)
    # The pilot uses paragraphs and inline formatting. Reject raw HTML,
    # entity escapes and linked/embedded resources in author-facing prose.
    if re.search(r"[<>\[]|&(?:#|[a-zA-Z]+;)", value):
        raise ManifestError(f"unsupported markup in {label}")


def slug(value):
    if not isinstance(value, str) or not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", value) or len(value) > 80:
        raise ManifestError("invalid catalog slug")


def verify_cases(cases, label, limit):
    if not isinstance(cases, list) or not 1 <= len(cases) <= limit:
        raise ManifestError(f"{label} must contain between 1 and {limit} cases")
    for position, case in enumerate(cases, start=1):
        case_label = f"{label} case {position}"
        fields(case, {"input", "expected"}, case_label)
        sample = case["input"]
        fields(sample, {"readings", "threshold"}, case_label)
        readings = sample["readings"]
        if not isinstance(readings, list) or len(readings) > 1000:
            raise ManifestError(f"invalid readings array in {case_label}")
        integer(sample["threshold"], -1000000, 1000000, "threshold")
        for reading in readings:
            integer(reading, -1000000, 1000000, "reading")
        integer(case["expected"], 0, len(readings), "expected answer")
        input_line = (json.dumps(sample, separators=(",", ":")) + "\n").encode("utf-8")
        actual = json.loads(reference_output(input_line))
        if type(actual) is not int or actual != case["expected"]:
            raise ManifestError(f"trusted reference disagrees with {case_label}")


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
    if data["reference"] != "quiet-spell":
        raise ManifestError("unknown trusted reference")
    fields(data["starters"], {"python"}, "starters")
    source = data["starters"]["python"]
    bounded_text(source, 32768, "Python starter")
    try:
        ast.parse(source)
    except SyntaxError as error:
        raise ManifestError("invalid Python starter syntax") from error
    verify_cases(data["examples"], "examples", 10)
    verify_cases(data["private_cases"], "private_cases", 64)
