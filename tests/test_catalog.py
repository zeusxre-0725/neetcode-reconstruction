"""Contract tests against a migrated, freshly published PostgreSQL catalog."""
import json
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy

import psycopg
import pytest

BASE = "/api/v1"


def test_catalog_and_editorial(client):
    tracks = client.get(f"{BASE}/tracks").json()
    assert tracks == {"items": [{"slug": "sensor-basics", "title": "Sensor Basics",
                                "problemCount": 1}], "nextCursor": None}
    track = client.get(f"{BASE}/tracks/sensor-basics").json()
    topic, = track["topics"]
    assert topic["problemCount"] == 1 and track["edges"] == []
    listing = client.get(f"{BASE}/tracks/sensor-basics/problems").json()
    row, = listing["items"]
    assert row["topicId"] == topic["id"]
    exercise = client.get(f"{BASE}/problems/quiet-spell").json()
    assert exercise["id"] == row["id"]
    assert exercise["slug"] == row["slug"] == "quiet-spell"
    assert exercise["examples"] and exercise["hints"] and exercise["languages"]
    assert set(exercise) == {"id","slug","revisionId","title","difficulty","statementMd",
                             "hints","examples","languages"}
    assert all(set(c) == {"id","input","expected"} for c in exercise["examples"])
    assert all(set(item) == {"id","starterSource"} for item in exercise["languages"])
    editorial = client.get(f"{BASE}/problems/quiet-spell/editorial").json()
    assert set(editorial) == {"revisionId", "bodyMd"}
    assert editorial["revisionId"] == exercise["revisionId"] and editorial["bodyMd"]


def test_http_surface_and_database_grants(client, db):
    spec = client.get("/openapi.json").json()
    catalog_paths = {p for p in spec["paths"] if p.startswith((f"{BASE}/tracks", f"{BASE}/problems"))}
    assert catalog_paths == {
        f"{BASE}/tracks", f"{BASE}/tracks/{{slug}}", f"{BASE}/tracks/{{slug}}/problems",
        f"{BASE}/problems/{{slug}}", f"{BASE}/problems/{{slug}}/editorial"}
    assert all(set(spec["paths"][p]) == {"get"} for p in catalog_paths)
    encoded = json.dumps(spec).lower()
    for forbidden in ("private_cases", "test_case", "manifest_digest", "reference_source",
                      "image_digest", "judge_private"):
        assert forbidden not in encoded
    assert client.post(f"{BASE}/problems/quiet-spell", json={}).status_code == 405
    assert db.scalar("SELECT has_table_privilege('catalog_reader', 'judge_private.test_case', 'SELECT')") is False
    assert db.scalar("SELECT has_table_privilege('catalog_reader', 'catalog.problem_revision', 'SELECT')") is False
    assert db.scalar("SELECT has_table_privilege('catalog_reader', 'catalog_read.problems', 'INSERT')") is False


def test_duplicate_publish_and_revision(client, db, manifest):
    route = f"{BASE}/tracks/sensor-basics"
    problem = f"{BASE}/problems/quiet-spell"
    old = client.get(problem).json()
    version = client.get(route).json()["catalogVersion"]
    db.migrate()
    db.publish(manifest)
    assert client.get(route).json()["catalogVersion"] == version
    assert db.scalar("SELECT count(*) FROM catalog.problem_revision") == 1
    assert db.scalar("SELECT count(*) FROM judge_private.test_case") == len(manifest["private_cases"])
    changed = deepcopy(manifest)
    changed["title"] += " revised"
    with pytest.raises((psycopg.Error, RuntimeError), match="different or staged revision"):
        db.publish(changed)
    changed["version"] += 1
    db.publish(changed)
    current = client.get(problem).json()
    assert current["id"] == old["id"] and current["revisionId"] != old["revisionId"]
    assert current["title"] == changed["title"]
    db.publish(manifest)
    assert client.get(problem).json() == current
    assert client.get(route).json()["catalogVersion"] == version + 1


def test_staged_visibility_and_cursor(client, db, manifest, dispatch, monkeypatch):
    from dataclasses import replace
    from publisher import registry

    # This three-row cursor scenario needs one additional identity only in this test.
    spec = replace(registry.EXERCISES["quiet-spell"], slug="staged", reference_id="staged")
    monkeypatch.setattr(registry, "EXERCISES", registry.build_registry(*registry.EXERCISES.values(), spec))
    another = dict(dispatch, track=manifest["track"], topic=manifest["topic"], position=2)
    db.publish(another)
    route = f"{BASE}/tracks/sensor-basics"
    listed = route + "/problems"
    response = client.get(listed, params={"limit": 1})
    cursor = response.json()["nextCursor"]
    assert cursor
    assert client.get(listed, params={"limit": 1, "cursor": cursor}).json()["items"][0]["slug"] == "dispatch-order"
    assert client.get(listed, params={"cursor": cursor, "q": "another"}).status_code == 400
    assert client.get(listed, params={"cursor": "tampered"}).status_code == 400
    assert client.get(listed, params={"q":"DISPATCH"}).json()["items"][0]["slug"] == "dispatch-order"
    db.stage("staged", 3)
    for suffix in ("", "/editorial"):
        assert client.get(f"{BASE}/problems/staged{suffix}").status_code == 404
    assert client.get(route).json()["topics"][0]["problemCount"] == 2
    assert client.get(f"{BASE}/tracks").json()["items"][0]["problemCount"] == 2
    assert len(client.get(listed).json()["items"]) == 2
    staged = deepcopy(manifest)
    staged.update(slug="staged", reference="staged", position=3)
    db.publish(staged)
    assert client.get(f"{BASE}/problems/staged").status_code == 200
    assert client.get(route).json()["topics"][0]["problemCount"] == 3
    stale = client.get(listed, params={"cursor": cursor, "limit": 1})
    assert stale.status_code == 409 and stale.json()["error"]["code"] == "catalog_changed"


def test_filtering_and_cache(client):
    url = f"{BASE}/tracks/sensor-basics/problems"
    response = client.get(url)
    assert client.get(url, headers={"If-None-Match": response.headers["etag"]}).status_code == 304
    assert client.get(url, params={"topic": "missing"}).json()["items"] == []
    assert client.get(url, params={"q": "%"}).json()["items"] == []
    assert client.get(url, params={"difficulty":"hard"}).json()["items"] == []
    assert client.get(url, params={"limit":101}).status_code == 422
    assert client.get(f"{BASE}/tracks/unknown").status_code == 404


@pytest.mark.parametrize("field", ["examples", "private_cases"])
def test_missing_fixture_rejected_before_insert(client, db, dispatch, field):
    changed = deepcopy(dispatch)
    changed[field] = []
    with pytest.raises(ValueError, match="must contain"):
        db.publish(changed)
    assert client.get(f"{BASE}/problems/dispatch-order").status_code == 404
    assert db.scalar("SELECT count(*) FROM catalog.problem") == 1


def test_reference_mismatch(db, manifest):
    changed = deepcopy(manifest)
    changed["private_cases"][0]["expected"] = 0
    with pytest.raises(ValueError, match="reference disagrees"):
        db.publish(changed)
    assert db.scalar("SELECT count(*) FROM catalog.problem_revision") == 1


def test_concurrent_publication(db, manifest, dispatch, client):
    if not db.multi_session:
        pytest.skip("Requires two concurrent PostgreSQL sessions")
    changed = dict(dispatch, track=manifest["track"], topic=manifest["topic"], position=2)
    version = client.get(f"{BASE}/tracks/sensor-basics").json()["catalogVersion"]
    with ThreadPoolExecutor(max_workers=2) as workers:
        list(workers.map(db.publish, [changed, changed]))
    assert db.scalar("SELECT count(*) FROM catalog.problem_revision") == 2
    assert client.get(f"{BASE}/tracks/sensor-basics").json()["catalogVersion"] == version + 1


def test_private_data_absent_on_every_public_surface(client):
    from pathlib import Path
    from publisher import reference

    reference_code = Path(reference.__file__).read_text().strip()
    for route in ("/openapi.json", f"{BASE}/tracks", f"{BASE}/tracks/sensor-basics",
                  f"{BASE}/tracks/sensor-basics/problems", f"{BASE}/problems/quiet-spell",
                  f"{BASE}/problems/quiet-spell/editorial"):
        response = client.get(route)
        assert response.status_code == 200
        payload = response.text
        for marker in ("-921381", "413572", "752039", "def reference_output", "private_cases",
                       "manifest_digest", reference_code):
            assert marker not in payload


def test_published_revision_is_immutable(db, client):
    before = client.get(f"{BASE}/problems/quiet-spell").json()
    with pytest.raises((psycopg.Error, RuntimeError), match="immutable"):
        db.execute("UPDATE catalog.problem_revision SET title='mutated' WHERE published_at IS NOT NULL")
    assert client.get(f"{BASE}/problems/quiet-spell").json() == before


def test_input_validation_and_read_only_methods(client):
    url = f"{BASE}/tracks/sensor-basics/problems"
    for invalid in ({"q": "\x00"}, {"topic": "\x00"}, {"q": "x" * 201}):
        assert client.get(url, params=invalid).status_code == 422
    assert client.post(url).headers["allow"] == "GET"


def test_database_publish_replay_cannot_restore_an_old_revision(db, client, manifest):
    problem = f"{BASE}/problems/quiet-spell"
    old_revision = client.get(problem).json()["revisionId"]
    update = dict(manifest, version=2)
    db.publish(update)
    current_revision = client.get(problem).json()["revisionId"]
    from uuid import UUID

    db.execute(f"SELECT catalog.publish_revision('{UUID(old_revision)}'::uuid)")
    assert client.get(problem).json()["revisionId"] == current_revision


def test_shared_exercise_keeps_identity_across_tracks(db, client):
    db.execute("""
        BEGIN;
        INSERT INTO catalog.track(slug,title,published_at) VALUES ('extra-track','Extra',now());
        INSERT INTO catalog.track_topic(track_id,topic_id,position)
        SELECT t.id, topic.id, 1 FROM catalog.track t CROSS JOIN catalog.topic topic
        WHERE t.slug='extra-track';
        INSERT INTO catalog.track_problem(track_id,problem_id,topic_id,position)
        SELECT t.id, p.id, tt.topic_id, 1 FROM catalog.track t
        JOIN catalog.track_topic tt ON tt.track_id=t.id CROSS JOIN catalog.problem p
        WHERE t.slug='extra-track' AND p.slug='quiet-spell';
        COMMIT;
    """)
    primary = client.get(f"{BASE}/tracks/sensor-basics/problems").json()["items"]
    secondary = client.get(f"{BASE}/tracks/extra-track/problems").json()["items"]
    assert secondary == primary
    assert secondary[0]["id"] == client.get(f"{BASE}/problems/quiet-spell").json()["id"]
