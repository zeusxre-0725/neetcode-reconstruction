DO $publish$
DECLARE
    doc jsonb := current_setting('publisher.manifest')::jsonb;
    digest text := current_setting('publisher.digest');
    owner_id uuid;
    new_revision uuid;
    previous catalog.problem_revision%ROWTYPE;
    track_key uuid;
    topic_key uuid;
BEGIN
    SELECT id INTO owner_id FROM catalog.problem WHERE slug = doc->>'slug';
    IF FOUND THEN
        SELECT * INTO previous FROM catalog.problem_revision
          WHERE problem_id = owner_id AND version = (doc->>'version')::integer;
        IF FOUND THEN
            IF previous.manifest_digest IS DISTINCT FROM digest OR previous.published_at IS NULL THEN
                RAISE EXCEPTION 'a different or staged revision already uses this version';
            END IF;
            -- A replay of a withdrawn or superseded revision also stops here.
            RETURN;
        END IF;
        IF EXISTS (SELECT FROM catalog.problem_revision WHERE problem_id = owner_id
                   AND published_at IS NOT NULL AND version > (doc->>'version')::integer) THEN
            RAISE EXCEPTION 'new revision must be newer than the published versions';
        END IF;
    ELSE
        INSERT INTO catalog.problem(slug) VALUES (doc->>'slug') RETURNING id INTO owner_id;
    END IF;

    INSERT INTO catalog.problem_revision(
        problem_id, version, title, difficulty, statement_md, hints, editorial_md, provenance, manifest_digest
    ) VALUES (
        owner_id, (doc->>'version')::integer, doc->>'title', doc->>'difficulty', doc->>'statement_md',
        doc->'hints', doc->>'editorial_md', doc->>'provenance', digest
    ) RETURNING id INTO new_revision;

    INSERT INTO catalog.revision_language(revision_id, language, starter_source)
        VALUES (new_revision, 'python', doc->'starters'->>'python');
    INSERT INTO catalog.example_case(revision_id, position, input, expected)
        SELECT new_revision, position, item->'input', item->'expected'
        FROM jsonb_array_elements(doc->'examples') WITH ORDINALITY AS cases(item, position);
    INSERT INTO judge_private.test_case(revision_id, position, input, expected)
        SELECT new_revision, position, item->'input', item->'expected'
        FROM jsonb_array_elements(doc->'private_cases') WITH ORDINALITY AS cases(item, position);

    INSERT INTO catalog.track AS t (slug, title, published_at)
        VALUES (doc->'track'->>'slug', doc->'track'->>'title', transaction_timestamp())
        ON CONFLICT (slug) DO UPDATE SET title = excluded.title,
            published_at = coalesce(t.published_at, excluded.published_at)
        RETURNING id INTO track_key;
    INSERT INTO catalog.topic(slug, title) VALUES (doc->'topic'->>'slug', doc->'topic'->>'title')
        ON CONFLICT (slug) DO UPDATE SET title = excluded.title RETURNING id INTO topic_key;
    INSERT INTO catalog.track_topic AS tt (track_id, topic_id, position)
        VALUES (track_key, topic_key, (doc->'topic'->>'position')::integer)
        ON CONFLICT (track_id, topic_id) DO UPDATE SET position = excluded.position
        WHERE tt.position <> excluded.position;
    INSERT INTO catalog.track_problem AS tp (track_id, problem_id, topic_id, position)
        VALUES (track_key, owner_id, topic_key, (doc->>'position')::integer)
        ON CONFLICT (track_id, problem_id) DO UPDATE SET topic_id = excluded.topic_id, position = excluded.position
        WHERE (tp.topic_id, tp.position) IS DISTINCT FROM (excluded.topic_id, excluded.position);

    PERFORM catalog.publish_revision(new_revision);
END
$publish$;
