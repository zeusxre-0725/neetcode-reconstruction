import test from 'node:test';
import assert from 'node:assert/strict';
import { concepts, directory, modules, registry } from '../lib/learn/activities/catalog.ts';
import { empty, readEvidence, submit } from '../lib/learn/activities/evidence.ts';
import { suggestCheck } from '../lib/learn/activities/suggestion.ts';
import { curriculum, projects } from '../lib/learn/curriculum/index.ts';
import { lessonGuide } from '../lib/learn/curriculum/journey.ts';

test('all readers link only their own checks, covering rounds and explicitly associated briefs', () => {
    const seen = new Set();
    for (const { id } of concepts) {
        const { checks, assessments, briefs, skill, next } = lessonGuide(id);
        assert.deepEqual(checks.map(c => c.id), directory.filter(d => d.concept === id && !d.module).map(d => d.id));
        for (const check of checks) seen.add(check.id);
        assert.deepEqual(assessments.map(a => a.id), modules.filter(m => m.items.some(a => a.concept === id)).map(m => m.id));
        assert.deepEqual(briefs, projects.filter(p => [...p.skills, ...p.recommended, ...p.required].includes(skill.id)));
        for (const step of next) {
            assert.ok(curriculum.direct(step.skills[0]).includes(skill.id));
            assert.ok(['lesson', 'lab'].includes(step.kind));
        }
    }
    assert.equal(seen.size, 46);
    assert.throws(() => lessonGuide('ds-fifo'), /Missing curriculum/);
});

test('graph prerequisites and extensions are distinct from course sequence and planned skills', () => {
    const binary = lessonGuide('bisect');
    assert.deepEqual(binary.skill.required, ['ds-offset', 'prog-iteration']);
    assert.deepEqual(binary.next, []);
    assert.ok(lessonGuide('iteration').next.some(step => step.href === '/learn/sorting'));
    assert.ok(lessonGuide('stacks-queues').briefs.every(p => p.status === 'planned'));
    assert.deepEqual(lessonGuide('stacks-queues').next, []);
});

test('local suggestions prioritize latest misses, then unattempted checks in authored order', () => {
    const { checks } = lessonGuide('state');
    let data = empty();
    const current = () => suggestCheck(checks, data.entries);
    assert.deepEqual(current(), { count: 0, target: checks[0], retry: false });
    data = submit(data, registry, checks[2].id, false, true, 1);
    assert.deepEqual(current(), { count: 1, target: checks[2], retry: true });
    data = submit(data, registry, checks[2].id, true, false, 2);
    assert.equal(current().target, checks[0]);
    for (const check of checks.slice(0, 2)) data = submit(data, registry, check.id, true, false, 3);
    const snapshot = structuredClone(data);
    assert.deepEqual(current(), { count: 3, target: undefined, retry: false });
    assert.deepEqual(data, snapshot);
    assert.equal(data.entries[checks[2].id].missed, true);
    data.entries[checks[0].id].version++;
    data = readEvidence(JSON.stringify(data), registry);
    assert.equal(current().target, checks[0]);
    assert.equal(suggestCheck(lessonGuide('functions').checks, data.entries).count, 0);
});
