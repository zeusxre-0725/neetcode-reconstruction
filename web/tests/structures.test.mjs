import assert from 'node:assert/strict';
import test from 'node:test';
import { checkOrder } from '../lib/learn/content.ts';
import { linkedLists } from '../lib/learn/linked-lists.ts';
import { stacksQueues } from '../lib/learn/stacks-queues.ts';
import { lesson } from '../lib/learn/stacks-queues-lesson.ts';
import { simulate } from '../lib/learn/studio.ts';

function list(values, operation, index) {
    return simulate(linkedLists, { values, operation, index: String(index) });
}

const nodes = scene => scene.lanes[0].tiles;
const edges = scene => nodes(scene).map(node => [node.id, ...node.to]);

test('insertion preserves the suffix before redirecting the predecessor', () => {
    const trace = list('8,8,2', 'Insert 7', 1);
    const first = trace[0], staged = trace.at(-2), result = trace.at(-1);
    assert.deepEqual(edges(first), [['A', 'B'], ['B', 'C'], ['C']]);
    assert.deepEqual(edges(staged), [['A', 'B'], ['B', 'C'], ['C'], ['D', 'B']]);
    assert.deepEqual(edges(result), [['A', 'D'], ['D', 'B'], ['B', 'C'], ['C']]);
    assert.deepEqual(nodes(result).map(node => node.value), [8, 7, 8, 2]);
    assert.equal(result.counters.Writes, 2);
    assert.equal(result.counters.Tail, 'C');
    assert.deepEqual(trace, list('8,8,2', 'Insert 7', 1));
});

test('empty insertion installs both endpoints and appending moves only the tail', () => {
    const empty = list('', 'Insert 7', 0);
    assert.equal(empty.at(-2).counters.Head, 'A');
    assert.equal(empty.at(-2).counters.Tail, 'null');
    assert.equal(empty.at(-1).counters.Tail, 'A');
    assert.deepEqual(edges(empty.at(-1)), [['A']]);
    const append = list('5,9', 'Insert 7', 2).at(-1);
    assert.equal(append.counters.Head, 'A');
    assert.equal(append.counters.Tail, 'C');
    assert.deepEqual(edges(append), [['A', 'B'], ['B', 'C'], ['C']]);
    const prepend = list('5', 'Insert 7', 0).at(-1);
    assert.equal(prepend.counters.Head, 'B');
    assert.equal(prepend.counters.Tail, 'A');
    assert.deepEqual(edges(prepend), [['B', 'A'], ['A']]);
});

test('deletion unlinks exactly the selected node and repairs stale endpoints', () => {
    const cases = [
        ['6,6,6', 0, 'B', 'C', [['B', 'C'], ['C']]],
        ['6,6,6', 1, 'A', 'C', [['A', 'C'], ['C']]],
        ['6,6,6', 2, 'A', 'B', [['A', 'B'], ['B']]],
        ['6', 0, 'null', 'null', []],
    ];
    for (const [values, i, head, tail, links] of cases) {
        const end = list(values, 'Delete', i).at(-1);
        assert.equal(end.counters.Head, head);
        assert.equal(end.counters.Tail, tail);
        assert.deepEqual(edges(end), links);
    }
});

test('bypassing a node preserves a temporary cursor reference until it is cleared', () => {
    const middle = list('1,2,3', 'Delete', 1);
    assert.deepEqual(edges(middle.at(-2)), [['A', 'C'], ['C'], ['B', 'C']]);
    assert.equal(middle.at(-2).counters.Cursor, 'B');
    assert.equal(middle.at(-1).counters.Cursor, 'null');
    assert.equal(middle.at(-1).counters.Writes, 1);
    const only = list('3', 'Delete', 0);
    assert.equal(only.at(-3).counters.Head, 'null');
    assert.equal(only.at(-3).counters.Tail, 'A');
    assert.equal(only.at(-2).counters.Cursor, 'A');
    assert.equal(only.at(-1).counters.Writes, 2);
});

test('inspection follows next links without writing and a missing node is safe', () => {
    const frames = list('5,8,5', 'Inspect', 2);
    assert.deepEqual(frames.slice(0, 3).map(frame => frame.counters.Cursor), ['A', 'B', 'C']);
    assert.equal(frames.at(-1).counters.Hops, 2);
    for (const trace of [frames, list('', 'Delete', 0), list('', 'Inspect', 0), list('1', 'Insert 7', 2), list('1', 'Delete', 1)]) {
        assert.equal(trace.at(-1).counters.Writes, 0);
        assert.deepEqual(edges(trace[0]), edges(trace.at(-1)));
    }
    assert.throws(() => list('1', 'Delete', -1));
    assert.throws(() => list('1,2,3,4,5,6,7', 'Delete', 0));
});

const jobs = events => simulate(stacksQueues, { events });
const contents = scene => scene.lanes.map(lane => lane.tiles.map(tile => tile.value));

test('interleaved removals pop the newest job and dequeue the oldest', () => {
    const trace = jobs('4,8,0,6,0');
    assert.deepEqual(contents(trace[0]), [[], []]);
    assert.deepEqual(contents(trace[2]), [[8, 4], [4, 8]]);
    assert.deepEqual(contents(trace[3]), [[4], [8]]);
    assert.deepEqual(contents(trace[4]), [[6, 4], [8, 6]]);
    assert.deepEqual(contents(trace[5]), [[4], [6]]);
    assert.equal(trace.at(-1).counters.Removed, 2);
    assert.deepEqual(trace, jobs('4,8,0,6,0'));
});

test('empty requests leave both structures usable, even with equal arrivals', () => {
    const trace = jobs('0,2,2,0,0,0');
    assert.deepEqual(contents(trace[1]), [[], []]);
    const [stack, queue] = trace[4].lanes;
    assert.notEqual(stack.tiles[0].label, queue.tiles[0].label);
    assert.deepEqual(contents(trace.at(-1)), [[], []]);
    assert.equal(trace.at(-1).counters.Removed, 2);
    assert.equal(trace.at(-1).counters.Underflows, 2);
    assert.deepEqual(contents(jobs('').at(-1)), [[], []]);
    assert.throws(() => jobs('1,2,3,4,5,6,7,8,9'));
});

test('only the construction order accepted by the checker achieves both targets', () => {
    const task = lesson.construction;
    function verify(order, remaining) {
        if (remaining.length) {
            for (const choice of remaining) verify([...order, choice], remaining.filter(i => i !== choice));
            return;
        }
        const events = order.map(i => Number(task.steps[i].instruction.match(/\d+/)?.[0] ?? 0));
        const [stack, queue] = contents(jobs(events.join(',')).at(-1));
        const reachesGoal = stack.join(',') === '6,4' && queue.join(',') === '8,6';
        assert.equal(checkOrder(task, order).complete, reachesGoal);
    }
    verify([], [0, 1, 2, 3]);
});
