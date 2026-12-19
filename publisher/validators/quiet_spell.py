"""Quiet Spell v1 input and answer bounds."""

from ..validation import ManifestError, fields, integer


def validate_input(sample, label):
    fields(sample, {"readings", "threshold"}, label)
    readings = sample["readings"]
    if not isinstance(readings, list) or len(readings) > 1000:
        raise ManifestError(f"invalid readings array in {label}")
    integer(sample["threshold"], -1000000, 1000000, "threshold")
    for reading in readings:
        integer(reading, -1000000, 1000000, "reading")


def validate_output(sample, answer, label):
    integer(answer, 0, len(sample["readings"]), f"{label} answer")
