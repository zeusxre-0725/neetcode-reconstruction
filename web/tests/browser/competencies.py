"""Server-rendered curriculum discovery with the existing synthetic guest."""
import argparse
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright

from activities import guard, state, task, respond
from curriculum import button, link
from design_system import fixture, fits, tab_to, visit

ROOT = '/explore/curriculum'


def capture(page, name, selector='.cm', height=1050, through=None):
    if args.screenshots:
        target = page.locator(selector)
        viewport = page.viewport_size
        page.set_viewport_size(dict(viewport, height=height+300))
        box = target.bounding_box()
        if through:
            last = page.locator(through).bounding_box()
            height = last['y'] + last['height'] - box['y'] + 22
        page.screenshot(path=args.screenshots / (name + '.png'), animations='disabled',
                        clip=dict(box, height=min(box['height'], height)),
                        style='nextjs-portal {display:none !important}')
        page.set_viewport_size(viewport)


def keyboard(browser):
    with visit(browser) as page:
        calls = guard(page)
        page.goto('/dashboard')
        link(page, 'Browse the curriculum').click()
        expect(page.locator('.cm-domains a')).to_have_count(22)
        tab_to(page, link(page, 'Browse skills'))
        page.keyboard.press('Enter')
        field = page.get_by_role('searchbox', name='Search skills')
        field.fill('binary search')
        page.get_by_role('combobox', name='Availability').select_option('available')
        field.press('Enter')
        expect(page.locator('.cm-result')).to_have_count(1)
        expect(field).to_have_value('binary search')
        login = link(page, 'Sign in')
        login.evaluate("""el => { el.addEventListener('click', event => event.preventDefault(), {once:true}); el.click() }""")
        expect(login).to_have_attribute('href', '/api/v1/auth/login')
        tab_to(page, link(page.locator('.cm-result h3'), 'Binary search'))
        page.keyboard.press('Enter')
        expect(page.locator('.cm h1')).to_have_text('Binary search')
        page.locator('.cm summary').press('Enter')
        text = page.locator('.cm details')
        expect(link(text, 'Linear search')).to_be_visible()
        link(text, 'Linear search').press('Enter')
        expect(page.locator('.cm h1')).to_have_text('Linear search')
        page.locator('.cm-map a').first.press('Enter')
        expect(page.locator('.cm h1')).not_to_have_text('Linear search')
        assert page.evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches")
        assert not calls, calls


def discovery(browser):
    with visit(browser) as page:
        calls = guard(page)
        page.goto('/explore')
        link(page, 'Browse the curriculum and learning paths').click()
        link(page, 'See available skills').click()
        expect(page.locator('.cm-result')).to_have_count(12)
        capture(page, '12-available', height=1600, through='.cm-result:nth-of-type(4)')
        link(page, 'Next page').click()
        expect(page.locator('.cm-result')).to_have_count(3)
        page.get_by_role('searchbox').fill('no-such-skill')
        button(page, 'Apply filters').click()
        expect(page.get_by_text('No matching skills')).to_be_visible()
        link(page, 'Clear all').click()
        page.get_by_role('combobox', name='Domain').select_option('structures')
        page.get_by_role('combobox', name='Stage').select_option('Foundation')
        page.get_by_role('combobox', name='Availability').select_option('planned')
        button(page, 'Apply filters').click()
        expect(page.locator('.cm-result')).to_have_count(1)
        link(page.locator('.cm-result h3'), 'Implement a FIFO queue').click()
        expect(page.get_by_text('No published material yet')).to_be_visible()
        expect(page.locator('.cm a[href^="/learn/"]')).to_have_count(0)
        page.locator('.cm-edges a').filter(has_text='Stacks and queues').click()
        expect(link(page.locator('.cm header'), 'Open lab')).to_have_attribute('href', '/learn/stacks-queues')
        expect(page.locator('.cm')).not_to_contain_text('Dispatch Order')
        link(page, 'Learning paths').click()
        link(page, 'Backend engineering').click()
        expect(page.locator('#path')).to_contain_text('Incomplete path')
        link(page, 'Projects').click()
        link(page, 'HTTP server').click()
        expect(page.locator('#project h2')).to_have_text('HTTP server')
        assert not calls, calls


def continuity(browser):
    with visit(browser) as page:
        calls = guard(page)
        card = task(page, 'variables')
        respond(card, [1])
        evidence = state(page)
        assert evidence
        page.goto(ROOT + '/skill/alg-bisect')
        page.locator('.cm-resources a[href$="#bisect-stall"]').click()
        expect(page.locator('#bisect-stall')).to_be_visible()
        page.goto(ROOT + '/skill/ds-worklists')
        page.locator('.cm-resources a[href$="/assessments/labs"]').click()
        expect(page.locator('.activity')).to_be_visible()
        assert evidence == state(page)
        assert not calls, calls


def touch(browser):
    with visit(browser, 'mobile', color_scheme='dark') as page:
        page.goto(ROOT)
        page.locator('.cm-domains a').filter(has_text='Algorithms').tap()
        page.locator('.cm-index a').filter(has_text='Searching, sorting and cost').tap()
        expect(page.locator('.cm h1')).to_have_text('Searching, sorting and cost')
        capture(page, '10-mobile-navigation', height=1500, through='.cm-index')
        link(page.locator('.cm-result h3'), 'Binary search').tap()
        expect(page.locator('.cm-center h3')).to_have_text('Binary search')
        capture(page, '11-mobile-map', '.cm-map', 1500)
        page.locator('.cm-center a').tap()
        expect(page.locator('.lab')).to_be_visible()


def layouts(browser):
    routes = [
        ('', '01-overview'), ('/browse?domain=structures', '02-domain'),
        ('/browse?domain=algorithms&unit=alg-basics', '03-module'),
        ('/skill/alg-bisect', '04-detail'), ('/skill/ds-fifo', '06-planned'),
        ('/browse?q=fifo', '07-search'), ('/paths', '08-path'), ('/projects', '09-project'),
    ]
    for scheme in ('light', 'dark'):
        with visit(browser, color_scheme=scheme) as page:
            for url, name in routes:
                page.goto(ROOT + url)
                expect(page.locator('.cm h1')).to_be_visible()
                expect(link(page, 'Sign in')).to_be_visible()
                if args.axe:
                    page.add_script_tag(path=args.axe)
                    violations = page.evaluate("""async () => (await axe.run(document, {runOnly: {type:'tag',
                        values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}})).violations.map(v =>
                        [v.id,v.nodes.slice(0,3).map(n => [n.target,n.failureSummary])])""")
                    assert not violations, (scheme, url, violations)
                for width in (320,390,768,1024,1440):
                    page.set_viewport_size({'width':width,'height':900})
                    for size in ('200%', ''):
                        page.evaluate('s => document.documentElement.style.fontSize = s', size)
                        overflow = page.evaluate("""() => [...document.querySelectorAll(".cm *")].filter(el =>
                            el.getBoundingClientRect().right > innerWidth + 1).map(el => el.className || el.tagName)""")
                        assert not overflow, (url, width, size, overflow[:12])
                        fits(page, width)
                if scheme == ('dark' if name[:2] in ('03','06','09') else 'light'):
                    through = {'01': '.cm > section:first-of-type', '02': '.cm-result:nth-of-type(3)',
                               '06': '.cm-map'}.get(name[:2])
                    capture(page, name, height=1800, through=through)
                if scheme == 'dark' and name == '04-detail':
                    capture(page, '05-graph', '.cm-map')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--screenshots', type=Path)
    parser.add_argument('--axe', type=Path)
    args = parser.parse_args()
    expect.set_options(timeout=15000)
    with TemporaryDirectory() as tmp, sync_playwright() as pw, fixture('guest', Path(tmp)):
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
        for check in (layouts, keyboard, discovery, continuity, touch):
            check(browser)
            print('PASS', check.__name__, flush=True)
        browser.close()
