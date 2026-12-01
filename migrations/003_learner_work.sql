BEGIN;

-- Only revision identity and language are needed when reopening an older draft.
CREATE OR REPLACE VIEW learner.published_language WITH (security_barrier = true) AS
SELECT r.id AS revision_id, r.problem_id, r.version, l.language
FROM catalog.problem_revision r JOIN catalog.revision_language l ON l.revision_id = r.id
WHERE r.published_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS learner.draft (
    account_id uuid NOT NULL REFERENCES learner.account(id) ON DELETE CASCADE,
    revision_id uuid NOT NULL,
    language text NOT NULL,
    source text NOT NULL CHECK (octet_length(source) <= 32768),
    version bigint NOT NULL DEFAULT 1 CHECK (version > 0),
    updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (account_id, revision_id, language),
    FOREIGN KEY (revision_id, language) REFERENCES catalog.revision_language(revision_id,language)
);
ALTER TABLE learner.draft ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS draft_owner ON learner.draft;
CREATE POLICY draft_owner ON learner.draft TO learner_app
USING (account_id = NULLIF(current_setting('learner.account_id', true), '')::uuid)
WITH CHECK (account_id = NULLIF(current_setting('learner.account_id', true), '')::uuid);

GRANT USAGE ON SCHEMA catalog_read TO learner_app;
GRANT SELECT ON ALL TABLES IN SCHEMA catalog_read TO learner_app;
GRANT SELECT ON learner.published_language TO learner_app;
GRANT SELECT, INSERT ON learner.draft TO learner_app;
GRANT UPDATE (source, version, updated_at) ON learner.draft TO learner_app;
COMMIT;
