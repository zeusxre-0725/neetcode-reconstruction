"""Each test gets a newly created database and a separate API login."""
import os
import secrets
from pathlib import Path
from uuid import uuid4

import psycopg
import pytest
from fastapi.testclient import TestClient
from psycopg import sql
from psycopg.conninfo import make_conninfo

from catalog_api.main import app
from publisher import load_manifest, publish

pytest_plugins = ("standalone_postgres",) if os.getenv("CATALOG_STANDALONE") else ()

MIGRATION = Path(__file__).resolve().parents[1] / "migrations/001_catalog.sql"


@pytest.fixture
def manifest():
    return load_manifest()


@pytest.fixture
def dispatch():
    return load_manifest(Path(__file__).resolve().parents[1] / "publisher/dispatch-order.json")


class Database:
    multi_session = True

    def __init__(self, dsn):
        self.dsn = dsn

    def execute(self, query):
        with psycopg.connect(self.dsn, autocommit=True) as conn:
            conn.execute(query)

    def migrate(self):
        self.execute(MIGRATION.read_text())

    def publish(self, manifest):
        with psycopg.connect(self.dsn, autocommit=True) as conn:
            publish(conn, manifest)

    def scalar(self, query):
        with psycopg.connect(self.dsn) as conn:
            return conn.execute(query).fetchone()[0]

    def stage(self, slug, position):
        with psycopg.connect(self.dsn) as conn:
            pid = conn.execute("INSERT INTO catalog.problem(slug) VALUES (%s) RETURNING id", (slug,)).fetchone()[0]
            conn.execute("""INSERT INTO catalog.track_problem(track_id, topic_id, problem_id, position)
                            SELECT track_id, topic_id, %s, %s FROM catalog.track_topic LIMIT 1""", (pid, position))


@pytest.fixture
def seed_catalog():
    return True


@pytest.fixture
def db(request, manifest, monkeypatch, seed_catalog):
    if os.getenv("CATALOG_STANDALONE"):
        yield request.getfixturevalue("standalone_db")
        return
    admin = os.getenv("CATALOG_TEST_ADMIN_DSN")
    if not admin:
        pytest.fail("Set CATALOG_TEST_ADMIN_DSN to a disposable PostgreSQL cluster administrator DSN")
    name = "catalog_test_" + uuid4().hex
    login = name + "_api"
    password = secrets.token_hex(24)
    with psycopg.connect(admin, autocommit=True) as control:
        control.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(name)))
        try:
            database = Database(make_conninfo(admin, dbname=name))
            database.migrate()
            if seed_catalog:
                database.publish(manifest)
            control.execute(sql.SQL("CREATE ROLE {} LOGIN PASSWORD {} IN ROLE catalog_reader").format(
                sql.Identifier(login), sql.Literal(password)))
            monkeypatch.setenv("CATALOG_DATABASE_URL", make_conninfo(admin, dbname=name, user=login, password=password))
            yield database
        finally:
            control.execute(sql.SQL("DROP DATABASE {} WITH (FORCE)").format(sql.Identifier(name)))
            control.execute(sql.SQL("DROP ROLE IF EXISTS {}").format(sql.Identifier(login)))


@pytest.fixture
def client(db, request, monkeypatch):
    if os.getenv("CATALOG_STANDALONE"):
        yield request.getfixturevalue("standalone_client")
        return
    monkeypatch.setenv("CATALOG_CURSOR_SECRET", "test-only-key")
    with TestClient(app) as http:
        yield http
