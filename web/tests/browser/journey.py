"""Exercise the study guide through existing guest fixtures only."""
import argparse
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright

from activities import LESSONS, ROUNDS, guard, respond, state, task
from curriculum import button, link
from design_system import BASE_URL, fixture, tab_to, visit
from regression import VIEWPORTS


def shortcuts(browser):
    with visit(browser) as page:
        calls = guard(page)
        for slug in LESSONS:
            task(page, slug)
            nav = page.get_by_role('navigation', name='Study shortcuts')
            expect(link(nav, 'Skill map')).to_be_visible()
            for label, selector in [('Model', '#model'), ('Practice', '#practice'), ('Next steps', '#next-steps')]:
                link(nav, label).press('Enter')
                expect(page.locator('main').locator(selector)).to_be_focused()
            guide = page.locator('main #next-steps')
            expect(guide.locator('a[href^="/learn/assessments/"]')).to_have_count(1)
            expect(guide).not_to_contain_text('Dispatch Order')
            assert state(page) is None
        page.goto('/learn/binary-search')
        guide = page.locator('main #next-steps')
        expect(guide.locator('a[href$="/ds-offset"]')).to_be_visible()
        expect(guide.locator('a[href$="/prog-iteration"]')).to_be_visible()
        link(page, 'Skill map').press('Enter')
        expect(page.locator('main .cm h1')).to_have_text('Binary search')
        assert not calls, calls


def suggestions(browser):
    with visit(browser) as page:
        calls = guard(page)
        card = task(page, 'variables')
        guide = page.locator('main .study-check')
        expect(guide).to_contain_text('0 of 3')
        card.get_by_role('radio').first.check()
        expect(guide).to_contain_text('0 of 3')
        button(card, 'Check response').click()
        expect(guide).to_contain_text('Revisit a missed check')
        page.reload()
        link(page, 'Next steps').press('Enter')
        tab_to(page, guide.locator('a[href="#state-swap"]'))
        page.keyboard.press('Enter')
        expect(card).to_be_focused()
        respond(card, [1])
        expect(guide.locator('a[href="#state-predict"]')).to_be_visible()
        guest = state(page)
        page.route('**/api/v1/session', lambda r: r.fulfill(json={'user': {'id': 'other', 'displayName': 'Fixture'}}))
        page.reload()
        expect(guide).to_contain_text('0 of 3')
        assert state(page) == guest
        page.unroute('**/api/v1/session')
        page.reload()
        expect(guide).to_contain_text('1 of 3')
        assert state(page) == guest
        assert not calls, calls


def assessment(browser):
    with visit(browser, 'mobile', color_scheme='dark') as page:
        calls = guard(page)
        task(page, 'stacks-queues')
        link(page, 'Next steps').tap()
        guide = page.locator('main #next-steps')
        expect(guide).to_contain_text('Planned project briefs')
        guide.locator('a[href="/learn/assessments/labs"]').tap()
        card = page.locator('main .round .activity')
        respond(card, ROUNDS['labs'][0])
        saved = state(page)
        page.locator('main .round a[href$="#model"]').tap()
        expect(page.locator('main #model')).to_be_in_viewport()
        page.locator('main #next-steps a[href="/learn/assessments/labs"]').tap()
        expect(card.locator('.feedback')).to_contain_text('Correct')
        assert state(page) == saved
        assert not calls, calls


def paths(browser):
    route = '/explore/curriculum/paths?path=backend'
    with visit(browser, 'mobile') as page:
        calls = guard(page)
        page.goto(route)
        resume = page.locator('main .cm-resume')
        expect(resume).to_contain_text('0 of 2')
        resume.locator('a').tap()
        button(page, 'Mark lesson complete').tap()
        expect(button(page, 'Completed · Undo')).to_be_visible()
        path = page.get_by_role('navigation', name='Learning path')
        expect(path).to_contain_text('1 planned step')
        expect(path.locator('a')).to_have_attribute('href', '/learn/functions?path=backend')
        path.locator('a').tap()
        expect(page.locator('main .studio')).to_be_visible()
        expect(path).to_contain_text('last available')
        back = page.locator('main .lesson-shortcuts a[href$="#step-prog-functions"]')
        back.tap()
        expect(page.locator('main #step-prog-functions')).to_be_in_viewport()
        expect(resume).to_contain_text('1 of 2')
        expect(resume.locator('a')).to_have_attribute('href', '/learn/functions?path=backend')
        resume.locator('a').tap()
        button(page, 'Mark lesson complete').tap()
        expect(button(page, 'Completed · Undo')).to_be_visible()
        link(path, 'Review path →').tap()
        expect(resume).to_contain_text('All available lessons and labs are marked')
        assert state(page) is None
        page.route('**/api/v1/session', lambda r: r.fulfill(json={'user': {'id': 'other', 'displayName': 'Fixture'}}))
        page.reload()
        expect(resume).to_contain_text('0 of 2')
        assert not calls, calls
    with visit(browser) as page:
        page.add_init_script("Storage.prototype.getItem = () => {throw Error('unavailable')}")
        page.goto(route)
        expect(page.locator('main #path')).to_contain_text('Local marks are unavailable')
        page.locator('main #step-prog-functions a.action-link').press('Enter')
        expect(page.locator('main .study-check')).to_contain_text('In memory only')
        page.goto('/learn/functions?path=beginner')
        expect(page.locator('main #model')).to_be_visible()
        expect(page.locator('main .study-path')).to_have_count(0)


def return_to_path(browser):
    with visit(browser) as page:
        calls = guard(page)
        page.goto('/explore/curriculum/paths?path=backend')
        page.locator('main #step-prog-functions a.action-link').press('Enter')
        assessment_link = page.locator('main .study-check a[href^="/learn/assessments/"]')
        assessment_link.press('Enter')
        card = page.locator('main .round .activity')
        respond(card, ROUNDS['labs'][0])
        saved = state(page)
        model = page.locator('main .round a[href$="#model"]')
        expect(model).to_have_attribute('href', '/learn/functions?path=backend#model')
        model.press('Enter')
        expect(page.locator('main #model')).to_be_focused()
        expect(assessment_link).to_have_attribute('href', '/learn/assessments/labs?path=backend&from=prog-functions')
        assessment_link.press('Enter')
        expect(card.locator('.feedback')).to_contain_text('Correct')
        assert state(page) == saved
        back = page.locator('main .assessment-page header a')
        expect(back).to_have_attribute('href', '/learn/functions?path=backend#next-steps')
        back.press('Enter')
        expect(page.locator('main #next-steps')).to_be_in_viewport()
        expect(page.locator('main .study-path')).to_contain_text('Backend engineering')
        assert state(page) == saved
        page.goto('/learn/assessments/labs?path=backend&from=prog-state')
        expect(card.locator('.feedback')).to_contain_text('Correct')
        expect(back).to_have_count(0)
        expect(model).to_have_attribute('href', '/learn/functions#model')
        assert not calls, calls


def fragments(browser, origin=BASE_URL):
    lesson = '/learn/functions?path=backend#next-steps'
    path = '/explore/curriculum/paths?path=backend#step-prog-functions'
    assessment = '/learn/assessments/labs?path=backend&from=prog-functions'

    def destination(page, route):
        expect(page).to_have_url(origin + route)
        target = page.locator('main #' + route.split('#')[1])
        expect(target).to_be_focused()
        expect(target).to_be_in_viewport()
        if route == path:
            assert target.evaluate("el => getComputedStyle(el).backgroundColor !== 'rgba(0, 0, 0, 0)'")
        else:
            assert target.evaluate("el => getComputedStyle(el).outlineStyle !== 'none'")

    for device, viewport in VIEWPORTS.items():
        mobile = device == 'mobile'
        context = browser.new_context(base_url=origin, viewport=viewport, is_mobile=mobile, has_touch=mobile)
        try:
            page = context.new_page()
            for route, source, selector in [
                (lesson, assessment, 'main .assessment-page header a'),
                (path, lesson, 'main .lesson-shortcuts a[href*="#step-"]'),
            ]:
                page.goto(route)
                destination(page, route)
                page.evaluate('window.scrollTo(0, 0)')
                page.reload()
                destination(page, route)
                page.goto(source)
                anchor = page.locator(selector)
                expect(anchor).to_have_attribute('href', route)
                with page.expect_popup() as opened:
                    anchor.evaluate("a => { window.open(a.href, '_blank') }")
                tab = opened.value
                destination(tab, route)
                tab.close()
                if mobile:
                    anchor.tap()
                else:
                    anchor.press('Enter')
                destination(page, route)
                page.go_back()
                expect(page).to_have_url(origin + source)
        finally:
            context.close()


def layout(browser):
    for scheme in ('light', 'dark'):
        with visit(browser, color_scheme=scheme) as page:
            for slug in ('variables?path=backend', 'binary-search?path=beginner', 'stacks-queues?path=data-structures-algorithms'):
                task(page, slug)
                if args.axe:
                    page.add_script_tag(path=args.axe)
                    failures = page.evaluate("""async () => (await axe.run(document, {runOnly: {type:'tag',
                        values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}})).violations.map(v =>
                        [v.id,v.nodes.slice(0,3).map(n => [n.target,n.failureSummary])])""")
                    assert not failures, (slug, scheme, failures)
                for width in (320, 390, 768, 1440):
                    page.set_viewport_size({'width': width, 'height': 900})
                    for size in ('200%', ''):
                        overflow = page.evaluate("""size => {
                            document.documentElement.style.fontSize = size
                            return [...document.querySelectorAll('.lesson-shortcuts, .study-guide, .study-guide a')]
                                .filter(el => el.getBoundingClientRect().right > innerWidth + 1)
                                .map(el => el.className || el.href)
                        }""", size)
                        assert not overflow, (slug, width, size, overflow)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--axe', type=Path)
    args = parser.parse_args()
    expect.set_options(timeout=15000)
    with TemporaryDirectory() as tmp, sync_playwright() as pw, fixture('guest', Path(tmp)):
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
        for check in (shortcuts, suggestions, assessment, paths, return_to_path, fragments, layout):
            check(browser)
            print('PASS', check.__name__, flush=True)
        browser.close()
