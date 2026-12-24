"""Smoke-test an existing production build with no upstream, identity or execution."""
import os
from pathlib import Path
import shutil
from statistics import median
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

from regression import HOST, WEB, service
from journey import fragments


def measure(browser, origin, path):
    rows = []
    for _ in range(5):
        page = browser.new_page(base_url=origin, viewport={"width": 1440, "height": 900})
        requests = []
        page.on("request", lambda r: requests.append(urlsplit(r.url).path))
        page.add_init_script("""window.shifts = 0
            new PerformanceObserver(list => {
                for (const e of list.getEntries()) if (!e.hadRecentInput) window.shifts += e.value
            }).observe({type:'layout-shift', buffered:true})""")
        assert page.goto(path).status == 200
        expect(page.get_by_role("button", name="Retry account")).to_be_attached()
        page.wait_for_function("performance.getEntriesByName('first-contentful-paint').length > 0")
        page.wait_for_timeout(400)
        assert not any('/monaco/' in url for url in requests)
        assert requests.count('/api/v1/session') == 1
        rows.append(page.evaluate("""() => {
            const scripts = performance.getEntriesByType('resource').filter(e => e.name.endsWith('.js'))
            return [performance.getEntriesByName('first-contentful-paint')[0].startTime,
                performance.getEntriesByType('navigation')[0].loadEventEnd, shifts,
                scripts.reduce((n,e) => n + e.decodedBodySize,0)]
        }"""))
        if path.endswith(('binary-search', 'sorting', 'functions')):
            rows[-1].append(page.evaluate("""async () => {
                const start = performance.now()
                document.querySelector('[aria-label="Next step"]').click()
                await new Promise(requestAnimationFrame)
                if (!document.querySelector('.transport').textContent.includes('Step 2 of')) throw Error('Step failed')
                if (location.pathname === '/learn/binary-search' &&
                    !document.querySelector('.instruction').textContent.includes('12')) throw Error('Wrong midpoint')
                return performance.now() - start
            }"""))
        page.context.close()
    print(path, 'median FCP ms, load ms, shift sum, decoded JS bytes, optional step ms',
          [round(median(col), 3) for col in zip(*rows)], flush=True)


def smoke(browser, origin):
    for script in (WEB / '.next/static').rglob('*.js'):
        content = script.read_bytes()
        for marker in (b'fieldwork-fixture-csrf', b'Demo Learner', b'x-fieldwork-fixture',
                       b'private_cases', b'Implement a FIFO queue', b'Updated in another fixture tab'):
            assert marker not in content, script.name
    page = browser.new_page(base_url=origin)
    for slug in ('variables', 'conditions', 'loops', 'arrays', 'traversal', 'linear-search',
                 'binary-search', 'time-complexity'):
        response = page.goto('/learn/' + slug)
        assert response.status == 200
        # Let React commit streamed segments before checking the final DOM.
        expect(page.get_by_role('button', name='Retry account')).to_be_attached()
        expect(page.locator('.lab')).to_have_count(1)
        expect(page.locator('.lab')).to_be_visible()
        if slug in ('conditions', 'traversal'):
            expect(page.locator('main')).to_contain_text('Coding practice is unavailable')
            expect(page.locator('main a[href^="/exercises/"]')).to_have_count(0)
        expect(page.locator('.fixture-banner')).to_have_count(0)
    expect(page.locator('.growth-table')).to_be_visible()
    for slug in ('functions', 'recursion', 'references', 'dynamic-arrays', 'linked-lists', 'stacks-queues', 'sorting'):
        assert page.goto('/learn/' + slug).status == 200
        expect(page.get_by_role('button', name='Retry account')).to_be_attached()
        expect(page.locator('.studio')).to_be_visible()
        page.get_by_role('slider').press('End')
        expect(page.get_by_role('button', name='Next step')).to_be_disabled()
    assert page.request.get('/dev/components').status == 404
    assert page.request.get('/monaco/purify.es.mjs').body() == (WEB / 'node_modules/dompurify/dist/purify.es.mjs').read_bytes()
    page.goto('/exercises/quiet-spell')
    expect(page.get_by_role('heading', name='Workspace unavailable')).to_be_visible()
    expect(page.locator('body')).not_to_contain_text('ECONNREFUSED')
    with page.expect_request(lambda r: '/exercises/quiet-spell' in r.url):
        page.get_by_role('button', name='Try again').click()
    expect(page.get_by_role('heading', name='Workspace unavailable')).to_be_visible()
    page.get_by_role('link', name='Open lessons').click()
    expect(page.locator('.lesson-list a')).to_have_count(8)
    for path in ('/learn/review', '/learn/assessments/labs', '/learn/assessments/foundations'):
        assert page.goto(path).status == 200
        expect(page.get_by_text('Practice is available in memory.', exact=False)).to_be_visible()
        expect(page.locator('.fixture-banner')).to_have_count(0)
    for path in ("/explore/curriculum", "/explore/curriculum/browse?q=fifo", "/explore/curriculum/skill/ds-worklists",
                 "/explore/curriculum/paths", "/explore/curriculum/projects"):
        assert page.goto(path).status == 200
        expect(page.locator(".cm h1")).to_be_visible()
        expect(page.locator(".fixture-banner")).to_have_count(0)
    # The shared root loading boundary can flush a 200 before the dynamic skill lookup.
    missing = page.goto('/explore/curriculum/skill/missing')
    print('Unknown skill response', missing.status, flush=True)
    assert missing.status in (200, 404)
    expect(page.get_by_role('heading', name='Page unavailable')).to_be_visible()
    expect(page.locator('meta[name=robots][content=noindex]').first).to_be_attached()
    expect(page.locator('.cm-map, .cm-resources')).to_have_count(0)
    for path in ('/learn/assessments/missing', '/learn/missing', '/learn/not-a-lesson', '/learn/variables/missing'):
        response = page.goto(path)
        print(path, response.status, flush=True)
        assert response.status == 404
        expect(page.get_by_role('heading', name='Page unavailable')).to_be_visible()
        expect(page.locator('meta[name=robots][content=noindex]').first).to_be_attached()
        expect(page.locator('.lab')).to_have_count(0)
    print('PASS production routes, unavailable API, retry, isolation and sanitizer')


if __name__ == '__main__':
    port = 3196
    origin = f'http://{HOST}:{port}'
    env = dict(PATH=os.environ['PATH'], NODE_ENV='production', NEXT_TELEMETRY_DISABLED='1',
               API_INTERNAL_URL='http://127.0.0.1:1')
    command = ['node', 'node_modules/next/dist/bin/next', 'start', '--hostname', HOST, '--port', str(port)]
    with TemporaryDirectory() as tmp, service(command, WEB, port, Path(tmp) / 'production.log', env), sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
        print('Total static JS bytes', sum(p.stat().st_size for p in (WEB / '.next/static').rglob('*.js')))
        for path in ('/dashboard', '/learn/binary-search', '/learn/functions', '/learn/sorting'):
            measure(browser, origin, path)
        smoke(browser, origin)
        fragments(browser, origin)
        print('PASS production desktop and mobile fragments')
        browser.close()
