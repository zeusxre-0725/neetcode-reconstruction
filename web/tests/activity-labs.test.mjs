import assert from 'node:assert/strict';
import test from 'node:test';
import { labPractice, labAssessment } from '../lib/learn/activities/labs.ts';
import { construct, evaluate, validateActivities } from '../lib/learn/activities/engine.ts';
import { labs, evidence } from '../lib/learn/labs.ts';
import { sorting } from '../lib/learn/sorting.ts';

const activities = [...labPractice, ...labAssessment];
const byId = id => activities.find(item => item.id === id);

test('both collections cover the published labs and preserve the original evidence IDs', () => {
    const concepts = labs.map(lab => lab.slug);
    validateActivities(activities, concepts);
    assert.equal(labPractice.length, 7);
    assert.equal(labAssessment.length, 8);
    for (const collection of [labPractice, labAssessment])
        assert.deepEqual(new Set(collection.map(item => item.concept)), new Set(concepts));
    const old = new Set(labs.flatMap(evidence).map(item => item.id));
    for (const item of activities) {
        assert.equal(old.has(item.id), false);
        assert.equal(item.version, 1);
        assert.equal(new Set(item.hints).size, 3);
    }
});

test('worked examples, plausible mistakes and successful retries across both collections', () => {
    const examples = [
        ['functions-resume', [1], [0], 'return-skips-caller'],
        ['recursion-pairs', [1, 2], [1, 0], 'base-skips-zero'],
        ['references-snapshots', [0, 2, 1], [0, 2, 0]],
        ['dynamic-arrays-reserve', [2], [0], 'capacity-as-spare-slots'],
        ['linked-lists-promote', [2, 3, 0, 1], [2, 0, 3, 1]],
        ['stacks-queues-dispatch', [0, 1, 2], [0, 2, 1]],
        ['sorting-cost', [1], [2], 'comparisons-only'],
        ['l-invoice', [1, 3, 0, 2], [1, 3, 2, 0]],
        ['l-digits', [2], [0], 'shared-frames'],
        ['l-cart', [1], [0], 'shallow-copy-is-deep'],
        ['l-buffer', [0, 1, 2, 1], [0, 0, 2, 1]],
        ['l-detach', [2, 0], [2, 1]],
        ['l-undo', [0, 0, 2, 1], [0, 0, 1, 2]],
        ['l-arrivals', [2], [1], 'sorted-implies-stable'],
        ['l-chain', [0], [2], 'no-recursive-progress'],
    ];
    assert.deepEqual(new Set(examples.map(([id]) => id)), new Set(activities.map(item => item.id)));
    for (const [id, solution, mistake, misconception] of examples) {
        const activity = byId(id);
        const result = evaluate(activity, mistake);
        assert.equal(result.valid, true, id);
        assert.equal(result.correct, false, id);
        assert.ok(result.message.trim(), id);
        if (misconception) assert.equal(result.misconception, misconception, id);
        const retry = evaluate(activity, solution);
        assert.equal(retry.correct, true, id);
        assert.ok(retry.message.includes(activity.explanation), id);
    }
});

test('queue arrivals can straddle dispatch, while stack pushes must wait for both pops', () => {
    const queue = byId('stacks-queues-dispatch');
    for (const operations of [[0, 1, 2], [1, 0, 2], [1, 2, 0]]) {
        assert.deepEqual(construct(queue, operations), [5, 8, 3]);
        assert.ok(evaluate(queue, operations).correct);
    }
    const stack = byId('l-undo');
    assert.deepEqual(construct(stack, [0, 0]), [2]);
    assert.deepEqual(construct(stack, [0, 0, 2, 1]), [2, 9, 4]);
    assert.deepEqual(construct(stack, [0, 2, 0, 1]), [2, 7, 4]);
    assert.equal(evaluate(stack, [0, 2, 0, 1]).correct, false);
});

test('the weighted comparison and stability examples agree with the lab simulations', () => {
    const cost = byId('sorting-cost');
    const lanes = sorting.run({ values: '4,2,3,1,5' }).at(-1).lanes;
    const totals = lanes.map(({ counters }) => counters.Comparisons + 2 * counters.Swaps);
    assert.deepEqual(totals, [20, 12, 17]);
    assert.deepEqual(cost.choices.map(choice => choice.text), lanes.map(lane => lane.title));
    for (const [i, lane] of lanes.entries()) {
        const { Comparisons, Swaps } = lane.counters;
        assert.deepEqual(cost.code[i + 1].trim().split(/\s+/),
            [lane.title.split(' ')[0], String(Comparisons), String(Swaps)]);
    }
    assert.equal(cost.answer, totals.indexOf(Math.min(...totals)));
    const ties = sorting.run({ values: '2,4,4,1' }).at(-1).lanes;
    assert.deepEqual(ties.map(lane => lane.tiles.map(tile => tile.note).join('')), ['DABC', 'DACB', 'DABC']);
});
