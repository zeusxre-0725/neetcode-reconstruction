import assert from 'node:assert/strict';
import test from 'node:test';
import { functions } from '../lib/learn/functions.ts';
import { recursion } from '../lib/learn/recursion.ts';
import { simulate } from '../lib/learn/studio.ts';
import { lesson as functionsLesson } from '../lib/learn/functions-lesson.ts';
import { lesson as recursionLesson } from '../lib/learn/recursion-lesson.ts';
import { isCorrect } from '../lib/learn/content.ts';

function frames(scene) {
    return scene.lanes.find(lane => lane.kind === 'frames').tiles;
}

test('rebinding n inside pairs leaves pack suspended with its original argument', () => {
    const trace = simulate(functions, { guests: '4', spares: '1' });
    const doubled = trace.find(scene => functions.code[scene.line].includes('n * 2'));
    assert.deepEqual(frames(doubled).map(tile => tile.label), ['pairs', 'pack', 'script']);
    assert.deepEqual(frames(doubled).map(tile => tile.active), [true, false, false]);
    assert.deepEqual(frames(doubled).map(tile => tile.value), ['n = 8', 'n = 4, extra = 1', 'guests = 4, spares = 1']);
    assert.equal(doubled.counters.Calls, 2);
    assert.equal(doubled.counters.Returns, 0);
});

test('each return removes just its own frame and delivers its value to the waiting assignment', () => {
    for (const [guests, spares, cups, total] of [['4', '1', 8, 9], ['0', '3', 0, 3], ['99', '99', 198, 297]]) {
        const trace = simulate(functions, { guests, spares });
        const resume = trace.find(scene => scene.counters.Returns === 1);
        assert.match(functions.code[resume.line], /cups = pairs/);
        assert.deepEqual(frames(resume).map(tile => tile.label), ['pack', 'script']);
        assert.equal(frames(resume)[0].value, `n = ${guests}, extra = ${spares}, cups = ${cups}`);
        const end = trace.at(-1);
        assert.equal(end.counters.Returns, 2);
        assert.deepEqual(frames(end).map(tile => tile.label), ['script']);
        assert.equal(frames(end)[0].value, `guests = ${guests}, spares = ${spares}, total = ${total}`);
    }
});

function seats(rows, stop = 'n == 0') {
    return simulate(recursion, { rows, stop });
}

test('the base frame counts toward peak depth even at zero rows', () => {
    for (const [rows, peak, total] of [['0', 1, 0], ['1', 2, 1], ['4', 5, 10], ['6', 7, 21]]) {
        const trace = seats(rows);
        for (const step of trace) {
            assert.equal(frames(step).length - 1, step.counters.Depth);
            assert.equal(frames(step).filter(tile => tile.active).length, 1);
        }
        const end = trace.at(-1);
        assert.equal(end.counters.Depth, 0);
        assert.equal(end.counters['Max depth'], peak);
        assert.equal(end.counters.Returns, peak);
        assert.equal(frames(end)[0].value, `rows = ${rows}, total = ${total}`);
    }
});

test('a smaller result reaches one waiting frame at a time, in reverse call order', () => {
    const trace = seats('3');
    const base = trace.find(step => recursion.code[step.line].trim() === 'return 0');
    assert.deepEqual(frames(base).slice(0, -1).map(tile => tile.value), ['n = 0', 'n = 1', 'n = 2', 'n = 3']);
    const additions = trace.filter(step => recursion.code[step.line].includes('return n +'));
    assert.deepEqual(additions.map(step => frames(step)[0].value), ['n = 1, prior = 0', 'n = 2, prior = 1', 'n = 3, prior = 3']);
    assert.deepEqual(additions.map(step => step.counters.Depth), [3, 2, 1]);
    assert.equal(frames(trace.at(-1))[0].value, 'rows = 3, total = 6');
});

test('an incorrect base can undercount while a missed or absent base exhausts the guard without returning', () => {
    assert.equal(frames(seats('4', 'n == 1').at(-1))[0].value, 'rows = 4, total = 9');
    for (const broken of [seats('0', 'n == 1'), seats('2', 'Never')]) {
        const end = broken.at(-1);
        assert.equal(end.counters.Depth, 7);
        assert.equal(end.counters.Returns, 0);
        assert.match(frames(end)[0].value, /^n = -/);
        assert.match(recursion.code[end.line], /seats\(n - 1\)/);
        assert.equal(frames(end).some(tile => tile.value.includes('total =')), false);
    }
});

test('invalid arguments or stop rules cannot start a trace', () => {
    for (const rows of ['', '-1', '7', '2.5']) assert.throws(() => seats(rows));
    assert.throws(() => seats('1', 'n == 2'));
    assert.throws(() => simulate(functions, { guests: '0', spares: '-1' }));
});

test('prediction checks accept the observed local value, final total and peak depth, and reject common mix-ups', () => {
    const [scope, returned] = functionsLesson.questions;
    const trace = simulate(functions, { guests: '5', spares: '2' });
    const inner = frames(trace.find(step => functions.code[step.line].includes('n * 2')));
    const local = frame => frame.value.match(/n = (\d+)/)[1];
    assert.equal(isCorrect(scope, local(inner[0])), false);
    assert.equal(isCorrect(scope, local(inner[1])), true);

    const end = simulate(functions, { guests: '6', spares: '3' }).at(-1);
    const total = frames(end)[0].value.match(/total = (\d+)/)[1];
    assert.equal(isCorrect(returned, 'The script binds total to ' + total), true);

    const [depth, blocked] = recursionLesson.questions;
    const { counters } = seats('3').at(-1);
    assert.equal(isCorrect(depth, String(counters.Depth)), false);
    assert.equal(isCorrect(depth, String(counters['Max depth'])), true);
    assert.equal(seats('0', 'n == 1').at(-1).counters.Returns, 0);
    assert.equal(isCorrect(blocked, 'No result reaches the script'), true);
});
