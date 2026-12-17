import test from 'node:test';
import assert from 'node:assert/strict';
import { sorting } from '../lib/learn/sorting.ts';
import { lesson } from '../lib/learn/sorting-lesson.ts';
import { simulate } from '../lib/learn/studio.ts';

const trace = values => simulate(sorting, { values });
const valuesOf = lane => lane.tiles.map(tile => tile.value);
const tagsOf = lane => lane.tiles.map(tile => tile.note).join('');

test('each lane starts from the same input and highlights exactly the pair it compares or exchanges', () => {
    const steps = trace('3,1,2');
    const { lanes } = steps[0];
    assert.deepEqual(lanes.map(lane => lane.title), ['Bubble sort', 'Selection sort', 'Insertion sort']);
    for (const lane of lanes) assert.deepEqual(valuesOf(lane), [3, 1, 2]);
    const events = [[], [], []];
    for (const [step, scene] of steps.entries()) {
        for (const [i, lane] of scene.lanes.entries()) {
            assert.ok(sorting.code[lane.line] && lane.why.trim());
            if (!step) continue;
            const prev = steps[step - 1].lanes[i];
            const comparisons = lane.counters.Comparisons - prev.counters.Comparisons;
            const swaps = lane.counters.Swaps - prev.counters.Swaps;
            const active = lane.tiles.flatMap((tile, index) => tile.active ? [index] : []);
            const expected = prev.tiles.map(tile => tile.note);
            if (comparisons || swaps) {
                assert.equal(comparisons + swaps, 1);
                assert.match(sorting.code[lane.line], swaps ? /swap/ : /</);
                assert.equal(active.length, 2);
                const [a, b] = active;
                if (swaps) [expected[a], expected[b]] = [expected[b], expected[a]];
                events[i].push((swaps ? 'swap' : 'compare') + a + b);
            }
            assert.equal(tagsOf(lane), expected.join(''));
        }
    }
    assert.deepEqual(events, [
        ['compare01', 'swap01', 'compare12', 'swap12', 'compare01'],
        ['compare01', 'compare12', 'swap01', 'compare12', 'swap12'],
        ['compare01', 'swap01', 'compare12', 'swap12', 'compare01'],
    ]);
});

test('selection can reverse equal keys while both adjacent-swap sorts preserve them', () => {
    const lanes = trace('3,3,1,5,4').at(-1).lanes;
    for (const lane of lanes) assert.deepEqual(valuesOf(lane), [1, 3, 3, 4, 5]);
    assert.deepEqual(lanes.map(tagsOf), ['CABED', 'CBAED', 'CABED']);
});

test('key comparisons exclude loop checks, swaps exclude self-exchanges and ties', () => {
    for (const [values, totals] of [
        ['', [[0, 0], [0, 0], [0, 0]]],
        ['-9', [[0, 0], [0, 0], [0, 0]]],
        ['7,7,7,7', [[3, 0], [6, 0], [3, 0]]],
        ['-99,-1,0,99', [[3, 0], [6, 0], [3, 0]]],
        ['6,5,4,3,2,1', [[15, 15], [15, 3], [15, 15]]],
    ]) {
        const steps = trace(values);
        assert.ok(steps.length >= 2 && steps.length <= 160);
        assert.deepEqual(steps.at(-1).lanes.map(({ counters }) => [counters.Comparisons, counters.Swaps]), totals);
    }
});

test('sorting replays deterministically within the input limits', () => {
    for (const { input } of sorting.presets) assert.deepEqual(trace(input.values), trace(input.values));
    for (const values of ['1,2,3,4,5,6,7', '100', '1,,2', '1e2']) assert.throws(() => trace(values));
});

test('an early finish retains its result while the remaining lanes advance', () => {
    const steps = trace('1,2,3,4,5');
    const firstFinish = steps.findIndex(({ lanes }) => lanes[0].caption === 'Sorted');
    assert.ok(firstFinish > 0 && firstFinish < steps.length - 1);
    for (const { lanes } of steps.slice(firstFinish)) assert.deepEqual(lanes[0], steps[firstFinish].lanes[0]);
    assert.ok(steps[firstFinish].lanes[1].counters.Comparisons < steps.at(-1).lanes[1].counters.Comparisons);
});

test('the prediction keys and transfer challenge agree with the simulated operations', () => {
    const firstSwap = trace('2,2,1').find(({ lanes }) => lanes[1].counters.Swaps === 1);
    assert.equal(lesson.questions[0].answer, firstSwap.lanes[1].tiles.map(item => item.note).join(', '));
    const three = trace('1,2,3,4').at(-1).lanes.filter(lane => lane.counters.Comparisons === 3);
    assert.deepEqual(lesson.questions[1].answer.toLowerCase().split(' and '),
        three.map(lane => lane.title.toLowerCase().split(' ')[0]));
    const [bubble, , insertion] = trace('1,2,3,4,1').at(-1).lanes;
    assert.equal(tagsOf(bubble), 'AEBCD');
    assert.equal(tagsOf(insertion), 'AEBCD');
    assert.deepEqual([bubble.counters.Comparisons, insertion.counters.Comparisons], [10, 7]);
});
