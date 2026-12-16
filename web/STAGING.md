# Restricted frontend staging

This guide covers a private, guest-only review. No deployment is performed by the test scripts. Keep real sign-in and all learner execution disabled. The repository does not provision the ingress or enforce the invitation boundary. The operator must demonstrate those controls before admitting reviewers.

## Build a candidate

Use a clean checkout of the approved revision, Node.js 22.20+ and npm. CI uses Node 22. From `web/` run the following with `FIELDWORK_MOCK` **unset** during build and runtime. Even a non-empty value such as `0` is rejected. Port 43119 belongs to the development fixture.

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

## Service and ingress

1. Use the existing Next.js service behind the approved HTTPS ingress. Restrict the whole origin to approved reviewers. Set the server-side `API_INTERNAL_URL` to the private FastAPI origin without an API prefix, path or credentials. It defaults to loopback port 8000. Both server reads and the same-origin API proxy append `/api/v1`. Check reachability and certificate trust from the service network. No database, judge or provider secrets belong in the web service.
2. With that environment supplied by the operator, start with `npm run start -- --hostname 127.0.0.1 --port 3000` for a same-host reverse proxy. For separate hosts, bind only within the approved private network. Do not expose the internal services directly. Serve the app, `/_next/static/` and `/monaco/` from this revision on the public origin. Preserve streaming, JavaScript module MIME types and worker paths. Avoid caching private responses, cookies and dynamically rendered pages.
3. Preserve original browser Origin, cookie and request headers, including CSRF, idempotency and draft preconditions. Pass through status, ETag, Retry-After, redirects and separate Set-Cookie values. Respect no-store responses. Avoid logging queries, request bodies, cookies, authorization headers, source code or private results. Keep Next development mode, tracing with raw URLs and real identities separated.
4. For guest review, require operator-enforced restrictions on provider login, authenticated access and execution admissions, including direct API requests. Verify the restrictions without submitting real code. A disabled Protocol 2 admission default alone gives no assurance that all execution paths are disabled. Do not rely on hidden buttons. If isolation cannot be demonstrated, keep access closed.
5. For a later identity rehearsal, the backend owner configures `APP_ORIGIN` to match the exact HTTPS origin, `AUTH_SECRET`, `OIDC_ISSUER`, `OIDC_CLIENT_ID` and `OIDC_CLIENT_SECRET` in FastAPI. Database and cursor settings remain with that service. Follow the [repository callback requirements](../README.md#start-the-api). The exact path `/api/v1/auth/callback` must route directly to FastAPI ahead of Next. Preserve query and cookies in transit, plus the response redirect and cookies. With a synthetic marker verify FastAPI receives the callback, Next never sees it and no marker appears in ingress, service, APM, trace or hosting logs. Keep real authentication disabled pending sign-off.

## Verify after each rollout

- Probe `/learn` for the expected lesson list and `/api/v1/tracks` for a healthy catalog. A rendered document alone cannot establish API readiness. Check `/api/v1/session` reports a guest in guest review. Verify HTTPS, access control and absence of the development banner. Expect 404 from `/dev/components` and `/learn/missing`.
- Open Dashboard, Explore and a lesson on a narrow and a desktop viewport. Change a value, check feedback and reset local marks. Exercise the catalog, a published track and an existing Python exercise. Inspect the editor module and worker requests, compare the served sanitizer with the verified build and try the text fallback. Use synthetic text. Verify unavailable pages and retry controls. An unpublished exercise can show an unavailable page in a streamed response. Check rendered content as well as status.
- Retest worker unavailability only with development fixtures or a separately authorized controlled integration. Expect feedback, preserved text and no invented solved credit. Check history after ambiguous network failures before retrying. Never use a real submission as a health probe.
- Before authenticated beta, obtain backend evidence for all mandatory live containment tests and an authorized synthetic end-to-end rehearsal covering sign-in, CSRF, session expiry, account isolation, durable saves, conflicts, execution verdicts, history and credit. See [BETA.md](BETA.md).

## Roll back

Close reviewer access for data exposure, unexpected admissions, authentication leakage, reproducible edit loss or critical route failures. Keep authentication and execution restrictions in place. Restore the previous verified web release with its matching static assets and approved upstream configuration, route traffic back and repeat the probes. Retain sanitized timestamps and request IDs for investigation. Database and worker changes require their owners. Do not roll back learner data as part of a web rollback.
