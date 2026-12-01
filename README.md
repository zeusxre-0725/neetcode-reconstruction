# Published exercise catalog

The catalog serves an original sensor exercise through five read-only endpoints. Publishing runs separately as an operator command. Only public views are granted to the API database role. The reference routine and synthetic private fixtures live in the publisher package. An API deployment needs only the `catalog_api` package and its dependencies.

## Install and migrate

Use Python 3.10+ and a dedicated PostgreSQL 14+ database. From the repository root:

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
export PUBLISH_DATABASE_URL='postgresql://catalog_owner@localhost/catalog'
psql "$PUBLISH_DATABASE_URL" -X -v ON_ERROR_STOP=1 -f migrations/001_catalog.sql
python -m publisher
```

Create the database beforehand. The migration account needs permission to create schemas and the cluster-wide `catalog_reader` group. For this milestone the publisher runs as the catalog schema owner. Use PostgreSQL's normal credential configuration, such as a protected password file. The migration is transactional and safe to rerun. Replaying an identical manifest preserves IDs, row counts and catalog versions. Changed content requires a newer integer revision. To verify and publish another supported manifest, run `python -m publisher path/to/manifest.json`. The current publisher supports the built-in quiet-spell Python reference only. A future language image and judge are outside this milestone.

Create a dedicated login once using an administrator. For password authentication, set the password interactively:

```sql
CREATE ROLE catalog_web LOGIN IN ROLE catalog_reader;
\password catalog_web
```

## Start the API

```sh
export CATALOG_DATABASE_URL='postgresql://catalog_web@localhost/catalog'
export CATALOG_CURSOR_SECRET="$(python -c 'import secrets; print(secrets.token_hex(32))')"
uvicorn catalog_api.main:app --host 127.0.0.1 --port 8000
```

Keep the cursor secret stable across restarts and API replicas. The development command generates a new secret each time it is executed. OpenAPI is at `/openapi.json` and the interactive documentation at `/docs`.

```sh
base=http://127.0.0.1:8000/api/v1
curl "$base/tracks"
curl "$base/tracks/sensor-basics"
curl "$base/tracks/sensor-basics/problems?topic=reading-streams&q=quiet&difficulty=easy"
curl "$base/problems/quiet-spell"
curl "$base/problems/quiet-spell/editorial"
```

The problem has a stable UUID and a separate immutable revision UUID. Practice rows and topic membership point to the same problem. Catalog cursors bind to the query and version. Restart pagination on HTTP 409 after publication changes the track.

## Verify

```sh
python -m pip install -r requirements-test.txt
export CATALOG_TEST_ADMIN_DSN='postgresql://postgres@localhost/postgres'
python -m pytest -q
```

Use a disposable PostgreSQL cluster with an administrator login. Tests create uniquely named databases and API logins, exercise the endpoints as restricted readers, and remove those temporary databases and logins. The shared NOLOGIN group remains. Configure local password or trust authentication for the disposable test logins. Only synthetic fixtures are checked into this repository. Production private fixtures would be supplied privately to the publisher.

For sandboxed Unix development without socket permissions, install the PostgreSQL server tools and `uvloop`, then run as a non-root user:

```sh
python -m pip install uvloop
CATALOG_STANDALONE=1 python -m pytest -q
```

This mode runs the publisher SQL and API queries against disposable PostgreSQL standalone backends and sends HTTP requests in process. It skips the concurrent-writer test. Use the default networked mode to verify psycopg transport, transaction snapshots across request queries, and concurrent publication.
