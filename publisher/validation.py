"""Bounded JSON and field checks shared by trusted exercise contracts."""

import json
import re


class ManifestError(ValueError):
    pass


def unique_keys(pairs):
    value = {}
    for key, item in pairs:
        if key in value:
            raise ManifestError("duplicate JSON object field")
        value[key] = item
    return value


def reject_number(_value):
    raise ManifestError("only finite integers are supported")


def check_depth(value, depth=0):
    if depth > 32:
        raise ManifestError("JSON nesting exceeds 32 levels")
    if isinstance(value, (dict, list)):
        for child in value.values() if isinstance(value, dict) else value:
            check_depth(child, depth + 1)


def decode_json(raw):
    try:
        value = json.loads(
            raw.decode("utf-8"), object_pairs_hook=unique_keys,
            parse_float=reject_number, parse_constant=reject_number,
        )
    except ManifestError:
        raise
    except (ValueError, RecursionError):
        raise ManifestError("invalid UTF-8 JSON") from None
    check_depth(value)
    return value


def fields(value, names, label):
    if not isinstance(value, dict) or value.keys() != names:
        raise ManifestError(f"unexpected or missing fields in {label}")


def integer(value, minimum, maximum, label):
    if type(value) is not int or not minimum <= value <= maximum:
        raise ManifestError(f"{label} must be an integer from {minimum} to {maximum}")


def bounded_text(value, limit, label):
    if (not isinstance(value, str) or not value.strip()
            or len(value) > limit or re.search(r"[\ud800-\udfff]", value)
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
