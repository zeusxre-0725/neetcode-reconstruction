-- PostgreSQL 14+. Apply as the schema owner, with permission to create the reader role.
BEGIN;
SET LOCAL search_path = pg_catalog;
SELECT pg_advisory_xact_lock(170016, 1); -- serialize concurrent applications of this migration

CREATE SCHEMA IF NOT EXISTS catalog;
CREATE SCHEMA IF NOT EXISTS judge_private;
CREATE SCHEMA IF NOT EXISTS catalog_read;
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'catalog_reader') THEN
        CREATE ROLE catalog_reader NOLOGIN;
    ELSIF EXISTS (
        SELECT FROM pg_roles r WHERE r.rolname = 'catalog_reader'
          AND (rolcanlogin OR rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls
               OR EXISTS (SELECT FROM pg_auth_members m WHERE m.member = r.oid))
    ) THEN
        RAISE EXCEPTION 'catalog_reader must be an unprivileged group role';
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS catalog.problem (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    published_revision_id uuid
);

CREATE TABLE IF NOT EXISTS catalog.problem_revision (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    problem_id uuid NOT NULL REFERENCES catalog.problem(id),
    version integer NOT NULL CHECK (version > 0),
    title text NOT NULL CHECK (btrim(title) <> ''),
    difficulty text NOT NULL CHECK (difficulty IN ('easy', 'medium', 'hard')),
    statement_md text NOT NULL CHECK (btrim(statement_md) <> ''),
    hints jsonb NOT NULL DEFAULT '[]' CHECK (
        jsonb_typeof(hints) = 'array' AND NOT jsonb_path_exists(hints, 'strict $[*] ? (@.type() != "string")')
    ),
    editorial_md text NOT NULL CHECK (btrim(editorial_md) <> ''),
    provenance text NOT NULL CHECK (btrim(provenance) <> ''),
    manifest_digest text CHECK (manifest_digest ~ '^[0-9a-f]{64}$'),
    published_at timestamptz,
    UNIQUE (problem_id, version),
    UNIQUE (problem_id, id)
);

DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid = 'catalog.problem'::regclass
                     AND conname = 'current_revision_belongs_to_problem') THEN
        ALTER TABLE catalog.problem ADD CONSTRAINT current_revision_belongs_to_problem
            FOREIGN KEY (id, published_revision_id) REFERENCES catalog.problem_revision(problem_id, id);
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS catalog.revision_language (
    revision_id uuid NOT NULL REFERENCES catalog.problem_revision(id),
    language text NOT NULL CHECK (btrim(language) <> ''),
    starter_source text NOT NULL CHECK (btrim(starter_source) <> ''),
    PRIMARY KEY (revision_id, language)
);

CREATE TABLE IF NOT EXISTS catalog.example_case (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    revision_id uuid NOT NULL REFERENCES catalog.problem_revision(id),
    position integer NOT NULL CHECK (position > 0),
    input jsonb NOT NULL,
    expected jsonb NOT NULL,
    UNIQUE (revision_id, position)
);

CREATE TABLE IF NOT EXISTS judge_private.test_case (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    revision_id uuid NOT NULL REFERENCES catalog.problem_revision(id),
    position integer NOT NULL CHECK (position > 0),
    input jsonb NOT NULL,
    expected jsonb NOT NULL,
    UNIQUE (revision_id, position)
);

CREATE TABLE IF NOT EXISTS catalog.track (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    title text NOT NULL CHECK (btrim(title) <> ''),
    catalog_version bigint NOT NULL DEFAULT 1 CHECK (catalog_version > 0),
    published_at timestamptz
);

CREATE TABLE IF NOT EXISTS catalog.topic (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    title text NOT NULL CHECK (btrim(title) <> '')
);

CREATE TABLE IF NOT EXISTS catalog.track_topic (
    track_id uuid NOT NULL REFERENCES catalog.track(id),
    topic_id uuid NOT NULL REFERENCES catalog.topic(id),
    position integer NOT NULL CHECK (position > 0),
    PRIMARY KEY (track_id, topic_id),
    UNIQUE (track_id, position)
);

CREATE TABLE IF NOT EXISTS catalog.track_problem (
    track_id uuid NOT NULL,
    problem_id uuid NOT NULL REFERENCES catalog.problem(id),
    topic_id uuid NOT NULL,
    position integer NOT NULL CHECK (position > 0),
    PRIMARY KEY (track_id, problem_id),
    FOREIGN KEY (track_id, topic_id) REFERENCES catalog.track_topic(track_id, topic_id),
    UNIQUE (track_id, topic_id, position)
);

CREATE TABLE IF NOT EXISTS catalog.topic_edge (
    track_id uuid NOT NULL,
    prerequisite_id uuid NOT NULL,
    next_id uuid NOT NULL CHECK (next_id <> prerequisite_id),
    PRIMARY KEY (track_id, prerequisite_id, next_id),
    FOREIGN KEY (track_id, prerequisite_id) REFERENCES catalog.track_topic(track_id, topic_id),
    FOREIGN KEY (track_id, next_id) REFERENCES catalog.track_topic(track_id, topic_id)
);

CREATE INDEX IF NOT EXISTS track_problem_by_problem ON catalog.track_problem(problem_id);
CREATE INDEX IF NOT EXISTS track_topic_by_topic ON catalog.track_topic(topic_id);

-- Catalog writes are small, infrequent publisher transactions. Writing this singleton before
-- each edit serializes membership, fixture and graph changes with publication. Under repeatable
-- read, two conflicting writers get a serialization failure instead of validating stale data.
CREATE TABLE IF NOT EXISTS catalog.writer_lock (
    singleton boolean PRIMARY KEY CHECK (singleton)
);
INSERT INTO catalog.writer_lock VALUES (true) ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION catalog.serialize_writers() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    UPDATE catalog.writer_lock SET singleton = true WHERE singleton;
    RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION catalog.reject_truncate() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'catalog content must be changed with row-level writes';
END $$;

DO $$
DECLARE
    rel regclass;
BEGIN
    FOREACH rel IN ARRAY ARRAY[
        'catalog.problem', 'catalog.problem_revision', 'catalog.revision_language',
        'catalog.example_case', 'judge_private.test_case', 'catalog.track', 'catalog.topic',
        'catalog.track_topic', 'catalog.track_problem', 'catalog.topic_edge'
    ]::regclass[] LOOP
        EXECUTE format('CREATE OR REPLACE TRIGGER serialize_writers BEFORE INSERT OR UPDATE OR DELETE
            ON %s FOR EACH STATEMENT EXECUTE FUNCTION catalog.serialize_writers()', rel);
        EXECUTE format('CREATE OR REPLACE TRIGGER reject_truncate BEFORE TRUNCATE
            ON %s FOR EACH STATEMENT EXECUTE FUNCTION catalog.reject_truncate()', rel);
    END LOOP;
END $$;

CREATE OR REPLACE FUNCTION catalog.guard_revision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP <> 'INSERT' AND OLD.published_at IS NOT NULL THEN
        RAISE EXCEPTION 'published revisions are immutable';
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    IF NEW.published_at IS NOT NULL THEN
        IF NOT EXISTS (SELECT FROM catalog.example_case WHERE revision_id = NEW.id)
           OR NOT EXISTS (SELECT FROM judge_private.test_case WHERE revision_id = NEW.id)
           OR NOT EXISTS (SELECT FROM catalog.revision_language WHERE revision_id = NEW.id) THEN
            RAISE EXCEPTION 'publication requires an example, private case and language starter';
        END IF;
    END IF;
    RETURN NEW;
END $$;

CREATE OR REPLACE TRIGGER guard_revision BEFORE INSERT OR UPDATE OR DELETE
    ON catalog.problem_revision FOR EACH ROW EXECUTE FUNCTION catalog.guard_revision();

CREATE OR REPLACE FUNCTION catalog.guard_revision_child() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    -- Check both sides so an update cannot move a case into or out of frozen content.
    IF EXISTS (SELECT FROM catalog.problem_revision WHERE published_at IS NOT NULL
               AND id IN (OLD.revision_id, NEW.revision_id)) THEN
        RAISE EXCEPTION 'children of published revisions are immutable';
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END $$;

CREATE OR REPLACE TRIGGER guard_child BEFORE INSERT OR UPDATE OR DELETE
    ON catalog.revision_language FOR EACH ROW EXECUTE FUNCTION catalog.guard_revision_child();
CREATE OR REPLACE TRIGGER guard_child BEFORE INSERT OR UPDATE OR DELETE
    ON catalog.example_case FOR EACH ROW EXECUTE FUNCTION catalog.guard_revision_child();
CREATE OR REPLACE TRIGGER guard_child BEFORE INSERT OR UPDATE OR DELETE
    ON judge_private.test_case FOR EACH ROW EXECUTE FUNCTION catalog.guard_revision_child();

CREATE OR REPLACE FUNCTION catalog.guard_pointer() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'UPDATE' AND NEW.id <> OLD.id THEN
        RAISE EXCEPTION 'problem identity is immutable';
    END IF;
    IF NEW.published_revision_id IS NOT NULL AND NOT EXISTS (
        SELECT FROM catalog.problem_revision WHERE id = NEW.published_revision_id
            AND problem_id = NEW.id AND published_at IS NOT NULL
    ) THEN
        RAISE EXCEPTION 'current revision must be a published revision of this problem';
    END IF;
    RETURN NEW;
END $$;

CREATE OR REPLACE TRIGGER guard_pointer BEFORE INSERT OR UPDATE
    ON catalog.problem FOR EACH ROW EXECUTE FUNCTION catalog.guard_pointer();

CREATE OR REPLACE FUNCTION catalog.publish_revision(target uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
    owner_id uuid;
BEGIN
    UPDATE catalog.problem_revision SET published_at = transaction_timestamp()
        WHERE id = target AND published_at IS NULL RETURNING problem_id INTO owner_id;
    IF NOT FOUND THEN
        IF NOT EXISTS (SELECT FROM catalog.problem_revision WHERE id = target) THEN
            RAISE EXCEPTION 'unknown exercise revision';
        END IF;
        RETURN; -- Replaying an already published revision preserves the current pointer.
    END IF;
    UPDATE catalog.problem SET published_revision_id = target
        WHERE id = owner_id AND published_revision_id IS DISTINCT FROM target;
END $$;

CREATE OR REPLACE FUNCTION catalog.validate_topic_edge() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF EXISTS (
        WITH RECURSIVE reachable(id) AS (
            SELECT NEW.next_id
            UNION
            SELECT e.next_id FROM catalog.topic_edge e JOIN reachable r ON e.prerequisite_id = r.id
            WHERE e.track_id = NEW.track_id
        )
        SELECT FROM reachable WHERE id = NEW.prerequisite_id
    ) THEN
        RAISE EXCEPTION 'topic prerequisites must form an acyclic graph';
    END IF;
    RETURN NULL;
END $$;

CREATE OR REPLACE TRIGGER validate_edge AFTER INSERT OR UPDATE ON catalog.topic_edge
    FOR EACH ROW EXECUTE FUNCTION catalog.validate_topic_edge();

CREATE OR REPLACE FUNCTION catalog.bump_problem_tracks() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    UPDATE catalog.track t SET catalog_version = catalog_version + 1
        FROM catalog.track_problem p WHERE p.problem_id = NEW.id AND p.track_id = t.id;
    RETURN NULL;
END $$;

CREATE OR REPLACE TRIGGER bump_problem_tracks AFTER UPDATE ON catalog.problem FOR EACH ROW
    WHEN (OLD.published_revision_id IS DISTINCT FROM NEW.published_revision_id
          OR (NEW.published_revision_id IS NOT NULL AND OLD.slug <> NEW.slug))
    EXECUTE FUNCTION catalog.bump_problem_tracks();

CREATE OR REPLACE FUNCTION catalog.bump_topic_tracks() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    UPDATE catalog.track t SET catalog_version = catalog_version + 1
        FROM catalog.track_topic m WHERE m.topic_id = NEW.id AND m.track_id = t.id;
    RETURN NULL;
END $$;

CREATE OR REPLACE TRIGGER bump_topic_tracks AFTER UPDATE ON catalog.topic FOR EACH ROW
    WHEN (OLD.slug <> NEW.slug OR OLD.title <> NEW.title) EXECUTE FUNCTION catalog.bump_topic_tracks();

CREATE OR REPLACE FUNCTION catalog.bump_membership_tracks() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    old_track uuid := OLD.track_id;
    new_track uuid := NEW.track_id;
BEGIN
    IF TG_OP = 'UPDATE' AND OLD IS NOT DISTINCT FROM NEW THEN RETURN NULL; END IF;
    IF TG_TABLE_NAME = 'track_problem' THEN
        IF NOT EXISTS (SELECT FROM catalog.problem WHERE id = OLD.problem_id AND published_revision_id IS NOT NULL)
            THEN old_track := NULL; END IF;
        IF NOT EXISTS (SELECT FROM catalog.problem WHERE id = NEW.problem_id AND published_revision_id IS NOT NULL)
            THEN new_track := NULL; END IF;
    END IF;
    UPDATE catalog.track SET catalog_version = catalog_version + 1 WHERE id IN (old_track, new_track);
    RETURN NULL;
END $$;

CREATE OR REPLACE TRIGGER bump_tracks AFTER INSERT OR UPDATE OR DELETE ON catalog.track_topic
    FOR EACH ROW EXECUTE FUNCTION catalog.bump_membership_tracks();
CREATE OR REPLACE TRIGGER bump_tracks AFTER INSERT OR UPDATE OR DELETE ON catalog.track_problem
    FOR EACH ROW EXECUTE FUNCTION catalog.bump_membership_tracks();
CREATE OR REPLACE TRIGGER bump_tracks AFTER INSERT OR UPDATE OR DELETE ON catalog.topic_edge
    FOR EACH ROW EXECUTE FUNCTION catalog.bump_membership_tracks();

CREATE OR REPLACE FUNCTION catalog.track_metadata_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF (OLD.slug, OLD.title, OLD.published_at) IS DISTINCT FROM (NEW.slug, NEW.title, NEW.published_at) THEN
        NEW.catalog_version := OLD.catalog_version + 1;
    END IF;
    IF NEW.catalog_version < OLD.catalog_version THEN
        RAISE EXCEPTION 'catalog version must not decrease';
    END IF;
    RETURN NEW;
END $$;

CREATE OR REPLACE TRIGGER track_metadata_version BEFORE UPDATE ON catalog.track
    FOR EACH ROW EXECUTE FUNCTION catalog.track_metadata_version();

-- Centralize both publication predicates. The read role receives only the explicit projections below.
CREATE OR REPLACE VIEW catalog.current_problems AS
    SELECT p.id, p.slug, r.id AS revision_id, r.title, r.difficulty,
           r.statement_md, r.hints, r.editorial_md
    FROM catalog.problem p JOIN catalog.problem_revision r
        ON r.id = p.published_revision_id AND r.problem_id = p.id
    WHERE r.published_at IS NOT NULL;

CREATE OR REPLACE VIEW catalog_read.problems WITH (security_barrier = true) AS
    SELECT id, slug, revision_id, title, difficulty, statement_md, hints FROM catalog.current_problems;
CREATE OR REPLACE VIEW catalog_read.editorials WITH (security_barrier = true) AS
    SELECT slug, revision_id, editorial_md AS body_md FROM catalog.current_problems;
CREATE OR REPLACE VIEW catalog_read.examples WITH (security_barrier = true) AS
    SELECT e.revision_id, e.id, e.position, e.input, e.expected
    FROM catalog.example_case e JOIN catalog.current_problems p USING (revision_id);
CREATE OR REPLACE VIEW catalog_read.languages WITH (security_barrier = true) AS
    SELECT l.revision_id, l.language, l.starter_source
    FROM catalog.revision_language l JOIN catalog.current_problems p USING (revision_id);

CREATE OR REPLACE VIEW catalog_read.track_problems WITH (security_barrier = true) AS
    SELECT m.track_id, p.id, p.slug, p.title, p.difficulty, m.topic_id, t.slug AS topic_slug,
           tt.position AS topic_position, m.position AS problem_position
    FROM catalog.track_problem m JOIN catalog.current_problems p ON p.id = m.problem_id
        JOIN catalog.track tr ON tr.id = m.track_id
        JOIN catalog.track_topic tt ON tt.track_id = m.track_id AND tt.topic_id = m.topic_id
        JOIN catalog.topic t ON t.id = m.topic_id
    WHERE tr.published_at IS NOT NULL;

CREATE OR REPLACE VIEW catalog_read.tracks WITH (security_barrier = true) AS
    SELECT t.id, t.slug, t.title, t.catalog_version, count(m.id) AS problem_count
    FROM catalog.track t LEFT JOIN catalog_read.track_problems m ON m.track_id = t.id
    WHERE t.published_at IS NOT NULL GROUP BY t.id;

CREATE OR REPLACE VIEW catalog_read.topics WITH (security_barrier = true) AS
    SELECT tt.track_id, t.id, t.slug, t.title, tt.position, count(m.id) AS problem_count
    FROM catalog.track_topic tt JOIN catalog.topic t ON t.id = tt.topic_id
        JOIN catalog.track tr ON tr.id = tt.track_id
        LEFT JOIN catalog_read.track_problems m ON m.track_id = tt.track_id AND m.topic_id = tt.topic_id
    WHERE tr.published_at IS NOT NULL GROUP BY tt.track_id, t.id, tt.position;

CREATE OR REPLACE VIEW catalog_read.edges WITH (security_barrier = true) AS
    SELECT e.track_id, e.prerequisite_id AS from_topic_id, e.next_id AS to_topic_id
    FROM catalog.topic_edge e JOIN catalog.track t ON t.id = e.track_id WHERE t.published_at IS NOT NULL;

REVOKE ALL ON SCHEMA catalog, judge_private, catalog_read FROM PUBLIC, catalog_reader;
REVOKE ALL ON ALL TABLES IN SCHEMA catalog, judge_private, catalog_read FROM PUBLIC, catalog_reader;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA catalog FROM PUBLIC, catalog_reader;
GRANT USAGE ON SCHEMA catalog_read TO catalog_reader;
GRANT SELECT ON catalog_read.tracks, catalog_read.topics, catalog_read.edges, catalog_read.track_problems,
    catalog_read.problems, catalog_read.editorials, catalog_read.examples, catalog_read.languages TO catalog_reader;
COMMIT;
