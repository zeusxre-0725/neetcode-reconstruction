"""Application-owned JSON comparison for completed executions."""
import json

from .provider import LIMIT


def reject(*_args):
    raise ValueError


def unique_object(items):
    result = dict(items)
    if len(result) != len(items):
        raise ValueError
    return result


def bounded(value, depth=0):
    if depth > 32:
        raise ValueError
    if isinstance(value, str):
        # Enforce PostgreSQL JSONB's Unicode domain for persisted feedback.
        if "\x00" in value:
            raise ValueError
        value.encode("utf-8")
    if isinstance(value, (dict, list)):
        children = list(value.items()) if isinstance(value, dict) else enumerate(value)
        for key, child in children:
            if isinstance(key, str):
                bounded(key, depth + 1)
            bounded(child, depth + 1)


def classify(output, expected):
    if len(output) > LIMIT:
        return "output_limit", None
    try:
        value = json.loads(output.decode("utf-8"), parse_float=reject, parse_constant=reject,
                           object_pairs_hook=unique_object)
        bounded(value)
        # Canonical encoding preserves bool/int and nested type distinctions.
        equal = json.dumps(value, sort_keys=True) == json.dumps(expected, sort_keys=True)
        return ("passed" if equal else "wrong_answer"), value
    except (UnicodeError, ValueError, RecursionError):
        return "runtime_error", None
