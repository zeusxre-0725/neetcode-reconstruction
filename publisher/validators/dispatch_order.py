"""Dispatch Order v1 input and answer bounds."""

from ..validation import ManifestError, fields, integer


def validate_input(sample, label):
    fields(sample, {"events"}, label)
    events = sample["events"]
    if not isinstance(events, list) or len(events) > 500:
        raise ManifestError(f"invalid event array in {label}")
    for event in events:
        integer(event, -99, 99, "event")


def validate_output(sample, answer, label):
    fields(answer, {"stack", "queue"}, label)
    # Count successful removals without computing either policy's answer.
    waiting = removed = 0
    for event in sample["events"]:
        if event:
            waiting += 1
        elif waiting:
            waiting -= 1
            removed += 1
    for values in answer.values():
        if not isinstance(values, list) or len(values) != removed:
            raise ManifestError(f"invalid dispatch count in {label}")
        for value in values:
            integer(value, -99, 99, "dispatched job")
            if value == 0:
                raise ManifestError(f"invalid job label in {label}")
