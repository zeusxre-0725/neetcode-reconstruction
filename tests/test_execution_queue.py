"""Queue constraints, revision pinning and fenced retries, exercised in PostgreSQL."""
from pathlib import Path


def test_fenced_queue_and_privileges(db):
    for path in sorted(Path("migrations").glob("*.sql"))[1:]:
        db.execute(path.read_text())
    db.execute("""
    DO $test$
    DECLARE
        owner_id uuid; rev uuid; sample_id uuid; req uuid := gen_random_uuid();
        worker_id uuid := gen_random_uuid(); runtime text := 'test@sha256:' || repeat('a',64);
        result record; claimed record; next_claim record; old_token uuid; new_job uuid;
    BEGIN
        INSERT INTO learner.account(display_name) VALUES('Queue owner') RETURNING id INTO owner_id;
        PERFORM set_config('learner.account_id',owner_id::text,true);
        SELECT revision_id,id INTO rev,sample_id FROM catalog_read.examples LIMIT 1;
        SELECT * INTO result FROM learner.enqueue(rev,'python','sample','print(0)',ARRAY[sample_id],req,'a');
        IF result.failure<>'judge_unavailable' THEN RAISE EXCEPTION 'offline admission'; END IF;
        PERFORM judge.heartbeat(worker_id,runtime);
        UPDATE judge.capacity SET seen_at=clock_timestamp()-interval '21 seconds' WHERE judge.capacity.worker=worker_id;
        SELECT * INTO result FROM learner.enqueue(rev,'python','submit','print(0)',ARRAY[]::uuid[],req,'a');
        IF result.failure IS DISTINCT FROM 'judge_unavailable' OR EXISTS (SELECT FROM learner.execution)
            OR EXISTS (SELECT FROM learner.execution_payload) THEN RAISE EXCEPTION 'stale worker admitted work'; END IF;
        PERFORM judge.heartbeat(worker_id,runtime);
        SELECT * INTO result FROM learner.enqueue(rev,'python','submit','print(0)',ARRAY[]::uuid[],req,'a');
        IF result.job IS NULL THEN RAISE EXCEPTION 'queue rejected'; END IF;
        new_job:=result.job;
        SELECT * INTO result FROM learner.enqueue(rev,'python','submit','print(0)',ARRAY[]::uuid[],req,'b');
        IF result.failure<>'idempotency_conflict' THEN RAISE EXCEPTION 'conflicting key'; END IF;
        SELECT * INTO result FROM learner.enqueue(rev,'python','submit','print(0)',ARRAY[]::uuid[],gen_random_uuid(),'a');
        IF result.failure<>'quota_exceeded' THEN RAISE EXCEPTION 'active quota'; END IF;
        SELECT * INTO claimed FROM judge.claim(runtime);
        IF jsonb_array_length(claimed.fixtures) <>
            (SELECT count(*) FROM catalog.example_case WHERE revision_id=rev) +
            (SELECT count(*) FROM judge_private.test_case WHERE revision_id=rev) THEN
            RAISE EXCEPTION 'incomplete suite';
        END IF;
        old_token:=claimed.token;
        UPDATE learner.execution SET lease_expires_at=now()-interval '1 second' WHERE id=new_job;
        IF judge.finish(new_job,old_token,'accepted',NULL) OR judge.renew(new_job,old_token)
            THEN RAISE EXCEPTION 'expired lease wrote'; END IF;
        PERFORM judge.reap();
        UPDATE learner.execution SET available_at=now() WHERE id=new_job;
        SELECT * INTO next_claim FROM judge.claim(runtime);
        IF next_claim.token IS NULL OR next_claim.token=old_token OR judge.finish(new_job,old_token,'accepted',NULL)
            THEN RAISE EXCEPTION 'lease fencing'; END IF;
        IF NOT judge.finish(new_job,next_claim.token,'system_error',NULL) THEN RAISE EXCEPTION 'retry'; END IF;
        UPDATE learner.execution SET available_at=now() WHERE id=new_job;
        SELECT * INTO claimed FROM judge.claim(runtime);
        PERFORM judge.finish(new_job,claimed.token,'system_error',NULL);
        IF NOT EXISTS (SELECT FROM learner.execution WHERE id=new_job AND attempt=3 AND verdict='system_error')
            THEN RAISE EXCEPTION 'attempt budget'; END IF;
        IF has_table_privilege('learner_app','judge_private.test_case','SELECT')
            OR has_column_privilege('learner_app','learner.execution','verdict','UPDATE')
            OR has_column_privilege('learner_app','learner.execution','lease_token','SELECT')
            OR has_function_privilege('learner_app','judge.claim(text)','EXECUTE')
            OR has_table_privilege('judge_worker','learner.execution','UPDATE')
            THEN RAISE EXCEPTION 'privilege leak'; END IF;
    END $test$;
    """)


def test_protocol_upgrade_and_rollback(db):
    """Upgrade with real v1 work, switch new admissions, then drain both profiles."""
    for filename in ("002_identity.sql", "003_learner_work.sql", "004_execution.sql"):
        db.execute((Path("migrations") / filename).read_text())

    # Persist a legacy lease before upgrading. Fixed UUIDs exist only in this test DB.
    db.execute("""
        BEGIN;
        INSERT INTO learner.account(id,display_name)
        VALUES ('00000000-0000-4000-8000-000000000001','Legacy'),
               ('00000000-0000-4000-8000-000000000002','New');
        SET LOCAL learner.account_id='00000000-0000-4000-8000-000000000001';
        SELECT judge.heartbeat(gen_random_uuid(),'test@sha256:' || repeat('a',64));
        SELECT * FROM learner.enqueue((SELECT revision_id FROM catalog_read.examples LIMIT 1),
            'python','submit','print(0)','{}','00000000-0000-4000-8000-000000000010','legacy');
        SELECT * FROM judge.claim('test@sha256:' || repeat('a',64));
        COMMIT;
    """)
    old = "SELECT id,lease_token FROM learner.execution WHERE request_hash='legacy' AND state='running'"
    original = db.scalar(f"SELECT id::text || lease_token FROM ({old}) j")
    migration = Path("migrations/005_execution_protocol.sql").read_text()
    db.execute(migration)
    assert db.scalar(f"SELECT id::text || lease_token FROM ({old}) j") == original
    db.execute("""
    DO $test$
    DECLARE
        legacy uuid := '00000000-0000-4000-8000-000000000001';
        newcomer uuid := '00000000-0000-4000-8000-000000000002';
        image_a text := 'test@sha256:' || repeat('a',64);
        image_b text := 'test@sha256:' || repeat('b',64);
        rev uuid := (SELECT revision_id FROM catalog_read.examples LIMIT 1);
        req uuid := gen_random_uuid();
        worker_id uuid := gen_random_uuid();
        old_job learner.execution; job_id uuid; reply record; lease record;
    BEGIN
        SELECT * INTO STRICT old_job FROM learner.execution WHERE account_id=legacy;
        IF old_job.protocol<>1 OR (SELECT protocol FROM judge.admission) IS DISTINCT FROM 1
            THEN RAISE EXCEPTION 'upgrade changed profile'; END IF;
        DELETE FROM judge.capacity; -- disposable test DB
        PERFORM judge.heartbeat(worker_id,image_a,2);
        PERFORM set_config('learner.account_id',newcomer::text,true);
        SELECT * INTO reply FROM learner.enqueue(rev,'python','submit','print(0)','{}',req,'new');
        IF reply.failure IS DISTINCT FROM 'judge_unavailable' THEN RAISE EXCEPTION 'v2 enabled by heartbeat'; END IF;

        UPDATE judge.admission SET protocol=2,image=image_b;
        SELECT * INTO reply FROM learner.enqueue(rev,'python','submit','print(0)','{}',req,'new');
        IF reply.failure IS DISTINCT FROM 'judge_unavailable' THEN RAISE EXCEPTION 'wrong image'; END IF;
        UPDATE judge.admission SET image=image_a;
        UPDATE judge.capacity SET seen_at=clock_timestamp()-interval '21 seconds';
        SELECT * INTO reply FROM learner.enqueue(rev,'python','submit','print(0)','{}',req,'new');
        IF reply.failure IS DISTINCT FROM 'judge_unavailable' THEN RAISE EXCEPTION 'stale v2 capacity'; END IF;
        PERFORM judge.heartbeat(worker_id,image_a,2);
        SELECT * INTO reply FROM learner.enqueue(rev,'python','submit','print(0)','{}',req,'new');
        job_id:=reply.job;
        IF NOT EXISTS (SELECT FROM learner.execution WHERE id=job_id AND protocol=2 AND image=image_a)
            THEN RAISE EXCEPTION 'profile pin'; END IF;
        IF EXISTS (SELECT FROM judge.claim(image_a)) OR EXISTS (SELECT FROM judge.claim(image_b,2))
            THEN RAISE EXCEPTION 'incompatible claim'; END IF;
        SELECT * INTO STRICT lease FROM judge.claim(image_a,2);
        IF lease.id<>job_id OR NOT judge.finish(lease.id,lease.token,'system_error',NULL)
            THEN RAISE EXCEPTION 'v2 retry'; END IF;

        UPDATE learner.execution SET available_at=clock_timestamp()+interval '1 day' WHERE id=job_id;
        PERFORM set_config('learner.account_id',legacy::text,true);
        SELECT * INTO reply FROM learner.enqueue(rev,'python','submit','print(0)','{}',old_job.request_key,'legacy');
        IF reply.job IS DISTINCT FROM old_job.id OR reply.failure IS NOT NULL THEN RAISE EXCEPTION 'v1 replay'; END IF;
        UPDATE learner.execution SET lease_expires_at=clock_timestamp()-interval '1 second' WHERE id=old_job.id;
        PERFORM judge.reap();
        UPDATE learner.execution SET available_at=clock_timestamp() WHERE id=old_job.id;
        IF EXISTS (SELECT FROM judge.claim(image_a,2))
            THEN RAISE EXCEPTION 'v2 stole v1 retry'; END IF;
        SELECT * INTO STRICT lease FROM judge.claim(image_a);
        IF lease.id<>old_job.id OR lease.token=old_job.lease_token OR judge.renew(old_job.id,old_job.lease_token)
            OR NOT judge.finish(lease.id,lease.token,'accepted',NULL) THEN RAISE EXCEPTION 'legacy drain'; END IF;

        UPDATE judge.admission SET protocol=NULL,image=NULL;
        PERFORM set_config('learner.account_id',newcomer::text,true);
        SELECT * INTO reply FROM learner.enqueue(rev,'python','submit','print(0)','{}',req,'new');
        IF reply.job IS DISTINCT FROM job_id OR reply.failure IS NOT NULL THEN RAISE EXCEPTION 'paused replay'; END IF;
        SELECT * INTO reply FROM learner.enqueue(rev,'python','submit','x','{}',req,'different');
        IF reply.failure IS DISTINCT FROM 'idempotency_conflict' THEN RAISE EXCEPTION 'key conflict'; END IF;
        UPDATE learner.execution SET available_at=clock_timestamp() WHERE id=job_id;
        IF EXISTS (SELECT FROM judge.claim(image_a)) THEN RAISE EXCEPTION 'v1 stole v2 retry'; END IF;
        SELECT * INTO STRICT lease FROM judge.claim(image_a,2);
        IF lease.id<>job_id OR NOT judge.finish(lease.id,lease.token,'accepted',NULL) THEN RAISE EXCEPTION 'v2 drain'; END IF;
        IF NOT EXISTS (SELECT FROM learner.execution WHERE id=job_id AND protocol=2 AND attempt=2)
            THEN RAISE EXCEPTION 'retry identity'; END IF;
        PERFORM judge.heartbeat(worker_id,image_a);
        IF (SELECT protocol FROM judge.capacity WHERE worker=worker_id) IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'old heartbeat'; END IF;
        IF has_table_privilege('judge_worker','judge.admission','UPDATE') OR
           has_table_privilege('learner_app','judge.admission','UPDATE') OR
           has_function_privilege('learner_app','judge.claim(text,integer)','EXECUTE') OR
           has_function_privilege('learner_app','judge.heartbeat(uuid,text,integer)','EXECUTE')
           THEN RAISE EXCEPTION 'profile privilege leak'; END IF;
    END $test$;
    """)
    db.execute(migration)
    assert db.scalar("SELECT protocol IS NULL FROM judge.admission")
