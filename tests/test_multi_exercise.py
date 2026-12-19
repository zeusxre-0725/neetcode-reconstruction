"""Multi-exercise publication against a migrated disposable PostgreSQL catalog."""
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
import json
import subprocess
import sys
import traceback

import psycopg
import pytest

from publisher import ManifestError, PublicationError, prepare_manifest


BASE = "/api/v1"
DB_ERROR = (psycopg.Error, RuntimeError)


def snapshot(db):
    # Cover all catalog rows, including membership, private children, IDs and timestamps.
    # Compare a checksum to keep failure diagnostics free of fixture payloads.
    tables = ("catalog.problem", "catalog.problem_revision", "catalog.revision_language",
              "catalog.example_case", "judge_private.test_case", "catalog.track", "catalog.topic",
              "catalog.track_topic", "catalog.track_problem", "catalog.topic_edge")
    rows = " UNION ALL ".join(
        f"SELECT '{table}' || to_jsonb(t)::text AS row FROM {table} t" for table in tables
    )
    return db.scalar(f"SELECT md5(string_agg(row,'' ORDER BY row)) FROM ({rows}) contents")


@pytest.mark.parametrize("seed_catalog", [False])
@pytest.mark.parametrize("reverse", [False, True])
def test_independent_publish_order_and_replay(db, client, manifest, dispatch, seed_catalog, reverse):
    exercises = [manifest, dispatch]
    if reverse:
        exercises.reverse()
    for exercise in exercises:
        db.publish(exercise)
    before = snapshot(db)
    assert client.get(BASE + "/tracks").json()["items"] == [
        {"slug": "sensor-basics", "title": "Sensor Basics", "problemCount": 1},
        {"slug": "work-queues", "title": "Work Queues", "problemCount": 1},
    ]
    for exercise in reversed(exercises):
        db.publish(exercise)
        path = BASE + "/problems/" + exercise["slug"]
        public = client.get(path).json()
        assert public["title"] == exercise["title"]
        assert [{"input": c["input"], "expected": c["expected"]} for c in public["examples"]] == exercise["examples"]
        assert client.get(path + "/editorial").json() == {
            "revisionId": public["revisionId"], "bodyMd": exercise["editorial_md"],
        }
        digest = prepare_manifest(exercise)[1]
        assert db.scalar(f"SELECT count(*) FROM catalog.problem_revision WHERE manifest_digest='{digest}'") == 1
    assert snapshot(db) == before


@pytest.mark.parametrize("conflict", ["track title", "topic title", "topic position", "exercise position",
                                      "replace track", "replace topic", "occupied position", "hidden track"])
def test_metadata_conflicts_are_atomic(db, manifest, dispatch, conflict):
    candidate = dict(dispatch, track=deepcopy(manifest["track"]), topic=deepcopy(manifest["topic"]), position=2)
    if conflict == "track title":
        candidate["track"]["title"] = "Changed"
    elif conflict == "topic title":
        candidate["track"] = dispatch["track"]  # Topic names are global even across tracks.
        candidate["topic"]["title"] = "Changed"
    elif conflict == "topic position":
        candidate["topic"]["position"] = 2
    elif conflict == "exercise position":
        candidate = dict(manifest, version=2, position=2)
    elif conflict == "replace track":
        candidate = dict(manifest, version=2, track=dispatch["track"])
    elif conflict == "replace topic":
        candidate = dict(manifest, version=2, topic=dict(dispatch["topic"], position=2))
    elif conflict == "occupied position":
        candidate["position"] = 1
    elif conflict == "hidden track":
        db.execute("UPDATE catalog.track SET published_at=NULL")
    before = snapshot(db)
    with pytest.raises(DB_ERROR):
        db.publish(candidate)
    assert snapshot(db) == before


def test_late_pointer_failure_rolls_back_entire_publication(db, client, dispatch):
    db.execute("""
        CREATE SEQUENCE catalog.pointer_probe;
        CREATE FUNCTION catalog.fail_at_pointer() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            IF EXISTS (SELECT FROM judge_private.test_case WHERE revision_id=NEW.published_revision_id)
               AND EXISTS (SELECT FROM catalog.track_problem WHERE problem_id=NEW.id) THEN
                PERFORM nextval('catalog.pointer_probe');
                RAISE EXCEPTION 'deliberate failure after publication writes';
            END IF;
            RETURN NEW;
        END $$;
        CREATE TRIGGER z_fail AFTER UPDATE OF published_revision_id ON catalog.problem
            FOR EACH ROW EXECUTE FUNCTION catalog.fail_at_pointer();
    """)
    before = snapshot(db)
    with pytest.raises(DB_ERROR):
        db.publish(dispatch)
    # A sequence advance survives transaction rollback even when diagnostics are redacted.
    assert db.scalar("SELECT is_called FROM catalog.pointer_probe")
    assert snapshot(db) == before
    assert client.get(BASE + "/problems/dispatch-order").status_code == 404
    db.execute("DROP TRIGGER z_fail ON catalog.problem")
    db.publish(dispatch)
    assert client.get(BASE + "/problems/dispatch-order").status_code == 200


def test_revision_history_and_withdrawn_replay_ignore_later_metadata(db, client, dispatch):
    db.publish(dispatch)
    path = BASE + "/problems/dispatch-order"
    quiet = client.get(BASE + "/problems/quiet-spell").json()
    original = client.get(path).json()
    revised = dict(dispatch, version=3, title="Revised order", private_cases=dispatch["private_cases"][:-1])
    db.publish(revised)
    current = client.get(path).json()
    assert current["id"] == original["id"] and current["revisionId"] != original["revisionId"]
    assert current["slug"] == original["slug"] == "dispatch-order"
    with pytest.raises(ManifestError, match="reference"):
        db.publish(dict(revised, slug="renamed-order", version=4))
    assert client.get(path).json() == current
    assert client.get(BASE + "/problems/renamed-order").status_code == 404
    assert client.get(BASE + "/problems/quiet-spell").json() == quiet
    assert db.scalar(f"""SELECT count(*) FROM judge_private.test_case
                        WHERE revision_id='{original["revisionId"]}'""") == len(dispatch["private_cases"])
    with pytest.raises(DB_ERROR, match="newer"):
        db.publish(dict(dispatch, version=2))
    with pytest.raises(DB_ERROR, match="different or staged"):
        db.publish(dict(revised, private_cases=dispatch["private_cases"]))
    db.execute("UPDATE catalog.track SET title='Renamed by editor' WHERE slug='work-queues'")
    before = snapshot(db)
    db.publish(dispatch)
    assert snapshot(db) == before
    db.execute("UPDATE catalog.problem SET published_revision_id=NULL WHERE slug='dispatch-order'")
    before = snapshot(db)
    db.publish(revised)
    db.publish(dispatch)
    assert snapshot(db) == before
    assert client.get(path).status_code == 404


def test_staged_version_cannot_be_overwritten(db, manifest):
    db.execute("""INSERT INTO catalog.problem_revision
        (problem_id,version,title,difficulty,statement_md,editorial_md,provenance)
        SELECT id,2,'Draft','easy','draft','draft','draft' FROM catalog.problem""")
    before = snapshot(db)
    with pytest.raises(DB_ERROR, match="different or staged"):
        db.publish(dict(manifest, version=2))
    assert snapshot(db) == before


def test_private_fixtures_absent_from_both_catalogs(db, client, manifest, dispatch):
    db.publish(dispatch)
    routes = ["/openapi.json", BASE + "/tracks"]
    markers = ["private_cases", "manifest_digest", "judge_private", "reference_output",
               "-921381", "413572", "752039"]
    for exercise in (manifest, dispatch):
        track = BASE + "/tracks/" + exercise["track"]["slug"]
        path = BASE + "/problems/" + exercise["slug"]
        routes.extend([track, track + "/problems", path, path + "/editorial"])
        for case in exercise["private_cases"]:
            markers.append(json.dumps(case["input"], sort_keys=True))
            if "events" in case["input"]:
                markers.append(json.dumps(case["input"]["events"]))
                if case["expected"]["stack"]:
                    markers.append(json.dumps(case["expected"], sort_keys=True))
    for route in routes:
        response = client.get(route)
        assert response.status_code == 200
        body = json.dumps(response.json(), sort_keys=True)
        assert all(marker not in body for marker in markers)


@pytest.mark.parametrize("relation", ["catalog.example_case", "judge_private.test_case", "catalog.revision_language"])
def test_published_children_are_frozen(db, dispatch, relation):
    db.publish(dispatch)
    before = snapshot(db)
    with pytest.raises(DB_ERROR, match="immutable"):
        db.execute(f"""DELETE FROM {relation} WHERE revision_id=(
            SELECT published_revision_id FROM catalog.problem WHERE slug='dispatch-order')""")
    assert snapshot(db) == before


@pytest.mark.parametrize("seed_catalog", [False])
def test_simultaneous_independent_and_conflicting_publication(db, manifest, dispatch, seed_catalog):
    if not db.multi_session:
        pytest.skip("Requires concurrent PostgreSQL sessions")
    with ThreadPoolExecutor(max_workers=2) as pool:
        list(pool.map(db.publish, [manifest, dispatch]))
        candidates = [dict(dispatch, version=2, title=title) for title in ("First", "Second")]
        results = [pool.submit(db.publish, candidate) for candidate in candidates]
        errors = [result.exception() for result in results if result.exception()]
    assert len(errors) == 1 and "different or staged" in str(errors[0])
    assert db.scalar("SELECT count(*) FROM catalog.problem_revision") == 3
    assert db.scalar("SELECT count(*) FROM catalog_read.problems") == 2


def test_library_and_cli_database_failure_redacted(db, dispatch, tmp_path):
    if not db.multi_session:
        pytest.skip("Requires a PostgreSQL connection")
    db.execute("""CREATE FUNCTION catalog.fail_case() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN RAISE EXCEPTION 'sensitive diagnostic canary'
            USING DETAIL='fixture-detail-canary', HINT='fixture-hint-canary'; END $$;
        CREATE TRIGGER reject_case BEFORE INSERT ON judge_private.test_case
            FOR EACH ROW EXECUTE FUNCTION catalog.fail_case()""")
    before = snapshot(db)
    with pytest.raises(PublicationError, match="database publication failed") as failure:
        db.publish(dispatch)
    assert failure.value.__context__ is None
    assert failure.value.__cause__ is None
    diagnostic = "".join(traceback.format_exception(failure.value))
    assert snapshot(db) == before
    path = tmp_path / "dispatch.json"
    path.write_text(json.dumps(dispatch))
    result = subprocess.run([sys.executable, "-B", "-m", "publisher", str(path)],
                            env={"PUBLISH_DATABASE_URL": db.dsn}, capture_output=True, text=True)
    assert result.returncode == 1 and "Publication failed" in result.stderr
    for marker in ("sensitive", "fixture-detail-canary", "fixture-hint-canary", "-61", "events", db.dsn):
        assert marker not in diagnostic + result.stdout + result.stderr
    assert snapshot(db) == before


def test_verify_with_dsn_is_read_only_and_default_cli_replays_quiet_spell(db):
    if not db.multi_session:
        pytest.skip("Requires a PostgreSQL connection")
    command = [sys.executable, "-B", "-m", "publisher"]
    env = {"PUBLISH_DATABASE_URL": db.dsn}
    before = snapshot(db)
    for args in (["--verify", "publisher/dispatch-order.json"], []):
        subprocess.run(command + args, env=env, capture_output=True, check=True)
        assert snapshot(db) == before
    subprocess.run(command + ["publisher/dispatch-order.json"], env=env, capture_output=True, check=True)
    assert db.scalar("SELECT count(*) FROM catalog_read.problems") == 2
