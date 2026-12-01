"""Trusted reference for the Quiet Spell exercise's JSON input/output contract."""

import json


def reference_output(input_line: bytes) -> bytes:
    """Read one encoded problem input and return one encoded answer."""
    sample = json.loads(input_line)
    longest = 0
    current = 0
    for reading in sample["readings"]:
        if reading <= sample["threshold"]:
            current += 1
            longest = max(longest, current)
        else:
            current = 0
    return (str(longest) + "\n").encode("ascii")
