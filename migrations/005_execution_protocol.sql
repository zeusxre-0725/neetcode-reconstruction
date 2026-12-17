BEGIN;
SET LOCAL search_path = pg_catalog;
SELECT pg_advisory_xact_lock(170016,5);

ALTER TABLE learner.execution DROP CONSTRAINT IF EXISTS execution_protocol_check;
ALTER TABLE learner.execution ADD CONSTRAINT execution_protocol_check CHECK (protocol IN (1,2));
ALTER TABLE judge.capacity ADD COLUMN IF NOT EXISTS protocol integer NOT NULL DEFAULT 1 CHECK (protocol IN (1,2));

-- The schema owner selects new admissions after live acceptance. An empty protocol
-- closes new admissions. Existing jobs continue to drain under their pinned pair.
CREATE TABLE IF NOT EXISTS judge.admission (
    singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
    protocol integer CHECK (protocol IN (1,2)),
    image text CHECK (image ~ '^[a-z0-9][a-z0-9./:_-]*@sha256:[0-9a-f]{64}$'),
    CHECK (protocol IS DISTINCT FROM 2 OR image IS NOT NULL)
);
INSERT INTO judge.admission (protocol) VALUES (1) ON CONFLICT (singleton) DO NOTHING;

CREATE OR REPLACE FUNCTION judge.heartbeat(worker_id uuid, runtime text, execution_protocol integer)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
    DELETE FROM judge.capacity WHERE seen_at < clock_timestamp()-interval '1 day';
    INSERT INTO judge.capacity(worker,image,seen_at,protocol)
        VALUES(worker_id,runtime,clock_timestamp(),execution_protocol)
        ON CONFLICT(worker) DO UPDATE SET image=excluded.image,seen_at=excluded.seen_at,protocol=excluded.protocol;
$$;

-- Older binaries keep their original public signatures and profile.
CREATE OR REPLACE FUNCTION judge.heartbeat(worker_id uuid, runtime text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
    SELECT judge.heartbeat(worker_id,runtime,1);
$$;

CREATE OR REPLACE FUNCTION learner.enqueue(rev uuid, lang text, jobmode text, src text, selection uuid[], req uuid, digest text)
RETURNS TABLE(job uuid, failure text) LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
    owner_id uuid := NULLIF(current_setting('learner.account_id',true),'')::uuid;
    old learner.execution;
    problem catalog.problem;
    runtime text;
    selected_protocol integer;
BEGIN
    PERFORM FROM learner.account WHERE id=owner_id FOR UPDATE;
    IF NOT FOUND THEN RETURN QUERY SELECT NULL::uuid,'sign_in_required'; RETURN; END IF;
    PERFORM learner.expire_pending();
    SELECT * INTO old FROM learner.execution WHERE account_id=owner_id AND request_key=req;
    IF FOUND THEN
        RETURN QUERY SELECT old.id, CASE WHEN old.request_hash<>digest THEN 'idempotency_conflict' END;
        RETURN;
    END IF;
    SELECT p.* INTO problem FROM catalog.problem p WHERE published_revision_id=rev FOR SHARE;
    IF NOT FOUND THEN RETURN QUERY SELECT NULL::uuid,'revision_changed'; RETURN; END IF;
    IF NOT EXISTS (SELECT FROM catalog.revision_language WHERE revision_id=rev AND language=lang)
        OR lang<>'python' OR jobmode NOT IN ('sample','submit') OR selection IS NULL OR
        (jobmode='submit' AND cardinality(selection)<>0) OR
        (jobmode='sample' AND (cardinality(selection) NOT BETWEEN 1 AND 10 OR
        (SELECT count(*) FROM catalog.example_case WHERE revision_id=rev AND id=ANY(selection))<>cardinality(selection))) THEN
        RETURN QUERY SELECT NULL::uuid,'invalid_input'; RETURN;
    END IF;
    IF EXISTS (SELECT FROM learner.execution WHERE account_id=owner_id AND state<>'finished') OR
        (SELECT count(*) FROM learner.execution WHERE account_id=owner_id AND created_at>clock_timestamp()-interval '1 minute')>=10 THEN
        RETURN QUERY SELECT NULL::uuid,'quota_exceeded'; RETURN;
    END IF;
    PERFORM pg_advisory_xact_lock(170016,44);
    SELECT c.image, c.protocol INTO runtime, selected_protocol
        FROM judge.admission a JOIN judge.capacity c ON c.protocol=a.protocol
        WHERE (a.image IS NULL OR c.image=a.image) AND c.seen_at>clock_timestamp()-interval '20 seconds'
        ORDER BY c.seen_at DESC, c.worker LIMIT 1 FOR SHARE OF a;
    IF runtime IS NULL OR (SELECT count(*) FROM learner.execution WHERE state<>'finished')>=10 THEN
        RETURN QUERY SELECT NULL::uuid,'judge_unavailable'; RETURN;
    END IF;
    INSERT INTO learner.execution(account_id,problem_id,problem_slug,revision_id,language,mode,request_key,request_hash,image,protocol)
        VALUES(owner_id,problem.id,problem.slug,rev,lang,jobmode,req,digest,runtime,selected_protocol) RETURNING id INTO job;
    INSERT INTO learner.execution_payload VALUES(job,src,selection);
    RETURN NEXT;
END $$;
REVOKE ALL ON FUNCTION learner.enqueue(uuid,text,text,text,uuid[],uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION learner.enqueue(uuid,text,text,text,uuid[],uuid,text) TO learner_app;

CREATE OR REPLACE FUNCTION judge.claim(runtime text, execution_protocol integer)
RETURNS TABLE(id uuid, token uuid, mode text, source text, fixtures jsonb) LANGUAGE plpgsql
SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
    job learner.execution;
    payload learner.execution_payload;
BEGIN
    UPDATE learner.execution e SET state='running',attempt=attempt+1,lease_token=gen_random_uuid(),
        lease_expires_at=clock_timestamp()+interval '45 seconds' WHERE e.id=(
        SELECT q.id FROM learner.execution q WHERE q.state='queued' AND q.image=runtime AND q.protocol=execution_protocol
        AND q.available_at<=clock_timestamp() ORDER BY q.available_at,q.id LIMIT 1 FOR UPDATE SKIP LOCKED)
        RETURNING e.* INTO job;
    IF NOT FOUND THEN RETURN; END IF;
    SELECT * INTO STRICT payload FROM learner.execution_payload WHERE execution_id=job.id;
    id:=job.id; token:=job.lease_token; mode:=job.mode; source:=payload.source;
    IF mode='sample' THEN
        SELECT jsonb_agg(jsonb_build_object('id',e.id,'input',e.input,'expected',e.expected)
            ORDER BY array_position(payload.sample_case_ids,e.id)) INTO fixtures FROM catalog.example_case e
            WHERE e.revision_id=job.revision_id AND e.id=ANY(payload.sample_case_ids);
    ELSE
        SELECT jsonb_agg(jsonb_build_object('input',c.input,'expected',c.expected) ORDER BY c.suite,c.position)
            INTO fixtures FROM (
                SELECT 0 AS suite,e.position,e.input,e.expected FROM catalog.example_case e WHERE e.revision_id=job.revision_id
                UNION ALL
                SELECT 1,p.position,p.input,p.expected FROM judge_private.test_case p WHERE p.revision_id=job.revision_id
            ) c;
    END IF;
    RETURN NEXT;
END $$;

CREATE OR REPLACE FUNCTION judge.claim(runtime text)
RETURNS TABLE(id uuid, token uuid, mode text, source text, fixtures jsonb)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
    SELECT * FROM judge.claim(runtime,1);
$$;

REVOKE ALL ON FUNCTION judge.heartbeat(uuid,text,integer), judge.claim(text,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION judge.heartbeat(uuid,text,integer), judge.claim(text,integer) TO judge_worker;
COMMIT;
