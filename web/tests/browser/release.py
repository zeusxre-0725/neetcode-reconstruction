"""End-to-end release checks. Uses only the isolated development API."""
import argparse
from pathlib import Path
import re
import shutil
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

from curriculum import button, link
from design_system import fixture, fits, visit
from learning import capture, navigate
from regression import EXERCISE, TRACK, Journey


def guest(browser, screenshots):
    with visit(browser) as page:
        page.route('**/api/v1/session', lambda r: r.fulfill(json={'user': None}))
        page.goto('/')
        expect(link(page, 'Explore Programming Foundations')).to_be_visible()
        expect(page.locator('.account a')).to_have_text('Sign in')
        page.evaluate("""localStorage.setItem('fieldwork:learn:programming-foundations:guest',
            JSON.stringify({schema:2,version:0,completed:['branch'],last:'sum'}))""")
        navigate(page, 'desktop', 'Explore')
        link(page, 'Explore lessons').click()
        link(page, 'Start learning').click()
        expect(page.locator('.local-progress')).to_contain_text('0/8')
        page.get_by_label('Opening tickets').fill('5')
        button(page, 'Next step').click()
        expect(page.locator('.registers')).to_contain_text('5')
        page.get_by_label('Your prediction').fill('9')
        button(page, 'Check prediction').click()
        expect(page.locator('.prediction .feedback')).to_contain_text('Only that name changes')
        page.get_by_label('Your prediction').fill('6')
        button(page, 'Check prediction').click()
        expect(page.locator('.prediction .feedback')).to_contain_text('Correct')
        order = ['tickets = 5', 'at_open = tickets', 'tickets = tickets + 3']
        for i in (0, 2, 1):
            button(page, order[i]).press('Enter')
        button(page, 'Check order').click()
        expect(page.locator('.construction .feedback')).to_contain_text('Copy the opening value')
        button(page, 'Undo step').click()
        expect(button(page, 'Check order')).to_be_disabled()
        button(page, 'Start over').click()
        for name in order:
            button(page, name).press('Space')
        button(page, 'Check order').click()
        expect(page.locator('.construction .feedback')).to_contain_text('live count rises to 8')
        expect(page.locator('.local-progress')).to_contain_text('0/8')
        page.get_by_label('Appearance').select_option('dark')
        capture(page, screenshots, 'build-sequence')
        button(page, 'Mark lesson complete').click()
        link(page, 'Next · Conditions and decisions').click()
        expect(button(page, 'Mark lesson complete')).to_be_visible()
        navigate(page, 'desktop', 'Dashboard')
        expect(link(page, 'Continue learning')).to_have_attribute('href', '/learn/conditions')
        expect(link(page, 'Start practice')).to_be_visible()
        page.get_by_label('Appearance').select_option('light')
        capture(page, screenshots, 'dashboard')
        link(page, 'Continue learning').click()
        expect(page.locator('h1')).to_have_text('Conditions and decisions')
        navigate(page, 'desktop', 'Learn')
        expect(page.locator('.lesson-node[data-done=true]')).to_have_count(1)
        button(page, 'Reset local progress').click()
        button(page, 'Clear progress').click()
        expect(page.locator('.lesson-node[data-done=true]')).to_have_count(0)
        page.locator('a[href="/learn/conditions"]').click()
        link(page, 'Practice Quiet Spell').click()
        expect(link(page, 'Sign in to save and run')).to_be_visible()
        expect(page.locator('.monaco-editor')).to_be_visible()
    print('PASS guest discovery, stale progress, construction, resume and practice', flush=True)


def signed(browser):
    with visit(browser) as page:
        calls = []
        page.on('request', lambda req: calls.append(req.method) if urlsplit(req.url).path == '/api/v1/executions' else None)
        page.goto('/dashboard')
        expect(page.get_by_text('0/2 solved', exact=True)).to_be_visible()
        link(page, 'Open exercise').click()
        save = button(page, 'Save draft')
        expect(save).to_be_enabled()
        journey = Journey(page, 'desktop', None)
        source = journey.plain_editor()
        source.fill('# A synthetic practice edit')
        save.click()
        expect(page.get_by_text('Draft saved.', exact=True)).to_be_visible()
        page.reload()
        expect(save).to_be_enabled()
        expect(journey.plain_editor()).to_have_value('# A synthetic practice edit')
        journey.run_to_verdict('Run sample', 'sample passed')
        journey.run_to_verdict('Submit', 'accepted')
        assert calls == ['POST', 'POST']
        link(page, 'My attempts').click()
        expect(page.locator('.attempt')).to_have_count(2)
        link(page, 'Back to track').click()
        expect(page).to_have_url(re.compile(TRACK + '$'))
        expect(page.get_by_text('1/2 solved', exact=True)).to_be_visible()
    print('PASS dashboard to draft, sample, submission, history and original track', flush=True)


def recovery(browser):
    with visit(browser, 'mobile') as page:
        assets = []
        page.on('request', lambda r: assets.append(r.url) if '/monaco/' in r.url else None)
        page.goto(EXERCISE + '?track=sensor-basics')
        save = button(page, 'Save draft')
        expect(save).to_be_enabled()
        source = page.get_by_role('textbox', name='Solution source')
        text = '# Preserve my text ' + 'x' * 512
        source.fill(text)
        for status in (503, 401):
            page.route('**/api/v1/me/drafts/**', lambda r: r.fulfill(
                status=status, json={'error': {'code': 'unknown', 'message': 'internal diagnostic marker'}}), times=1)
            save.click()
            alert = page.locator('#code [role=alert]')
            expect(alert).to_contain_text('save unconfirmed')
            expect(alert).not_to_contain_text('diagnostic marker')
            if status == 401:
                expect(alert).to_contain_text('expired')
            expect(source).to_have_value(text)
        page.route('**/api/v1/me/drafts/**', lambda r: r.abort(), times=1)
        save.click()
        expect(page.locator('#code [role=alert]')).to_contain_text('Check your connection')
        page.route('**/api/v1/executions', lambda r: r.fulfill(status=401), times=1)
        button(page, 'Run sample').click()
        expect(page.locator('#results [role=alert]')).to_contain_text('expired')
        prompts = []

        def cancel(dialog):
            prompts.append(dialog.type)
            dialog.dismiss()

        page.on('dialog', cancel)
        link(page, 'Back to track').click()
        expect(source).to_have_value(text)
        assert prompts == ['confirm']
        assert not assets, 'Mobile text editing should not download Monaco'
        assert page.evaluate("""() => {
            const e = new Event('beforeunload', {cancelable: true})
            window.dispatchEvent(e)
            return e.defaultPrevented
        }""")
        page.remove_listener('dialog', cancel)
        save.click()
        expect(page.get_by_text('Draft saved.', exact=True)).to_be_visible()
        link(page, 'Back to track').click()
        expect(page).to_have_url(re.compile(TRACK + '$'))
    print('PASS failed save, network loss, expiry, navigation cancel and explicit retry', flush=True)


def storage(browser):
    for guest_mode in (True, False):
        with visit(browser, 'mobile') as page:
            if guest_mode:
                page.route('**/api/v1/session', lambda r: r.fulfill(json={'user': None}))
            page.add_init_script("Object.defineProperty(window, 'sessionStorage', {get(){throw Error('blocked')}})")
            sent = []
            page.on('request', lambda r: sent.append(r.url) if r.method == 'POST' else None)
            page.goto(EXERCISE)
            if guest_mode:
                expect(link(page, 'Sign in to save and run')).to_be_visible()
            else:
                expect(button(page, 'Save draft')).to_be_enabled()
            source = page.get_by_role('textbox', name='Solution source')
            source.fill('# Keep this in the editor')
            if guest_mode:
                expect(page.locator('.draft-line')).to_contain_text('Copy edits before leaving')
            else:
                button(page, 'Run sample').click()
                expect(page.locator('#results [role=alert]')).to_contain_text('No code was sent')
            assert not sent
            expect(source).to_have_value('# Keep this in the editor')
    print('PASS blocked storage preserves editor and prevents unsafe retries', flush=True)


def mobile(browser, screenshots):
    with visit(browser, 'mobile') as page:
        page.goto('/learn/loops')
        expect(button(page, 'Mark lesson complete')).to_be_visible()
        page.get_by_label('Appearance').select_option('light')
        button(page, 'Next step').click()
        for width in (320, 390):
            page.set_viewport_size({'width': width, 'height': 844})
            fits(page, width)
            assert page.locator('.goals').bounding_box()['y'] < page.locator('.prediction').bounding_box()['y']
        capture(page, screenshots, 'mobile-lesson')
        page.goto('/exercises/does-not-exist')
        expect(page.get_by_role('heading', name='Page unavailable')).to_be_visible()
        link(page, 'Open lessons').click()
        expect(page.locator('.lesson-list a')).to_have_count(8)
    print('PASS mobile objective order, reflow and invalid exercise recovery', flush=True)


def interruption(browser):
    with visit(browser, 'mobile') as page:
        # Exercise the interval between editable hydration and the initial session response.
        held = []
        page.route('**/api/v1/session', lambda r: held.append(r))
        page.goto(EXERCISE)
        source = page.get_by_role('textbox', name='Solution source')
        source.fill('# entered before the session resolved')
        assert held
        for route in held:
            route.fulfill(json={'user': None})
        expect(link(page, 'Sign in to save and run')).to_be_visible()
        page.unroute('**/api/v1/session')
        page.route('**/api/v1/session', lambda r: r.fulfill(json={'user': None}))
        page.reload()
        expect(source).to_have_value('# entered before the session resolved')
    with visit(browser) as page:
        page.goto(EXERCISE + '?track=sensor-basics')
        expect(button(page, 'Save draft')).to_be_enabled()
        reads = []
        page.on('request', lambda req: reads.append(req.url)
                if req.method == 'GET' and '/api/v1/executions/' in req.url else None)
        button(page, 'Run sample').click()
        expect(page.locator('.result [role=status]')).to_have_text('queued')
        link(page, 'Back to track').click()
        expect(page.get_by_role('heading', name='Practice exercises')).to_be_visible()
        count = len(reads)
        # First poll would occur at one second. A stale loop would keep reading.
        page.wait_for_timeout(2200)
        assert len(reads) == count
    print('PASS early guest edits and polling cancellation on navigation', flush=True)


def layouts(browser, axe):
    with visit(browser) as page:
        issues = []
        for theme in ('light', 'dark'):
            page.goto('/')
            expect(page.locator('.account strong')).to_be_attached()
            page.get_by_label('Appearance').select_option(theme)
            for path in ('/', '/dashboard', '/explore', '/learn', '/learn/variables', '/learn/time-complexity',
                         TRACK, TRACK + '/map', EXERCISE, '/me/history'):
                page.goto(path)
                expect(page.locator('.account strong')).to_be_attached()
                expect(page.locator('main h1')).to_have_count(1)
                if path == EXERCISE:
                    expect(button(page, 'Save draft')).to_be_enabled()
                    page.get_by_label('Plain-text editor').check()
                if axe:
                    page.add_script_tag(path=axe)
                    violations = page.evaluate("""async () => (await axe.run(document, {runOnly: {type:'tag',
                        values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}})).violations.map(v =>
                        [v.id,v.nodes.slice(0,3).map(n => [n.target,n.failureSummary])])""")
                    if violations:
                        issues.append((theme, path, violations))
                for width in (320, 390, 768, 1024, 1440):
                    page.set_viewport_size({'width': width, 'height': 900})
                    fits(page, width)
                page.add_style_tag(content='html {font-size:200% !important}')
                for width in (640, 768, 1024, 1440):
                    page.set_viewport_size({'width': width, 'height': 900})
                    try:
                        fits(page, width)
                    except AssertionError as error:
                        issues.append(str(error))
                page.set_viewport_size({'width': 1440, 'height': 900})
        assert not issues, issues
    print('PASS light and dark journey reflow, 200% text' + (' and axe scans' if axe else ''), flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--screenshots', type=Path)
    parser.add_argument('--axe', type=Path, help='Optional path to a local axe.min.js')
    args = parser.parse_args()
    expect.set_options(timeout=15000)
    with TemporaryDirectory() as tmp, sync_playwright() as pw, fixture('accepted', Path(tmp)):
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
        guest(browser, args.screenshots)
        signed(browser)
        recovery(browser)
        storage(browser)
        mobile(browser, args.screenshots)
        interruption(browser)
        layouts(browser, args.axe)
        browser.close()
