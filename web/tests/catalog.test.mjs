import test from 'node:test';
import assert from 'node:assert/strict';
import { exploreContext, exploreHref, trackFilters, problemQuery, draftHeaders, executionRequest, exerciseHref, exerciseBackLink, trackHref, sampleLabel } from '../lib/workflow.ts';
test('track filters preserve the query when paging', () => {
  assert.equal(problemQuery('a/b', { q: 'term',topic:'arrays'}, 'cursor'), '/tracks/a%2Fb/problems?q=term&topic=arrays&cursor=cursor');
  assert.equal(problemQuery('basics', { q:'' }), '/tracks/basics/problems');
});
test('draft writes carry the observed version', () => {
  assert.deepEqual(draftHeaders(null), {'If-None-Match':'*'});
  assert.deepEqual(draftHeaders('"2"'), {'If-Match':'"2"'});
});
test('only sample requests select cases and exact source is retained', () => {
  const source='  print(1)\n';
  assert.deepEqual(executionRequest('submit','r','python',source,'c'),{mode:'submit',revisionId:'r',language:'python',source});
  assert.deepEqual(executionRequest('sample','r','python',source,'c').sampleCaseIds,['c']);
});

test('a copied exercise link restores the originating list or roadmap and its filters', () => {
  const filters = { q: 'C++ & arrays/α#2', topic: 'two-pointers', difficulty: 'medium' };
  for (const map of [false, true]) {
    const exercise = new URL(exerciseHref('two-sums', 'basics', map, filters), 'https://frontend.test');
    assert.equal(exercise.pathname, '/exercises/two-sums');
    const back = exerciseBackLink(Object.fromEntries(exercise.searchParams));
    assert.equal(back.label, map ? 'Back to roadmap' : 'Back to track');
    const returned = new URL(back.href, exercise.origin);
    assert.equal(returned.origin, exercise.origin);
    assert.equal(returned.pathname, map ? '/tracks/basics/map' : '/tracks/basics');
    assert.deepEqual(Object.fromEntries(returned.searchParams), filters);
    assert.equal(back.href, trackHref('basics', map, filters));
  }
});

test('legacy links return to the track and missing or invalid origins return to the library', () => {
  assert.deepEqual(exerciseBackLink({ track: 'sensor-basics' }), { href: '/tracks/sensor-basics', label: 'Back to track' });
  for (const track of [undefined, '', ['one', 'two'], '..', '../me', '//elsewhere.test']) {
    assert.deepEqual(exerciseBackLink({ track, view: 'map', q: 'term' }), { href: '/', label: 'Practice library' });
  }
  assert.equal(exerciseBackLink({
    track: 'basics', view: '//elsewhere.test', q: ['ambiguous', 'query'], topic: 'streams',
    difficulty: 'unknown', cursor: 'obsolete', returnTo: '//elsewhere.test',
  }).href, '/tracks/basics?topic=streams');
});

test('sample labels follow published case identity for single, reordered and historical results', () => {
  const examples = [{ id: 'first' }, { id: 'second' }, { id: 'third' }];
  assert.equal(sampleLabel('second', examples), 'Selected example 2');
  assert.deepEqual(['third', 'first'].map(id => sampleLabel(id, examples)), ['Selected example 3', 'Selected example 1']);
  assert.equal(sampleLabel('old-case', examples), 'Selected sample');
  assert.equal(sampleLabel('second'), 'Selected sample');
});

test('discovery and completion survive practice navigation without changing the public query', () => {
  const context = { from: 'explore', search: 'C++ & α', availability: 'available', exploreCursor: 'page_2-A' };
  const filters = { q: 'streams', difficulty: 'easy', completion: 'attempted' };
  const exercise = new URL(exerciseHref('quiet-spell', 'sensor-basics', true, filters, context), 'https://frontend.test');
  const back = exerciseBackLink(Object.fromEntries(exercise.searchParams));
  const parameters = Object.fromEntries(new URL(back.href, exercise.origin).searchParams);
  assert.deepEqual(trackFilters(parameters), filters);
  assert.deepEqual(exploreContext(parameters), context);
  assert.equal(exploreHref(exploreContext(parameters)), '/explore?search=C%2B%2B+%26+%CE%B1&availability=available&cursor=page_2-A');
  assert.equal(problemQuery('sensor-basics', trackFilters(parameters), 'page_3'),
    '/tracks/sensor-basics/problems?q=streams&difficulty=easy&cursor=page_3');
});

test('invalid discovery origins, repeated fields and unsupported completion values are ignored', () => {
  assert.equal(exploreContext({ from: '//example.org' }), undefined);
  assert.deepEqual(exploreContext({
    from: 'explore', availability: 'other', search: ['one', 'two'], exploreCursor: '../home',
  }), { from: 'explore' });
  assert.deepEqual(trackFilters({ completion: 'complete' }), {});
  assert.equal(exploreHref(exploreContext({ from: 'explore', search: 'a'.repeat(201) })), '/explore');
});
