"""Trusted, linear-time Dispatch Order reference."""

from collections import deque
import json


def reference_output(input_line: bytes) -> bytes:
    stack, queue = [], deque()
    popped, dequeued = [], []
    for event in json.loads(input_line)["events"]:
        if event:
            stack.append(event)
            queue.append(event)
        elif stack:
            popped.append(stack.pop())
            dequeued.append(queue.popleft())
    answer = {"stack": popped, "queue": dequeued}
    return (json.dumps(answer, separators=(",", ":")) + "\n").encode("ascii")
