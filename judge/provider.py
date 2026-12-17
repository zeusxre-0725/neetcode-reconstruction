"""Per-case execution contract. Handles are process-local and never serialized."""
from dataclasses import dataclass, field
import time
from typing import Callable, Literal, Protocol, get_args

LIMIT = 8192


class InfrastructureError(Exception):
    pass


class ConfigurationError(InfrastructureError):
    pass


class InvalidResponse(InfrastructureError):
    pass


class Unavailable(InfrastructureError):
    def __init__(self, message="provider unavailable", retry_after=1.0):
        super().__init__(message)
        self.retry_after = retry_after


class RateLimited(Unavailable):
    pass


class DeadlineExceeded(InfrastructureError):
    pass


ExecutionOutcome = Literal["completed", "runtime_error", "time_limit", "output_limit", "memory_limit"]


@dataclass(frozen=True)
class Result:
    outcome: ExecutionOutcome
    stdout: bytes = field(default=b"", repr=False)

    def __post_init__(self):
        if self.outcome not in get_args(ExecutionOutcome):
            raise InvalidResponse("invalid execution outcome")

    def poll(self, deadline: float) -> "Result":
        return self


@dataclass(frozen=True)
class Pending:
    delay: float = 1.0


class Execution(Protocol):
    def poll(self, deadline: float) -> Result | Pending: ...


class Provider(Protocol):
    def probe(self) -> None: ...

    def start(self, source: str, case_input: object, deadline: float) -> Execution: ...


def execute(provider: Provider, source: str, case_input: object, deadline: float,
            renew: Callable[[], bool]) -> Result:
    def check_deadline():
        if time.monotonic() >= deadline:
            raise DeadlineExceeded("execution deadline expired")

    check_deadline()
    handle = provider.start(source, case_input, deadline)
    for attempt in range(1, 21):
        check_deadline()  # Also covers time spent in start() or the previous renewal.
        state = handle.poll(deadline)
        check_deadline()
        if isinstance(state, Result):
            return state
        if attempt == 20:
            break
        delay = max(0.25, state.delay)
        if time.monotonic() + delay >= deadline:
            break
        time.sleep(delay)
        check_deadline()
        if not renew():
            raise InfrastructureError("lease unavailable")
    raise DeadlineExceeded("poll budget exhausted")
