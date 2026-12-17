import test from 'node:test';
import assert from 'node:assert/strict';
import { labs, labOutline, validateLabs, evidence } from '../lib/learn/labs.ts';
import { models } from '../lib/learn/models.ts';
import { simulate } from '../lib/learn/studio.ts';
import { readProgress } from '../lib/learn/progress.ts';
import { outline } from '../lib/learn/foundations.ts';

test('lab identifiers, activities, prerequisites and presets stay in sync', () => {
    assert.equal(labs.length, 7);
    assert.deepEqual(labs.map(l => l.slug), Object.keys(models));
    const ids = labs.flatMap(l => evidence(l).map(e => e.id));
    assert.equal(ids.length, new Set(ids).size);
    for (const lesson of labs) {
        assert.equal(lesson.questions.length, 2);
        const model = models[lesson.slug];
        assert.ok(model.presets.length >= 2);
        for (const { input } of model.presets) {
            const saved = structuredClone(input);
            const scenes = simulate(model, input);
            assert.deepEqual(scenes, simulate(model, input));
            assert.deepEqual(input, saved);
            assert.ok(scenes.every(s => s.why.trim() && s.operation.trim()));
        }
    }
    for (const patch of [{ prerequisite: 'recursion' }, { prerequisite: 'unknown' }, { slug: 'state' },
        { questions: [] }, { summary: '' }, { questions: [labs[0].questions[0], labs[0].questions[0]] }]) {
        assert.throws(() => validateLabs([{ ...labs[0], ...patch }, ...labs.slice(1)]));
    }
});

test('progress records ignore marks and resume IDs from a different module', () => {
    const raw = JSON.stringify({ schema: 2, version: 1, completed: ['state', 'functions'], last: 'references' });
    assert.deepEqual(readProgress(raw, outline).completed, ['state']);
    assert.equal(readProgress(raw, outline).last, undefined);
    assert.deepEqual(readProgress(raw, labOutline).completed, ['functions']);
});
