"""Atomic publication of verified catalog manifests."""

import hashlib
import json
from pathlib import Path

from .manifest import DEFAULT_MANIFEST, ManifestError, load_manifest, validate_manifest


def prepare_manifest(manifest):
    validate_manifest(manifest)
    canonical = json.dumps(manifest, sort_keys=True, ensure_ascii=True, separators=(",", ":"))
    digest = hashlib.sha256(canonical.encode("ascii")).hexdigest()
    return canonical, digest


def publish(connection, manifest):
    """Verify the exercise and commit its complete catalog transition together."""
    _publish_verified(connection, prepare_manifest(manifest))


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
