import test from 'node:test';
import assert from 'node:assert/strict';
import { foundationPractice, foundationAssessment } from '../lib/learn/activities/foundations.ts';
import { evaluate, validateActivities } from '../lib/learn/activities/engine.ts';
import { foundations } from '../lib/learn/foundations.ts';
import { growth, trace } from '../lib/learn/simulation.ts';

const activities = [...foundationPractice, ...foundationAssessment];
const byId = id => activities.find(activity => activity.id === id);

test('every Foundations lesson has three or more graded activities and a separate review task', () => {
    for (const { id, blocks } of foundations.lessons) {
        const practice = foundationPractice.filter(a => a.concept === id);
        const existing = blocks.filter(block => block.type === 'predict' || block.type === 'construct').length;
        assert.ok(existing + practice.length >= 3, id);
        const review = foundationAssessment.filter(a => a.concept === id);
        assert.equal(review.length, 1, id);
        assert.ok(practice.every(a => a.prompt !== review[0].prompt));
    }
});

// Responses worked independently of the authoring keys, including plausible mistakes.
const examples = [
    ['state-swap', [1], [0], 'lost-original'],
    ['branch-gates', [1, 0, 1, 2], [0, 0, 1, 2], 'strict-boundary'],
    ['branch-window', [2], [0]],
    ['iteration-dial', [1, 0], [1, 2]],
    ['offset-reads', [0, 1, 1, 0], [0, 0, 1, 0], 'length-as-index'],
    ['offset-last', [1], [0], 'length-as-index'],
    ['sum-resume', [2, 1, 3, 0], [1, 2, 0, 3]],
    ['sum-drain', [2, 2], [2, 1]],
    ['scan-first', [3, 1], [3, 0]],
    ['scan-cost', [0], [1]],
    ['bisect-stall', [3, 2], [3, 0]],
    ['bisect-bounds', [1], [0]],
    ['cost-crossover', [2], [1]],
    ['cost-queries', [0], [2]],
    ['f-state', [1, 3, 0, 2], [3, 0, 1, 2]],
    ['f-branch', [2, 2], [2, 0]],
    ['f-iteration', [0], [1]],
    ['f-offset', [1], [2]],
    ['f-sum', [2], [1]],
    ['f-scan', [0, 1, 2, 1], [0, 1, 2, 0]],
    ['f-bisect', [0], [2]],
    ['f-cost', [1], [0]],
];

test('Foundations tasks accept worked solutions and explain valid mistakes', () => {
    assert.deepEqual(new Set(activities.map(a => a.id)), new Set(examples.map(([id]) => id)));
    validateActivities(activities, foundations.lessons.map(lesson => lesson.id));
    for (const [id, solution, mistake, misconception] of examples) {
        const activity = byId(id);
        const retry = evaluate(activity, mistake);
        assert.ok(retry.valid && !retry.correct && retry.message.length > 0, id);
        if (misconception) assert.equal(retry.misconception, misconception, id);
        const result = evaluate(activity, solution);
        assert.ok(result.valid && result.correct && result.message.includes(activity.explanation), id);
        if (activity.kind === 'debug') assert.equal(evaluate(activity, [0, solution[1]]).correct, false, id);
    }
});

test('independent setup steps can trade places but every read needs its inputs', () => {
    function permutations(steps) {
        if (!steps.length) return [[]];
        return steps.flatMap(step => permutations(steps.filter(s => s !== step)).map(rest => [step, ...rest]));
    }
    const orders = permutations([0, 1, 2, 3]);
    const accepted = id => orders.filter(order => evaluate(byId(id), order).correct);
    assert.deepEqual(accepted('sum-resume'), [[1, 2, 3, 0], [2, 1, 3, 0]]);
    assert.deepEqual(accepted('f-state'), [[1, 3, 0, 2], [3, 1, 0, 2]]);
});

test('worked search and growth answers agree with the published lesson models', () => {
    const scan = trace({ kind: 'linear', values: [7, 2, 7, 9], target: 5 }).at(-1);
    const binary = trace({ kind: 'binary', values: [2, 6, 9, 14, 17, 21], target: 7 }).at(-1);
    const answer = id => byId(id).choices[byId(id).answer].text;
    assert.equal(answer('scan-cost'), scan.state.comparisons + ' comparisons');
    assert.equal(answer('bisect-bounds'), 'left = ' + binary.state.left + ', right = ' + binary.state.right);
    const [,, linear,, square] = growth(16);
    assert.equal(answer('cost-crossover'), 'A uses ' + square + ', B uses ' + 12 * linear);
});
