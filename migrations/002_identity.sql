BEGIN;
SET LOCAL search_path = pg_catalog;
SELECT pg_advisory_xact_lock(170016, 2);

DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'learner_app') THEN
        CREATE ROLE learner_app NOLOGIN;
    ELSIF EXISTS (
        SELECT FROM pg_roles r WHERE r.rolname = 'learner_app'
          AND (rolcanlogin OR rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls
               OR EXISTS (SELECT FROM pg_auth_members m WHERE m.member = r.oid))
    ) THEN
        RAISE EXCEPTION 'learner_app must be an unprivileged group role';
    END IF;
END $$;

CREATE SCHEMA IF NOT EXISTS learner;
REVOKE ALL ON SCHEMA learner FROM PUBLIC;
CREATE TABLE IF NOT EXISTS learner.account (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    display_name text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS learner.identity (
    issuer text NOT NULL,
    subject text NOT NULL,
    account_id uuid NOT NULL REFERENCES learner.account ON DELETE CASCADE,
    PRIMARY KEY (issuer, subject)
);
CREATE TABLE IF NOT EXISTS learner.login_flow (
    state_digest bytea PRIMARY KEY,
    browser_binding_digest bytea NOT NULL,
    nonce text NOT NULL,
    pkce_verifier text NOT NULL,
    return_path text NOT NULL,
    expires_at timestamptz NOT NULL DEFAULT now() + interval '10 minutes'
);
CREATE INDEX IF NOT EXISTS login_flow_expiry ON learner.login_flow(expires_at);
CREATE TABLE IF NOT EXISTS learner.session (
    token_digest bytea PRIMARY KEY,
    account_id uuid NOT NULL REFERENCES learner.account ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    last_seen_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL DEFAULT now() + interval '7 days',
    revoked_at timestamptz
);
CREATE INDEX IF NOT EXISTS session_account ON learner.session(account_id);
CREATE INDEX IF NOT EXISTS session_expiry ON learner.session(expires_at);
GRANT USAGE ON SCHEMA learner TO learner_app;
GRANT SELECT, INSERT ON learner.identity, learner.account TO learner_app;
GRANT UPDATE (display_name) ON learner.account TO learner_app;
GRANT SELECT, INSERT, DELETE ON learner.login_flow TO learner_app;
GRANT SELECT, INSERT, UPDATE (last_seen_at, revoked_at) ON learner.session TO learner_app;
COMMIT;
