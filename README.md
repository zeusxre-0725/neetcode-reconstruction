# Fieldwork learning platform

Fieldwork combines a Next.js practice workspace with the FastAPI catalog, PostgreSQL learner storage and an independently operated Python judge. Practice and Roadmaps share a stable exercise ID. Drafts and attempts retain the exercise revision.

## Install and migrate

Use Python 3.11+ and PostgreSQL 14+ with its client tools. Give each developer a separate local database and login credentials. For a fresh local cluster, create the owner and database once as a PostgreSQL administrator in `psql`:

```sql
CREATE ROLE catalog_owner LOGIN CREATEROLE;
\password catalog_owner
CREATE DATABASE catalog OWNER catalog_owner;
```

For a **fresh database**, run the following from the repository root. For an existing database already at 004, use the upgrade command below.

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
export PUBLISH_DATABASE_URL='postgresql://catalog_owner@localhost/catalog'
for migration in migrations/*.sql; do
  psql "$PUBLISH_DATABASE_URL" -X -v ON_ERROR_STOP=1 -f "$migration" || exit 1
done
python -m publisher
```

For upgrades, apply only pending migrations in order as the schema owner. Replaying 004 on an active queue would restore older function definitions. On a database already at 004, run this command once with the owner connection configured.

```sh
psql "$PUBLISH_DATABASE_URL" -X -v ON_ERROR_STOP=1 -f migrations/005_execution_protocol.sql
```

Migration 005 initially selects Protocol 1 for compatibility. The current worker serves Protocol 2. Follow the [admission and rollback procedure](judge/README.md#queue-compatibility-and-rollout) before expecting new jobs to reach that worker.

The default publisher command still publishes only Quiet Spell. Verify either original exercise locally without database credentials or a worker.

```sh
python -m publisher --verify
python -m publisher --verify publisher/dispatch-order.json
```

For an approved local catalog, a maintainer can publish Dispatch Order separately with `python -m publisher publisher/dispatch-order.json`. Use a protected PostgreSQL password file or equivalent local credential configuration. Keep the owner connection exclusive to maintenance. Identical replay preserves IDs, row counts and catalog versions. Changed content requires a newer integer revision. See the [publisher guide](publisher/README.md) for exercise contracts, trust boundaries and placement rules.

Create a dedicated login once using an administrator. For password authentication, set the password interactively:

```sql
CREATE ROLE catalog_web LOGIN IN ROLE catalog_reader;
CREATE ROLE learner_web LOGIN IN ROLE learner_app;
\password learner_web
\password catalog_web
```

## Start the API

```sh
export CATALOG_DATABASE_URL='postgresql://catalog_web@localhost/catalog'
export LEARNER_DATABASE_URL='postgresql://learner_web@localhost/catalog'
export CATALOG_CURSOR_SECRET="$(python -c 'import secrets; print(secrets.token_hex(32))')"
export APP_ORIGIN='https://localhost:3000'
export AUTH_SECRET="$(python -c 'from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())')"
# Set OIDC_ISSUER, OIDC_CLIENT_ID and OIDC_CLIENT_SECRET for your development provider.
uvicorn catalog_api.main:app --host 127.0.0.1 --port 8000
```

Uvicorn records the OIDC callback method, path and status. Its callback access entry omits the entire query, its ASGI trace omits the callback scope, and unexpected callback exceptions use a generic diagnostic. Other access logs retain their usual format. Keep HTTP wire debugging, header/body capture and exception-local capture disabled in identity environments.

**Use only synthetic identities and disposable codes with `next dev`.** In the normal development build, Next.js 16.4.5 writes the callback query to `web/.next/dev/trace`. A synthetic marker appeared in `tags.url` on the `handle-request` and `memory-usage` spans and in `tags.path` on `render-path`. Next's development server takes these values from `req.url`; it starts `handle-request` before the application route runs. Its JSON trace reporter writes the spans independently of the console filter. The pinned version exposes no supported per-route field redactor for this file. Treat development traces as sensitive and exclude them from shared diagnostics.

**Production routing requirement.** At the public HTTPS ingress, give the exact path `/api/v1/auth/callback` a direct upstream route to FastAPI ahead of the general Next.js route. Keep the registered public URL equal to `APP_ORIGIN` plus that path. Forward the original query and browser cookies to FastAPI, and pass its redirect and `Set-Cookie` headers back to the browser. With this routing, Next.js never receives the callback. The repository's catch-all Next.js API route would otherwise proxy it; the repository does not provision or attest the ingress rule.

Before enabling real sign-in, send a callback with a unique synthetic marker through the deployed public origin. Confirm FastAPI receives it, the Next.js upstream receives no callback, and the marker is absent from ingress access and error logs, APM spans and exports, and hosting or deployment logs. Configure those systems to omit query strings, cookies and authorization headers, including on error responses.

Generate the two keys once per development environment. Save their values in a password manager or a permission-restricted, ignored local environment file and export them before subsequent launches. Rerunning the generation commands replaces the keys. The API reads the process environment; it does not automatically load a root `.env` file. OpenAPI is at `/openapi.json` and the interactive documentation at `/docs`.

```sh
base=http://127.0.0.1:8000/api/v1
curl "$base/tracks"
curl "$base/tracks/sensor-basics"
curl "$base/tracks/sensor-basics/problems?topic=reading-streams&q=quiet&difficulty=easy"
curl "$base/problems/quiet-spell"
curl "$base/problems/quiet-spell/editorial"
```

The problem has a stable UUID and a separate immutable revision UUID. Practice rows and topic membership point to the same problem. Catalog cursors bind to the query and version. Restart pagination on HTTP 409 after publication changes the track.

## Start the frontend

For independent frontend development with synthetic sessions, in-memory drafts, and repeatable browser tests, follow the [frontend development guide](web/DEVELOPMENT.md).

Use Node 22.20+ and npm. In a second terminal:

```sh
cd web
npm ci
API_INTERNAL_URL=http://127.0.0.1:8000 npm run dev -- --experimental-https
```

Open `https://localhost:3000`. Use a locally trusted development certificate. If you already have one, pass `--experimental-https-key <key> --experimental-https-cert <cert>` as well. Public browsing works before identity configuration. For synthetic development sign-in, register the exact callback `https://localhost:3000/api/v1/auth/callback` at an HTTPS OpenID Connect provider supporting PKCE S256, RS256 ID tokens and client-secret basic authentication. Set the three OIDC variables in the API environment and keep the Fernet key stable. The browser's origin must match APP_ORIGIN. The Next.js API route forwards cookies and redirects to FastAPI on the same browser origin.

## Exercise the learner workflow

1. Open Sensor Basics from Practice. Select Quiet Spell, read the statement, input bounds and examples, and edit the Python starter. Try the text editor fallback on a small screen.
2. Sign in, save your draft and reload. Reopen the same exercise through Roadmaps. Its ID, revision and saved draft should match. In two tabs, saving an older copy should display a conflict and preserve your local text.
3. Select a sample and run. An installation without a ready worker should return a readable unavailable message (HTTP 503), preserve the draft, and leave history and progress untouched.
4. For live execution, use the [dedicated judge instructions](judge/README.md) to register a restricted worker login and validate the runtime on a separate Linux host. Run the isolated-host tests before starting the worker. Never give the API process the worker DSN or Docker access.
5. With the verified worker connected, try an incorrect program, then a correct Python program that reads the JSON object from stdin and prints the answer as JSON. A passing sample should show public feedback and leave solved credit at zero. A passing submission should appear in History and mark the exercise solved in Practice and Roadmaps. Submit again and check that the count stays at one.
6. Sign out and sign in as a different account. Drafts, results, source history and progress should belong to the second account.

## Local verification

```sh
(cd web && npm test && npm run lint && npm run build && npm run typecheck)
```

The frontend linter checks TypeScript syntax trees for unsafe constructs. The build serves Monaco from local assets. Backend tests include a synthetic OIDC provider and controlled verdicts for database workflow tests. Live containment requires the separate judge-host test.

## Verify

```sh
python -m pip install -r requirements-test.txt
export CATALOG_TEST_ADMIN_DSN='postgresql://postgres@localhost/postgres'
python -m pytest -q
```

Use a disposable PostgreSQL cluster with an administrator login. Tests create uniquely named databases and API logins, exercise the endpoints as restricted readers, and remove those temporary databases and logins. The cluster-wide NOLOGIN group roles remain. Configure local password or trust authentication for the disposable test logins. Only synthetic fixtures are checked into this repository. Production private fixtures would be supplied privately to the publisher.

For sandboxed Unix development without socket permissions, install the PostgreSQL server tools and `uvloop`, then run as a non-root user:

```sh
python -m pip install uvloop
CATALOG_STANDALONE=1 python -m pytest -q
```

This mode runs the publisher SQL and API queries against disposable PostgreSQL standalone backends and sends HTTP requests in process. It skips concurrent publication and concurrent first-login tests. Use the default multi-session mode to verify psycopg transport, transaction snapshots across request queries, and concurrent publication. Both modes skip the four dedicated-host tests unless explicitly enabled on a prepared host.


## Working together

Use a separate feature branch and local environment per developer. Share the frontend lockfile, SQL migrations and synthetic test fixtures through Git. Keep database dumps, provider credentials, local TLS keys and environment files outside commits. Before proposing a change, inspect `git status --short --untracked-files=all` and `git diff --cached`. Use an ignored `dumps/` directory for exports, including plain SQL files with arbitrary names.
