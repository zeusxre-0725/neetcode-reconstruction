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
