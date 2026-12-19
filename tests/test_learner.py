"""Exercise HTTP state changes against PostgreSQL, with a chosen authenticated owner."""
import os
from pathlib import Path
from uuid import UUID, uuid4

import psycopg
import pytest
from psycopg import sql
from psycopg.rows import dict_row

from catalog_api.auth import current_owner, learner_db, write_owner
from catalog_api.main import app

BASE = "/api/v1"


@pytest.fixture
def accounts(db, client):
    for path in sorted(Path("migrations").glob("*.sql"))[1:]:
        db.execute(path.read_text())
    users = [uuid4(), uuid4()]
    db.execute(sql.SQL("INSERT INTO learner.account(id,display_name) VALUES ({},'One'),({},'Two')").format(
        *(sql.Literal(v) for v in users)).as_string())
    active = [users[0]]

    def connection():
        with psycopg.connect(db.dsn, row_factory=dict_row) as conn:
            conn.execute("SET LOCAL ROLE learner_app")
            conn.execute("SELECT set_config('learner.account_id',%s,true)", (str(active[0]),))
            yield conn

    def standalone():
        from standalone_postgres import LearnerConnection
        return LearnerConnection(db, active[0])

    app.dependency_overrides.update({current_owner:lambda: active[0], write_owner:lambda: active[0],
                                     learner_db:standalone if os.getenv("CATALOG_STANDALONE") else connection})
    try:
        yield active, users
    finally:
        for dep in (current_owner, write_owner, learner_db):
            app.dependency_overrides.pop(dep, None)


def test_draft_lifecycle_and_owner_isolation(client, accounts):
    active, users = accounts
    exercise = client.get(BASE + "/problems/quiet-spell").json()
    path = f"{BASE}/me/drafts/{exercise['revisionId']}/python"
    history = f"{BASE}/me/problems/{exercise['id']}/drafts"
    assert client.get(path).status_code == 404
    assert client.put(path, json={"source":"old"}).status_code == 428
    created = client.put(path, headers={"If-None-Match":"*"}, json={"source":"one"})
    assert created.status_code == 201 and created.headers["etag"] == '"1"'
    assert client.put(path, headers={"If-None-Match":"*"}, json={"source":"lost"}).status_code == 412
    for code in ("two", "three"):
        got = client.get(path)
        saved = client.put(path, headers={"If-Match":got.headers["etag"]}, json={"source":code})
        assert saved.status_code == 200 and saved.json()["source"] == code
    assert client.put(path, headers={"If-Match":'"1"'}, json={"source":"stale"}).status_code == 412
    assert client.get(path).json()["source"] == "three"
    assert client.get(history).json()["items"][0]["revisionId"] == exercise["revisionId"]
    assert client.get(path).headers["cache-control"] == "private, no-store"
    active[0] = users[1]
    assert client.get(path).status_code == 404 and client.get(history).json()["items"] == []
    assert client.put(path, headers={"If-Match":'"3"'}, json={"source":"foreign"}).status_code == 412
    assert client.put(path, headers={"If-None-Match":"*"}, json={"source":"independent"}).status_code == 201
    assert client.put(path, headers={"If-Match":'"1"'}, json={"source":"x"*32769}).status_code == 413
    assert client.put(f"{BASE}/me/drafts/{uuid4()}/python", headers={"If-None-Match":"*"},
                      json={"source":"missing"}).status_code == 404


def test_guest_cannot_save(client):
    response = client.put(f"{BASE}/me/drafts/{uuid4()}/python", headers={"If-None-Match":"*"}, json={"source":"x"})
    assert response.status_code == 401


@pytest.mark.parametrize("protocol", [1, 2])
def test_execution_workflow_and_shared_credit(client, accounts, db, protocol):
    """Drive real API/queue transitions. The test controller supplies fixed verdicts."""
    active, users = accounts
    exercise = client.get(BASE + "/problems/quiet-spell").json()
    image = "runtime/python@sha256:" + "e" * 64
    draft = {"revisionId":exercise["revisionId"], "language":"python", "source":"print(0)"}
    progress = BASE + "/me/tracks/sensor-basics/progress"

    def enqueue(mode, key):
        body = dict(draft, mode=mode)
        if mode == "sample":
            body["sampleCaseIds"] = [exercise["examples"][0]["id"]]
        return client.post(BASE + "/executions", headers={"Idempotency-Key":str(key)}, json=body)

    assert client.get(progress).json()["solved"] == 0
    for mode in ("sample", "submit"):
        unavailable = enqueue(mode, uuid4())
        assert unavailable.status_code == 503
    assert client.get(BASE + "/me/executions").json()["items"] == []
    if protocol == 2:
        db.execute(sql.SQL("UPDATE judge.admission SET protocol=2, image={}").format(sql.Literal(image)).as_string())
    db.execute(sql.SQL("SELECT judge.heartbeat({}, {}, {})").format(
        sql.Literal(uuid4()), sql.Literal(image), sql.Literal(protocol)).as_string())
    practice = client.get(BASE + "/tracks/sensor-basics/problems").json()["items"]
    roadmap = client.get(BASE + "/tracks/sensor-basics/problems?topic=reading-streams").json()["items"]
    for rows in (practice, roadmap):
        assert exercise["id"] in [row["id"] for row in rows]
    for mode, outcome in (("sample","sample_passed"), ("submit","accepted"), ("submit","accepted")):
        key = uuid4()
        response = enqueue(mode, key)
        assert response.status_code == 202, response.text
        job = UUID(response.json()["id"])
        assert enqueue(mode,key).json()["id"] == str(job)
        claimed = db.scalar(sql.SQL("SELECT token FROM judge.claim({}, {})").format(
            sql.Literal(image), sql.Literal(protocol)).as_string())
        assert claimed
        assert db.scalar(sql.SQL("SELECT judge.finish({}, {}, {}, NULL)").format(
            sql.Literal(job), sql.Literal(UUID(str(claimed))), sql.Literal(outcome)).as_string())
        details = client.get(BASE + "/executions/" + str(job)).json()
        assert details["verdict"] == outcome
        if mode == "submit":
            assert "cases" not in details
        shared = client.get(progress).json()
        assert shared["solved"] == (0 if mode == "sample" else 1)
        solved = [row["problemId"] for row in shared["items"] if row["status"] == "solved"]
        assert solved == ([] if mode == "sample" else [exercise["id"]])

    history = client.get(BASE + "/me/executions").json()["items"]
    assert len(history) == 3
    assert client.get(BASE + "/executions/" + str(job) + "/source").json()["source"] == draft["source"]
    db.execute("""BEGIN;
        INSERT INTO catalog.track(slug,title,published_at) VALUES ('other','Another track',now());
        INSERT INTO catalog.track_topic(track_id,topic_id,position)
        SELECT t.id,topic.id,1 FROM catalog.track t CROSS JOIN catalog.topic topic WHERE t.slug='other';
        INSERT INTO catalog.track_problem(track_id,problem_id,topic_id,position)
        SELECT t.id,p.id,m.topic_id,1 FROM catalog.track t JOIN catalog.track_topic m ON m.track_id=t.id
        CROSS JOIN catalog.problem p WHERE t.slug='other' AND p.slug='quiet-spell'; COMMIT;""")
    assert client.get(BASE + "/me/tracks/other/progress").json()["solved"] == 1
    active[0] = users[1]
    assert client.get(progress).json()["solved"] == 0
    assert client.get(BASE + "/me/executions").json()["items"] == []
    assert client.get(BASE + "/executions/" + str(job)).status_code == 404
    assert client.get(BASE + "/executions/" + str(job) + "/source").status_code == 404


def test_oversized_json_rejected_before_decode(client):
    response = client.post(BASE + "/executions", content=b"x"*262145,
                           headers={"Content-Type":"application/json"})
    assert response.status_code == 413
    assert response.json()["error"]["code"] == "source_too_large"


def test_dispatch_drafts_claims_and_credit_are_isolated(client, accounts, db, dispatch):
    """Only synthetic SQL capacity and fixed verdicts in the disposable test DB."""
    db.publish(dispatch)
    active, users = accounts
    quiet = client.get(BASE + "/problems/quiet-spell").json()
    order = client.get(BASE + "/problems/dispatch-order").json()
    assert quiet["id"] != order["id"] and quiet["revisionId"] != order["revisionId"]
    draft = BASE + "/me/drafts/{}/python"
    for problem in (quiet, order):
        saved = client.put(draft.format(problem["revisionId"]), headers={"If-None-Match": "*"},
                           json={"source": problem["slug"]})
        assert saved.status_code == 201

    def enqueue(problem, mode, **fields):
        payload = dict(revisionId=problem["revisionId"], language="python", source="pass", mode=mode, **fields)
        return client.post(BASE + "/executions", headers={"Idempotency-Key": str(uuid4())}, json=payload)

    for problem, other in ((order, quiet), (quiet, order)):
        wrong = enqueue(problem, "sample", sampleCaseIds=[other["examples"][0]["id"]])
        assert wrong.status_code == 422
        assert enqueue(problem, "submit").status_code == 503
    assert db.scalar("SELECT count(*) FROM learner.execution") == 0

    image = "test@sha256:" + "a" * 64
    db.execute(f"SELECT judge.heartbeat(gen_random_uuid(),'{image}')")

    def finish(job, outcome, expected_cases):
        # Verify the complete ordered payload before supplying a synthetic verdict.
        claim = db.scalar(f"SELECT to_jsonb(c) FROM judge.claim('{image}') c")
        assert claim["id"] == job and claim["fixtures"] == expected_cases
        assert db.scalar(f"SELECT judge.finish('{UUID(job)}','{UUID(claim['token'])}','{outcome}',NULL)")

    selected = [order["examples"][2], order["examples"][0]]
    sample = enqueue(order, "sample", sampleCaseIds=[case["id"] for case in selected])
    assert sample.status_code == 202
    finish(sample.json()["id"], "sample_passed", selected)
    progress = BASE + "/me/tracks/work-queues/progress"
    assert client.get(progress).json()["solved"] == 0

    submit = enqueue(order, "submit")
    assert submit.status_code == 202
    db.publish(dict(dispatch, version=2, private_cases=dispatch["private_cases"][:-1]))
    job = submit.json()["id"]
    finish(job, "accepted", dispatch["examples"] + dispatch["private_cases"])
    detail = client.get(BASE + "/executions/" + job).json()
    assert detail["verdict"] == "accepted" and "cases" not in detail
    assert enqueue(order, "submit").status_code == 409
    current = client.get(BASE + "/problems/dispatch-order").json()
    assert client.get(draft.format(current["revisionId"])).status_code == 404
    for problem in (quiet, order):
        assert client.get(draft.format(problem["revisionId"])).json()["source"] == problem["slug"]
    history = BASE + "/me/executions"
    assert client.get(history, params={"problemId": quiet["id"]}).json()["items"] == []
    rows = client.get(history, params={"problemId": order["id"]}).json()["items"]
    assert len(rows) == 2 and all(row["revisionId"] == order["revisionId"] for row in rows)
    solved = client.get(progress).json()
    assert solved["total"] == solved["solved"] == 1
    assert solved["items"][0]["problemId"] == order["id"]
    assert client.get(BASE + "/me/tracks/sensor-basics/progress").json()["solved"] == 0
    active[0] = users[1]
    assert client.get(progress).json()["solved"] == 0
    assert client.get(draft.format(order["revisionId"])).status_code == 404


@pytest.mark.parametrize("mode", ["sample", "submit"])
def test_dispatch_protocol_two_claim_preserves_revision(client, accounts, db, dispatch, mode):
    """Seed a synthetic pinned job without changing admission or starting a worker."""
    db.publish(dispatch)
    order = client.get(BASE + "/problems/dispatch-order").json()
    selected = [order["examples"][2], order["examples"][0]] if mode == "sample" else []
    image = "test@sha256:" + "b" * 64
    job = uuid4()
    db.execute(sql.SQL("""
        BEGIN;
        INSERT INTO learner.execution
            (id,account_id,problem_id,problem_slug,revision_id,language,mode,request_key,request_hash,image,protocol)
        SELECT {},{},id,slug,revision_id,'python',{},gen_random_uuid(),'synthetic',{},2
            FROM catalog_read.problems WHERE slug='dispatch-order';
        INSERT INTO learner.execution_payload VALUES ({},'pass',{}::uuid[]);
        COMMIT;
    """).format(sql.Literal(job), sql.Literal(accounts[0][0]), sql.Literal(mode), sql.Literal(image),
                sql.Literal(job), sql.Literal([UUID(case["id"]) for case in selected])).as_string())
    db.publish(dict(dispatch, version=2, private_cases=dispatch["private_cases"][:-1]))
    assert db.scalar("SELECT protocol FROM judge.admission") == 1
    assert db.scalar(f"SELECT count(*) FROM judge.claim('{image}')") == 0
    claim = db.scalar(f"SELECT to_jsonb(c) FROM judge.claim('{image}',2) c")
    assert claim["id"] == str(job) and claim["mode"] == mode
    expected = selected if mode == "sample" else dispatch["examples"] + dispatch["private_cases"]
    assert claim["fixtures"] == expected


def test_runtime_roles_cannot_publish_or_read_private_tables(accounts, db):
    for role in ("catalog_reader", "learner_app", "judge_worker"):
        assert db.scalar(f"""
            SELECT NOT has_schema_privilege('{role}', 'judge_private', 'USAGE')
               AND NOT has_table_privilege('{role}', 'judge_private.test_case', 'SELECT,INSERT,UPDATE,DELETE')
               AND NOT has_table_privilege('{role}', 'catalog.problem', 'INSERT,UPDATE,DELETE')
               AND NOT has_column_privilege('{role}', 'catalog.problem', 'slug', 'UPDATE')
               AND NOT has_function_privilege('{role}', 'catalog.publish_revision(uuid)', 'EXECUTE')
        """)
