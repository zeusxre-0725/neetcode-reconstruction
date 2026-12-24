"""Browser-local learning activities. All sessions use synthetic loopback data."""
import argparse
from pathlib import Path
import re
import shutil
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

from curriculum import button, link
from design_system import fixture, fits, visit

GUEST = 'fieldwork:practice:guest'
LESSONS = {
    'variables': [[1]], 'conditions': [[1, 0, 1, 2], [2]], 'loops': [[1, 0]],
    'arrays': [[0, 1, 1, 0], [1]], 'traversal': [[2, 1, 3, 0], [2, 2]],
    'linear-search': [[3, 1], [0]], 'binary-search': [[3, 2], [1]], 'time-complexity': [[2], [0]],
    'functions': [[1]], 'recursion': [[1, 2]], 'references': [[0, 2, 1]], 'dynamic-arrays': [[2]],
    'linked-lists': [[2, 3, 0, 1]], 'stacks-queues': [[1, 0, 2]], 'sorting': [[1]],
}
ROUNDS = {
    'foundations': [[3, 1, 0, 2], [2, 2], [0], [1], [2], [0, 1, 2, 1], [0], [1]],
    'labs': [[1, 3, 0, 2], [2], [1], [0, 1, 2, 1], [2, 0], [0, 0, 2, 1], [2], [0]],
}


def capture(locator, name):
    if args.screenshots:
        page = locator.page
        viewport = page.viewport_size
        height = int(locator.bounding_box()['height']) + 320
        page.set_viewport_size(dict(viewport, height=max(viewport['height'], height)))
        locator.screenshot(path=args.screenshots / (name + '.png'), animations='disabled',
                           style='nextjs-portal {display:none !important}')
        page.set_viewport_size(viewport)


def guard(page):
    writes = []
    page.on('request', lambda r: writes.append(r.method + ' ' + urlsplit(r.url).path)
            if re.search(r'/(executions|submissions|api/v1/me)(/|$)', urlsplit(r.url).path)
            or ('/api/' in r.url and r.method != 'GET') else None)
    return writes


def state(page):
    return page.evaluate('(key) => JSON.parse(localStorage.getItem(key))', GUEST)


def task(page, path):
    page.goto('/learn/' + path)
    card = page.locator('.activity').first
    expect(button(card, 'Check response')).to_be_enabled()
    return card


def respond(card, answer):
    kind = card.get_attribute('data-kind')
    if kind == 'order':
        permutation = list(range(len(answer)))
        for pos, item in enumerate(answer):
            old = permutation.index(item)
            for index in range(old, pos, -1):
                card.locator('li').nth(index).get_by_role('button').first.press('Enter')
            permutation.insert(pos, permutation.pop(old))
    elif kind == 'build':
        for n in answer:
            card.locator('.task-controls .task-actions').first.get_by_role('button').nth(n).press('Space')
    else:
        for i, n in enumerate(answer):
            radio = card.locator('.option-set').nth(i).get_by_role('radio').nth(n)
            radio.press('Space')
            expect(radio).to_be_checked()
    button(card, 'Check response').press('Enter')
    expect(card.locator('.task-response')).to_be_focused()
    expect(card.locator('.task-response [role=status]')).to_contain_text('Correct')


def keyboard_focus(browser):
    with visit(browser) as page:
        task(page, 'assessments/labs')
        # Move focus as soon as the new controls appear, before the next paint.
        # Neither a late heading focus nor a late feedback focus may steal Space.
        for action in ('Task 2, open', 'Check response'):
            button(page, action).evaluate("""async button => {
                button.click()
                await Promise.resolve()
                document.querySelector('main .round input[type=radio]').focus()
                await new Promise(requestAnimationFrame)
            }""")
            radio = page.locator('main .round input[type=radio]').first
            expect(radio).to_be_focused()
        page.keyboard.press('Space')
        expect(radio).to_be_checked()


def lessons(browser):
    with visit(browser) as page:
        writes = guard(page)
        for slug, keys in LESSONS.items():
            page.emulate_media(color_scheme='dark' if slug in ('stacks-queues', 'sorting', 'references') else 'light')
            task(page, slug)
            cards = page.locator('.activity')
            expect(cards).to_have_count(len(keys))
            for i, answer in enumerate(keys):
                card = cards.nth(i)
                respond(card, answer)
                name = {'state-swap': '01-prediction', 'iteration-dial': '02-debugging',
                        'sum-resume': '03-order', 'stacks-queues-dispatch': '04-construction',
                        'offset-last': '05-completion', 'references-snapshots': '06-classification',
                        'sorting-cost': '07-comparison'}.get(card.get_attribute('id'))
                if name:
                    capture(card, name)
        assert len(state(page)['entries']) == 21
        assert not writes, writes


def hints(browser):
    with visit(browser) as page:
        assert page.evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches")
        card = task(page, 'variables')
        button(card, 'Check response').press('Enter')
        expect(card.get_by_role('alert')).to_contain_text('Incomplete')
        expect(card.locator('.task-response')).to_be_focused()
        assert not state(page)
        for n in range(1, 4):
            button(card, f'Hint {n} of 3').press('Space')
            expect(card.locator('.hint-box[role=status]')).to_contain_text(f'Hint {n} of 3')
        expect(card.locator('.task-actions button')).to_have_count(1)
        radio = card.get_by_role('radio').first
        radio.press('Space')
        expect(radio).to_be_focused()
        assert radio.evaluate("el => getComputedStyle(el.parentNode).outlineStyle !== 'none'")
        button(card, 'Check response').click()
        expect(card.locator('.feedback')).to_contain_text('Cross out')
        button(card, 'Retry activity').press('Enter')
        expect(card.locator('h2')).to_be_focused()
        respond(card, [1])
        entry = state(page)['entries']['state-swap']
        assert not entry['first'] and entry['firstHint'] and entry['latest'] and entry['attempts'] == 2
        assert entry['mistake'] == 'lost-original'
        page.get_by_label('Your prediction').fill('6')
        button(page, 'Check prediction').click()
        assert state(page)['entries']['state-predict']['latest']
        card = task(page, 'traversal')
        steps = card.locator('li code')
        old = steps.all_text_contents()
        move = card.locator('li').first.get_by_role('button').last
        move.press('Space')
        assert old != steps.all_text_contents()
        button(card, 'Undo').press('Enter')
        assert old == steps.all_text_contents()
        move.press('Space')
        button(card, 'Reset task').click()
        assert old == steps.all_text_contents()


def rounds(browser):
    with visit(browser) as page:
        writes = guard(page)
        for module, answers in ROUNDS.items():
            page.goto('/learn' + ('/labs' if module == 'labs' else ''))
            link(page, 'Practice assessment').click()
            card = page.locator('.activity')
            expect(button(card, 'Check response')).to_be_enabled()
            respond(card, answers[0])
            button(page, 'Next task').click()
            expect(page.locator('.round > h2')).to_be_focused()
            button(card, 'Hint 1 of 3').click()
            page.goto('/dashboard')
            link(page, 'Continue a module assessment').click()
            link_item = page.locator('a[href="/learn/assessments/' + module + '"]')
            expect(link_item).to_contain_text('1 of 8')
            link_item.click()
            expect(page.locator('.round > h2')).to_have_text('Task 2 of 8')
            expect(card.locator('.hint-box')).to_be_visible()
            button(page, 'Previous task').click()
            expect(card.locator('.feedback')).to_contain_text('Correct')
            button(page, 'Task 2, open').click()
            expect(page.locator('.round > h2')).to_be_focused()
            if module == 'foundations':
                capture(page.locator('.assessment-page'), '08-assessment')
            for i in range(1, len(answers)):
                if i > 1:
                    button(page, 'Next open task').click()
                    expect(page.locator('.round > h2')).to_be_focused()
                if i == 2 and module == 'foundations':
                    card.get_by_role('radio').nth(1).check()
                    button(card, 'Check response').click()
                    expect(card.locator('.feedback')).to_contain_text('Try a different approach')
                else:
                    respond(card, answers[i])
            button(page, 'Review results').click()
            expect(page.locator('.results')).to_be_focused()
            expect(page.locator('.results li')).to_have_count(8)
            if module == 'foundations':
                capture(page.locator('.results'), '09-results')
                button(page, 'Review task 3').click()
                button(card, 'Retry activity').click()
                respond(card, answers[2])
            page.reload()
            expect(page.locator('.results')).to_be_visible()
            button(page, 'Start a new round').click()
            button(page, 'Clear round').click()
            expect(page.locator('.results')).to_have_count(0)
            expect(page.locator('.round > h2')).to_have_text('Task 1 of 8')
            assert module not in state(page)['runs']
        assert len(state(page)['entries']) == 16
        assert not writes, writes


def account(browser):
    with visit(browser) as page:
        card = task(page, 'arrays')
        button(page, 'Mark lesson complete').click()
        button(card, 'Hint 1 of 3').click()
        for group in card.locator('.option-set').all():
            group.get_by_role('radio').first.check()
        button(card, 'Check response').click()
        card = task(page, 'assessments/foundations')
        button(page, 'Task 3, open').click()
        button(card, 'Hint 1 of 3').click()
        respond(card, [0])
        button(page, 'Next task').click()
        page.goto('/dashboard')
        link(page, 'Review previous mistakes').click()
        expect(page.locator('#history li')).to_have_count(2)
        expect(page.locator('#history')).to_contain_text('For the prerequisite')
        capture(page.locator('.review-page'), '10-review')
        page.locator('#history li h3 a').first.click()
        expect(page.locator('.round > h2')).to_have_text('Task 3 of 8')
        expect(page.locator('.feedback')).to_contain_text('Correct')
        owner = 'profile-one'
        guest = state(page)
        page.route('**/api/v1/session', lambda r: r.fulfill(json={'user': {'id': owner, 'displayName': 'Fixture'}}))
        respond(task(page, 'variables'), [1])
        page.goto('/learn/review')
        expect(button(page, 'All recent practice (1)')).to_be_visible()
        owner = 'profile-two'
        page.reload()
        expect(button(page, 'All recent practice (0)')).to_be_visible()
        respond(task(page, 'functions'), [1])
        owner = 'profile-one'
        page.goto('/learn/review')
        button(page, 'All recent practice (1)').click()
        expect(page.locator('#history li')).to_contain_text('overwrite')
        assert not page.evaluate("JSON.stringify(localStorage).includes('profile-')")
        assert state(page) == guest
        page.unroute('**/api/v1/session')
        page.reload()
        button(page, 'Reset practice history').click()
        button(page, 'Clear practice history').click()
        expect(button(page, 'All recent practice (0)')).to_be_visible()
        assert state(page) is None
        page.goto('/learn/arrays')
        expect(button(page, 'Completed · Undo')).to_be_visible()


def storage(browser):
    with visit(browser) as page:
        page.goto('/learn/review')
        for raw in ['{', 'x' * 70000, '{"schema":2,"entries":{"x":{}}}']:
            page.evaluate('([key, text]) => localStorage.setItem(key, text)', [GUEST, raw])
            page.reload()
            expect(button(page, 'All recent practice (0)')).to_be_visible()
        page.route('**/api/v1/session', lambda r: r.fulfill(status=503, json={}))
        respond(task(page, 'functions'), [1])
        expect(page.get_by_text('Practice is available in memory.', exact=False)).to_be_visible()
        assert state(page)['schema'] == 2
    for action in ('getItem', 'setItem'):
        with visit(browser) as page:
            page.add_init_script("""
                const op = '%s', original = Storage.prototype[op]
                Storage.prototype[op] = function(key,...args) {
                    if (key.startsWith('fieldwork:practice:')) throw new Error('blocked')
                    return original.call(this,key,...args)
                }
            """ % action)
            card = task(page, 'assessments/labs')
            respond(card, ROUNDS['labs'][0])
            expect(page.get_by_text('Practice is available in memory.', exact=False)).to_be_visible()
            button(page, 'Next task').click()
            button(page, 'Previous task').click()
            expect(card.locator('.feedback')).to_contain_text('Correct')
            page.reload()
            expect(button(card, 'Check response')).to_be_enabled()


def mobile(browser):
    with visit(browser, 'mobile', color_scheme='dark') as page:
        card = task(page, 'stacks-queues')
        moves = card.locator('.task-controls .task-actions').first.get_by_role('button')
        moves.nth(0).tap()
        button(card, 'Undo').tap()
        expect(card.locator('.machine')).to_contain_text('0 of')
        for index in (0, 1, 2):
            moves.nth(index).tap()
        button(card, 'Check response').tap()
        expect(card.locator('.feedback')).to_contain_text('Correct')
        capture(card, '11-mobile-dark')
        page.goto('/dashboard')
        link(page, 'Practice a concept').tap()
        page.locator('a[href="/learn/arrays#practice"]').tap()
        expect(page.locator('.practice-heading')).to_be_in_viewport()


def layouts(browser):
    for scheme in ('light', 'dark'):
        with visit(browser, color_scheme=scheme) as page:
            for slug in ('variables', 'conditions', 'traversal', 'stacks-queues', 'time-complexity',
                         'assessments/foundations', 'assessments/labs', 'review'):
                page.goto('/learn/' + slug)
                if slug != 'review':
                    card = page.locator('.activity').first
                    expect(button(card, 'Check response')).to_be_enabled()
                    button(card, 'Hint 1 of 3').click()
                    button(card, 'Check response').click()
                    expect(card.locator('.task-response')).not_to_be_empty()
                else:
                    # The three order tasks start with a full permutation, so checking
                    # their initial state records an attempt. Blank choices do not.
                    expect(button(page, 'All recent practice (3)')).to_be_visible()
                if args.axe:
                    page.add_script_tag(path=args.axe)
                    violations = page.evaluate("""async () => (await axe.run(document, {runOnly: {type:'tag',
                        values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}})).violations.map(v =>
                        [v.id,v.nodes.slice(0,3).map(n => [n.target,n.failureSummary])])""")
                    assert not violations, (scheme, slug, violations)
                for width in (320, 390, 768, 1024, 1440):
                    page.set_viewport_size({'width': width, 'height': 900})
                    fits(page, width)
                    for size in ('200%', ''):
                        overflow = page.evaluate("""size => {
                            document.documentElement.style.fontSize = size
                            return [...document.querySelectorAll('.activity,.task-content,.task-controls,.option-set,.order-list,.question-map,.review-page')]
                                .filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className)
                        }""", size)
                        assert not overflow, (slug, scheme, width, size, overflow)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--screenshots', type=Path)
    parser.add_argument('--axe', type=Path)
    args = parser.parse_args()
    expect.set_options(timeout=15000)
    with TemporaryDirectory() as tmp, sync_playwright() as pw, fixture('guest', Path(tmp)):
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
        for check in (keyboard_focus, lessons, hints, rounds, account, storage, mobile, layouts):
            check(browser)
            print('PASS', check.__name__, flush=True)
        browser.close()
