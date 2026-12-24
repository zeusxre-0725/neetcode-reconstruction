import test from 'node:test';
import assert from 'node:assert/strict';
import { concepts, directory, modules, registry } from '../lib/learn/activities/catalog.ts';
import { empty, readEvidence, submit } from '../lib/learn/activities/evidence.ts';
import { suggestCheck } from '../lib/learn/activities/suggestion.ts';
import { curriculum, paths, projects } from '../lib/learn/curriculum/index.ts';
import { planPath } from '../lib/learn/curriculum/graph.ts';
import { assessmentOrigin, lessonGuide, pathReaders, pathPosition } from '../lib/learn/curriculum/journey.ts';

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

test('path readers follow all ten native plans including prerequisites, optional groups and planned gaps', () => {
    for (const path of paths) {
        const { readers, total } = pathReaders(path);
        const steps = planPath(curriculum, path).flatMap(group => group.steps);
        assert.equal(total, steps.length);
        assert.deepEqual(readers.map(r => r.skill), steps.filter(id => curriculum.lookup(id).length));
        for (const [i, reader] of readers.entries()) {
            const position = pathPosition(reader.skill, path.id);
            assert.equal(steps[reader.index], reader.skill);
            assert.deepEqual(position.current, reader);
            assert.deepEqual(position.next, readers[i + 1]);
            const gap = steps.slice(reader.index + 1, position.next?.index);
            assert.equal(position.gap, gap.length);
            assert.ok(gap.every(id => !curriculum.lookup(id).length));
            assert.equal(reader.href, '/learn/' + concepts.find(c => c.id === reader.id).slug + '?path=' + path.id);
        }
    }
    assert.equal(pathPosition('alg-scan', 'beginner').next.optional, true);
    assert.equal(pathPosition('prog-state', 'backend').gap, 1);
    assert.equal(pathPosition('prog-functions', 'backend').next, undefined);
});

test('a path only applies to its own published steps and cannot supply arbitrary links', () => {
    for (const path of [undefined, ['beginner'], 'unknown', '//example.invalid', 'beginner#practice'])
        assert.equal(lessonGuide('state', path).position, undefined);
    assert.equal(lessonGuide('functions', 'beginner').position, undefined);
    assert.equal(pathPosition('ds-fifo', 'data-structures-algorithms'), undefined);
});

test('assessment returns require a single authored path, matching skill and covering round', () => {
    const from = 'prog-functions', path = 'backend';
    assert.equal(assessmentOrigin('labs', { from, path }).href, '/learn/functions?path=backend#next-steps');
    assert.equal(assessmentOrigin('foundations', { from, path }), undefined);
    for (const query of [{}, { from, path: 'beginner' }, { from: [from], path }, { from, path: [path] },
        { from: '//untrusted.invalid', path }, { from, path: 'backend&from=ds-sum' }])
        assert.equal(assessmentOrigin('labs', query), undefined);
});

test('model revisits only carry the validated path to a reader on that path and in the round', () => {
    const backend = assessmentOrigin('labs', { path: 'backend', from: 'prog-functions' });
    assert.equal(backend.models.functions, '/learn/functions?path=backend#model');
    assert.equal(backend.models.recursion, undefined);
    assert.equal(backend.models.state, undefined);
    const beginner = assessmentOrigin('foundations', { path: 'beginner', from: 'prog-state' });
    assert.equal(beginner.models.branch, '/learn/conditions?path=beginner#model');
    assert.equal(assessmentOrigin('labs', { path: 'unknown', from: 'prog-functions' }), undefined);
});
