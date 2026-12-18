import { labs } from '../lib/learn/labs.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { foundations } from '../lib/learn/foundations.ts';
import { checkOrder, validateCourse } from '../lib/learn/content.ts';
import { requestKey, readTab, writeTab } from '../lib/draft-storage.ts';
import { exerciseBackLink, exerciseHistoryHref } from '../lib/workflow.ts';
import { ApiError, errorMessage } from '../lib/api.ts';

test('every published lesson has one explicit route and a transfer task', () => {
    const root = new URL('../app/learn/', import.meta.url);
    const routes = readdirSync(root, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name);
    assert.deepEqual(routes.sort(), [...foundations.lessons, ...labs].map(l => l.slug).concat('labs', 'review', 'assessments').sort());
    for (const lab of labs) {
        const entry = readFileSync(new URL(lab.slug + '/page.tsx', root), 'utf8');
        assert.ok(entry.includes("labPage('" + lab.slug + "')"));
        assert.ok(lab.task && lab.check);
    }
    for (const lesson of foundations.lessons) {
        const entry = readFileSync(new URL(lesson.slug + '/page.tsx', root), 'utf8');
        assert.ok(entry.includes("lessonPage('" + lesson.slug + "')"));
        assert.ok(lesson.blocks.some(b => b.type === 'apply' && b.task && b.check));
    }
});

test('construction feedback locates the first misplaced instruction', () => {
    const tasks = foundations.lessons.flatMap(l => l.blocks.filter(b => b.type === 'construct'));
    assert.equal(tasks.length, 2);
    for (const task of tasks) {
        assert.deepEqual(checkOrder(task, [0, 1, 2]), { complete: true, message: task.result });
        assert.equal(checkOrder(task, [0, 2, 1]).message, task.steps[1].hint);
        for (const order of [[], [0, 1], [1, 0, 2], [0, 0, 0], [0, 1, 2, 3]])
            assert.equal(checkOrder(task, order).complete, false);
    }
});

test('construction tasks reject ambiguous choices and oversized sequences', () => {
    for (const count of [0, 1, 3, 7]) {
        const course = structuredClone(foundations);
        const task = course.lessons[0].blocks.find(b => b.type === 'construct');
        task.steps = Array.from({ length: count }, (_, i) => ({ instruction: count === 3 ? 'duplicate' : String(i), hint: 'Hint' }));
        assert.throws(() => validateCourse(course), /construction/);
    }
});

test('draft recovery tolerates unavailable storage and preserves execution retry identity', () => {
    assert.equal(readTab('unused'), undefined);
    assert.equal(writeTab('unused', 'text'), false);
    const key = requestKey(null, 'a');
    const stored = JSON.stringify({ key, body: 'a' });
    assert.equal(requestKey(stored, 'a'), key);
    assert.notEqual(requestKey(stored, 'b'), key);
    for (const invalid of ['{', 'null', '{}', '{"body":"a","key":"bad"}'])
        assert.equal(requestKey(invalid, 'a'), undefined);
});

test('history keeps the validated track and filters without forwarding arbitrary destinations', () => {
    const query = { track: 'sensor-basics', view: 'map', topic: 'streams', q: 'two words', returnTo: 'https://invalid.example' };
    const link = exerciseHistoryHref(query);
    assert.equal(link, '/me/history?q=two+words&topic=streams&track=sensor-basics&view=map');
    assert.deepEqual(exerciseBackLink(Object.fromEntries(new URLSearchParams(link.split('?')[1]))), exerciseBackLink(query));
    for (const track of ['//invalid.example', '../a', ['a'], undefined])
        assert.equal(exerciseHistoryHref({ track }), '/me/history');
});

test('only public recovery messages reach the UI', () => {
    for (const status of [401, 403, 409, 422, 429, 500, 503]) {
        const message = errorMessage(new ApiError(status, 'unknown', 'diagnostic marker'));
        assert.ok(!message.includes('diagnostic marker'));
    }
    assert.match(errorMessage(new ApiError(401, 'sign_in_required', '')), /expired/);
    assert.match(errorMessage(new ApiError(503, 'judge_unavailable', '')), /worker/);
    assert.doesNotMatch(errorMessage(new Error('diagnostic marker')), /diagnostic marker/);
});
