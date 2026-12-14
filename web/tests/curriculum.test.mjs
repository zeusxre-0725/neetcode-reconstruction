import test from 'node:test';
import assert from 'node:assert/strict';
import { foundations, outline } from '../lib/learn/foundations.ts';
import { isCorrect, validateCourse } from '../lib/learn/content.ts';
import { growth, parseList, trace, validateActivity } from '../lib/learn/simulation.ts';
import { readProgress, resume } from '../lib/learn/progress.ts';

const blocks = type => foundations.lessons.map(lesson => lesson.blocks.find(block => block.type === type));
const models = blocks('lab').map(block => block.activity);

test('published outline, prerequisites and references are consistent', () => {
    assert.equal(outline.lessons.length, 8);
    assert.deepEqual(foundations.lessons.map(l => l.prerequisite), [undefined, ...outline.lessons.slice(0, -1).map(l => l.id)]);
    assert.equal(validateCourse(structuredClone(foundations)).version, 1);
    for (const change of [
        (a, b) => b.id = a.id,
        (a, b) => b.slug = a.slug,
        (a, b) => a.prerequisite = b.id,
        a => a.practice = 'missing',
        a => a.blocks.pop(),
        a => a.objectives = [],
        a => a.blocks[2].activity.start = -1,
        (a, b) => b.blocks[1].question.answer = 'Neither',
        (a, b) => b.blocks[1].question.options = ['Quiet', 'Quiet'],
    ]) {
        const course = structuredClone(foundations);
        change(...course.lessons);
        assert.throws(() => validateCourse(course));
    }
});

test('all eight predictions grade exact choices or whole numbers only', () => {
    const answers = [6, 'Quiet', 5, 7, 7, 1, 4, 'It quadruples'];
    blocks('predict').forEach(({ question }, i) => {
        assert.ok(isCorrect(question, String(answers[i])));
        assert.ok(!isCorrect(question, question.format === 'number' ? String(answers[i] + 1) : question.options.find(o => o !== question.answer)));
        assert.ok(!isCorrect(question, ''));
        assert.ok(!isCorrect(question, '0x' + answers[i]));
    });
});

test('replaying and resetting preserve initial values and independent snapshots', () => {
    for (const input of models.slice(0, -1)) {
        const original = structuredClone(input);
        const first = trace(input);
        const second = trace(input);
        assert.deepEqual(first, second);
        assert.deepEqual(input, original);
        first.at(-1).state.invalid = true;
        assert.deepEqual(trace(input)[0], first[0]);
        assert.deepEqual(trace(input), second);
    }
    assert.deepEqual(trace(models[0]).map(f => f.state), [
        { tickets: 6 }, { tickets: 6, at_open: 6 }, { tickets: 9, at_open: 6 }, { tickets: 7, at_open: 6 },
    ]);
});

test('inclusive condition selects exactly one branch', () => {
    for (const reading of [-99, 3, 4, 5, 99]) {
        const frames = trace({ kind: 'condition', reading });
        assert.equal(frames[1].state.test, String(reading <= 4));
        assert.equal(frames[2].state.branch, reading <= 4 ? 'quiet' : 'loud');
    }
});

test('every allowed loop terminates with an extra failed check and triangular total', () => {
    for (let limit = 0; limit <= 12; limit++) {
        const frames = trace({ kind: 'loop', limit });
        assert.equal(frames.length, limit + 2);
        for (let i = 0; i <= limit; i++)
            assert.deepEqual(frames[i].state, { i: i + 1, total: i * (i + 1) / 2 });
        assert.match(frames.at(-1).line, /false$/);
        assert.deepEqual(frames.at(-1).state, frames.at(-2).state);
    }
});

test('parser and all models reject out-of-range or malformed data', () => {
    assert.deepEqual(parseList(' -99, 0, 99 '), [-99, 0, 99]);
    assert.deepEqual(parseList('  '), []);
    for (const source of ['1,', '2,,1', '100', '1e2', '1.2', '0,'.repeat(10) + '1', '<tag>'])
        assert.throws(() => parseList(source));
    for (const input of [{ kind: 'unknown' }, { kind: 'assignment', start: 100 }, { kind: 'condition', reading: NaN },
        { kind: 'loop', limit: 13 }, { kind: 'loop', limit: 0.5 }, { kind: 'traversal' },
        { kind: 'traversal', values: Array(11).fill(1) }, { ...models[5], target: Infinity }, { ...models[6], values: [100] }])
        assert.throws(() => validateActivity(input));
});

test('array reads select exactly one valid cell', () => {
    for (const [index, value] of models[3].values.entries()) {
        const result = trace({ ...models[3], index }).at(-1);
        assert.equal(result.current, index);
        assert.equal(result.state.value, value);
    }
    for (const index of [-1, 5]) assert.throws(() => trace({ ...models[3], index }));
    assert.throws(() => trace({ ...models[3], values: [] }));
});

test('traversal preserves prefix sums and the empty sum', () => {
    const frames = trace(models[4]);
    assert.deepEqual(frames.map(f => f.state.total), [0, 8, 5, 7, 3, 3]);
    assert.deepEqual(frames[3].visited, [0, 1, 2]);
    assert.deepEqual(trace({ kind: 'traversal', values: [] }).at(-1).state, { total: 0, processed: 0 });
});

test('linear search stops at the earliest hit and visits every element for a miss', () => {
    for (const values of [[], [5], [8, 3, 7, 3], [-1, 0, 1]]) {
        for (const target of [...values, 99]) {
            const result = trace({ kind: 'linear', values, target }).at(-1);
            const index = values.indexOf(target);
            assert.equal(result.found, index === -1 ? null : index);
            assert.equal(result.state.comparisons, index === -1 ? values.length : index + 1);
        }
    }
});

test('binary search rejects disorder and can return a later duplicate', () => {
    assert.throws(() => trace({ ...models[6], values: [2, 1] }), /sorted/);
    assert.equal(trace({ kind: 'binary', values: [1, 1, 1], target: 1 }).at(-1).found, 1);
    assert.deepEqual(trace(models[6]).at(-1).state, { left: 4, right: 6, mid: 5, comparisons: 2 });
});

test('binary bounds shrink and cross on a miss for all supported lengths', () => {
    for (let n = 0; n <= 10; n++) {
        const values = Array.from({ length: n }, (_, i) => i * 2);
        for (let target = -1; target <= n * 2; target++) {
            const frames = trace({ kind: 'binary', values, target });
            let left = 0, right = n - 1;
            for (const { range, current } of frames.slice(1)) {
                assert.deepEqual(range, [left, right]);
                if (current === undefined) continue;
                assert.equal(current, Math.floor((left + right) / 2));
                if (values[current] < target) left = current + 1;
                if (values[current] > target) right = current - 1;
            }
            const end = frames.at(-1);
            assert.ok(end.state.comparisons <= Math.ceil(Math.log2(n + 1)));
            assert.equal(end.found, values.includes(target) ? values.indexOf(target) : null);
            if (end.found === null) assert.ok(left > right);
        }
    }
});

test('five growth models use base two with no rounded intermediate values', () => {
    assert.deepEqual(growth(32), [1, 5, 32, 160, 1024]);
    assert.deepEqual(growth(64), [1, 6, 64, 384, 4096]);
    assert.equal(growth(3)[3], 3 * Math.log2(3));
    assert.equal(growth(128)[4], 16384);
    for (const size of [1, 129, 3.5]) assert.throws(() => growth(size));
});

test('local progress isolates content versions and migrates valid slugs to stable IDs', () => {
    const read = record => readProgress(JSON.stringify(record), outline);
    const empty = readProgress(null, outline);
    const old = { schema: 1, version: 1, completed: ['variables', 'variables', 'missing'], last: 'loops' };
    assert.deepEqual(read(old), { schema: 2, version: 1, completed: ['state'], last: 'iteration' });
    for (const record of [null, {}, { ...old, version: 2 }, { ...old, schema: 3 }, { ...old, completed: true }])
        assert.deepEqual(read(record), empty);
    assert.deepEqual(readProgress('{', outline), empty);
    assert.deepEqual(readProgress(' '.repeat(4097) + JSON.stringify(old), outline), empty);
    assert.equal(resume(outline, empty), undefined);
    assert.equal(resume(outline, read(old)).slug, 'loops');
    const current = { schema: 2, version: 1, completed: ['state', 2, 'unknown'], last: 'state' };
    assert.deepEqual(read(current).completed, ['state']);
    assert.equal(resume(outline, read(current)).slug, 'conditions');
    assert.equal(resume(outline, read({ ...current, completed: outline.lessons.map(l => l.id) })), undefined);
});
