# Fieldwork D1 · Restricted staging review and D2 checklist

**Local candidate for review. Azure provisioning and reviewer access remain closed.** Based on main `b7b332b80569567e5726641a57c2f839847d5f74`. Use `git rev-parse HEAD` for the candidate ID and the archive digest for the exact build. Nothing here authorizes billing, identity, execution or changes to the existing judge VM.

## Decision and boundary

One private, disposable Linux x86-64 VM runs three supervised processes plus a local PostgreSQL cluster. The only external application listener is Nginx on the private NIC. Use an existing approved private route, private DNS or a hosts entry and a dedicated reviewer certificate per person. The certificate controls access to the site. Everyone inside Fieldwork remains a guest.

```text
reviewer ── private HTTPS + mTLS :8443 ── Nginx
                                         ├─ pages/assets → Next 127.0.0.1:3000
                                         │                   └─ public SSR reads ─┐
                                         └─ public GETs ──────────────────────────┤
                                                             guest API 127.0.0.1:8000
                                                                     │ Unix peer
                                                             PostgreSQL catalog only
```

Native systemd services reuse the OS, application runtime and PostgreSQL packages. They avoid a Docker daemon, image layers, bridge networking and a registry. Compose would simplify runtime portability but still needs a private admission policy, image maintenance and a host daemon. Native packaging requires a matching builder and host ABI. Do not cross-install the included CPython 3.12 x86-64 wheel lock on ARM. There is no requirement for Redis, managed PostgreSQL or a second application VM for disposable review.

The existing CI runs backend pytest with PostgreSQL and frontend installation, tests, lint, build and type checking. It does not deliver this release, run the new ingress matrix, provision a network or demonstrate resource sufficiency. D1 leaves CI unchanged.

### Enforced by the package

- `nginx.conf` requires a trusted client certificate **and** a listed serial. Raw API paths must match the allowlist. All write methods are blocked at ingress. The edge forwards a reconstructed theme preference, no identity cookies or authorization, and drops response cookies. Only status, byte count and timing go to local syslog. Error strings and application stdout/stderr are suppressed. This trades diagnostic detail for privacy.
- `guest_api.py` wraps the existing FastAPI app. It checks the raw path, method and decoded route even when a request comes from Next or directly over loopback. It removes credentials, rejects forbidden environment settings and checks the expected local socket, database, login, privileges, missing learner/queue schemas and published catalog before listening. Keep bare Uvicorn and other API listeners off this machine.
- Only **GET** under `/api/v1` is admitted for `/session`, `/tracks`, `/tracks/{slug}`, `/tracks/{slug}/problems`, `/problems/{slug}` and `/problems/{slug}/editorial`. Slugs are lowercase ASCII words or digits joined by single hyphens. All other API routes and methods are denied. No sign-in, callback, personal reads, sample runs or submissions. No real learner records, private production cases, worker credentials or judge network route.
- `build.sh` exports tracked sources from a clean commit. It checks the production build, filters out build caches, traces and test sources, installs production npm dependencies and hash-verified binary Python dependencies off-host, and emits a versioned tarball and SHA-256. `runtime.lock` is deployment-specific. Review wheel origins, versions and hashes when refreshing it. The archive includes neither the publisher nor its fixtures. The application repository and test tools stay off the runtime host.
- The [staging](../../web/STAGING.md) and [beta](../../web/BETA.md) guides describe later gates. The backend reports 15/15 host tests including all four mandatory gVisor tests passed. Independent source/runtime evidence validation and worker-backed two-account verification remain open. The merged execution migration still targets Protocol 1. **No execution migration or worker is needed for D2.**

## Local evidence and limits

| Check | Result |
| --- | --- |
| Frontend | Lint clean, 47 Node tests, typecheck and production build passed. All 47 Chromium development journeys passed across six suites. |
| API | 44 tests passed against disposable PostgreSQL 17 with the packaged Python dependencies. One dedicated live worker test skipped. One Starlette test client deprecation warning. |
| Build isolation | 280 production files including 23 traces scanned. Locked and served DOMPurify 3.5.1 matched. An intentionally offline production smoke test covers lessons, unknown paths, retry and fixture isolation. |
| Guest stack | Nginx 1.26.3 validated locally. Missing and unlisted client certificates rejected. Six public reads, a guest response with a synthetic session cookie, denied routes and eight methods checked at all three listeners. Tested ambiguous paths at edge and API. Chromium exercised a packaged lesson and Monaco via loopback. A synthetic callback marker was absent from captured logs. |
| Limitations | Loopback Next itself generates empty OPTIONS 204, trailing-slash redirects and a generic TRACE 500 before the API handler. None admits execution. Keep port 3000 private. The edge and API reject those methods on protected paths. Tests used temporary certificates, a private socket-only cluster with test authentication, local access-log capture and alternate paths. No real host isolation, peer authentication, syslog delivery, service reboot, Azure networking, entitlement or judge verification is implied. |

The rehearsal used Linux x86-64, four CPU quota cores and a 32 GiB cgroup ceiling. The release was approximately 126 MiB compressed and 556 MiB unpacked. Warm aggregate RSS was about 266 MiB (PostgreSQL 33, API 68, Next 153, Nginx 12). A short 64-request HTTPS run with four concurrent clients peaked near 322 MiB sampled aggregate RSS. This includes process children and can double count shared pages. It excludes the OS, monitoring agents, reviewer browser and build. It is a small synthetic workload, not a sizing guarantee.

Start evaluation with **2 GiB RAM if covered**, then consider 1 GiB only after a cold start, restart and sustained five-reviewer rehearsal. A 512 MiB plan has little margin. Use a small local cluster (initially 64 MiB shared buffers and 35 connections), one API worker, one Nginx worker, no host builds, and space for two extracted releases, the incoming archive, OS updates, logs, WAL and database. Do not promise any SKU. Require no OOM kills, no sustained swapping, no repeated restarts, at least 25% available memory and 20% free disk under intended load. Reduce concurrency or stop if the covered tier fails.

## Reproduce on an isolated builder

Use a non-root Linux x86-64 builder with glibc 2.34+, CPython 3.12, pip, Node 22.20+ (tested 24.22.3), npm, Chromium, Python Playwright, Git, GNU tar, OpenSSL, Nginx and PostgreSQL 17 tools in PATH. Keep ports 3000, 3196, 8000 and 8443 free. Do not load any runtime environment or provider secrets. Run from a clean approved checkout at repository root.

```sh
set -eu
unset FIELDWORK_MOCK
sha=$(git rev-parse HEAD)
work=$(mktemp -d)
deploy/guest/build.sh "$work/out"
(cd "$work/out" && sha256sum -c "$sha.tar.gz.sha256")
mkdir "$work/site"
tar -xzf "$work/out/$sha.tar.gz" -C "$work/site"
python3 -B deploy/guest/test_local.py "$work/site"
cat "$work/site/RELEASE"
```

The local test creates and stops a disposable PostgreSQL instance and temporary TLS services. It must never target an existing cluster. Repeat the [existing suites](../../web/DEVELOPMENT.md#verification) before promotion. Record the Git ID, Node/Python versions, Next build ID, dependency and sanitizer hashes, archive hash and test results outside the archive. Promote the same verified bytes. Rebuilding can change the Next build ID. Obtain the approved digest independently of the transferred archive.

## D2 operator checklist · requires separate approval

### 1. Establish the ₹0 ceiling before creating anything

- [ ] **Both:** Record subscription offer, credit balance, expiry, spending limit status, existing commitments including judge usage, benefits eligibility, available region and quota. Keep the student spending cap enabled. No payment method, subscription upgrade or automatic paid fallback. If coverage cannot be proved, stop at local testing.
- [ ] Price each meter in the selected region using the subscription and calculator. For each meter compute `max(0, forecast quantity − remaining matching free allowance) × applicable rate`. Sum eligible charges against **remaining credit after existing commitments**, with a reserve. Free allowances have quantity and time limits. Credit consumption reduces the remaining balance. Any uncovered amount, excluded meter, missing rate or expired eligibility blocks provisioning.
- [ ] Include VM OS/SKU hours, disk tier/capacity and transactions, snapshots and retained backups, public IPv4, egress and inter-region transfer, DNS, VPN/peering, gateways, NAT, managed database, log ingestion/retention, security add-ons and build minutes/artifact storage. Prefer local disposable PostgreSQL, private addressing, internal name resolution, local journal and existing covered connectivity. Do not assume a public IP, Bastion, managed VPN or monitoring is free.
- [ ] Set a review-window cutoff and owner. Check cost analysis and remaining credit daily during D2. Use covered budget notifications at 50/80/100% if available. Alerts are delayed and do not cap spend. Deallocate after the window, including a named manual fallback. Disks, snapshots and reserved network resources can still bill. Remove only approved D2 resources after retention review. Leave the existing judge and its resource group untouched.

### 2. Isolate the candidate

- [ ] **Backend operator:** After joint authorization, use a new tagged resource group for D2 only. Select an eligible x86-64 Linux VM, e.g. Ubuntu 24.04 LTS with CPython 3.12. Confirm actual SKU and disk estimates against step 1. Use a separate VNet/subnet with no judge peering or route, a stable private NIC IP, no public IP, no public load balancer, no shared credentials and no managed identity grants. If no covered private management and reviewer path exists, stop.
- [ ] **Network owner:** Apply NSG and host firewall rules before opening access. Permit private TCP 8443 only from named reviewer addresses, SSH with keys only from the approved management source, and established responses. Disable SSH forwarding for reviewer accounts and grant reviewers no shell. Deny all other inbound traffic ahead of permissive VNet defaults, including 80, 443, 3000, 8000 and 5432. Deny new outbound traffic to the judge, unrelated private networks, metadata for application users and Internet. Allow only reviewed OS management necessities. Use offline transfer or a tightly scoped maintenance window for updates. Verify effective routes and policies without contacting the judge.
- [ ] **Both:** Reserve `guest.fieldwork.test` in private DNS or reviewer hosts files. Use `https://guest.fieldwork.test:8443`. Establish a trusted private server certificate with that SAN and an independent client CA dedicated to this guest environment. Issue unique short-lived client certificates with unique serial numbers. Keep CA keys offline and reviewer private keys on reviewer devices. Confirm certificate renewal ownership and expiry alerts.

### 3. Prepare the host and synthetic database

- [ ] **Backend operator:** On the fresh VM, mask the distro nginx service **before** installing packages so it cannot open a default site. Install reviewed OS security updates, nginx, OpenSSL, CPython 3.12, PostgreSQL 17 server/client and the approved Node runtime at `/opt/node/bin/node`. Use approved signed packages matching the builder. No Docker daemon, npm installs, development checkout or test dependencies on the VM. Create separate system users and groups and root-owned directories.

```sh
for u in fieldwork_api fieldwork_web fieldwork_edge; do
  sudo useradd --system --user-group --no-create-home --shell /usr/sbin/nologin "$u"
done
sudo install -d -m 0755 /opt/fieldwork/releases /etc/fieldwork
sudo install -d -m 0750 -g fieldwork_edge /etc/fieldwork/tls
```

- [ ] **Backend approval required:** Create a dedicated empty guest cluster, socket `/var/run/postgresql`, `listen_addresses = ''`, no TCP, peer authentication, initial resource settings above. Place `local fieldwork_guest fieldwork_api peer` and then `local all fieldwork_api reject` before broad HBA entries. Require peer authentication for local administration. No trust rules. Disable SQL parameter/statement capture and raw error detail in centralized logs. Confirm the actual cluster and port before every database step.
- [ ] **Backend owner only:** Approve database creation, role grants, the existing `001_catalog.sql` and the repository's synthetic publication. Do not apply 002–004 here. Do not point this procedure at any existing learner or judge cluster. Use an isolated maintenance context with a matching peer-authenticated OS owner `d1_owner`. As PostgreSQL administrator on the fresh cluster run the following once.

```sql
CREATE ROLE d1_owner LOGIN CREATEROLE;
CREATE DATABASE fieldwork_guest OWNER d1_owner;
REVOKE ALL ON DATABASE fieldwork_guest FROM PUBLIC;
```

- [ ] Apply 001 as `d1_owner` with `psql -X -v ON_ERROR_STOP=1 -d fieldwork_guest -f migrations/001_catalog.sql`. From the same approved revision, run `python3 -m publisher` as this owner with the publisher-only connection. For offline setup, transfer only the reviewed migration, publisher and synthetic manifest into a temporary owner-only directory. Run there with `PYTHONPATH` set to the verified release's `api/packages`. Remove the maintenance files and environment afterward. Do not expose publishing to any service account. Then as administrator run the following.

```sql
CREATE ROLE fieldwork_api LOGIN IN ROLE catalog_reader;
GRANT CONNECT ON DATABASE fieldwork_guest TO fieldwork_api;
ALTER ROLE d1_owner NOLOGIN NOCREATEROLE;
```

- [ ] Verify `sudo -u fieldwork_api psql -X -d fieldwork_guest -c 'SELECT count(*) FROM catalog_read.tracks'` returns a positive count. Verify base catalog and private schema use is denied, learner and queue schemas are absent and the role cannot create database objects. Use a fresh database for future authenticated integration. Re-publication, migrations, grants, restore, reset and deletion each require backend approval. Disposable guest recovery uses the pinned synthetic publication. No learner data or database dumps belong in the release.

### 4. Install with access closed

- [ ] **Frontend operator:** Transfer the approved archive privately. On the host, as root, set `sha` to the approved 40-character Git ID and `digest` to the independently approved SHA-256. From the incoming directory run with shell error stopping enabled. Never extract over a release. If an ID already exists, verify and reuse the exact approved bytes or stop.

```sh
set -eu
test "$sha" = "$(printf '%s' "$sha" | grep -Ex '[a-f0-9]{40}')"
test -n "$sha"
printf '%s  %s.tar.gz\n' "$digest" "$sha" | sha256sum -c -
release=/opt/fieldwork/releases/$sha
mkdir "$release"
tar --no-same-owner -xzf "$sha.tar.gz" -C "$release"
test "$(head -1 "$release/RELEASE")" = "$sha"
chmod -R a+rX,go-w "$release"
ln -s "$release" /opt/fieldwork/current
install -m 0644 "$release"/systemd/*.service /etc/systemd/system/
systemd-analyze verify /etc/systemd/system/fieldwork-*.service
systemctl daemon-reload
```

- [ ] **Operators:** Use only the reviewed [templates](env/) for runtime configuration. Place `web.env`, `api.env` and `catalog.env` in `/etc/fieldwork` owned by root with mode 0600. Systemd reads these before dropping privileges. Keep the fixed loopback web origin and the socket-only peer DSN. Generate a fresh cursor key without printing it, e.g. as root on first install only.

```sh
(umask 077; set -C; printf 'CATALOG_CURSOR_SECRET=%s\n' "$(openssl rand -hex 32)" > /etc/fieldwork/api.env)
```

- [ ] Keep `FIELDWORK_MOCK` completely unset at build and runtime. Do not install publisher or future-worker templates, application identity credentials or learner DSNs. No credentials in the release, command arguments, repository, ticket or screenshots.
- [ ] Set `/etc/fieldwork/listen.conf` to the private IPv4 address and 8443 with SSL. In `reviewers.conf` list only approved serials as emitted by `openssl x509 -in client.crt -noout -serial` without the `serial=` prefix. Install `tls/server.crt` with its chain, `tls/server.key` and `tls/reviewer-ca.crt`. All five files must be root-owned, group `fieldwork_edge` and mode 0640. Reject wildcards, default public listeners, expired certificates and leftover placeholders. To revoke, remove the serial and restart the edge to end existing connections.
- [ ] Start `systemctl enable --now fieldwork-api fieldwork-web`, then `systemctl enable --now fieldwork-edge`. The edge preflight runs `nginx -t`. Check service health after startup and an approved reboot. Keep reviewer ingress blocked except for the designated acceptance client until all tests pass.

### 5. Verify and sign off

- [ ] On host, check `systemctl is-active fieldwork-{api,web,edge}` and `ss -lntp`. Confirm the sole application listener outside loopback is private 8443. No PostgreSQL TCP socket or default site. Confirm systemd network filters are supported and enforce equivalent host firewall controls. Run `python3 -B /opt/fieldwork/current/check.py --internal`.
- [ ] From the approved reviewer workstation, use the verified `check.py` with `--reviewer /path/to/private-directory`. Supply `server-ca.crt`, `client.crt` and protected `client.key` there. Verify an unlisted certificate is denied and an unauthorized network source cannot reach any listener. Check browser trust without certificate overrides. The probe sends only synthetic markers and empty requests. Confirm no learner or queue data exists. Never test with real credentials or learner code.
- [ ] Smoke-test the dashboard, all eight lessons, practice navigation, theme reload, desktop Monaco and mobile text editor. Compare the served `/monaco/purify.es.mjs` SHA-256 to `RELEASE`. Check absent development banner, guest session, expected 404s and retry after controlled catalog interruption. A document 200 alone is insufficient.
- [ ] Review `journalctl -t fieldwork` for status, duration and size only. Search local and platform logs for `synthetic-d1-log-check` without exporting logs. Require no matches. Disable raw URL, header, body and APM collection. Cap local journal size and retention (proposed 50 MiB and seven days on this disposable host). Monitor certificate expiry, 5xx/429 counts, availability and restart counts. Use `systemctl show fieldwork-{api,web,edge} -p MemoryCurrent -p MemoryPeak -p NRestarts`, `free -m`, `vmstat` and `df -h` during the rehearsal. Include PostgreSQL and Azure agent usage.
- [ ] Rehearse rollback and record the build digest, test date, sanitized results, cost envelope, resource headroom, incident contact and automatic or manual deallocation deadline. Both developers must approve access. Any failed control means keep ingress closed.

### 6. Update, roll back and close

Keep environment and TLS files outside immutable releases. Before updates close ingress, record `readlink -f /opt/fieldwork/current`, save the previous approved unit/configuration versions and verify/extract the new release as in step 4. Stop edge, web and API. As root, with `release` set to the verified target directory, switch on the same filesystem.

```sh
set -eu
test -f "$release/RELEASE"
ln -s "$release" /opt/fieldwork/current.next
mv -Tf /opt/fieldwork/current.next /opt/fieldwork/current
install -m 0644 "$release"/systemd/*.service /etc/systemd/system/
systemd-analyze verify /etc/systemd/system/fieldwork-*.service
systemctl daemon-reload
systemctl restart fieldwork-api fieldwork-web fieldwork-edge
```

Repeat step 5 before reopening. For failure restore the previous compatible target and reviewed configuration with the same procedure. Never undo certificate revocation or restore weaker admission rules. If there is no safe previous build, stop all three units and keep ingress denied. Do not roll back data with application files. For exposure or unexpected admissions, immediately block ingress, stop the edge and API, preserve sanitized timestamps, rotate affected credentials, notify both owners and require a new review. Close the review window, deallocate the D2 VM, confirm cost and inventory, and keep the judge untouched.
