import test from 'node:test';
import assert from 'node:assert/strict';
import { references } from '../lib/learn/references.ts';
import { dynamicArrays } from '../lib/learn/dynamic-arrays.ts';
import { simulate } from '../lib/learn/studio.ts';

function values(lane) {
    return lane.tiles.filter(tile => !tile.muted).map(tile => tile.value);
}

const shared = { values: '2,2', mode: 'Share', value: '-3' };

test('a write through an alias reaches the original, rebinding leaves it intact', () => {
    const trace = simulate(references, shared);
    const [, , bound, changed, rebound, end] = trace;
    assert.deepEqual(values(bound.lanes[0]), ['L1', 'L1']);
    assert.deepEqual(values(bound.lanes[1]), [2, 2]);
    assert.deepEqual(values(changed.lanes[1]), [2, 2, -3]);
    assert.deepEqual(values(rebound.lanes[0]), ['L1', 'L2']);
    assert.deepEqual(values(rebound.lanes[2]), []);
    assert.deepEqual(values(end.lanes[1]), [2, 2, -3]);
    assert.deepEqual(values(end.lanes[2]), [-3]);
});

test('a shallow copy starts equal but editing its slots leaves the original unchanged', () => {
    const [, , bound, changed, rebound] = simulate(references, { ...shared, mode: 'Copy' });
    assert.deepEqual(values(bound.lanes[0]), ['L1', 'L2']);
    assert.equal(bound.counters['a is b'], 'False');
    assert.equal(bound.counters['a == b'], 'True');
    assert.deepEqual(values(changed.lanes[1]), [2, 2]);
    assert.deepEqual(values(changed.lanes[2]), [2, 2, -3]);
    assert.equal(changed.counters['a == b'], 'False');
    assert.deepEqual(values(rebound.lanes[0]), ['L1', 'L3']);
});

test('distinct lists can compare equal again after rebinding', () => {
    const end = simulate(references, { ...shared, values: '' }).at(-1);
    assert.equal(end.counters['a is b'], 'False');
    assert.equal(end.counters['a == b'], 'True');
});

const full = { values: '1,2,3', spare: '0', insert: '1', value: '8', remove: '2' };

test('growth copies each old slot exactly once before switching stores', () => {
    const trace = simulate(dynamicArrays, full);
    assert.deepEqual(trace, simulate(dynamicArrays, full));
    const copying = trace.filter(scene => scene.lanes.length === 2);
    assert.deepEqual(copying.map(scene => values(scene.lanes[1])), [[], [1], [1, 2], [1, 2, 3]]);
    for (const scene of copying) {
        assert.deepEqual(values(scene.lanes[0]), [1, 2, 3]);
        assert.equal(scene.lanes[1].tiles.length, 6);
    }
    assert.equal(trace.at(-1).counters.Copies, 3);
    assert.equal(trace.at(-1).counters.Capacity, 6);
});

test('right shifts preserve the suffix, then deletion reads the updated index and closes the gap', () => {
    const trace = simulate(dynamicArrays, full);
    const shifts = trace.filter((scene, i) => scene.counters.Shifts > trace[i - 1]?.counters.Shifts);
    assert.deepEqual(shifts.map(scene => values(scene.lanes[0])), [
        [1, 2, 3, 3], [1, 2, 2, 3], [1, 8, 3, 3],
    ]);
    const read = trace.find(scene => scene.counters.Removed === 2);
    assert.deepEqual(values(read.lanes[0]), [1, 8, 2, 3]);
    assert.equal(read.lanes[0].tiles[2].active, true);
    assert.equal(read.counters.Length, 4);
    const end = trace.at(-1);
    assert.deepEqual(values(end.lanes[0]), [1, 8, 3]);
    assert.equal(end.counters.Length, 3);
});

test('appending and dropping the last slot with spare room costs no copies or shifts', () => {
    const end = simulate(dynamicArrays, { ...full, values: '0,0', spare: '1', insert: '2', remove: '2' }).at(-1);
    assert.deepEqual(values(end.lanes[0]), [0, 0]);
    assert.deepEqual(end.counters, { Capacity: 3, Length: 2, Copies: 0, Shifts: 0, Removed: 8 });
});

test('zero capacity grows to one and stays allocated after the last deletion', () => {
    const trace = simulate(dynamicArrays, { ...full, values: '', insert: '0', remove: '0' });
    assert.equal(trace[0].lanes[0].tiles.length, 0);
    assert.deepEqual(values(trace.at(-1).lanes[0]), []);
    assert.deepEqual(trace.at(-1).counters, { Capacity: 1, Length: 0, Copies: 0, Shifts: 0, Removed: 8 });
});

test('spare capacity cannot turn a slot past the end into a valid index', () => {
    for (const field of ['insert', 'remove']) {
        assert.throws(() => simulate(dynamicArrays, { ...full, spare: '2', [field]: '4' }), /index/i);
    }
});
