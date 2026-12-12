"""Regression tests for the resizable exercise workspace with synthetic data."""

import argparse
import os
from pathlib import Path
import re
import shutil
import subprocess
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright

from design_system import fits, visit
from regression import EXERCISE, FIXTURE_PORT, HOST, Journey, WEB, WEB_PORT, service


def capture(page, directory, name):
    if directory:
        page.screenshot(path=directory / (name + ".png"), animations="disabled",
                        style="nextjs-portal { display: none !important; }")


def button(page, label):
    return page.get_by_role("button", name=label, exact=True)


def drag(page, handle, dx, dy):
    box = handle.bounding_box()
    x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x + dx, y + dy, steps=6)
    page.mouse.up()


def desktop(browser, screenshots):
    with visit(browser, color_scheme="light") as page:
        path = EXERCISE + "?track=sensor-basics&view=map&from=explore&search=Reading&difficulty=easy"
        page.goto(path)
        expect(button(page, "Save draft")).to_be_enabled()
        expect(page.get_by_role("link", name="Back to roadmap")).to_have_attribute(
            "href", "/tracks/sensor-basics/map?difficulty=easy&from=explore&search=Reading")
        editor = page.locator(".monaco-editor")
        expect(editor).to_be_visible()
        expect(editor).to_have_class(re.compile(r"\bvs\b(?!-dark)"))
        editor.locator(".view-lines").click()
        page.keyboard.press("Control+End")
        page.keyboard.insert_text("# Inspect the public sample")
        page.keyboard.press("Shift+Home")
        expect(page.get_by_text("Unsaved changes")).to_be_visible()
        original = editor.element_handle()
        width = page.get_by_role("separator", name="Reader width")
        height = page.get_by_role("separator", name="Editor height")
        for handle, axis, key, dx, dy in [(width, "width", "ArrowRight", 60, 0),
                                           (height, "height", "ArrowDown", 0, 40)]:
            panel = page.locator("#" + handle.get_attribute("aria-controls"))
            size = panel.bounding_box()[axis]
            drag(page, handle, dx, dy)
            assert panel.bounding_box()[axis] > size + 20
            value = int(handle.get_attribute("aria-valuenow"))
            handle.press(key)
            expect(handle).to_have_attribute("aria-valuenow", str(value + 2))
            expect(handle).to_be_focused()
            handle.press("Home")
            expect(handle).to_have_attribute("aria-valuenow", handle.get_attribute("aria-valuemin"))
            handle.press("End")
            expect(handle).to_have_attribute("aria-valuenow", handle.get_attribute("aria-valuemax"))
            handle.press("Home")
            for _ in range(5 if dx else 8):
                handle.press(key)
        size = editor.bounding_box()
        button(page, "Maximize editor").press("Enter")
        restore = button(page, "Restore workspace")
        expect(restore).to_be_focused()
        expect(page.locator("#problem")).to_be_hidden()
        expect(button(page, "Run sample")).to_be_enabled()
        restore.press("Escape")
        expect(button(page, "Maximize editor")).to_be_focused()
        expect(width).to_have_attribute("aria-valuenow", "44")
        expect(height).to_have_attribute("aria-valuenow", "58")
        appearance = page.get_by_label("Appearance")
        page.emulate_media(color_scheme="dark")
        expect(editor).to_have_class(re.compile("vs-dark"))
        for theme in ("light", "dark"):
            appearance.select_option(theme)
            expect(editor).to_have_class(re.compile("vs-dark" if theme == "dark" else r"\bvs\b(?!-dark)"))
            expect(editor.locator(".view-lines")).to_contain_text("Inspect")
            assert editor.evaluate("(node, previous) => node === previous", original)
            assert abs(editor.bounding_box()["width"] - size["width"]) < 2
            assert page.evaluate("document.documentElement.scrollHeight <= window.innerHeight + 1")
            capture(page, screenshots, "desktop-" + theme)
        page.get_by_label("Plain-text editor").check()
        expect(page.get_by_label("Solution source")).to_have_value(re.compile("Inspect the public sample"))
        button(page, "Save draft").click()
        expect(page.get_by_text("Draft saved.", exact=True)).to_be_visible()
        page.reload()
        expect(width).to_have_attribute("aria-valuenow", "44")
        expect(height).to_have_attribute("aria-valuenow", "58")
        expect(page.locator(".view-lines")).to_contain_text("Inspect")
        for w, h in [(1024, 650), (768, 1024), (844, 390), (320, 480)]:
            page.set_viewport_size({"width": w, "height": h})
            fits(page, w)
        expect(button(page, "Code")).to_be_visible()
    print("PASS splitters, focus, Monaco themes and identity, saved layout, navigation and overflow", flush=True)


def mobile(browser, screenshots):
    with visit(browser, "mobile", color_scheme="dark") as page:
        requests = []
        page.on("request", lambda request: requests.append(request.post_data_json)
                if request.method == "POST" and request.url.endswith("/executions") else None)
        page.goto(EXERCISE)
        expect(button(page, "Save draft")).to_be_enabled()
        page.get_by_role("tab", name="Hints").click()
        page.get_by_text("Hint 1", exact=True).click()
        button(page, "Results").click()
        sample = page.get_by_label("Sample input")
        sample.select_option(label="Example 2")
        selected = sample.input_value()
        button(page, "Code").click()
        source = page.get_by_role("textbox", name="Solution source")
        expect(source).to_be_visible()
        text = "# Compare readings with the threshold\n# Trace the second example\n"
        source.fill(text)
        button(page, "Problem").click()
        expect(page.get_by_text(re.compile("Mark each minute"))).to_be_visible()
        button(page, "Code").click()
        expect(source).to_have_value(text)
        expect(source).to_be_in_viewport()
        assert not requests
        capture(page, screenshots, "mobile-code")
        run = button(page, "Run sample")
        run.evaluate("el => { el.click(); el.click(); }")
        status = page.locator(".result").get_by_role("status")
        expect(status).to_have_text("queued")
        expect(run).to_be_disabled()
        expect(button(page, "Submit")).to_be_disabled()
        button(page, "Code").click()
        expect(status).to_have_text("running")
        button(page, "Results").click()
        expect(status).to_have_text("sample passed")
        expect(page.get_by_text("Selected example 2", exact=True)).to_be_visible()
        expect(sample).to_have_value(selected)
        expect(status).to_be_in_viewport()
        assert len(requests) == 1 and requests[0]["sampleCaseIds"] == [selected]
        capture(page, screenshots, "mobile-results")
        page.get_by_role("tab", name="Samples", exact=True).click()
        page.get_by_role("tab", name="Samples", exact=True).press("ArrowRight")
        page.keyboard.press("Enter")
        expect(status).to_have_text("sample passed")
        button(page, "Code").click()
        expect(source).to_have_value(text)
        page.set_viewport_size({"width": 320, "height": 568})
        fits(page, 320)
        expect(run).to_be_in_viewport()
    print("PASS mobile panels, reader and draft state, single sample request, polling and results", flush=True)


def recovery(browser):
    with visit(browser, "mobile") as page:
        # The desktop check already saved a different draft for this synthetic owner.
        session_url = "**/api/v1/session"
        page.route(session_url, lambda route: route.fulfill(json={"user": None}))
        page.goto(EXERCISE)
        expect(page.get_by_role("link", name="Sign in to save and run")).to_be_visible()
        source = page.get_by_role("textbox", name="Solution source")
        source.fill("# guest version")
        page.get_by_role("link", name="Practice library").click()
        expect(page.get_by_role("heading", name="Practice library")).to_be_visible()
        page.unroute(session_url)
        page.goto(EXERCISE)
        expect(page.get_by_role("heading", name="Draft from before sign-in")).to_be_visible()
        expect(source).to_have_value(re.compile("Inspect the public sample"))
        button(page, "Use this version").click()
        expect(source).to_have_value("# guest version")

        def edit_during_save(route):
            response = route.fetch()
            source.fill("# newer edit")
            route.fulfill(response=response)

        page.route("**/api/v1/me/drafts/**", edit_during_save, times=1)
        save = button(page, "Save draft")
        save.click()
        expect(save).to_be_enabled()
        expect(source).to_have_value("# newer edit")
        expect(page.get_by_text("Unsaved changes", exact=True)).to_be_visible()
        save.click()
        expect(page.get_by_text("Draft saved.", exact=True)).to_be_visible()
        page.get_by_role("link", name="My attempts").click()
        expect(page).to_have_url(re.compile("/me/history$"))
        page.go_back()
        expect(save).to_be_enabled()
        expect(source).to_have_value("# newer edit")
    print("PASS guest handoff, edit during save and history return", flush=True)


def failures(browser):
    with visit(browser) as page:
        page.route("**/monaco/editor.js", lambda route: route.abort())
        page.goto(EXERCISE)
        expect(page.get_by_text("Using the plain-text editor.")).to_be_visible()
        expect(button(page, "Save draft")).to_be_enabled()
        source = page.get_by_label("Solution source")
        source.fill("# text survives failed requests")
        run = button(page, "Run sample")
        page.route("**/api/v1/executions", lambda route: route.abort(), times=1)
        run.click()
        expect(page.locator("#results").get_by_role("alert")).to_be_visible()
        page.route("**/api/v1/executions", lambda route: route.fulfill(status=429), times=1)
        run.click()
        expect(page.locator("#results").get_by_role("alert")).to_contain_text("Too many requests")
        payload = "<img src=x onerror=alert(1)>"
        def unsafe_output(route):
            response = route.fetch()
            data = response.json()
            if data.get("cases"):
                data["cases"][0]["actual"] = payload
            route.fulfill(response=response, json=data)
        page.route("**/api/v1/executions/*", unsafe_output)
        run.click()
        expect(page.locator(".case-result pre").last).to_contain_text(payload)
        expect(page.locator(".case-result img")).to_have_count(0)
        expect(source).to_have_value("# text survives failed requests")
    print("PASS blocked Monaco, network failure, throttling and escaped sample output", flush=True)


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
    with TemporaryDirectory(prefix="fieldwork-workspace-") as tmp, sync_playwright() as pw:
        logs = Path(tmp)
        with service(command, WEB, WEB_PORT, logs / "next.log", next_env):
            browser = pw.chromium.launch(executable_path=args.chromium)
            for scenario in ("accepted", "guest", "draft-conflict", "grading-unavailable", "rejected"):
                fixture = ["node", "--experimental-strip-types", "dev/fixture-api.mjs", scenario]
                with service(fixture, WEB, FIXTURE_PORT, logs / "fixture.log", env):
                    if scenario == "accepted":
                        desktop(browser, args.screenshots)
                        mobile(browser, args.screenshots)
                        recovery(browser)
                        failures(browser)
                        continue
                    with visit(browser, "mobile") as page:
                        journey = Journey(page, "mobile", None)
                        if scenario == "guest":
                            journey.open(EXERCISE)
                            expect(page.get_by_role("link", name="Sign in to save and run")).to_be_visible()
                            button(page, "Code").click()
                            journey.plain_editor().fill("# guest recovery")
                            page.reload()
                            expect(journey.plain_editor()).to_have_value("# guest recovery")
                        elif scenario == "draft-conflict":
                            journey.draft_conflict()
                        elif scenario == "grading-unavailable":
                            journey.grading_unavailable()
                        else:
                            journey.signed_workspace()
                            journey.run_to_verdict("Submit", "wrong answer")
                            expect(page.get_by_text(re.compile("An output differed"))).to_be_visible()
                        print("PASS " + scenario, flush=True)
            browser.close()


if __name__ == "__main__":
    main()
