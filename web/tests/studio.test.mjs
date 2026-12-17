import test from 'node:test';
import assert from 'node:assert/strict';
import { simulate } from '../lib/learn/studio.ts';

const scene = { operation: 'Visit', why: 'Reached a child', counters: {}, line: 0,
    lanes: [{ kind: 'tree', title: 'Path', tiles: [{ id: 'a', value: 1, to: ['b'] }, { id: 'b', value: 2 }] }] };
const model = {
    fields: [{ key: 'x', label: 'Count', kind: 'number', min: 0, max: 4 },
        { key: 'items', label: 'Items', kind: 'list' }, { key: 'policy', label: 'Policy', kind: 'select', options: ['Copy'] }],
    code: ['visit child'], run: () => [scene, scene],
};
const inputs = { x: '3', items: '1,1', policy: 'Copy' };

test('validate input before dispatch, including lengths, choice and bounded integers', () => {
    assert.equal(simulate(model, inputs).length, 2);
    for (const patch of [{ x: '' }, { x: '5' }, { x: '2.2' }, { items: ' '.repeat(49) },
        { items: '1,1,1,1,1,1,1' }, { items: '100' }, { policy: 'Other' }, { x: undefined }])
        assert.throws(() => simulate(model, { ...inputs, ...patch }));
});

test('reject excessive history, missing pseudocode and dangling graph edges', () => {
    for (const frames of [[], Array(161).fill(scene), [scene, { ...scene, line: 1 }],
        [scene, { ...scene, lanes: [{ kind: 'graph', title: 'Cycle', tiles: [{ id: 'a', value: 1, to: ['b'] }] }] }]])
        assert.throws(() => simulate({ ...model, run: () => frames }, inputs));
});

test('a graph can contain cycles while a tree must have one root and unique parents', () => {
    const check = (kind, tiles) => simulate({ ...model,
        run: () => [scene, { ...scene, lanes: [{ kind, title: 'Edges', tiles }] }] }, inputs);
    const root = { id: 'A', value: 4, to: ['B', 'C'] };
    const left = { id: 'B', value: 5 }, right = { id: 'C', value: 5 };
    const cycle = [root, { ...left, to: ['A'] }, right];
    assert.equal(check('graph', cycle).length, 2);
    assert.equal(check('tree', [left, root, right]).length, 2);
    assert.throws(() => check('tree', cycle));
    assert.throws(() => check('tree', [left, right]));
    assert.throws(() => check('tree', [root, { ...left, to: ['C'] }, right]));
    assert.throws(() => check('tree', [left, { ...right, to: ['C'] }]));
});
