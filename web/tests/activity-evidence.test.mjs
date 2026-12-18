import test from 'node:test';
import assert from 'node:assert/strict';
import { empty, readEvidence, submit, storageKey, restart } from '../lib/learn/activities/evidence.ts';
import { concepts, registry, modules, directory } from '../lib/learn/activities/catalog.ts';

const id = 'state-predict';
const read = data => readEvidence(JSON.stringify(data), registry);

test('all published checks have a stable unique reference and a published concept', () => {
    assert.equal(concepts.length, 15);
    assert.equal(directory.length, 62);
    assert.equal(Object.keys(registry.items).length, directory.length);
    for (const concept of concepts) {
        const entries = directory.filter(item => item.concept === concept.id && !item.module);
        assert.ok(entries.length >= 3);
        if (concept.prerequisite) assert.ok(concepts.some(c => c.id === concept.prerequisite));
        assert.ok(entries.every(item => item.href.startsWith('/learn/' + concept.slug + '#')));
    }
    for (const module of modules) {
        assert.equal(module.items.length, 8);
        assert.equal(new Set(module.items.map(a => a.concept)).size, module.id === 'labs' ? 7 : 8);
        assert.ok(module.items.every(a => !directory.some(d => !d.module && d.title === a.objective)));
    }
});

test('separate first, later, assisted and missed evidence, saturating the attempt counter', () => {
    let data = submit(empty(), registry, id, false, true, 1);
    for (let i = 0; i < 1020; i++) data = submit(data, registry, id, true, false, i + 2);
    assert.deepEqual(read(data).entries[id], {version:1, concept:'state', category:'prediction',
        first:false, latest:true, missed:true, hints:true, firstHint:true, attempts:999, time:1021});
    const revised = structuredClone(registry);
    revised.items[id][0]++;
    assert.deepEqual(readEvidence(JSON.stringify(data), revised), empty());
});

test('ignore corrupt, incompatible, oversized and alien evidence, never echo extra fields', () => {
    const data = submit(empty(), registry, id, true, false, 1);
    for (const bad of [null, '{', 'null', ' '.repeat(65536) + JSON.stringify(data), '{"schema":2}']) {
        assert.deepEqual(readEvidence(bad, registry), empty());
    }
    for (const value of [{attempts:0},{time:-1},{latest:'yes'},{version:0},{concept:'cost'},{category:'code'}])
        assert.deepEqual(read({...data,entries:{[id]:{...data.entries[id], ...value}}}), empty());
    const dirty = structuredClone(data);
    dirty.entries.unknown = dirty.entries[id];
    dirty.entries[id].source = 'private';
    dirty.entries[id].mistake = 'arbitrary text';
    assert.deepEqual(read(dirty), data);
});

test('module cursor and bounded indices resume, incompatible rounds drop and retry preserves evidence', () => {
    const data = submit(empty(), registry, id, true, false, 1);
    const ids = registry.modules.foundations;
    const run = {cursor:ids[1], answers:{[ids[0]]:[1,3,0,2]}, hints:{[ids[1]]:2}, stamp:registry.stamps.foundations};
    data.runs.foundations = run;
    assert.deepEqual(read(data), data);
    for (const bad of [{stamp:'v0'},{cursor:id},{cursor:'constructor'}])
        assert.deepEqual(read({...data,runs:{foundations:{...run,...bad}}}).runs, {});
    for (const response of [[-1], ['source'], [99], new Array(12).fill(0), null]) {
        run.answers[ids[0]] = response;
        assert.deepEqual(read(data).runs.foundations.answers, {});
    }
    assert.deepEqual(restart(data, 'foundations'), {...data,runs:{}});
});

test('browser namespaces distinguish guest and users without embedding account IDs', async () => {
    const keys = await Promise.all(['','fixture-one','fixture-two'].map(storageKey));
    assert.equal(new Set(keys).size, 3);
    assert.ok(keys.every(key => !key.includes('fixture')));
    assert.equal(await storageKey('fixture-one'), keys[1]);
});
