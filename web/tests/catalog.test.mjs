import test from 'node:test';
import assert from 'node:assert/strict';
import { problemQuery, draftHeaders, executionRequest } from '../lib/workflow.ts';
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
