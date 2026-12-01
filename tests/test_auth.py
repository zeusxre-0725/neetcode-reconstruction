from fastapi import FastAPI
from fastapi.testclient import TestClient
import pytest


def test_guest_session_without_identity_configuration(monkeypatch):
    from catalog_api import auth

    monkeypatch.delenv("LEARNER_DATABASE_URL", raising=False)
    monkeypatch.delenv("AUTH_SECRET", raising=False)
    app = FastAPI()
    app.include_router(auth.router)
    import os
    options = {}
    if os.getenv("CATALOG_STANDALONE"):
        import uvloop
        options["loop_factory"] = uvloop.new_event_loop
    with TestClient(app, backend_options=options) as client:
        response = client.get("/api/v1/session")
        assert response.status_code == 200
        assert response.json() == {"user": None}
        assert response.headers["cache-control"] == "private, no-store"
        assert client.get("/api/v1/auth/login").status_code == 503
        assert client.post("/api/v1/auth/logout").status_code == 401


@pytest.fixture
def signed_provider(monkeypatch):
    """A confidential synthetic provider with a real signing key and PKCE exchange."""
    import base64
    import hashlib
    import time
    from urllib.parse import parse_qs

    import httpx
    import jwt
    from cryptography.fernet import Fernet
    from cryptography.hazmat.primitives.asymmetric import rsa

    from catalog_api import auth

    issuer = "https://identity.example"
    origin = "https://app.example"
    for key, value in {"APP_ORIGIN": origin, "OIDC_ISSUER": issuer, "OIDC_CLIENT_ID": "app",
                       "OIDC_CLIENT_SECRET": "test-secret", "AUTH_SECRET": Fernet.generate_key().decode()}.items():
        monkeypatch.setenv(key, value)
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    jwk = jwt.algorithms.RSAAlgorithm.to_jwk(key.public_key(), as_dict=True)
    transaction = {}

    def handle(request):
        if request.url.path == "/.well-known/openid-configuration":
            payload = {"issuer": issuer, "token_endpoint": issuer + "/token",
                       "authorization_endpoint": issuer + "/sign-in", "jwks_uri": issuer + "/keys"}
        elif request.url.path == "/keys":
            payload = {"keys": [dict(jwk, kid="local", use="sig")]}
        else:
            form = parse_qs(request.read().decode())
            assert request.url == issuer + "/token" and request.method == "POST"
            assert request.headers["authorization"] == "Basic " + base64.b64encode(b"app:test-secret").decode()
            assert form["code"] == ["code"] and form["grant_type"] == ["authorization_code"]
            assert form["redirect_uri"] == [origin + "/api/v1/auth/callback"]
            challenge = base64.urlsafe_b64encode(hashlib.sha256(form["code_verifier"][0].encode()).digest())
            assert challenge.rstrip(b"=").decode() == transaction["challenge"]
            claims = {"iss": issuer, "sub": "account-1", "iat": int(time.time()), "exp": int(time.time()) + 120,
                      "aud": "app", "nonce": transaction["nonce"], "name": "Alex"}
            claims.update(transaction.get("changes", {}))
            payload = {"token_type": "Bearer", "access_token": "unused",
                       "id_token": jwt.encode(claims, key, algorithm="RS256", headers={"kid": "local"})}
        return httpx.Response(200, json=payload)

    monkeypatch.setattr(auth, "provider_http", lambda: httpx.Client(transport=httpx.MockTransport(handle)))
    return transaction


@pytest.fixture
def login_browser(db, monkeypatch, signed_provider):
    import os
    from pathlib import Path
    from uuid import uuid4

    from catalog_api import auth

    migration = Path("migrations/002_identity.sql").read_text()
    db.execute(migration)
    db.execute(migration)
    app = FastAPI()
    app.include_router(auth.router)
    options = {}
    if os.getenv("CATALOG_STANDALONE"):
        from standalone_postgres import LearnerConnection
        import uvloop
        options["loop_factory"] = uvloop.new_event_loop
        def connection():
            return LearnerConnection(db, uuid4())
        app.dependency_overrides.update({auth.learner_db: connection, auth.session_db: connection})
    else:
        monkeypatch.setenv("LEARNER_DATABASE_URL", db.dsn)
    with TestClient(app, base_url="https://app.example", backend_options=options, follow_redirects=False) as browser:
        yield browser


def begin(browser, transaction):
    from urllib.parse import parse_qs, urlsplit
    response = browser.get("/api/v1/auth/login", params={"returnTo": "/exercises/quiet-spell?lang=python"})
    assert response.status_code == 302
    assert response.headers["cache-control"] == "private, no-store"
    cookie = response.headers["set-cookie"]
    assert "__Host-login=" in cookie and "HttpOnly" in cookie and "Secure" in cookie and "SameSite=lax" in cookie
    location = urlsplit(response.headers["location"])
    query = parse_qs(location.query)
    assert location.netloc == "identity.example" and location.path == "/sign-in"
    assert query["response_type"] == ["code"] and query["code_challenge_method"] == ["S256"]
    transaction.update(nonce=query["nonce"][0], challenge=query["code_challenge"][0])
    return {"state": query["state"][0], "code": "code"}


def test_login_rotation_replay_logout(login_browser, signed_provider, db):
    browser = login_browser
    callback = "/api/v1/auth/callback"
    assert browser.get("/api/v1/auth/login", params={"returnTo": "//evil.example"}).status_code == 400
    params = begin(browser, signed_provider)
    binding = browser.cookies.get("__Host-login")
    browser.cookies.clear()
    assert browser.get(callback, params=params).status_code == 400
    browser.cookies.set("__Host-login", binding, domain="app.example", path="/")
    completed = browser.get(callback, params=params)
    assert completed.status_code == 303 and completed.headers["location"] == "/exercises/quiet-spell?lang=python"
    session = browser.get("/api/v1/session").json()
    assert session["user"]["displayName"] == "Alex" and session["csrfToken"]
    old_token = browser.cookies.get("__Host-session")
    assert db.scalar("SELECT count(*) FROM learner.login_flow") == 0
    assert browser.get(callback, params=params).status_code == 400
    params = begin(browser, signed_provider)
    assert browser.get(callback, params=params).status_code == 303
    rotated = browser.get("/api/v1/session").json()
    assert session["user"] == rotated["user"] and session["csrfToken"] != rotated["csrfToken"]
    assert db.scalar("SELECT count(*) FROM learner.account") == 1
    logout = "/api/v1/auth/logout"
    assert browser.post(logout, headers={"Origin": "https://app.example"}).status_code == 403
    assert browser.post(logout, headers={"X-CSRF-Token": rotated["csrfToken"], "Origin": "https://other.example"}).status_code == 403
    assert browser.post(logout, headers={"X-CSRF-Token": rotated["csrfToken"], "Origin": "https://app.example"}).status_code == 204
    assert browser.get("/api/v1/session").json() == {"user": None}
    browser.cookies.set("__Host-session", old_token, domain="app.example", path="/")
    assert browser.get("/api/v1/session").json() == {"user": None}
    assert db.scalar("SELECT count(*) FROM learner.session WHERE revoked_at IS NULL") == 0


@pytest.mark.parametrize("changes", [{"nonce": "other"}, {"iss": "https://other.example"},
                                      {"aud": "other"}, {"exp": 1}, {"azp": "other"}])
def test_invalid_signed_identity_consumes_transaction(login_browser, signed_provider, changes, db):
    params = begin(login_browser, signed_provider)
    signed_provider["changes"] = changes
    response = login_browser.get("/api/v1/auth/callback", params=params)
    assert response.status_code == 400 and response.json()["error"]["code"] == "invalid_login"
    assert db.scalar("SELECT count(*) FROM learner.login_flow") == 0
    assert db.scalar("SELECT count(*) FROM learner.session") == 0


def test_cancelled_login(login_browser, signed_provider, db):
    params = begin(login_browser, signed_provider)
    response = login_browser.get("/api/v1/auth/callback", params={"state": params["state"], "error": "access_denied"})
    assert response.status_code == 303 and response.headers["location"] == "/?login=cancelled"
    assert db.scalar("SELECT count(*) FROM learner.login_flow") == 0


@pytest.mark.parametrize("expired", ["last_seen_at = now() - interval '25 hours'", "expires_at = now()"])
def test_expired_session_is_guest_and_cannot_write(login_browser, signed_provider, db, expired):
    params = begin(login_browser, signed_provider)
    assert login_browser.get("/api/v1/auth/callback", params=params).status_code == 303
    db.execute("UPDATE learner.session SET " + expired)
    assert login_browser.get("/api/v1/session").json() == {"user": None}
    assert login_browser.post("/api/v1/auth/logout").status_code == 401


def test_expired_login_flow(db, login_browser, signed_provider):
    params = begin(login_browser, signed_provider)
    db.execute("UPDATE learner.login_flow SET expires_at = now()")
    assert login_browser.get("/api/v1/auth/callback", params=params).status_code == 400
    params = begin(login_browser, signed_provider)
    assert db.scalar("SELECT count(*) FROM learner.login_flow") == 1


def test_concurrent_first_login_reuses_one_account(db):
    if not db.multi_session:
        pytest.skip("requires concurrent PostgreSQL connections")
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier
    from pathlib import Path

    import psycopg
    from psycopg.rows import dict_row
    from catalog_api.auth import account_for

    db.execute(Path("migrations/002_identity.sql").read_text())
    barrier = Barrier(2)

    def login(_):
        with psycopg.connect(db.dsn, row_factory=dict_row) as conn:
            conn.execute("SET LOCAL ROLE learner_app")
            barrier.wait(5)
            return account_for(conn, "https://identity.example", "account-1", "Alex")

    with ThreadPoolExecutor(max_workers=2) as pool:
        first, second = pool.map(login, range(2))
    assert first == second
    assert db.scalar("SELECT count(*) FROM learner.account") == 1
