# Restricted frontend staging

The [D1 guest package and D2 operator checklist](../deploy/guest/README.md) define the restricted candidate. These are local configurations. Azure access, pricing, networking, service enforcement and resource headroom still require operator verification. Do not admit reviewers until both owners sign off.

## Build a candidate

Run these checks off-host. Use a clean checkout of the approved revision, Node.js 22.20+ and npm. CI uses Node 22. From `web/` run the following with `FIELDWORK_MOCK` **unset** during build and runtime. Even a non-empty value such as `0` is rejected. Port 43119 belongs to the development fixture.

```sh
npm ci
npm run lint
npm test
npm run test:artifacts -- --build
npm run typecheck
cmp public/monaco/purify.es.mjs node_modules/dompurify/dist/purify.es.mjs
python3 tests/browser/production.py
```

The artifact check invokes `npm run build` with harmless leak-detection markers and scans the emitted files and deployment traces. The prebuild bundles the local Monaco ESM editor, workers and patched DOMPurify. The last smoke check needs Playwright, Chromium and free loopback port 3196. Run development browser suites separately as described in [DEVELOPMENT.md](DEVELOPMENT.md). Keep the revision, build ID, lockfile, checks and rollback revision together. Package the production server, runtime dependencies, Next output and public assets from the same build. Exclude developer traces, fixture sources, credentials and local environment files.

## Guest service and ingress

Use the native units from the verified release. Nginx accepts only listed reviewer client certificates on a private HTTPS listener. Next binds to loopback port 3000. The guest ASGI wrapper binds to loopback port 8000. Never start the unrestricted FastAPI entry point in this environment. The guest database has only the catalog migration and synthetic publication. Database changes require backend approval.

Keep `API_INTERNAL_URL` at `http://127.0.0.1:8000`. Set only the catalog socket connection and cursor key on the API. Keep learner, publisher, OIDC and judge credentials out of all runtime units. The guest edge strips identity headers and permits only public API GETs. The wrapper repeats the allowlist for direct and server-side reads. Login, callback, personal APIs and execution are denied. The sign-in link may remain visible.

## Future identity rehearsal only

This needs a separately approved environment and ingress policy. Do not relax the D1 profile in place. Preserve Origin, CSRF, idempotency, draft preconditions, ETag, Retry-After, redirects, separate Set-Cookie headers and no-store responses. Route the exact `/api/v1/auth/callback` to FastAPI ahead of Next. The backend owner sets the exact HTTPS `APP_ORIGIN`, `AUTH_SECRET`, `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` and separate database credentials. Follow the [callback requirements](../README.md#start-the-api). Prove with a synthetic marker that Next never receives the callback and no request query, credential or marker appears in any logs or traces.

## Verify after each rollout

- Probe `/learn` for the expected lesson list and `/api/v1/tracks` for a healthy catalog. A rendered document alone cannot establish API readiness. Check `/api/v1/session` reports a guest in guest review. Verify HTTPS, access control and absence of the development banner. Expect 404 from `/dev/components` and `/learn/missing`.
- Open Dashboard, Explore and a lesson on a narrow and a desktop viewport. Change a value, check feedback and reset local marks. Exercise the catalog, a published track and an existing Python exercise. Inspect the editor module and worker requests, compare the served sanitizer with the verified build and try the text fallback. Use synthetic text. Verify unavailable pages and retry controls. An unpublished exercise can show an unavailable page in a streamed response. Check rendered content as well as status.
- Retest worker unavailability only with development fixtures or a separately authorized controlled integration. Expect feedback, preserved text and no invented solved credit. Check history after ambiguous network failures before retrying. Never use a real submission as a health probe.
- Before authenticated beta, obtain backend evidence for all mandatory live containment tests and an authorized synthetic end-to-end rehearsal covering sign-in, CSRF, session expiry, account isolation, durable saves, conflicts, execution verdicts, history and credit. See [BETA.md](BETA.md).

## Roll back

Close reviewer access for data exposure, unexpected admissions, authentication leakage, reproducible edit loss or critical route failures. Keep authentication and execution restrictions in place. Restore the previous verified web release with its matching static assets and approved upstream configuration, route traffic back and repeat the probes. Retain sanitized timestamps and request IDs for investigation. Database and worker changes require their owners. Do not roll back learner data as part of a web rollback.
