"""Interactive lessons, using only the existing synthetic guest fixture."""
import argparse
from pathlib import Path
import re
import shutil
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

from design_system import fixture, fits, tab_to, visit
from learning import capture, navigate
from regression import EXERCISE


def button(page, name):
    return page.get_by_role("button", name=name, exact=True)


def link(page, name):
    return page.get_by_role("link", name=name, exact=True)


def reader(browser, screenshots):
    with visit(browser) as page:
        protected = []
        page.on("request", lambda req: protected.append(req.url)
                if re.search(r"/(me|executions|submissions)(/|$)", urlsplit(req.url).path) else None)
        page.goto("/")
        expect(page.locator(".account a")).to_have_text("Sign in")
        page.get_by_label("Appearance").select_option("light")
        navigate(page, "desktop", "Learn")
        expect(page.locator(".lesson-list a")).to_have_count(8)
        expect(page.locator("html")).to_have_attribute("data-theme", "light")
        expect(button(page, "Reset local progress")).to_be_disabled()
        capture(page, screenshots, "module-overview")
        link(page, "Start learning").click()
        expect(page).to_have_url(re.compile("/learn/variables$"))
        assert page.evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches")
        expect(button(page, "Previous step")).to_be_disabled()
        page.get_by_label("Opening tickets").focus()
        tab_to(page, button(page, "Next step"))
        page.keyboard.press("Enter")
        expect(page.locator(".instruction")).to_contain_text("at_open = tickets")
        button(page, "Next step").click()
        expect(page.locator(".registers")).to_contain_text("6 → 9")
        expect(button(page, "Mark lesson complete")).to_be_visible()
        capture(page, screenshots, "lesson-desktop")
        button(page, "Previous step").click()
        expect(page.locator(".transport")).to_contain_text("Step 2 of 4")
        page.get_by_label("Opening tickets").fill("-1")
        expect(page.locator(".lab").get_by_role("alert")).to_contain_text("0 to 99")
        page.get_by_label("Opening tickets").fill("12")
        expect(page.locator(".instruction")).to_contain_text("tickets = 12")
        page.get_by_label("Playback speed").select_option("2")
        button(page, "Play").click()
        expect(page.locator(".transport")).to_contain_text("Step 2 of 4")
        button(page, "Pause").click()
        button(page, "Reset").click()
        expect(page.locator(".transport")).to_contain_text("Step 1 of 4")
        field = page.get_by_label("Your prediction")
        field.fill("9")
        field.press("Enter")
        expect(page.locator(".prediction .feedback")).to_contain_text("Which name")
        button(page, "Try again").click()
        expect(field).to_have_value("")
        field.fill("6")
        button(page, "Check prediction").click()
        expect(page.locator(".prediction .feedback")).to_contain_text("Correct.")
        button(page, "Mark lesson complete").click()
        page.reload()
        expect(button(page, "Completed · Undo")).to_be_visible()
        navigate(page, "desktop", "Dashboard")
        expect(link(page, "Continue learning")).to_have_attribute("href", "/learn/conditions")
        expect(page.locator(".learning-link")).to_contain_text("1 completed in this browser")
        expect(link(page, "Start practice")).to_be_visible()
        capture(page, screenshots, "dashboard-learning")
        navigate(page, "desktop", "Learn")
        button(page, "Reset local progress").click()
        button(page, "Clear progress").click()
        page.reload()
        expect(link(page, "Start learning")).to_be_visible()
        navigate(page, "desktop", "Dashboard")
        expect(link(page, "View module")).to_be_visible()
        assert not protected, protected


def navigation(browser, screenshots):
    with visit(browser) as page:
        page.goto("/explore?search=binary")
        link(page, "Explore lessons").click()
        page.locator('a[href="/learn/conditions"]').click()
        expect(button(page, "Mark lesson complete")).to_be_visible()
        page.get_by_label("Appearance").select_option("light")
        page.get_by_label("Quiet", exact=True).check()
        button(page, "Check prediction").click()
        expect(page.locator(".prediction .feedback")).to_contain_text("Correct.")
        button(page, "Next step").click()
        button(page, "Next step").click()
        expect(page.locator(".fork")).to_contain_text("Quiet ✓ Selected")
        capture(page, screenshots, "prediction-feedback")
        page.get_by_label("Reading", exact=True).fill("5")
        button(page, "Next step").click()
        button(page, "Next step").click()
        expect(page.locator(".fork")).to_contain_text("Loud ✓ Selected")
        expect(link(page, "Practice Quiet Spell")).to_have_attribute("href", EXERCISE + "?track=sensor-basics")
        button(page, "Reset").click()
        # Track the slow playback timeout across a client-side route change.
        page.evaluate("""() => {
            const schedule = window.setTimeout.bind(window), cancel = window.clearTimeout.bind(window)
            window.playTimers = new Set()
            window.setTimeout = (fn, delay, ...args) => {
                const id = schedule(fn, delay, ...args)
                if (delay === 3200) playTimers.add(id)
                return id
            }
            window.clearTimeout = id => { playTimers.delete(id); cancel(id) }
        }""")
        page.get_by_label("Playback speed").select_option("0.5")
        button(page, "Play").click()
        page.wait_for_function("playTimers.size === 1")
        link(page, "Next · Loops and iteration").click()
        expect(page.get_by_label("Rows")).to_be_visible()
        page.wait_for_function("playTimers.size === 0")
        page.get_by_label("Rows").fill("0")
        button(page, "Next step").click()
        expect(page.locator(".transport")).to_contain_text("Finished")
        link(page, "Previous · Conditions and decisions").click()
        link(page, "Practice Quiet Spell").click()
        expect(page.locator(".monaco-editor")).to_be_visible(timeout=30000)


def searches(browser, screenshots):
    with visit(browser) as page:
        page.goto("/learn/binary-search")
        expect(button(page, "Mark lesson complete")).to_be_visible()
        page.get_by_label("Appearance").select_option("dark")
        expect(page.locator("html")).to_have_attribute("data-theme", "dark")
        button(page, "Next step").click()
        button(page, "Next step").click()
        expect(page.locator(".cells [data-out=true]")).to_have_count(4)
        expect(page.locator(".instruction")).to_contain_text("Found 23 at index 5")
        capture(page, screenshots, "binary-search")
        values = page.get_by_label("Array values")
        values.fill("2,1")
        expect(page.locator(".lab").get_by_role("alert")).to_contain_text("sorted")
        expect(button(page, "Play")).to_have_count(0)
        values.fill("1,,2")
        expect(page.locator(".lab").get_by_role("alert")).to_contain_text("integers")
        values.fill("")
        button(page, "Next step").click()
        expect(page.locator(".instruction")).to_contain_text("Target absent")
        link(page, "Previous · Linear search").click()
        button(page, "Play").click()
        expect(page.locator(".transport")).to_contain_text("Finished", timeout=7000)
        expect(button(page, "Play")).to_be_disabled()
        expect(page.locator(".instruction")).to_contain_text("index 1")


def mobile(browser, screenshots):
    with visit(browser, "mobile") as page:
        page.goto("/")
        expect(page.locator(".account a")).to_have_text("Sign in")
        page.get_by_label("Appearance").select_option("dark")
        navigate(page, "mobile", "Learn")
        page.locator('a[href="/learn/arrays"]').click()
        expect(button(page, "Mark lesson complete")).to_be_visible()
        button(page, "Read index 3, value 7").click()
        page.get_by_label("Show byte offsets").check()
        expect(page.locator(".cells [data-active=true]")).to_contain_text("+12 B")
        fits(page, 390)
        capture(page, screenshots, "lesson-mobile")
        page.get_by_label("Index", exact=True).fill("5")
        expect(page.locator(".lab").get_by_role("alert")).to_contain_text("0 to 4")
        link(page, "Next · Array traversal and accumulated state").click()
        button(page, "Next step").click()
        expect(page.locator(".registers")).to_contain_text("0 → 8")


def layouts(browser):
    with visit(browser) as page:
        page.goto("/learn")
        pages = ["/learn"] + page.locator(".lesson-list a").evaluate_all("links => links.map(a => a.pathname)")
        assert len(pages) == 9
        assert page.request.get("/learn/missing").status == 404
        for route in pages:
            page.goto(route)
            expect(page.locator(".local-progress")).to_be_visible()
            for width in (320, 390, 768, 1024, 1440):
                page.set_viewport_size({"width": width, "height": 900})
                fits(page, width)
                assert page.evaluate("""[...document.querySelectorAll('.lab, .trace, .transport, .prediction')]
                    .every(el => el.scrollWidth <= el.clientWidth + 1)"""), (route, width)
        slider = page.get_by_role("slider")
        slider.press("End")
        expect(page.locator(".growth-table")).to_contain_text("16384")
        button(page, "Reset").click()
        expect(slider).to_have_value("32")


def separation(browser):
    with visit(browser) as page:
        page.goto("/learn/variables")
        button(page, "Mark lesson complete").click()
        owner = "synthetic-one"
        page.route("**/api/v1/session", lambda r: r.fulfill(json={"user": {"id": owner, "displayName": "Fixture"}}))
        page.reload()
        button(page, "Mark lesson complete").click()
        owner = "synthetic-two"
        page.reload()
        expect(button(page, "Mark lesson complete")).to_be_visible()
        owner = "synthetic-one"
        page.reload()
        button(page, "Completed · Undo").click()
        assert "synthetic" not in page.evaluate("JSON.stringify(localStorage)")
        page.unroute("**/api/v1/session")
        page.reload()
        expect(button(page, "Completed · Undo")).to_be_visible()
        page.add_init_script("Object.defineProperty(window, 'localStorage', {get(){throw Error('blocked')}})")
        page.reload()
        expect(page.get_by_text(re.compile("Local progress is unavailable"))).to_be_visible()
        button(page, "Next step").click()
        expect(page.locator(".transport")).to_contain_text("Step 2 of 4")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--screenshots", type=Path)
    parser.add_argument("--chromium", default=shutil.which("chromium"))
    args = parser.parse_args()
    with TemporaryDirectory() as tmp, sync_playwright() as pw, fixture("guest", Path(tmp)):
        browser = pw.chromium.launch(executable_path=args.chromium)
        for check in (reader, navigation, searches, mobile, layouts, separation):
            if check in (layouts, separation):
                check(browser)
            else:
                check(browser, args.screenshots)
            print("PASS", check.__name__, flush=True)
        browser.close()
