"""Atomic publication of verified catalog manifests."""

import hashlib
import json
from pathlib import Path

from .manifest import DEFAULT_MANIFEST, ManifestError, load_manifest, validate_manifest


class PublicationError(RuntimeError):
    """Public failure without SQL diagnostics or fixture data."""


_REVISION_CONFLICTS = (
    "a different or staged revision already uses this version",
    "new revision must be newer than the published versions",
)


def prepare_manifest(manifest):
    validate_manifest(manifest)
    canonical = json.dumps(manifest, sort_keys=True, ensure_ascii=True, separators=(",", ":"))
    digest = hashlib.sha256(canonical.encode("ascii")).hexdigest()
    return canonical, digest


def publish(connection, manifest):
    """Verify the exercise and commit its complete catalog transition together."""
    payload = prepare_manifest(manifest)
    import psycopg

    try:
        return _publish_verified(connection, payload)
    except psycopg.Error as error:
        # Preserve fixed revision conflict reasons only. Never echo arbitrary
        # trigger messages, query parameters, DETAIL, HINT or CONTEXT.
        message = "database publication failed"
        for reason in _REVISION_CONFLICTS:
            if error.sqlstate == "P0001" and error.diag.message_primary == reason:
                message = reason
                break
    # Raise outside the handler so even __context__ cannot expose the original.
    raise PublicationError(message)


def _publish_verified(connection, payload):
    body = Path(__file__).with_name("publish.sql").read_text(encoding="utf-8")
    with connection.transaction():
        # Every catalog writer takes this lock. Acquire it before checking for
        # replay so concurrent first-time publishes see each other's changes.
        connection.execute("SELECT singleton FROM catalog.writer_lock WHERE singleton FOR UPDATE")
        connection.execute(
            "SELECT length(set_config('publisher.manifest', %s, true)), "
            "length(set_config('publisher.digest', %s, true))",
            payload,
        )
        connection.execute(body)
