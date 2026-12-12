"""Exercise the learning routes against the isolated development API."""

import argparse
import os
from pathlib import Path
import re
import shutil
import subprocess
from tempfile import TemporaryDirectory
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

from design_system import fits, visit
from regression import EXERCISE, FIXTURE_PORT, HOST, TRACK, VIEWPORTS, WEB, WEB_PORT, service


def navigate(page, device, label):
    if device == "mobile":
        page.get_by_role("button", name="Open navigation").click()
    nav = page.get_by_role("navigation", name="Main navigation")
    nav.get_by_role("link", name=label, exact=True).click()
    expect(page).to_have_url(re.compile("/" + label.lower() + "$"))
    if device == "mobile":
        expect(page.get_by_role("dialog", name="Navigation")).to_have_count(0)
    else:
        expect(nav.get_by_role("link", name=label)).to_have_attribute("aria-current", "page")


def capture(page, directory, name):
    if directory:
        page.evaluate("window.scrollTo(0, 0)")
        page.screenshot(path=directory / (name + ".png"), full_page=True, animations="disabled",
                        style="nextjs-portal { display: none !important; }")


def responsive(page, device):
    fits(page, VIEWPORTS[device]["width"])
    if device == "desktop":
        for width in (768, 320):
            page.set_viewport_size({"width": width, "height": 900})
            fits(page, width)
        page.set_viewport_size(VIEWPORTS[device])


def guest(browser, device, screenshots):
    with visit(browser, device) as page:
        protected = []
        page.on("request", lambda req: protected.append(req.url)
                if urlsplit(req.url).path.startswith("/api/v1/me/") else None)
        page.goto("/")
        expect(page.locator(".account a")).to_have_text("Sign in")
        theme = "light" if device == "desktop" else "dark"
        page.get_by_role("combobox", name="Appearance").select_option(theme)
        navigate(page, device, "Dashboard")
        expect(page.get_by_role("heading", name="Learning dashboard")).to_be_visible()
        expect(page.get_by_role("link", name="Sign in to save progress")).to_be_visible()
        expect(page.get_by_role("link", name="Start practice")).to_have_attribute("href", re.compile(EXERCISE))
        expect(page.get_by_role("progressbar")).to_have_count(0)
        responsive(page, device)
        if device == "mobile":
            capture(page, screenshots, "dashboard-mobile-dark")

        navigate(page, device, "Explore")
        expect(page.get_by_role("heading", name="Explore computer science")).to_be_visible()
        expect(page.locator("html")).to_have_attribute("data-theme", theme)
        expect(page.get_by_role("link", name="Sensor Basics roadmap")).to_be_visible()
        planned = page.get_by_role("article").filter(has_text="Operating systems")
        expect(planned.get_by_text("Planned", exact=True)).to_be_visible()
        expect(planned.get_by_role("link")).to_have_count(0)
        responsive(page, device)
        if device == "desktop":
            capture(page, screenshots, "explore-desktop-light")
        search = page.get_by_role("searchbox")
        availability = page.get_by_role("combobox", name="Availability")
        submit = page.get_by_role("button", name="Search", exact=True)
        availability.select_option("planned")
        submit.click()
        expect(page.get_by_role("link", name="Sensor Basics roadmap")).to_have_count(0)
        expect(planned).to_be_visible()
        search.fill("Reading Streams")
        availability.select_option("available")
        submit.click()
        page.get_by_role("link", name="Sensor Basics roadmap").click()
        expect(page.get_by_role("heading", name="Topic roadmap")).to_be_visible()
        expect(page.get_by_text("After Reading Streams")).to_be_visible()
        responsive(page, device)
        page.get_by_label("Search titles").fill("quiet")
        page.get_by_label("Difficulty").select_option("easy")
        page.get_by_role("button", name="Apply filters").click()
        expect(page).to_have_url(re.compile(r"[?&]q=quiet"))
        page.get_by_role("link", name="Quiet Spell").click()
        expect(page.get_by_role("heading", name="Quiet Spell")).to_be_visible()
        page.get_by_role("link", name="Back to roadmap").click()
        expect(page.get_by_label("Search titles")).to_have_value("quiet")
        expect(page.get_by_label("Difficulty")).to_have_value("easy")
        page.get_by_role("link", name="← Explore").click()
        expect(search).to_have_value("Reading Streams")
        expect(availability).to_have_value("available")
        assert parse_qs(urlsplit(page.url).query)["search"] == ["Reading Streams"]
        assert not protected, protected
    print(f"PASS guest discovery, navigation, theme and practice return / {device}", flush=True)


def learner(browser, screenshots):
    with visit(browser) as page:
        page.goto("/dashboard")
        main = page.get_by_role("main")
        expect(main.get_by_text("0/2 solved", exact=True)).to_be_visible()
        expect(main.get_by_role("heading", name="Quiet Spell")).to_be_visible()
        main.get_by_role("link", name="Open exercise").click()
        page.get_by_role("button", name="Submit", exact=True).click()
        expect(page.locator(".result").get_by_role("status")).to_have_text("accepted")
        page.goto("/dashboard")
        expect(main.get_by_text("1/2 solved", exact=True)).to_be_visible()
        expect(main.get_by_role("heading", name="Rising Readings")).to_be_visible()
        expect(main.get_by_text("accepted", exact=True)).to_be_visible()
        page.get_by_role("combobox", name="Appearance").select_option("dark")
        expect(main.get_by_role("link", name="Reopen Quiet Spell")).to_have_attribute("href", re.compile(EXERCISE))
        responsive(page, "desktop")
        capture(page, screenshots, "dashboard-desktop-dark")
        page.goto(TRACK + "/map")
        page.get_by_label("Completion").select_option("solved")
        page.get_by_role("button", name="Apply filters").click()
        expect(page).to_have_url(re.compile("completion=solved"))
        expect(page.get_by_role("link", name="Quiet Spell")).to_be_visible()
        expect(page.get_by_role("link", name="Rising Readings")).to_have_count(0)
        expect(page.get_by_text("1/1 solved")).to_be_visible()
        page.get_by_role("combobox", name="Appearance").select_option("light")
        page.set_viewport_size(VIEWPORTS["mobile"])
        fits(page, 390)
        capture(page, screenshots, "roadmap-mobile-light")
        page.route("**/api/v1/me/tracks/*/progress", lambda route: route.fulfill(status=503))
        page.goto("/dashboard")
        expect(main.get_by_text(re.compile("progress.*unavailable", re.I))).to_be_visible()
        expect(main.get_by_role("progressbar")).to_have_count(0)
        expect(main.get_by_text("0/2 solved", exact=True)).to_have_count(0)
    print("PASS authenticated progress, recommendations, history, completion and failed progress", flush=True)


def catalog_state(browser, scenario):
    with visit(browser) as page:
        for path, title in [("/dashboard", "Learning tracks are unavailable"), ("/explore", "Catalog unavailable")]:
            page.goto(path)
            message = "No tracks have been published yet" if scenario == "empty" else title
            expect(page.get_by_text(re.compile(message, re.I)).first).to_be_visible()
            expect(page.locator('main a[href^="/exercises/"]')).to_have_count(0)
    print("PASS " + scenario, flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--screenshots", type=Path)
    parser.add_argument("--chromium", default=shutil.which("chromium"))
    args = parser.parse_args()
    if args.screenshots:
        args.screenshots.mkdir(parents=True, exist_ok=True)
    expect.set_options(timeout=15000)
    env = {"PATH": os.environ["PATH"], "NODE_ENV": "development"}
    next_env = {**env, "FIELDWORK_MOCK": "1", "NEXT_TELEMETRY_DISABLED": "1",
                "API_INTERNAL_URL": f"http://{HOST}:{FIXTURE_PORT}"}
    command = ["node", "node_modules/next/dist/bin/next", "dev", "--webpack",
               "--hostname", HOST, "--port", str(WEB_PORT)]
    subprocess.run(["node", "scripts/prepare-editor.mjs"], cwd=WEB, check=True)
    with TemporaryDirectory(prefix="fieldwork-learning-") as tmp, sync_playwright() as pw:
        logs = Path(tmp)
        with service(command, WEB, WEB_PORT, logs / "next.log", next_env):
            browser = pw.chromium.launch(executable_path=args.chromium)
            for scenario in ("guest", "accepted", "empty", "catalog-error"):
                fixture = ["node", "--experimental-strip-types", "dev/fixture-api.mjs", scenario]
                with service(fixture, WEB, FIXTURE_PORT, logs / "fixture.log", env):
                    if scenario == "guest":
                        for device in VIEWPORTS:
                            guest(browser, device, args.screenshots)
                    elif scenario == "accepted":
                        learner(browser, args.screenshots)
                    else:
                        catalog_state(browser, scenario)
            browser.close()


if __name__ == "__main__":
    main()
