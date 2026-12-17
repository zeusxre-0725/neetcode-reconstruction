"""Guest release gates. Use only on an isolated approved guest deployment."""
import argparse
import http.client
import json
import ssl
import time
from pathlib import Path

HOST = "guest.fieldwork.test"
MARKER = "synthetic-d1-log-check"
PUBLIC = ("session", "tracks", "tracks/sensor-basics", "tracks/sensor-basics/problems",
          "problems/quiet-spell", "problems/quiet-spell/editorial")
BLOCKED = ("auth/login", "auth/callback?code=" + MARKER, "auth/logout", "me/executions",
           "me/drafts/anything/python", "me/tracks/sensor-basics/progress",
           "executions", "executions/", "executions/anything/source", "unknown")
METHODS = ("GET", "HEAD", "POST", "PUT", "DELETE", "PATCH", "OPTIONS", "TRACE")


def tls(ca, cert=None, key=None):
    ctx = ssl.create_default_context(cafile=ca)
    if cert:
        ctx.load_cert_chain(cert, key)
    return ctx


def request(port, method, path, context=None, address=HOST):
    conn = http.client.HTTPConnection(address if context else "127.0.0.1", port, timeout=8)
    try:
        if context:
            conn.connect()
            conn.sock = context.wrap_socket(conn.sock, server_hostname=HOST)
        headers = {"Host": HOST, "Cookie": "__Host-session=" + "a" * 43 + "; fieldwork-theme=dark",
                   "Authorization": "Bearer " + MARKER, "X-HTTP-Method-Override": "POST"}
        conn.request(method, path, headers=headers)
        r = conn.getresponse()
        body = r.read()
        if r.getheader("set-cookie") or MARKER.encode() in body:
            raise RuntimeError("Unexpected identity or reflected diagnostic marker")
        return r.status, body
    finally:
        conn.close()


def check(port, context=None, address=HOST):
    def probe(method, path, expected=(200,)):
        code, body = request(port, method, path, context, address)
        if code not in expected:
            raise RuntimeError(f"{port} {method} {path.split('?')[0]} returned {code}")
        return body

    for resource in PUBLIC:
        value = json.loads(probe("GET", "/api/v1/" + resource))
        if resource == "session" and value != {"user": None}:
            raise RuntimeError("Guest session required")
        if resource == "tracks" and not value["items"]:
            raise RuntimeError("Missing catalog")
    def deny(method, resource):
        path = "/api/v1/" + resource
        # Loopback Next generates an empty OPTIONS response and canonicalizes
        # trailing slashes before its catch-all handler. Neither calls the API.
        if port == 3000 and resource.endswith("/"):
            probe(method, path, (308, 400, 405))
            return
        if port == 3000 and method == "TRACE":
            # Next's Fetch adapter rejects TRACE before the route handler.
            body = probe(method, path, (400, 403, 405, 500))
            if body.strip() not in (b"", b"Internal Server Error"):
                raise RuntimeError("Unexpected TRACE response content")
            return
        if port == 3000 and method == "OPTIONS":
            if probe(method, path, (204, 403, 405)):
                raise RuntimeError("Unexpected OPTIONS body")
            return
        probe(method, path, (400, 403, 405))

    for resource in BLOCKED:
        for method in METHODS:
            deny(method, resource)
    for method in METHODS[1:]:
        deny(method, "tracks")
    if port != 3000:
        for path in ("/api/v1/%65xecutions", "/api/v1//executions", "/api/v1/tracks/../executions",
                     "/api/v1/executions%2f", "/api/v1/%73ession", "/api/v1/tracks/"):
            probe("GET", path, (400, 403))
    if port == 8000:
        for path in ("/docs", "/redoc", "/openapi.json"):
            probe("GET", path, (403,))
    else:
        for path in ("/dashboard", "/learn", "/learn/variables", "/exercises/quiet-spell",
                     "/monaco/editor.js", "/monaco/purify.es.mjs"):
            page = probe("GET", path)
            if b"Development mock API" in page or b"Workspace unavailable" in page:
                raise RuntimeError("Unexpected development or unavailable page")
        for path in ("/dev/components", "/learn/missing"):
            probe("GET", path, (404,))
    print(f"PASS port {port} guest reads, identity isolation and denial matrix")


def deny_client(context, address=HOST):
    try:
        status, _ = request(8443, "GET", "/learn", context, address)
    except ssl.SSLCertVerificationError:
        raise
    except ssl.SSLError:
        return
    if status not in (400, 403):
        raise RuntimeError("Unapproved client reached the origin")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--internal", action="store_true")
    group.add_argument("--reviewer", type=Path, help="Directory with server-ca.crt, client.crt, client.key")
    options = parser.parse_args()
    if options.internal:
        check(8000)
        check(3000)
    else:
        folder = options.reviewer
        ca = folder / "server-ca.crt"
        deny_client(tls(ca))
        time.sleep(1)
        check(8443, tls(ca, folder / "client.crt", folder / "client.key"))
