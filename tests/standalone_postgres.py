"""Disposable single-process PostgreSQL adapter for a sandbox without sockets."""

from contextlib import contextmanager
import json
from pathlib import Path
import re
import shutil
import subprocess

import pytest
import uvloop
from fastapi.testclient import TestClient
from psycopg import sql

from catalog_api.main import app, snapshot
from publisher import publish

SOURCE = Path.cwd()
BIN = Path(subprocess.check_output(["pg_config", "--bindir"], text=True).strip())


class Rows(list):
    def fetchall(self):
        return self

    def fetchone(self):
        return self[0] if self else None


class Standalone:
    multi_session = False

    def __init__(self, directory):
        self.directory = directory

    def run(self, statement):
        script = re.sub(r"\n[ \t]*\n(?:[ \t]*\n)*", "\n", statement).strip()
        result = subprocess.run([str(BIN / "postgres"), "--single", "-j", "-D", self.directory, "postgres"],
                                input=script + ";\n\n", text=True, capture_output=True, timeout=15)
        if result.returncode or re.search(r"\b(ERROR|FATAL|PANIC):", result.stderr):
            messages = re.findall(r"(?:ERROR|FATAL|PANIC):\s*(.*)", result.stderr)
            raise RuntimeError(messages[:1] or result.stderr[:256])
        return result.stdout

    def select(self, query, role=False):
        query = query.strip().rstrip(";")
        wrapped = ("SELECT encode(convert_to(coalesce(json_agg(r)::text, '[]'), 'UTF8'), 'hex')"
                   " AS payload FROM (" + query + ") AS r")
        if role:
            wrapped = ("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SET LOCAL ROLE catalog_reader; "
                       + wrapped + "; COMMIT;")
        output = self.run(wrapped)
        match = re.search(r'payload = "([a-fA-F0-9]+)"', output)
        if not match:
            raise RuntimeError(f"Missing result value: {output[:300]}")
        return Rows(json.loads(bytes.fromhex(match[1])))

    def scalar(self, query):
        return next(iter(self.select(query)[0].values()))

    def execute(self, statement):
        return self.run(statement)

    def migrate(self):
        self.run((SOURCE / "migrations" / "001_catalog.sql").read_text())

    def publish(self, manifest):
        # Record the publisher's bound statements for a single transaction on stdin.
        statements = []

        class Recorder:
            @contextmanager
            def transaction(self):
                yield

            def execute(self, statement, params=()):
                values = iter(params)
                statement = re.sub("%s", lambda _: sql.Literal(next(values)).as_string(), statement)
                statements.append(statement.rstrip().rstrip(";") + ";")

        publish(Recorder(), manifest)
        self.run("BEGIN;\n" + "\n".join(statements) + "\nCOMMIT;")

    def stage(self, slug, position):
        self.run(sql.SQL("""
            BEGIN;
            INSERT INTO catalog.problem(slug) VALUES ({slug});
            INSERT INTO catalog.track_problem(track_id, topic_id, problem_id, position)
            SELECT t.id, tt.topic_id, p.id, {position} FROM catalog.track t
            JOIN catalog.track_topic tt ON tt.track_id=t.id CROSS JOIN catalog.problem p
            WHERE t.slug='sensor-basics' AND p.slug={slug};
            COMMIT;
        """).format(slug=sql.Literal(slug),position=sql.Literal(position)).as_string())


class Reader:
    def __init__(self, db):
        self.db = db

    def execute(self, query, params=None):
        if params is None:
            bound = query
        elif isinstance(params, dict):
            bound = re.sub(r"%\((\w+)\)s", lambda match: sql.Literal(params[match[1]]).as_string(), query)
        else:
            values = iter(params)
            bound = re.sub("%s", lambda _: sql.Literal(next(values)).as_string(), query)
        return self.db.select(bound, role=True)


@pytest.fixture(scope="session")
def empty_cluster(tmp_path_factory):
    path = tmp_path_factory.mktemp("postgres") / "template"
    subprocess.run([str(BIN / "initdb"), "-D", path, "-A", "trust", "--no-sync",
                    "--locale=C", "--encoding=UTF8"], capture_output=True, check=True, timeout=30)
    return path


@pytest.fixture
def standalone_db(empty_cluster, tmp_path, seed_catalog, manifest):
    path = tmp_path / "data"
    shutil.copytree(empty_cluster, path)
    database = Standalone(path)
    database.migrate()
    if seed_catalog:
        database.publish(manifest)
    return database


@pytest.fixture
def standalone_client(standalone_db, monkeypatch):
    monkeypatch.setenv("CATALOG_DATABASE_URL", "postgresql:///standalone")
    monkeypatch.setenv("CATALOG_CURSOR_SECRET", "catalogue-integration-secret")
    app.dependency_overrides[snapshot] = lambda: Reader(standalone_db)
    try:
        with TestClient(app, backend_options={"loop_factory": uvloop.new_event_loop}) as client:
            yield client
    finally:
        app.dependency_overrides.pop(snapshot, None)


class LearnerConnection:
    """Exercise a single learner statement as its actual RLS role in standalone PG."""
    def __init__(self, db, account_id):
        self.db = db
        self.account_id = account_id

    def execute(self, query, params=()):
        if isinstance(params, dict):
            bound = re.sub(r"%\((\w+)\)s", lambda m: sql.Literal(params[m[1]]).as_string(), query)
        else:
            values = iter(params)
            bound = re.sub("%s", lambda _: sql.Literal(next(values)).as_string(), query)
        if re.match(r"\s*(INSERT|DELETE|UPDATE)\b", bound, re.I) and not re.search(r"\bRETURNING\b", bound, re.I):
            bound += " RETURNING 1"
        script = sql.SQL("BEGIN; SET LOCAL ROLE learner_app; SELECT set_config('learner.account_id',{},true);"
                         "WITH result AS (").format(sql.Literal(str(self.account_id))).as_string()
        output = self.db.run(script + bound + ") SELECT encode(convert_to(coalesce(json_agg(result)::text,'[]'),"
                             "'UTF8'),'hex') AS payload FROM result; COMMIT;")
        match = re.search(r'payload = "([a-fA-F0-9]+)"', output)
        if match is None:
            raise RuntimeError("Missing result from learner query")
        return Rows(json.loads(bytes.fromhex(match[1])))
