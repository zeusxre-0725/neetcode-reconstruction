BEGIN;
SET LOCAL search_path = pg_catalog;
SELECT pg_advisory_xact_lock(170016,4);
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='judge_worker') THEN
        CREATE ROLE judge_worker NOLOGIN;
    ELSIF EXISTS (SELECT FROM pg_roles r WHERE rolname='judge_worker' AND
        (rolsuper OR rolbypassrls OR rolcanlogin OR rolcreaterole OR rolcreatedb OR rolreplication OR
         EXISTS (SELECT FROM pg_auth_members WHERE member=r.oid))) THEN
        RAISE EXCEPTION 'judge_worker must be an unprivileged group role';
    END IF;
END $$;

CREATE SCHEMA IF NOT EXISTS judge;
REVOKE ALL ON SCHEMA judge FROM PUBLIC;
CREATE TABLE IF NOT EXISTS judge.capacity (
    worker uuid PRIMARY KEY, image text NOT NULL CHECK (image ~ '^[a-z0-9][a-z0-9./:_-]*@sha256:[0-9a-f]{64}$'),
    seen_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS learner.execution (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id uuid NOT NULL REFERENCES learner.account(id) ON DELETE CASCADE,
    problem_id uuid NOT NULL, problem_slug text NOT NULL,
    revision_id uuid NOT NULL, language text NOT NULL CHECK (language='python'),
    FOREIGN KEY (problem_id,revision_id) REFERENCES catalog.problem_revision(problem_id,id),
    FOREIGN KEY (revision_id,language) REFERENCES catalog.revision_language(revision_id,language),
    mode text NOT NULL CHECK (mode IN ('sample','submit')),
    request_key uuid NOT NULL, request_hash text NOT NULL,
    UNIQUE (account_id,request_key),
    image text NOT NULL, protocol integer NOT NULL DEFAULT 1 CHECK(protocol=1),
    state text NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','running','finished')),
    verdict text, created_at timestamptz NOT NULL DEFAULT clock_timestamp(), finished_at timestamptz,
    attempt integer NOT NULL DEFAULT 0 CHECK (attempt BETWEEN 0 AND 3),
    available_at timestamptz NOT NULL DEFAULT clock_timestamp(), lease_token uuid, lease_expires_at timestamptz,
    cases jsonb,
    CHECK ((state='running') = (lease_token IS NOT NULL) AND (state='running') = (lease_expires_at IS NOT NULL)),
    CHECK ((state='finished') = (verdict IS NOT NULL) AND (state='finished') = (finished_at IS NOT NULL)),
    CHECK (verdict IN ('wrong_answer','runtime_error','time_limit','memory_limit','output_limit','system_error')
        OR (mode='sample' AND verdict='sample_passed') OR (mode='submit' AND verdict='accepted')),
    CHECK (cases IS NULL OR (state='finished' AND mode='sample' AND jsonb_typeof(cases)='array'))
);
CREATE UNIQUE INDEX IF NOT EXISTS execution_active ON learner.execution(account_id) WHERE state<>'finished';
CREATE INDEX IF NOT EXISTS execution_history ON learner.execution(account_id,created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS execution_claim ON learner.execution(available_at,id) WHERE state='queued';
CREATE INDEX IF NOT EXISTS execution_expiry ON learner.execution(lease_expires_at) WHERE state='running';
CREATE INDEX IF NOT EXISTS execution_solved ON learner.execution(account_id,problem_id) WHERE verdict='accepted';
CREATE TABLE IF NOT EXISTS learner.execution_payload (
    execution_id uuid PRIMARY KEY REFERENCES learner.execution(id) ON DELETE CASCADE,
    source text NOT NULL CHECK (octet_length(source)<=32768), sample_case_ids uuid[] NOT NULL
);
ALTER TABLE learner.execution ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS execution_owner ON learner.execution;
CREATE POLICY execution_owner ON learner.execution TO learner_app USING
    (account_id = NULLIF(current_setting('learner.account_id',true),'')::uuid);
ALTER TABLE learner.execution_payload ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS payload_owner ON learner.execution_payload;
CREATE POLICY payload_owner ON learner.execution_payload TO learner_app USING
    (EXISTS (SELECT FROM learner.execution WHERE id=execution_id AND account_id=NULLIF(current_setting('learner.account_id',true),'')::uuid));
GRANT SELECT (id,account_id,problem_id,problem_slug,revision_id,language,mode,state,verdict,created_at,finished_at,cases)
    ON learner.execution TO learner_app;
GRANT SELECT (execution_id,source) ON learner.execution_payload TO learner_app;

-- A learner revisiting an abandoned job gets a terminal infrastructure failure even if
-- all workers are offline. A live lease cannot be overwritten by this operation.
CREATE OR REPLACE FUNCTION learner.expire_pending() RETURNS void LANGUAGE sql
SECURITY DEFINER SET search_path=pg_catalog AS $$
    UPDATE learner.execution SET state='finished',verdict='system_error',finished_at=clock_timestamp(),
        lease_token=NULL,lease_expires_at=NULL WHERE account_id=NULLIF(current_setting('learner.account_id',true),'')::uuid
        AND created_at<clock_timestamp()-interval '5 minutes' AND (state='queued' OR
        (state='running' AND lease_expires_at<=clock_timestamp()));
$$;
REVOKE ALL ON FUNCTION learner.expire_pending() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION learner.expire_pending() TO learner_app;

CREATE OR REPLACE FUNCTION learner.enqueue(rev uuid, lang text, jobmode text, src text, selection uuid[], req uuid, digest text)
RETURNS TABLE(job uuid, failure text) LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
    owner_id uuid := NULLIF(current_setting('learner.account_id',true),'')::uuid;
    old learner.execution;
    problem catalog.problem;
    runtime text;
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
    SELECT image INTO runtime FROM judge.capacity WHERE seen_at>clock_timestamp()-interval '20 seconds'
        ORDER BY seen_at DESC LIMIT 1;
    IF runtime IS NULL OR (SELECT count(*) FROM learner.execution WHERE state<>'finished')>=10 THEN
        RETURN QUERY SELECT NULL::uuid,'judge_unavailable'; RETURN;
    END IF;
    INSERT INTO learner.execution(account_id,problem_id,problem_slug,revision_id,language,mode,request_key,request_hash,image)
        VALUES(owner_id,problem.id,problem.slug,rev,lang,jobmode,req,digest,runtime) RETURNING id INTO job;
    INSERT INTO learner.execution_payload VALUES(job,src,selection);
    RETURN NEXT;
END $$;
REVOKE ALL ON FUNCTION learner.enqueue(uuid,text,text,text,uuid[],uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION learner.enqueue(uuid,text,text,text,uuid[],uuid,text) TO learner_app;

CREATE OR REPLACE FUNCTION judge.heartbeat(worker_id uuid, runtime text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
    DELETE FROM judge.capacity WHERE seen_at < clock_timestamp()-interval '1 day';
    INSERT INTO judge.capacity VALUES(worker_id,runtime,clock_timestamp())
    ON CONFLICT(worker) DO UPDATE SET image=excluded.image,seen_at=excluded.seen_at;
$$;
CREATE OR REPLACE FUNCTION judge.offline(worker_id uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$ DELETE FROM judge.capacity WHERE worker=worker_id $$;

CREATE OR REPLACE FUNCTION judge.reap() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
    UPDATE learner.execution SET state='finished',verdict='system_error',finished_at=clock_timestamp(),
        lease_token=NULL, lease_expires_at=NULL
        WHERE (state='running' AND lease_expires_at<=clock_timestamp() AND attempt>=3)
            OR (state='queued' AND created_at < clock_timestamp()-interval '5 minutes');
    UPDATE learner.execution SET state='queued',lease_token=NULL,lease_expires_at=NULL,
        available_at=clock_timestamp()+interval '1 second'*attempt
        WHERE state='running' AND lease_expires_at<=clock_timestamp() AND attempt<3;
END $$;

CREATE OR REPLACE FUNCTION judge.claim(runtime text)
RETURNS TABLE(id uuid, token uuid, mode text, source text, fixtures jsonb) LANGUAGE plpgsql
SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
    job learner.execution;
    payload learner.execution_payload;
BEGIN
    UPDATE learner.execution e SET state='running',attempt=attempt+1,lease_token=gen_random_uuid(),
        lease_expires_at=clock_timestamp()+interval '45 seconds' WHERE e.id=(
        SELECT q.id FROM learner.execution q WHERE q.state='queued' AND q.image=runtime AND q.protocol=1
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

CREATE OR REPLACE FUNCTION judge.renew(job uuid, token uuid) RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
    WITH renewed AS (UPDATE learner.execution SET lease_expires_at=clock_timestamp()+interval '45 seconds'
        WHERE id=job AND state='running' AND lease_token=token AND lease_expires_at>clock_timestamp() RETURNING 1)
    SELECT EXISTS (SELECT FROM renewed);
$$;

CREATE OR REPLACE FUNCTION judge.finish(job uuid, token uuid, outcome text, feedback jsonb) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
    current_job learner.execution;
    selected uuid[];
BEGIN
    SELECT * INTO current_job FROM learner.execution WHERE id=job AND state='running'
        AND lease_token=token AND lease_expires_at>clock_timestamp() FOR UPDATE;
    IF NOT FOUND THEN RETURN false; END IF;
    IF outcome='system_error' AND current_job.attempt<3 THEN
        UPDATE learner.execution SET state='queued',lease_token=NULL,lease_expires_at=NULL,
            available_at=clock_timestamp()+interval '1 second'*attempt WHERE id=job;
        RETURN true;
    END IF;
    IF feedback IS NOT NULL THEN
        SELECT sample_case_ids INTO STRICT selected FROM learner.execution_payload WHERE execution_id=job;
        IF current_job.mode<>'sample' OR jsonb_typeof(feedback)<>'array' OR
            jsonb_array_length(feedback)>cardinality(selected) OR octet_length(feedback::text)>200000 OR
            EXISTS (SELECT FROM jsonb_array_elements(feedback) WITH ORDINALITY AS f(item,pos)
                WHERE (item->>'caseId')::uuid IS DISTINCT FROM selected[pos] OR
                jsonb_typeof(item)<>'object' OR (item-'caseId'-'outcome'-'actual')<>'{}'::jsonb OR
                coalesce(item->>'outcome','') NOT IN ('passed','wrong_answer','runtime_error','memory_limit','time_limit','output_limit')) THEN
            RAISE EXCEPTION 'invalid sample feedback';
        END IF;
    END IF;
    UPDATE learner.execution SET state='finished',lease_token=NULL,lease_expires_at=NULL,verdict=outcome,
        finished_at=clock_timestamp(),cases=feedback WHERE id=job;
    RETURN true;
END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA judge FROM PUBLIC;
GRANT USAGE ON SCHEMA judge TO judge_worker;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA judge TO judge_worker;
COMMIT;
