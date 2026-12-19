"""Only reviewed Python code supplies validators and references."""

from collections.abc import Callable
from dataclasses import dataclass
from types import MappingProxyType

from . import dispatch_order, reference
from .validation import ManifestError
from .validators import dispatch_order as dispatch_checks, quiet_spell


@dataclass(frozen=True, slots=True)
class TrustedExercise:
    slug: str
    reference_id: str
    validate_input: Callable[[object, str], None]
    validate_output: Callable[[dict, object, str], None]
    reference_output: Callable[[bytes], bytes]


def build_registry(*exercises):
    by_slug = {exercise.slug: exercise for exercise in exercises}
    references = {exercise.reference_id for exercise in exercises}
    if len(by_slug) != len(exercises) or len(references) != len(exercises):
        raise ValueError("duplicate trusted exercise or reference")
    return MappingProxyType(by_slug)


EXERCISES = build_registry(
    TrustedExercise("quiet-spell", "quiet-spell", quiet_spell.validate_input,
                    quiet_spell.validate_output, reference.reference_output),
    TrustedExercise("dispatch-order", "dispatch-order", dispatch_checks.validate_input,
                    dispatch_checks.validate_output, dispatch_order.reference_output),
)


def resolve(slug, reference_id):
    exercise = EXERCISES.get(slug)
    if exercise is None or exercise.reference_id != reference_id:
        raise ManifestError("unknown or unauthorized trusted reference")
    return exercise
