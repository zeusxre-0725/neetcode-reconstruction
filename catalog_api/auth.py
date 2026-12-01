"""Browser-bound sign-in transactions and owner-scoped request dependencies."""
import base64
from collections.abc import Iterator
import hashlib
import hmac
import os
import re
import secrets
from typing import Annotated
from urllib.parse import urlsplit
from uuid import UUID, uuid4

from cryptography.fernet import Fernet, InvalidToken
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import JSONResponse, RedirectResponse
import httpx
import jwt
import psycopg
from psycopg.rows import dict_row

from .oidc import Provider, https_url, provider_http

router = APIRouter(prefix="/api/v1", tags=["Session"])
PRIVATE = {"Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer"}
SESSION = "__Host-session"
BINDING = "__Host-login"
COOKIE = {"secure": True, "httponly": True, "samesite": "lax", "path": "/"}
TOKEN = re.compile(r"[a-zA-Z0-9_-]{43}")
SLUG = "[a-z0-9]+(?:-[a-z0-9]+)*"
RETURN_PATH = re.compile(rf"/(?:roadmaps|me/history|tracks/{SLUG}(?:/map)?|exercises/{SLUG})?")


def failure(status, code):
    return HTTPException(status, code, headers=PRIVATE)


def learner_db() -> Iterator[psycopg.Connection]:
    dsn = os.getenv("LEARNER_DATABASE_URL")
    if not dsn:
        raise failure(503, "auth_unavailable")
    with psycopg.connect(dsn, row_factory=dict_row) as db:
        db.execute("SET LOCAL ROLE learner_app")
        yield db


Database = Annotated[psycopg.Connection, Depends(learner_db, scope="function")]


def origin():
    try:
        value = https_url(os.environ["APP_ORIGIN"])
        url = urlsplit(value)
        if url.path or url.query or value != "https://" + url.netloc:
            raise ValueError
        return value
    except (KeyError, ValueError):
        raise failure(503, "auth_unavailable") from None


def secret():
    try:
        key = os.environ["AUTH_SECRET"].encode("ascii")
        Fernet(key)
        return key
    except (KeyError, ValueError):
        raise failure(503, "auth_unavailable") from None


def provider():
    try:
        return Provider.configured(origin())
    except (KeyError, ValueError):
        raise failure(503, "auth_unavailable") from None


def safe_destination(value):
    if len(value) > 2048 or not value.isascii() or any(ord(c) < 32 or ord(c) == 127 for c in value):
        raise failure(400, "invalid_login")
    path = value.partition("?")[0]
    if not RETURN_PATH.fullmatch(path) or "#" in value or "\\" in value:
        raise failure(400, "invalid_login")
    return value


def digest(value):
    return hashlib.sha256(value.encode("ascii")).digest()


def csrf_token(value):
    return hmac.new(base64.urlsafe_b64decode(secret()), b"csrf\0" + value.encode("ascii"),
                    hashlib.sha256).hexdigest()


def session_cookie(request):
    value = request.cookies.get(SESSION, "")
    return value if TOKEN.fullmatch(value) else None


def require_cookie(request: Request):
    value = session_cookie(request)
    if not value:
        raise failure(401, "sign_in_required")
    return value


def lookup(db, token):
    return db.execute("""
        UPDATE learner.session AS s SET last_seen_at = now()
        FROM learner.account a WHERE s.account_id = a.id AND token_digest = %s
        AND revoked_at IS NULL AND expires_at > now()
        AND last_seen_at > now() - interval '24 hours'
        RETURNING a.id, a.display_name
    """, (digest(token),)).fetchone()


def current_owner(token: Annotated[str, Depends(require_cookie)], db: Database) -> UUID:
    user = lookup(db, token)
    if not user:
        raise failure(401, "sign_in_required")
    db.execute("SELECT set_config('learner.account_id', %s, true)", (str(user["id"]),))
    return UUID(str(user["id"]))


def write_owner(request: Request, owner: Annotated[UUID, Depends(current_owner)]) -> UUID:
    supplied = request.headers.getlist("x-csrf-token")
    if (request.headers.getlist("origin") != [origin()] or len(supplied) != 1
            or not supplied[0].isascii() or not hmac.compare_digest(supplied[0], csrf_token(session_cookie(request)))):
        raise failure(403, "csrf_failed")
    return owner


def session_db(request: Request):
    if session_cookie(request):
        yield from learner_db()
    else:
        # A public guest read needs no learner database.
        yield None


@router.get("/session")
def session(request: Request, db: Annotated[psycopg.Connection | None, Depends(session_db)]):
    token = session_cookie(request)
    if token:
        user = lookup(db, token)
        if user:
            return JSONResponse({"user": {"id": str(user["id"]), "displayName": user["display_name"]},
                                 "csrfToken": csrf_token(token)}, headers=PRIVATE)
    return JSONResponse({"user": None}, headers=PRIVATE)


@router.get("/auth/login")
def login(db: Database, returnTo: str = "/"):
    destination = safe_destination(returnTo)
    client = provider()
    cipher = Fernet(secret())
    state, binding, nonce, verifier = [secrets.token_urlsafe(32) for _ in range(4)]
    try:
        with provider_http() as http:
            url = client.authorize(http, state, nonce, verifier)
    except (httpx.HTTPError, KeyError, ValueError, TypeError, AttributeError):
        raise failure(503, "auth_unavailable") from None
    db.execute("DELETE FROM learner.login_flow WHERE expires_at <= now()")
    db.execute("""
        INSERT INTO learner.login_flow (state_digest, browser_binding_digest, nonce, pkce_verifier, return_path)
        VALUES (%s, %s, %s, %s, %s)
    """, (digest(state), digest(binding), nonce, cipher.encrypt(verifier.encode()).decode(), destination))
    response = RedirectResponse(url, 302, headers=PRIVATE)
    response.set_cookie(BINDING, binding, max_age=600, **COOKIE)
    return response


def account_for(db, issuer, subject, name):
    # Serialize concurrent first logins for this issuer/subject under READ COMMITTED.
    db.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s, 19))", (issuer + " " + subject,))
    row = db.execute("SELECT account_id FROM learner.identity WHERE issuer = %s AND subject = %s",
                     (issuer, subject)).fetchone()
    if row:
        db.execute("UPDATE learner.account SET display_name = %s WHERE id = %s", (name, row["account_id"]))
        return row["account_id"]
    owner = db.execute("INSERT INTO learner.account (display_name) VALUES (%s) RETURNING id", (name,)).fetchone()["id"]
    db.execute("INSERT INTO learner.identity (issuer, subject, account_id) VALUES (%s, %s, %s)",
               (issuer, subject, owner))
    return owner


def revoke(db, token):
    if token:
        db.execute("UPDATE learner.session SET revoked_at = now() WHERE token_digest = %s AND revoked_at IS NULL",
                   (digest(token),))


@router.get("/auth/callback")
def callback(request: Request, db: Database, state: str = "", code: str = "", error: str | None = None):
    binding = request.cookies.get(BINDING, "")
    if not TOKEN.fullmatch(state) or not TOKEN.fullmatch(binding):
        raise failure(400, "invalid_login")
    client = provider()
    cipher = Fernet(secret())
    flow = db.execute("""
        DELETE FROM learner.login_flow WHERE state_digest = %s AND browser_binding_digest = %s AND expires_at > now()
        RETURNING nonce, pkce_verifier, return_path
    """, (digest(state), digest(binding))).fetchone()
    if not flow:
        raise failure(400, "invalid_login")
    if error == "access_denied":
        response = RedirectResponse("/?login=cancelled", 303, headers=PRIVATE)
    else:
        try:
            if error is not None or not code or len(code) > 8192:
                raise ValueError
            verifier = cipher.decrypt(flow["pkce_verifier"].encode()).decode()
            with provider_http() as http:
                subject, name = client.identity(http, code, flow["nonce"], verifier)
        except (httpx.HTTPError, KeyError, ValueError, TypeError, AttributeError, InvalidToken, jwt.PyJWTError):
            # Return normally so deletion of even an unsuccessful bound transaction commits.
            response = JSONResponse({"error": {"code": "invalid_login", "message": "Restart sign-in.",
                                               "requestId": str(uuid4())}}, 400, headers=PRIVATE)
        else:
            owner = account_for(db, client.issuer, subject, name)
            revoke(db, session_cookie(request))
            token = secrets.token_urlsafe(32)
            db.execute("INSERT INTO learner.session (token_digest, account_id) VALUES (%s, %s)", (digest(token), owner))
            response = RedirectResponse(flow["return_path"], 303, headers=PRIVATE)
            response.set_cookie(SESSION, token, max_age=7 * 86400, **COOKIE)
    response.delete_cookie(BINDING, **COOKIE)
    return response


@router.post("/auth/logout", status_code=204)
def logout(request: Request, owner: Annotated[UUID, Depends(write_owner)], db: Database):
    revoke(db, session_cookie(request))
    response = Response(status_code=204, headers=PRIVATE)
    response.delete_cookie(SESSION, **COOKIE)
    return response
