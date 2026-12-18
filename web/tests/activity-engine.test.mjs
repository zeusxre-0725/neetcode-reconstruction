import assert from 'node:assert/strict';
import test from 'node:test';
import { construct, evaluate, validateActivities } from '../lib/learn/activities/engine.ts';

const base = {
    id: 'offset-last', version: 1, concept: 'offset', difficulty: 'core',
    objective: 'Connect length to the last index.', prompt: 'Which expression selects the final item of a nonempty array?',
    hints: ['Where do indices start?', 'Try one item.', 'With one item, the last index is zero.'],
    explanation: 'Starting at zero means n items occupy indices 0 through n − 1.',
    transfer: 'Check the last row in a page of results.',
};
const choice = {
    ...base, kind: 'complete', code: ['return data[___]'],
    choices: [
        { text: 'n', feedback: 'This is past the end. Try a single item.', misconception: 'length-as-index' },
        { text: 'n - 1', feedback: 'This reaches the final item.' },
    ],
    answer: 1,
};
const debug = { ...choice, kind: 'debug', code: ['i = n', 'return data[i]'], line: 0 };
const classify = {
    ...base, kind: 'classify', labels: ['In bounds', 'Out of bounds'],
    items: [
        { text: 'data[n]', answer: 1, feedback: 'Count from zero.', misconception: 'length-as-index' },
        { text: 'data[0]', answer: 0, feedback: 'Look at the first item.' },
    ],
};
const order = {
    ...base, kind: 'order', steps: ['return data[i]', 'i = n - 1', 'load data'],
    before: [[1, 0], [2, 0]], feedback: 'Check both inputs to the return statement.',
};
const build = {
    ...base, kind: 'build', initial: [3, 4], target: [4, 6], limit: 4,
    operations: [
        { action: 'take', end: 'front' }, { action: 'add', end: 'back', value: 6 },
        { action: 'add', end: 'front', value: 7 }, { action: 'take', end: 'back' },
    ],
    feedback: 'Trace which end loses an item.',
};

function success(activity, response) {
    const result = evaluate(activity, response);
    assert.ok(result.valid && result.correct);
    assert.ok(result.message.includes(base.explanation));
    assert.equal(result.misconception, undefined);
}

function mistake(activity, response, feedback, misconception) {
    const result = evaluate(activity, response);
    assert.ok(result.valid && !result.correct);
    assert.ok(result.message.includes(feedback));
    assert.equal(result.misconception, misconception);
}

function invalid(activity, response) {
    const result = evaluate(activity, response);
    assert.equal(result.valid, false);
    assert.equal(result.correct, false);
    assert.ok(result.message.trim());
    assert.equal(result.misconception, undefined);
}

test('each single choice format reports only the misconception attached to the chosen distractor', () => {
    for (const kind of ['predict', 'complete', 'compare', 'transfer']) {
        const activity = { ...choice, kind };
        mistake(activity, [0], 'past the end', 'length-as-index');
        success(activity, [1]);
        assert.ok(evaluate(activity, [1]).message.includes('reaches the final item'));
        invalid(activity, [1, 0]);
        invalid(activity, [2]);
    }
});

test('debugging checks the selected line independently of the repair', () => {
    success(debug, [0, 1]);
    mistake(debug, [1, 1], '2');
    mistake(debug, [0, 0], 'past the end', 'length-as-index');
    for (const response of [[0], [0, -1], [0, 2], [2, 1], [1, 0, 1]]) invalid(debug, response);
});

test('classification checks all labels before returning item-specific feedback', () => {
    success(classify, [1, 0]);
    mistake(classify, [0, 0], 'Count from zero', 'length-as-index');
    mistake(classify, [1, 1], 'first item');
    for (const response of [[1], [1, 0, 1], [0, 2], [1, null]]) invalid(classify, response);
});

test('ordering checks dependencies while allowing either independent instruction to go first', () => {
    success(order, [1, 2, 0]);
    success(order, [2, 1, 0]);
    mistake(order, [1, 0, 2], 'both inputs');
    mistake(order, [2, 0, 1], 'both inputs');
    for (const response of [[1, 1, 0], [1, 0], [3, 2, 0], [1, 2, 0, 0]]) invalid(order, response);
});

test('construction checks the exact final state, permits repeated moves and leaves the starting state intact', () => {
    assert.deepEqual(construct(build, []), [3, 4]);
    assert.deepEqual(construct(build, [2, 3]), [7, 3]);
    success(build, [0, 1]);
    success(build, [1, 0]);
    success(build, [2, 0, 0, 1]);
    mistake(build, [0], 'which end');
    mistake(build, [0, 1, 1], 'which end');
    mistake(build, [3, 1], 'which end');
    assert.deepEqual(build.initial, [3, 4]);
});

test('construction rejects empty submissions, underflow, unknown operations and excess moves', () => {
    invalid(build, []);
    for (const response of [[0, 0, 3, 1], [4], [-1], [0, 1, 3, 1, 3], ['0'], [0, 1.5]]) {
        assert.equal(construct(build, response), null);
        invalid(build, response);
    }
});

test('invalid responses cannot be coerced or counted as attempts', () => {
    for (const activity of [choice, debug, classify, order, build]) {
        for (const response of [undefined, null, 1, { length: 1, 0: 1 }, '1', [], ['1'], [NaN], [true],
            [Infinity], [1.5], [[1]], Array(1), Array(2), Array(3), Array(100_000)]) invalid(activity, response);
    }
});

function rejects(activity, reason) {
    assert.throws(() => validateActivities([activity], ['offset']), error => {
        assert.match(error.message, reason);
        if (activity.id === base.id) assert.match(error.message, /offset-last/);
        return true;
    });
}

test('authoring rejects ambiguous identity, unsupported metadata, blank or oversized content and malformed hints', () => {
    assert.throws(() => validateActivities([choice, debug], ['offset']), /duplicate/i);
    for (const [field, value] of [
        ['id', 'not--stable'], ['id', 'a'.repeat(65)], ['concept', 'elsewhere'], ['version', 2],
        ['kind', 'execute'], ['difficulty', 'hard'], ['objective', ' '], ['prompt', 'x'.repeat(501)],
        ['explanation', null], ['transfer', ''], ['hints', ['One']], ['hints', Array(3)],
        ['hints', ['A', 'B', 'A']], ['code', []], ['code', Array(11).fill('a')], ['code', ['']], ['code', ['a\nb']],
    ]) rejects({ ...choice, [field]: value }, new RegExp(field, 'i'));
});

test('authoring validates choice and classification keys, feedback, labels and debug line references', () => {
    for (const activity of [choice, debug, classify, order, build]) validateActivities([activity], ['offset']);
    rejects({ ...choice, answer: 2 }, /answer/i);
    rejects({ ...choice, choices: [choice.choices[1]] }, /choices/i);
    rejects({ ...choice, choices: [choice.choices[0], choice.choices[0]] }, /choices/i);
    rejects({ ...choice, choices: [{ text: '0', feedback: '' }, choice.choices[1]] }, /feedback/i);
    rejects({ ...choice, choices: [{ ...choice.choices[0], misconception: 'Bad ID' }, choice.choices[1]] }, /misconception/i);
    rejects({ ...choice, answer: 0 }, /misconception/i);
    rejects({ ...debug, line: 2 }, /line/i);
    rejects({ ...debug, code: undefined }, /code/i);
    rejects({ ...classify, labels: ['yes', 'yes'] }, /labels/i);
    rejects({ ...classify, items: [classify.items[0], { ...classify.items[1], answer: 0.5 }] }, /answer/i);
});

test('authoring catches impossible, invalid and already solved instruction orders', () => {
    rejects({ ...order, before: [[0, 1], [1, 2], [2, 0]] }, /cycl/i);
    rejects({ ...order, before: [[0, 1]] }, /already/i);
    rejects({ ...order, before: [[1, 3]] }, /before/i);
    rejects({ ...order, before: [] }, /before/i);
    rejects({ ...order, before: [[2, 0, 1]] }, /before/i);
    rejects({ ...order, steps: ['load', 'load', 'return'] }, /steps/i);
});

test('authoring verifies construction bounds before checking reachability within the move limit', () => {
    rejects({ ...build, target: [4, 7], limit: 2 }, /unreachable/i);
    rejects({ ...build, target: [3, 4] }, /already/i);
    rejects({ ...build, limit: 1 }, /unreachable/i);
    rejects({ ...build, limit: 7 }, /limit/i);
    rejects({ ...build, initial: [-1] }, /initial/i);
    rejects({ ...build, target: Array(7).fill(3) }, /target/i);
    for (const op of [
        { action: 'push', end: 'front' }, { action: 'take', end: 'left' },
        { action: 'add', end: 'back', value: 100 }, build.operations[0],
    ]) rejects({ ...build, operations: [build.operations[0], op] }, /operation/i);
    validateActivities([{ ...build, initial: [], limit: 6, target: [6, 6, 6, 6, 6, 6] }], ['offset']);
});
