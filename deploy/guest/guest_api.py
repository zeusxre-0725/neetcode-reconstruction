"""Guest-only ASGI entry point. Never run the unrestricted app on this host."""
import os
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parent
sys.path[:0] = [str(ROOT), str(ROOT / "packages")]

import psycopg
from psycopg.conninfo import conninfo_to_dict
import uvicorn
from catalog_api.main import app

SLUG = r"[a-z0-9]+(?:-[a-z0-9]+)*"
PUBLIC = re.compile(rf"/api/v1/(?:session|tracks(?:/{SLUG}(?:/problems)?)?|problems/{SLUG}(?:/editorial)?)")
HEADERS = {b"accept", b"if-none-match", b"host"}


async def guest(scope, receive, send):
    if scope["type"] == "lifespan":
        return await app(scope, receive, send)
    if scope["type"] == "websocket":
        return await send({"type": "websocket.close", "code": 1008})
    path = scope["path"]
    if (scope["method"] != "GET" or not PUBLIC.fullmatch(path)
            or scope.get("raw_path") != path.encode("ascii")):
        await send({"type": "http.response.start", "status": 403,
                    "headers": [(b"cache-control", b"no-store")]})
        return await send({"type": "http.response.body", "body": b""})
    # In particular, even a valid session cookie must never reach session_db.
    public = dict(scope, headers=[h for h in scope["headers"] if h[0].lower() in HEADERS])
    await app(public, receive, send)


def preflight():
    forbidden = ("FIELDWORK_MOCK", "LEARNER_DATABASE_URL", "AUTH_SECRET",
                 "APP_ORIGIN", "PUBLISH_DATABASE_URL", "DATABASE_URL", "API_INTERNAL_URL")
    if any(k in forbidden or k.startswith(("JUDGE_", "OIDC_", "PG")) for k in os.environ):
        raise ValueError("unexpected environment")
    if len(os.environ["CATALOG_CURSOR_SECRET"]) < 32:
        raise ValueError("missing cursor key")
    dsn = os.environ["CATALOG_DATABASE_URL"]
    options = conninfo_to_dict(dsn)
    if (options.keys() - {"host", "port", "dbname", "user"}
            or not options["host"].startswith("/") or "," in options["host"]
            or options["user"] != "fieldwork_api" or options["dbname"] != "fieldwork_guest"):
        raise ValueError("expected local peer database")
    with psycopg.connect(dsn, connect_timeout=4) as db:
        ok, = db.execute("""
            SELECT current_user='fieldwork_api' AND current_database()='fieldwork_guest'
              AND NOT (rolsuper OR rolcreatedb OR rolcreaterole OR rolbypassrls OR rolreplication)
              AND pg_has_role(current_user,'catalog_reader','MEMBER')
              AND NOT EXISTS (SELECT FROM pg_roles r WHERE r.rolname NOT IN (current_user,'catalog_reader')
                              AND pg_has_role(current_user,r.oid,'MEMBER'))
              AND NOT EXISTS (SELECT FROM pg_namespace WHERE nspname IN ('learner','judge')
                              OR (nspname IN ('catalog','judge_private')
                                  AND has_schema_privilege(current_user,oid,'USAGE')))
              AND NOT has_database_privilege(current_database(),'CREATE')
            FROM pg_roles WHERE rolname=current_user
        """).fetchone()
        if not ok:
            raise ValueError("unexpected database privileges or schema")
        db.execute("SET LOCAL ROLE catalog_reader")
        if not db.execute("SELECT 1 FROM catalog_read.tracks LIMIT 1").fetchone():
            raise ValueError("no published catalog")


if __name__ == "__main__":
    try:
        preflight()
    except Exception:
        sys.exit("Guest preflight failed. Check environment, local role and synthetic publication.")
    uvicorn.run(guest, host="127.0.0.1", port=8000, workers=1, proxy_headers=False,
                access_log=False, log_config=None, log_level="critical", ws="none")
