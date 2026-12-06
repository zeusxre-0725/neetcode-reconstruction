"""Exercise Fieldwork through Chromium with isolated, restartable development fixtures."""

import argparse
import os
from pathlib import Path
import re
import shutil
import signal
import socket
import subprocess
import traceback
from contextlib import contextmanager
from tempfile import TemporaryDirectory
from time import monotonic, sleep
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import Page, expect, sync_playwright


WEB = Path(__file__).resolve().parents[2]
HOST = "127.0.0.1"
WEB_PORT = 3011
FIXTURE_PORT = 43119
TRACK = "/tracks/sensor-basics"
EXERCISE = "/exercises/quiet-spell"
FILTERS = {"q": ["quiet"], "topic": ["reading-streams"], "difficulty": ["easy"]}
VIEWPORTS = {"desktop": {"width": 1440, "height": 900}, "mobile": {"width": 390, "height": 844}}


def port_open(port):
    with socket.socket() as sock:
        return sock.connect_ex((HOST, port)) == 0


@contextmanager
def service(command, directory, port, log_path, env):
    if port_open(port):
        raise RuntimeError(f"Port {port} is in use. Stop the other test or mock server before running.")
    with log_path.open("w+") as log:
        proc = subprocess.Popen(command, cwd=directory, env=env, stdout=log,
                                stderr=subprocess.STDOUT, start_new_session=True)
        try:
            deadline = monotonic() + 60
            while proc.poll() is None and not port_open(port) and monotonic() < deadline:
                sleep(0.1)
            if proc.poll() is not None or not port_open(port):
                log.seek(0)
                raise RuntimeError(f"Unable to start {command[0]} on {port}\n{log.read()}")
            yield
        finally:
            if proc.poll() is None:
                os.killpg(proc.pid, signal.SIGTERM)
                try:
                    proc.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    os.killpg(proc.pid, signal.SIGKILL)
                    proc.wait()


class Journey:
    def __init__(self, page: Page, device: str, screenshots: Path | None):
        self.page = page
        self.device = device
        self.screenshots = screenshots

    def open(self, path):
        self.page.goto(path, wait_until="domcontentloaded")

    def indicator(self):
        expect(self.page.get_by_text(re.compile(r"^Development mock API"))).to_be_visible()

    def capture(self, name):
        self.indicator()
        if self.screenshots:
            self.page.evaluate("window.scrollTo(0, 0)")
            self.page.screenshot(path=self.screenshots / f"{name}-{self.device}.png",
                                 full_page=True, animations="disabled")

    def plain_editor(self):
        self.page.get_by_label("Plain-text editor").check()
        return self.page.get_by_role("textbox", name="Solution source")

    def signed_workspace(self):
        self.open(EXERCISE)
        self.indicator()
        expect(self.page.get_by_role("button", name="Save draft")).to_be_enabled()

    def filtered_map(self):
        page = self.page
        expect(page.get_by_role("heading", name="Topic roadmap")).to_be_visible()
        expect(page.get_by_label("Search titles")).to_have_value("quiet")
        expect(page.get_by_role("combobox", name="Topic", exact=True)).to_have_value("reading-streams")
        expect(page.get_by_role("combobox", name="Difficulty", exact=True)).to_have_value("easy")
        url = urlsplit(page.url)
        assert url.path == TRACK + "/map" and parse_qs(url.query) == FILTERS, page.url

    def catalog_and_workspace(self):
        page = self.page
        self.open("/")
        self.indicator()
        expect(page.get_by_role("heading", name="Practice library")).to_be_visible()
        page.get_by_role("link", name="Open track").click()
        expect(page.get_by_role("heading", name="Practice exercises")).to_be_visible()
        page.get_by_role("link", name="Quiet Spell").click()
        page.get_by_role("link", name="Back to track").click()
        expect(page.get_by_role("heading", name="Practice exercises")).to_be_visible()

        page.get_by_role("link", name="← Practice library").click()
        expect(page.get_by_role("heading", name="Practice library")).to_be_visible()
        if self.device == "mobile":
            # The menu is client-side. Wait for the session refresh after a full navigation.
            expect(page.locator(".account a")).to_have_text("Sign in")
            page.get_by_role("button", name="Open navigation").click()
            expect(page.get_by_role("button", name="Close navigation")).to_have_attribute("aria-expanded", "true")
        page.get_by_role("navigation", name="Main navigation").get_by_role("link", name="Roadmaps").click()
        expect(page.get_by_role("heading", name="Topic roadmaps")).to_be_visible()
        page.get_by_role("link", name="View roadmap").click()
        page.get_by_role("link", name=re.compile("^Reading Streams")).click()
        expect(page.get_by_role("combobox", name="Topic", exact=True)).to_have_value("reading-streams")
        page.get_by_label("Search titles").fill("quiet")
        page.get_by_role("combobox", name="Difficulty", exact=True).select_option("easy")
        page.get_by_role("button", name="Apply filters").click()
        self.filtered_map()
        expect(page.locator(".account a")).to_have_text("Sign in")
        self.capture("roadmap")

        exercise = page.get_by_role("link", name="Quiet Spell")
        exercise.click()
        expect(page.get_by_role("heading", name="Quiet Spell")).to_be_visible()
        copied_url = page.url
        page.go_back()
        self.filtered_map()
        self.open(copied_url)
        page.get_by_role("link", name="Back to roadmap").click()
        self.filtered_map()
        exercise.click()
        expect(page.get_by_role("link", name="Sign in to save and run")).to_be_visible()

        plain = page.get_by_label("Plain-text editor")
        if self.device == "desktop":
            expect(plain).not_to_be_checked()
            expect(page.locator(".monaco-editor")).to_be_visible()
        else:
            expect(plain).to_be_checked()
            expect(page.get_by_role("textbox", name="Solution source")).to_be_visible()
        panels = page.locator(".workspace > .panel")
        reader = panels.nth(0).bounding_box()
        editor = panels.nth(1).bounding_box()
        if self.device == "desktop":
            assert editor["x"] >= reader["x"] + reader["width"] - 1, "Expected side-by-side panels"
        else:
            assert editor["y"] >= reader["y"] + reader["height"] - 1, "Expected stacked panels"
            width = page.evaluate("document.documentElement.scrollWidth")
            assert width == VIEWPORTS["mobile"]["width"], f"Horizontal overflow: {width}px"
        self.capture("workspace")

        source = "# Notes on the public examples\n# Keep this draft across reloads."
        self.plain_editor().fill(source)
        page.reload()
        expect(page.get_by_role("link", name="Sign in to save and run")).to_be_visible()
        expect(self.plain_editor()).to_have_value(source)

    def draft_save(self):
        self.signed_workspace()
        source = "# Saved from the synthetic learner's editor"
        self.plain_editor().fill(source)
        self.page.get_by_role("button", name="Save draft").click()
        expect(self.page.get_by_role("status").filter(has_text="Draft saved.")).to_be_visible()
        self.page.reload()
        expect(self.page.get_by_role("button", name="Save draft")).to_be_enabled()
        expect(self.plain_editor()).to_have_value(source)

    def draft_conflict(self):
        self.signed_workspace()
        page = self.page
        source = "# My notes on counting quiet readings\n# Keep my edits while I compare drafts."
        editor = self.plain_editor()
        editor.fill(source)
        save = page.get_by_role("button", name="Save draft")
        save.click()
        expect(page.get_by_role("alert").filter(has_text="Compare the versions")).to_be_visible()
        expect(page.get_by_role("heading", name="Updated server draft")).to_be_visible()
        expect(page.get_by_text("# Updated in another fixture tab", exact=True)).to_be_visible()
        expect(editor).to_have_value(source)
        expect(save).to_be_disabled()
        self.capture("draft-conflict")
        page.get_by_role("button", name="Keep editor text").click()
        expect(editor).to_have_value(source)
        save.click()
        expect(page.get_by_text("Draft saved.", exact=True)).to_be_visible()
        page.reload()
        expect(save).to_be_enabled()
        expect(self.plain_editor()).to_have_value(source)

    def solved(self, count):
        self.open(TRACK)
        expect(self.page.get_by_text(f"{count}/2 solved", exact=True)).to_be_visible()

    def run_to_verdict(self, button, verdict):
        self.page.get_by_role("button", name=button, exact=True).click()
        status = self.page.locator(".result").get_by_role("status")
        for state in ["queued", "running", verdict]:
            expect(status).to_have_text(re.compile(f"^{state}$", re.IGNORECASE))

    def accepted_submission(self):
        page = self.page
        self.solved(0)
        self.signed_workspace()
        sample = page.get_by_role("combobox", name="Sample input", exact=True)
        sample.select_option(label="Example 2")
        self.run_to_verdict("Run sample", "sample passed")
        result = page.locator(".result")
        expect(result.get_by_text("Selected example 2", exact=True)).to_be_visible()
        expect(result.get_by_text("Selected example 1", exact=True)).to_have_count(0)
        self.solved(0)
        self.signed_workspace()
        self.run_to_verdict("Submit", "accepted")
        self.capture("accepted")
        self.solved(1)
        self.open("/me/history")
        selector = page.get_by_role("combobox", name="Execution type", exact=True)
        selector.select_option("submit")
        expect(page.locator(".attempt")).to_have_count(1)
        expect(page.locator(".attempt .pill")).to_have_text("accepted")
        selector.select_option("sample")
        expect(page.locator(".attempt .pill")).to_have_text("sample passed")
        page.get_by_role("button", name="Attempt details").click()
        expect(page.locator(".result").get_by_text("Selected sample", exact=True)).to_be_visible()

    def grading_unavailable(self):
        self.signed_workspace()
        source = "# Working through the examples"
        editor = self.plain_editor()
        editor.fill(source)
        self.page.get_by_role("button", name="Submit", exact=True).click()
        expect(self.page.get_by_role("alert").filter(has_text="No isolated worker is ready.")).to_be_visible()
        expect(editor).to_have_value(source)
        self.capture("grading-unavailable")
        self.solved(0)

    def auth_unavailable(self):
        self.open("/me/history")
        expect(self.page.get_by_text("Sign-in is temporarily unavailable.", exact=True)).to_be_visible()
        retry = self.page.get_by_role("button", name="Retry account")
        with self.page.expect_response(lambda r: urlsplit(r.url).path == "/api/v1/session") as retried:
            retry.click()
        assert retried.value.status == 503
        expect(self.page.get_by_role("button", name="Sign out")).to_have_count(0)

    def loading(self):
        self.page.goto("/", wait_until="commit")
        expect(self.page.get_by_text("Loading learning workspace…", exact=True)).to_be_visible()
        expect(self.page.get_by_role("heading", name="Learning tracks")).to_be_visible()
        # Session-backed history renders its loading text while the real browser request is pending.
        self.page.goto("/me/history", wait_until="commit")
        expect(self.page.get_by_text("Checking session…", exact=True)).to_be_visible()
        expect(self.page.get_by_role("heading", name="Sign in to view your attempts")).to_be_visible()

    def empty(self):
        self.open("/")
        expect(self.page.get_by_text("No tracks have been published yet.", exact=True)).to_be_visible()

    def catalog_error(self):
        self.open("/")
        expect(self.page.get_by_role("heading", name="Workspace unavailable")).to_be_visible()
        expect(self.page.get_by_role("button", name="Try again")).to_be_visible()


def main():
    expect.set_options(timeout=15000)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--screenshots", type=Path, help="Write full-page desktop and mobile PNGs")
    parser.add_argument("--chromium", default=shutil.which("chromium"), help="System Chromium executable")
    args = parser.parse_args()
    if not args.chromium:
        parser.error("Install Chromium or pass --chromium /path/to/chromium")
    if args.screenshots:
        args.screenshots.mkdir(parents=True, exist_ok=True)
    checks = [
        ("guest", "catalog_and_workspace", True),
        ("signed-in", "draft_save", False),
        ("draft-conflict", "draft_conflict", True),
        ("accepted", "accepted_submission", True),
        ("grading-unavailable", "grading_unavailable", True),
        ("auth-unavailable", "auth_unavailable", False),
        ("delayed", "loading", False),
        ("empty", "empty", False),
        ("catalog-error", "catalog_error", False),
    ]
    with TemporaryDirectory(prefix="fieldwork-browser-") as tmp:
        tmp = Path(tmp)
        subprocess.run(["node", "scripts/prepare-editor.mjs"], cwd=WEB, check=True)
        next_dev = ["node", "node_modules/next/dist/bin/next", "dev", "--webpack",
                    "--hostname", HOST, "--port", str(WEB_PORT)]
        fixture_env = {"NODE_ENV": "development", "PATH": os.environ["PATH"]}
        next_env = {**fixture_env, "FIELDWORK_MOCK": "1", "NEXT_TELEMETRY_DISABLED": "1",
                    "API_INTERNAL_URL": f"http://{HOST}:{FIXTURE_PORT}"}
        with service(next_dev, WEB, WEB_PORT, tmp / "next.log", next_env), sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=args.chromium)
            print(f"Chromium {browser.version}", flush=True)
            count = 0
            failures = []
            for scenario, method, both_sizes in checks:
                for device in VIEWPORTS if both_sizes else ["desktop"]:
                    fixture = ["node", "--experimental-strip-types", "dev/fixture-api.mjs", scenario]
                    with service(fixture, WEB, FIXTURE_PORT, tmp / "fixture.log", fixture_env):
                        context = browser.new_context(base_url=f"http://{HOST}:{WEB_PORT}",
                                                      viewport=VIEWPORTS[device],
                                                      is_mobile=device == "mobile", has_touch=device == "mobile")
                        try:
                            page = context.new_page()
                            page.set_default_timeout(15000)
                            page.set_default_navigation_timeout(60000)
                            journey = Journey(page, device, args.screenshots)
                            getattr(journey, method)()
                        except Exception:
                            print(f"FAIL {scenario} / {device}", flush=True)
                            traceback.print_exc()
                            failures.append(f"{scenario}/{device}")
                            continue
                        finally:
                            context.close()
                    print(f"PASS {scenario} / {device}", flush=True)
                    count += 1
            browser.close()
            if failures:
                raise SystemExit(f"{count} passed; failed journeys: {', '.join(failures)}")
            print(f"{count} fixture browser journeys passed.", flush=True)


if __name__ == "__main__":
    main()
