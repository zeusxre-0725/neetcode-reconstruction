"""Authenticate a keyset position together with its query and catalog snapshot."""

import base64
import binascii
import hashlib
import hmac
import json


class InvalidCursor(ValueError):
    pass


class CatalogChanged(ValueError):
    pass


def query_binding(*parts: str | None) -> str:
    data = json.dumps(parts, separators=(",", ":")).encode()
    return hashlib.sha256(data).hexdigest()


def encode(secret: bytes, binding: str, version: str | int, position: list) -> str:
    data = json.dumps([binding, version, position], separators=(",", ":")).encode()
    signature = hmac.digest(secret, data, "sha256")
    return base64.urlsafe_b64encode(signature + data).rstrip(b"=").decode("ascii")


def decode(secret: bytes, token: str, binding: str, version: str | int) -> list:
    try:
        encoded = token.encode("ascii")
        raw = base64.b64decode(encoded + b"=" * (-len(encoded) % 4), altchars=b"-_", validate=True)
    except (UnicodeError, binascii.Error) as exc:
        raise InvalidCursor from exc

    signature, data = raw[:32], raw[32:]
    if (
        base64.urlsafe_b64encode(raw).rstrip(b"=") != encoded
        or not hmac.compare_digest(signature, hmac.digest(secret, data, "sha256"))
    ):
        raise InvalidCursor

    # Only this service emits authenticated payloads for this key.
    cursor_binding, cursor_version, position = json.loads(data)
    if binding != cursor_binding:
        raise InvalidCursor
    if version != cursor_version:
        raise CatalogChanged
    return position
