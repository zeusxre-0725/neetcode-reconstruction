"""Exercise an extracted D1 release on Linux with ephemeral keys and a disposable DB."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack
import os
from pathlib import Path
import secrets
import shutil
import socket
import subprocess as sp
import sys
import tempfile
import time

from check import HOST, MARKER, check, deny_client, request, tls

REPO = Path(__file__).resolve().parents[2]
LOCAL = "127.0.0.1"
BASE = {"PATH": os.environ["PATH"], "LANG": "C.UTF-8"}


def run(*args, **kwargs):
    return sp.run(args, check=True, stdout=sp.DEVNULL, env=BASE, **kwargs)


def certificates(tmp):
    for name in ("server", "reviewer-ca"):
        run("openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
            "-keyout", name + ".key", "-out", name + ".crt", "-subj", "/CN=" + (HOST if name == "server" else name),
            "-addext", "subjectAltName=DNS:" + HOST, cwd=tmp, stderr=sp.DEVNULL)
    for serial in ("1234", "5678"):
        run("openssl", "req", "-newkey", "rsa:2048", "-nodes", "-keyout", serial + ".key",
            "-out", serial + ".csr", "-subj", "/CN=synthetic-reviewer", cwd=tmp, stderr=sp.DEVNULL)
        run("openssl", "x509", "-req", "-in", serial + ".csr", "-CA", "reviewer-ca.crt",
            "-CAkey", "reviewer-ca.key", "-set_serial", "0x" + serial, "-days", "1",
            "-out", serial + ".crt", cwd=tmp, stderr=sp.DEVNULL)
    (tmp / "reviewers.conf").write_text('"1234" 1;\n')
    (tmp / "listen.conf").write_text("listen 127.0.0.1:8443 ssl;\n")


def launch(stack, tmp, command, port, cwd, **env):
    log = stack.enter_context((tmp / f"{port}.log").open("wb"))
    child = sp.Popen(command, cwd=cwd, env={**BASE, **env}, stdout=log, stderr=sp.STDOUT)

    def stop():
        child.terminate()
        child.wait(timeout=15)

    stack.callback(stop)
    for _ in range(200):
        if child.poll() is not None:
            raise RuntimeError(f"Guest service failed on {port}")
        try:
            with socket.create_connection((LOCAL, port), timeout=0.1):
                return child.pid
        except OSError:
            time.sleep(0.1)
    raise TimeoutError(port)


def database(stack, tmp, site):
    data = tmp / "data"
    run("initdb", "-D", data, "-U", "postgres", "-A", "trust", "--locale=C.UTF-8")
    # Unix socket inside a private temporary directory. No PostgreSQL TCP listener.
    run("pg_ctl", "-D", data, "-l", tmp / "db.log", "-o",
        f"-k {tmp} -c listen_addresses='' -c shared_buffers=64MB -c max_connections=35", "-w", "start")
    stack.callback(run, "pg_ctl", "-D", data, "-m", "fast", "-w", "stop")

    def sql(user, db, *args):
        run("psql", "-X", "-v", "ON_ERROR_STOP=1", "-h", tmp, "-U", user, db, *args)

    sql("postgres", "postgres", "-c", "CREATE ROLE d1_owner LOGIN CREATEROLE",
        "-c", "CREATE DATABASE fieldwork_guest OWNER d1_owner")
    sql("d1_owner", "fieldwork_guest", "-f", REPO / "migrations/001_catalog.sql")
    sql("postgres", "fieldwork_guest", "-c", "CREATE ROLE fieldwork_api LOGIN IN ROLE catalog_reader",
        "-c", "REVOKE ALL ON DATABASE fieldwork_guest FROM PUBLIC",
        "-c", "GRANT CONNECT ON DATABASE fieldwork_guest TO fieldwork_api")
    dsn = f"host={tmp} dbname=fieldwork_guest user="
    sp.run([sys.executable, "-B", "-m", "publisher"], cwd=REPO, check=True,
           env={**BASE, "PUBLISH_DATABASE_URL": dsn + "d1_owner", "PYTHONPATH": str(site / "api/packages")})
    return int((data / "postmaster.pid").read_text().splitlines()[0]), dsn + "fieldwork_api"


def rss(pids):
    # Include children (Postgres backends and nginx workers). Shared pages
    # count once per process. This is a conservative estimate, not host usage.
    children, sizes = {}, {}
    for status in Path("/proc").glob("[0-9]*/status"):
        try:
            fields = dict(line.split(":", 1) for line in status.read_text().splitlines() if ":" in line)
            pid = int(status.parent.name)
            children.setdefault(int(fields["PPid"]), []).append(pid)
            sizes[pid] = int(fields.get("VmRSS", "0").split()[0])
        except (OSError, KeyError):
            continue

    def tree(pid):
        return sizes.get(pid, 0) + sum(tree(n) for n in children.get(pid, []))

    values = [round(tree(pid) / 1024, 1) for pid in pids]
    if not all(values):
        raise RuntimeError("Missing Linux process RSS counters")
    return values


def measure(pids, ctx):
    def snapshot():
        return rss(pids)

    def browse(i):
        path = ("/dashboard", "/learn/variables", "/api/v1/tracks", "/exercises/quiet-spell")[i % 4]
        if request(8443, "GET", path, ctx, LOCAL)[0] != 200:
            raise RuntimeError("Unexpected response during measurement")

    print("Warm RSS MiB [Postgres, API, Next, nginx]", snapshot())
    time.sleep(2)
    with ThreadPoolExecutor(max_workers=4) as pool:
        jobs = [pool.submit(browse, i) for i in range(64)]
        samples = [snapshot()]
        while not all(job.done() for job in jobs):
            time.sleep(0.04)
            samples.append(snapshot())
        for job in jobs:
            job.result()
    print("Peak sampled aggregate RSS MiB", round(max(map(sum, samples)), 1),
          "per-service maxima", list(map(max, zip(*samples))), "samples", len(samples))


def browser_smoke():
    from playwright.sync_api import sync_playwright, expect
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        page = browser.new_page(base_url="http://127.0.0.1:3000")
        page.goto("/learn/variables")
        page.get_by_role("button", name="Next step", exact=True).click()
        expect(page.locator(".transport")).to_contain_text("Step 2")
        page.goto("/exercises/quiet-spell")
        expect(page.get_by_role("link", name="Sign in to save and run")).to_be_visible()
        expect(page.locator(".monaco-editor")).to_be_visible(timeout=20000)
        expect(page.locator(".fixture-banner")).to_have_count(0)
        browser.close()
    print("PASS packaged Chromium guest lesson and editor on loopback")


def main(site):
    if os.geteuid() == 0:
        sys.exit("Run as an unprivileged builder")
    for port in (3000, 8000, 8443):
        with socket.socket() as sock:
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            sock.bind((LOCAL, port))
    with tempfile.TemporaryDirectory() as folder, ExitStack() as stack:
        tmp = Path(folder)
        pg, dsn = database(stack, tmp, site)
        certificates(tmp)
        conf = (site / "nginx.conf").read_text().replace("/etc/fieldwork/tls", folder)
        conf = conf.replace("/etc/fieldwork", folder).replace("/run/fieldwork-edge", folder)
        conf = conf.replace("syslog:server=unix:/dev/log,tag=fieldwork", str(tmp / "access.log"))
        (tmp / "nginx.conf").write_text(conf)
        edge = ["nginx", "-e", "stderr", "-c", str(tmp / "nginx.conf")]
        run(*edge, "-t")
        api_cmd = [sys.executable, "-I", "-B", "-S", "guest_api.py"]
        api_env = dict(CATALOG_DATABASE_URL=dsn, CATALOG_CURSOR_SECRET=secrets.token_hex(32))
        for invalid in ({"FIELDWORK_MOCK": "0"}, {"LEARNER_DATABASE_URL": "forbidden"},
                        {"JUDGE_DATABASE_URL": "forbidden"}, {"OIDC_ISSUER": "forbidden"},
                        {"CATALOG_DATABASE_URL": dsn.replace("fieldwork_api", "d1_owner")}):
            result = sp.run(api_cmd, cwd=site / "api", env={**BASE, **api_env, **invalid},
                            capture_output=True, timeout=10)
            if result.returncode == 0 or b"preflight failed" not in result.stderr:
                raise RuntimeError("Unsafe API startup")
        print("PASS five API rejection cases")
        api = launch(stack, tmp, api_cmd, 8000, site / "api", **api_env)
        web = launch(stack, tmp, [shutil.which("node"), "node_modules/next/dist/bin/next", "start",
                                 "--hostname", LOCAL, "--port", "3000"], 3000, site / "web",
                     NODE_ENV="production", NEXT_TELEMETRY_DISABLED="1", API_INTERNAL_URL="http://127.0.0.1:8000")
        proxy = launch(stack, tmp, [*edge, "-g", "daemon off;"], 8443, tmp)
        ca = tmp / "server.crt"
        ctx = tls(ca, tmp / "1234.crt", tmp / "1234.key")
        deny_client(tls(ca), LOCAL)
        deny_client(tls(ca, tmp / "5678.crt", tmp / "5678.key"), LOCAL)
        print("PASS missing and unlisted client certificate denied")
        check(8000)
        check(3000)
        browser_smoke()
        check(8443, ctx, LOCAL)
        if b'data-theme="dark"' not in request(8443, "GET", "/learn", ctx, LOCAL)[1]:
            raise RuntimeError("Guest theme cookie lost")
        sanitizer = request(8443, "GET", "/monaco/purify.es.mjs", ctx, LOCAL)
        if sanitizer != (200, (site / "web/node_modules/dompurify/dist/purify.es.mjs").read_bytes()):
            raise RuntimeError("Served sanitizer mismatch")
        measure([pg, api, web, proxy], ctx)
        if not (tmp / "access.log").stat().st_size:
            raise RuntimeError("Missing access log")
        if any(MARKER.encode() in f.read_bytes() for f in tmp.glob("*.log")):
            raise RuntimeError("Diagnostic marker reached logs")
        print("PASS catalog-only production stack, served sanitizer and log checks")


if __name__ == "__main__":
    main(Path(sys.argv[1]).resolve())
