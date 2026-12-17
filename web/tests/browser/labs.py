"""Exercises only the local guest fixture and synthetic account transitions."""
import argparse
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright

from curriculum import button, link
from design_system import fixture, fits, visit

SLUGS = ('functions', 'recursion', 'references', 'dynamic-arrays', 'linked-lists', 'stacks-queues', 'sorting')


def open_lab(page, slug):
    page.goto('/learn/' + slug)
    expect(button(page, 'Mark lesson complete')).to_be_visible()
    expect(page.locator('.studio')).to_be_visible()


def timeline(browser):
    with visit(browser) as page:
        page.goto('/explore?search=recursion')
        link(page, 'Explore concept labs').click()
        expect(page.locator('.lesson-list a')).to_have_count(7)
        link(page, 'Start learning').click()
        expect(page.get_by_role('slider')).to_have_value('1')
        assert page.evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches")
        slider = page.get_by_role('slider')
        question = page.locator('.prediction').first
        field = question.get_by_label('Your prediction')
        field.fill('10')
        field.press('Enter')
        expect(question.locator('.feedback')).to_contain_text('Try again.')
        button(question, 'Try again').click()
        expect(field).to_have_value('')
        field.fill('5')
        field.press('Enter')
        expect(question.locator('.feedback')).to_contain_text('Correct.')
        expect(page.locator('.prediction').last.locator('.feedback')).to_have_count(0)
        slider.press('ArrowRight')
        expect(slider).to_have_value('2')
        button(page, 'Previous step').press('Enter')
        expect(slider).to_have_value('1')
        slider.press('End')
        expect(button(page, 'Play')).to_be_disabled()
        button(page, 'Restart').click()
        expect(slider).to_have_value('1')
        page.get_by_label('Playback speed').select_option('2')
        button(page, 'Play').click()
        expect(slider).to_have_value('2')
        button(page, 'Pause').click()
        page.wait_for_timeout(950)
        expect(slider).to_have_value('2')
        button(page, 'Play').click()
        field = page.locator('.studio input.input').first
        field.fill('999')
        expect(page.locator('.studio [role=alert]')).to_be_visible()
        field.fill('3')
        page.wait_for_timeout(950)
        expect(slider).to_have_value('1')
        expect(page.locator('.pseudo [aria-current=step]')).to_have_count(1)
        page.get_by_label('Example').select_option(index=1)
        expect(slider).to_have_value('1')
        # Observe the actual timeout handle during a client-side route change.
        page.evaluate("""() => {
            const schedule = window.setTimeout, cancel = window.clearTimeout
            window.pendingLab = new Set()
            window.setTimeout = (fn, ms, ...args) => {
                const handle = schedule(fn, ms, ...args)
                if (ms === 3200) pendingLab.add(handle)
                return handle
            }
            window.clearTimeout = handle => {pendingLab.delete(handle); cancel(handle)}
        }""")
        page.get_by_label('Playback speed').select_option('0.5')
        button(page, 'Play').click()
        page.wait_for_function('pendingLab.size === 1')
        page.locator('.lesson-nav a').last.click()
        expect(page.locator('h1')).to_have_text('Recursion')
        page.wait_for_function('pendingLab.size === 0')


def progress(browser):
    with visit(browser) as page:
        protected = []
        page.on('request', lambda r: protected.append(r.url) if '/executions' in r.url or '/me/' in r.url else None)
        open_lab(page, 'references')
        page.goto('/dashboard')
        expect(link(page, 'Continue labs')).to_have_attribute('href', '/learn/references')
        link(page, 'Continue labs').click()
        button(page, 'Mark lesson complete').click()
        expect(button(page, 'Completed · Undo')).to_be_visible()
        owner = 'demo-one'
        page.route('**/api/v1/session', lambda r: r.fulfill(json={'user': {'id': owner, 'displayName': 'Fixture'}}))
        page.reload()
        button(page, 'Mark lesson complete').click()
        expect(button(page, 'Completed · Undo')).to_be_visible()
        owner = 'demo-two'
        page.reload()
        expect(button(page, 'Mark lesson complete')).to_be_visible()
        page.unroute('**/api/v1/session')
        page.reload()
        expect(button(page, 'Completed · Undo')).to_be_visible()
        assert 'demo-' not in page.evaluate('JSON.stringify(localStorage)')
        page.goto('/learn')
        expect(button(page, 'Reset local progress')).to_be_disabled()
        assert not protected


def mobile(browser):
    with visit(browser, 'mobile') as page:
        open_lab(page, 'sorting')
        page.get_by_role('slider').press('End')
        expect(page.locator('.diagram')).to_have_count(3)
        page.get_by_label('Inspect algorithm').select_option(index=1)
        button(page, 'Restart').tap()
        button(page, 'Next step').tap()
        expect(page.get_by_role('slider')).to_have_value('2')
        for phrase in ('Step 2', 'Selection sort', 'Insertion sort', 'Bubble sort'):
            expect(page.locator('.lab-reason')).to_contain_text(phrase)
        page.locator('.studio input.input').fill('')
        expect(page.get_by_role('slider')).to_have_value('1')
        expect(page.locator('.diagram')).to_have_count(3)
        open_lab(page, 'stacks-queues')
        choices = page.locator('.construction .choices').first.get_by_role('button')
        for i in range(choices.count()):
            choices.nth(i).tap()
        button(page, 'Check order').tap()
        expect(page.locator('.construction .feedback')).to_contain_text('Try again')
        button(page, 'Start over').tap()
        choices.last.tap()
        for i in range(choices.count() - 1):
            choices.nth(i).tap()
        button(page, 'Check order').tap()
        expect(page.locator('.construction .feedback')).to_contain_text('Correct.')


def layouts(browser, axe):
    with visit(browser) as page:
        for theme in ('light', 'dark'):
            page.emulate_media(color_scheme=theme)
            for slug in ('labs', *SLUGS):
                page.goto('/learn/' + slug)
                expect(page.locator('.local-progress')).to_be_visible()
                if slug != 'labs':
                    expect(page.locator('.prediction')).to_have_count(2)
                    page.get_by_role('slider').press('ArrowRight')
                if axe:
                    page.add_script_tag(path=axe)
                    violations = page.evaluate("""async () => (await axe.run(document, {runOnly: {type:'tag',
                        values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}})).violations.map(v =>
                        [v.id,v.nodes.slice(0,3).map(n => [n.target,n.failureSummary])])""")
                    assert not violations, (theme, slug, violations)
                for width in (320, 390, 768, 1024, 1440):
                    page.set_viewport_size({'width': width, 'height': 900})
                    fits(page, width)
                    assert page.evaluate("""[...document.querySelectorAll('.studio,.diagram,.pseudo,.prediction,.transport')]
                        .every(el => el.scrollWidth <= el.clientWidth + 1)"""), (slug, theme, width)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--axe', type=Path)
    args = parser.parse_args()
    expect.set_options(timeout=15000)
    with TemporaryDirectory() as tmp, sync_playwright() as pw, fixture('guest', Path(tmp)):
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
        for check in (timeline, progress, mobile, layouts):
            check(browser, args.axe) if check == layouts else check(browser)
            print('PASS', check.__name__, flush=True)
        browser.close()
