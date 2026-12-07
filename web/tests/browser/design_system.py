"""Check keyboard interaction, rendering before hydration, and responsive Fieldwork pages."""

import argparse
from contextlib import contextmanager
import os
from pathlib import Path
import re
import shutil
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright

from regression import EXERCISE, FIXTURE_PORT, HOST, TRACK, VIEWPORTS, WEB, WEB_PORT, port_open, service


BASE_URL = f"http://{HOST}:{WEB_PORT}"
MAP = TRACK + "/map"
FILTERED_MAP = MAP + "?q=quiet&topic=reading-streams&difficulty=easy"


@contextmanager
def fixture(scenario, logs):
    # The existing launcher binds the isolated fixture and starts Next in development mode.
    if port_open(FIXTURE_PORT):
        raise RuntimeError(f"Fixture port {FIXTURE_PORT} is in use. Run the browser suites sequentially.")
    command = ["node", "--experimental-strip-types", "dev/dev-mock.mjs", scenario]
    env = {"PATH": os.environ["PATH"], "NODE_ENV": "development", "NEXT_TELEMETRY_DISABLED": "1"}
    with service(command, WEB, WEB_PORT, logs / f"{scenario}.log", env):
        yield


@contextmanager
def visit(browser, device="desktop", **options):
    mobile = device == "mobile"
    context = browser.new_context(base_url=BASE_URL, viewport=VIEWPORTS[device], is_mobile=mobile,
                                  has_touch=mobile, reduced_motion="reduce", **options)
    try:
        page = context.new_page()
        page.set_default_timeout(15000)
        page.set_default_navigation_timeout(60000)
        hydration_errors = []
        page.on("console", lambda msg: hydration_errors.append(msg.text)
                if msg.type == "error" and re.search(r"hydrat|didn't match", msg.text, re.I) else None)
        page.on("pageerror", lambda error: hydration_errors.append(str(error)))
        yield page
        assert not hydration_errors, hydration_errors
    finally:
        context.close()


def tab_to(page, target):
    expect(target).to_be_visible()
    for _ in range(30):
        if target.evaluate("el => el === document.activeElement"):
            return
        page.keyboard.press("Tab")
    raise AssertionError(f"Keyboard Tab did not reach {target}")


def check_theme(browser):
    with visit(browser, color_scheme="light") as page:
        page.goto("/")
        expect(page.get_by_role("link", name="Sign in", exact=True)).to_be_visible()
        appearance = page.get_by_role("combobox", name="Appearance")
        expect(appearance).to_have_value("system")
        light = page.locator("body").evaluate("el => getComputedStyle(el).backgroundColor")
        page.emulate_media(color_scheme="dark")
        expect(page.locator("body")).not_to_have_css("background-color", light)
        dark = page.locator("body").evaluate("el => getComputedStyle(el).backgroundColor")
        # Explicit choice via native select keyboard interaction, under opposite OS settings.
        tab_to(page, appearance)
        page.keyboard.press("ArrowDown")
        expect(appearance).to_have_value("light")
        expect(page.locator("body")).to_have_css("background-color", light)
        page.emulate_media(color_scheme="light")
        page.keyboard.press("End")
        expect(appearance).to_have_value("dark")
        expect(page.locator("body")).to_have_css("background-color", dark)
        page.reload()
        expect(appearance).to_have_value("dark")
        expect(page.locator("body")).to_have_css("background-color", dark)
        saved = page.context.storage_state()
        tab_to(page, appearance)
        page.keyboard.press("Home")
        expect(appearance).to_have_value("system")
        expect(page.locator("body")).to_have_css("background-color", light)
        page.emulate_media(color_scheme="dark")
        expect(page.locator("body")).to_have_css("background-color", dark)

    # A returning learner must get the saved dark palette before any client code can run.
    with visit(browser, java_script_enabled=False, color_scheme="light", storage_state=saved) as page:
        response = page.goto("/")
        assert response.ok
        expect(page.locator("html")).to_have_attribute("data-theme", "dark")
        expect(page.get_by_role("combobox", name="Appearance")).to_have_value("dark")
        expect(page.locator("body")).to_have_css("background-color", dark)
    print("PASS theme keyboard, persistence, system changes and pre-hydration rendering", flush=True)


def check_drawer(browser):
    with visit(browser, "mobile") as page:
        page.goto("/")
        expect(page.locator(".account a")).to_have_text("Sign in")
        trigger = page.get_by_role("button", name="Open navigation")
        dialog = page.get_by_role("dialog", name="Navigation")
        close = dialog.get_by_role("button", name="Close navigation")
        tab_to(page, trigger)
        page.keyboard.press("Enter")
        expect(close).to_be_focused()
        expect(dialog.get_by_role("link", name="Practice library")).to_have_attribute("aria-current", "page")
        # Both ends wrap within the modal; background controls cannot receive keyboard focus.
        page.keyboard.press("Shift+Tab")
        expect(dialog.get_by_role("link", name="Sign in", exact=True)).to_be_focused()
        page.keyboard.press("Tab")
        expect(close).to_be_focused()
        page.keyboard.press("Escape")
        expect(dialog).to_have_count(0)
        expect(trigger).to_be_focused()
        page.keyboard.press("Space")
        expect(close).to_be_focused()
        page.keyboard.press("Enter")
        expect(trigger).to_be_focused()
        page.keyboard.press("Enter")
        tab_to(page, dialog.get_by_role("link", name="Roadmaps"))
        page.keyboard.press("Enter")
        expect(page.get_by_role("heading", name="Topic roadmaps")).to_be_visible()
        expect(dialog).to_have_count(0)
        tab_to(page, trigger)
        page.keyboard.press("Enter")
        expect(dialog.get_by_role("link", name="Roadmaps")).to_have_attribute("aria-current", "page")
    print("PASS mobile drawer keyboard, both focus boundaries, dismissal and current route", flush=True)


def check_workspace(browser):
    with visit(browser) as page:
        page.goto(FILTERED_MAP)
        expect(page.get_by_role("button", name="Sign out")).to_be_visible()
        page.keyboard.press("Tab")
        skip = page.get_by_role("link", name="Skip to content")
        expect(skip).to_be_focused()
        assert skip.evaluate("el => el.matches(':focus-visible') && getComputedStyle(el).outlineStyle !== 'none'")
        page.keyboard.press("Enter")
        expect(page.get_by_role("main")).to_be_focused()
        exercise = page.get_by_role("link", name="Quiet Spell")
        tab_to(page, exercise)
        page.keyboard.press("Enter")
        back = page.get_by_role("link", name="Back to roadmap")
        expect(back).to_have_attribute("href", FILTERED_MAP)
        tabs = page.get_by_role("tablist", name="Exercise resources")
        statement = tabs.get_by_role("tab", name="Statement")
        hints = tabs.get_by_role("tab", name="Hints")
        editorial = tabs.get_by_role("tab", name="Editorial")
        tab_to(page, statement)
        page.keyboard.press("ArrowRight")
        expect(hints).to_be_focused()
        expect(statement).to_have_attribute("aria-selected", "true")
        page.keyboard.press("Space")
        expect(page.get_by_role("tabpanel", name="Hints")).to_be_visible()
        page.keyboard.press("Home")
        expect(statement).to_be_focused()
        page.keyboard.press("ArrowLeft")
        expect(editorial).to_be_focused()
        page.keyboard.press("Enter")
        panel = page.get_by_role("tabpanel", name="Editorial")
        expect(panel.get_by_text(re.compile("In the second example"))).to_be_visible()
        page.keyboard.press("Tab")
        expect(panel).to_be_focused()
        plain = page.get_by_role("checkbox", name="Plain-text editor")
        tab_to(page, plain)
        page.keyboard.press("Space")
        source = page.get_by_role("textbox", name="Solution source")
        tab_to(page, source)
        page.keyboard.press("End")
        page.keyboard.type(" # keyboard draft")
        tab_to(page, page.get_by_role("button", name="Save draft"))
        page.keyboard.press("Enter")
        expect(page.get_by_role("status").filter(has_text="Draft saved.")).to_be_visible()
        tab_to(page, page.get_by_role("button", name="Submit", exact=True))
        page.keyboard.press("Enter")
        expect(page.locator(".result").get_by_role("status")).to_have_text(re.compile("^accepted$", re.I))
        page.goto("/me/history")
        details = page.get_by_role("button", name="Attempt details")
        tab_to(page, details)
        page.keyboard.press("Enter")
        expect(details).to_have_attribute("aria-expanded", "true")
        view_source = page.get_by_role("button", name="View submitted source")
        tab_to(page, view_source)
        page.keyboard.press("Enter")
        expect(page.get_by_text(re.compile("# keyboard draft"))).to_be_visible()
    print("PASS keyboard skip link, filtered roadmap, workspace tabs, draft, submission and history", flush=True)


def fits(page, width):
    sizes = page.evaluate("""() => [window.innerWidth, document.documentElement.clientWidth,
                           document.documentElement.scrollWidth]""")
    assert sizes[0] == width and sizes[2] <= sizes[1], f"{page.url} at {width}px: {sizes}"


def check_layout(browser, screenshots):
    routes = [
        ("catalog", "/", "Practice library"), ("roadmap", MAP, "Topic roadmap"),
        ("workspace", EXERCISE, "Quiet Spell"), ("history", "/me/history", "Sign in to view your attempts"),
    ]
    for device, viewport in VIEWPORTS.items():
        for theme in ("light", "dark"):
            with visit(browser, device, color_scheme=theme) as page:
                for slug, path, heading in routes:
                    page.goto(path)
                    expect(page.get_by_role("heading", name=heading, exact=True)).to_be_visible()
                    expect(page.locator(".account a")).to_have_text("Sign in")
                    if slug == "workspace":
                        editor = (page.get_by_role("textbox", name="Solution source") if device == "mobile"
                                  else page.locator(".monaco-editor"))
                        expect(editor).to_be_visible()
                    fits(page, viewport["width"])
                    if screenshots:
                        page.screenshot(path=screenshots / f"{slug}-{device}-{theme}.png",
                                        full_page=True, animations="disabled")
            print(f"PASS responsive routes / {device} / {theme}", flush=True)
    with visit(browser) as page:
        for width in (320, 768):
            page.set_viewport_size({"width": width, "height": 900})
            for path, heading in [(path, title) for _, path, title in routes] + [
                (TRACK, "Practice exercises"), ("/roadmaps", "Topic roadmaps"), ("/dev/components", "Component reference")
            ]:
                page.goto(path)
                expect(page.get_by_role("heading", name=heading, exact=True)).to_be_visible()
                fits(page, width)
    print("PASS narrow and tablet layouts including component preview", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--screenshots", type=Path, help="Save desktop and mobile PNGs in both themes")
    parser.add_argument("--chromium", default=shutil.which("chromium"), help="System Chromium executable")
    args = parser.parse_args()
    if not args.chromium:
        parser.error("Install Chromium or pass --chromium /path/to/chromium")
    if args.screenshots:
        args.screenshots.mkdir(parents=True, exist_ok=True)
    expect.set_options(timeout=15000)
    with TemporaryDirectory(prefix="fieldwork-design-") as tmp, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=args.chromium)
        print(f"Chromium {browser.version}", flush=True)
        with fixture("guest", Path(tmp)):
            check_theme(browser)
            check_drawer(browser)
            check_layout(browser, args.screenshots)
        with fixture("accepted", Path(tmp)):
            check_workspace(browser)
        browser.close()
    print("8 design-system browser journeys passed.", flush=True)


if __name__ == "__main__":
    main()
