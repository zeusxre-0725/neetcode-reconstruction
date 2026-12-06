import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { createFixtureServer } from '../dev/fixtures/server.ts';

const frontendOrigin = 'http://127.0.0.1:3011';
const requestKey = 'f7a4598e-3f84-4050-8abf-6b7668b1fd14';
const learnerSource = '  # A learner draft with α and trailing whitespace  \n';

async function fixture(t, scenario) {
  const server = createFixtureServer(scenario);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => {
    server.close(resolve);
    server.closeAllConnections();
  }));
  const base = `http://127.0.0.1:${server.address().port}/api/v1`;
  return async (path, { method = 'GET', headers, body, status = 200 } = {}) => {
    const response = await fetch(base + path, {
      method,
      headers: { 'x-fieldwork-fixture': 'development', origin: frontendOrigin,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    assert.equal(response.status, status, `${method} ${path}: ${text}`);
    return { data: text ? JSON.parse(text) : null, headers: response.headers };
  };
}

async function exercise(api) {
  const { data: catalog } = await api('/tracks');
  const track = catalog.items[0].slug;
  const { data: rows } = await api(`/tracks/${track}/problems`);
  const { data: problem } = await api(`/problems/${rows.items[0].slug}`);
  return { track, problem };
}

async function writer(api) {
  const { data: session } = await api('/session');
  assert.ok(session.user.id);
  assert.equal(session.csrfToken, 'fieldwork-fixture-csrf');
  return { 'x-csrf-token': session.csrfToken };
}

function execution(problem, selection) {
  const base = { revisionId: problem.revisionId, language: 'python', source: learnerSource };
  return selection ? { ...base, mode: 'sample', sampleCaseIds: selection } : { ...base, mode: 'submit' };
}

async function enqueue(api, headers, body, status = 202) {
  return api('/executions', { method: 'POST', status, body,
    headers: { 'idempotency-key': requestKey, ...headers } });
}

async function finish(api, created) {
  const { id, mode } = created.data;
  assert.deepEqual(created.data, { id, mode, state: 'queued', verdict: null, finishedAt: null });
  assert.equal(created.headers.get('location'), `/api/v1/executions/${id}`);
  assert.equal(created.headers.get('retry-after'), '1');
  for (const state of ['queued', 'running']) {
    const poll = await api(`/executions/${id}`);
    assert.deepEqual(poll.data, { id, mode, state, verdict: null, finishedAt: null });
    assert.equal(poll.headers.get('retry-after'), '1');
  }
  const poll = await api(`/executions/${id}`);
  assert.equal(poll.data.state, 'finished');
  assert.ok(Number.isFinite(Date.parse(poll.data.finishedAt)));
  assert.equal(poll.headers.get('retry-after'), null);
  return poll.data;
}

function checkError(response, code) {
  assert.equal(response.data.error.code, code);
  assert.ok(response.data.error.requestId);
  assert.ok(response.data.error.message);
}

test('public catalog revalidates with its ETag and paginates with filter-bound cursors', async t => {
  const api = await fixture(t, 'guest');
  const catalog = await api('/tracks');
  const etag = catalog.headers.get('etag');
  assert.match(etag, /^".+"$/);
  const cached = await api('/tracks', { headers: { 'if-none-match': `W/${etag}` }, status: 304 });
  assert.equal(cached.data, null);
  assert.equal(cached.headers.get('etag'), etag);
  const path = `/tracks/${catalog.data.items[0].slug}/problems?limit=1`;
  const { data: first } = await api(path);
  assert.ok(first.nextCursor);
  const next = `&cursor=${encodeURIComponent(first.nextCursor)}`;
  const { data: second } = await api(path + next);
  assert.equal(first.items.length, 1);
  assert.equal(second.items.length, 1);
  assert.notEqual(first.items[0].id, second.items[0].id);
  checkError(await api(path + next + '&q=other', { status: 400 }), 'invalid_cursor');
});

test('draft GET, conditional creation, and stale replacement preserve the winning source', async t => {
  const api = await fixture(t, 'signed-in');
  const { problem } = await exercise(api);
  const auth = await writer(api);
  const path = `/me/drafts/${problem.revisionId}/python`;
  const put = (source, condition, status) => api(path, { method: 'PUT', body: { source },
    headers: { ...auth, ...condition }, status });
  checkError(await api(path, { status: 404 }), 'not_found');
  checkError(await put(learnerSource, {}, 428), 'precondition_required');
  const created = await put(learnerSource, { 'if-none-match': '*' }, 201);
  assert.equal(created.headers.get('etag'), '"1"');
  assert.equal(created.data.source, learnerSource);
  checkError(await put('older tab', { 'if-none-match': '*' }, 412), 'draft_conflict');
  const original = { 'if-match': created.headers.get('etag') };
  const updated = await put('new version\n', original, 200);
  assert.equal(updated.headers.get('etag'), '"2"');
  assert.equal(updated.data.source, 'new version\n');
  checkError(await put('older tab', original, 412), 'draft_conflict');
  const loaded = await api(path);
  assert.deepEqual(loaded.data, updated.data);
  assert.equal(loaded.headers.get('etag'), updated.headers.get('etag'));
  const { data: history } = await api(`/me/problems/${problem.id}/drafts`);
  assert.deepEqual(history, { items: [{ revisionId: problem.revisionId, versionNumber: 1,
    language: 'python', updatedAt: loaded.data.updatedAt }], nextCursor: null });
});

test('sample replay retains its ID and exact owner source, without changing progress', async t => {
  const api = await fixture(t, 'signed-in');
  const { track, problem } = await exercise(api);
  const auth = await writer(api);
  const example = problem.examples[1];
  const body = execution(problem, [example.id]);
  const progress = `/me/tracks/${track}/progress`;
  const before = await api(progress);
  const created = await enqueue(api, auth, body);
  const replay = await enqueue(api, auth, body);
  assert.deepEqual(replay.data, created.data);
  checkError(await enqueue(api, auth, { ...body, source: 'different' }, 409), 'idempotency_conflict');
  const done = await finish(api, created);
  assert.equal(done.verdict, 'sample_passed');
  assert.equal(done.detailsAvailable, true);
  assert.deepEqual(done.cases, [{ caseId: example.id, outcome: 'passed', actual: example.expected }]);
  const finishedReplay = await enqueue(api, auth, body, 200);
  assert.equal(finishedReplay.headers.get('location'), created.headers.get('location'));
  assert.deepEqual(finishedReplay.data, done);
  assert.deepEqual((await api(progress)).data, before.data);
  const historyPath = `/me/executions?mode=sample&problemId=${problem.id}`;
  const { data: history } = await api(historyPath);
  assert.equal(history.nextCursor, null);
  const [row] = history.items;
  assert.deepEqual(history.items, [{ id: done.id, mode: 'sample', state: 'finished', verdict: 'sample_passed',
    finishedAt: done.finishedAt, createdAt: row.createdAt, problemId: problem.id, problemSlug: problem.slug,
    language: body.language, revisionId: problem.revisionId }]);
  assert.ok(Number.isFinite(Date.parse(row.createdAt)));
  assert.deepEqual((await api('/me/executions?mode=submit')).data.items, []);
  const sourcePath = `/executions/${done.id}/source`;
  assert.deepEqual((await api(sourcePath)).data, { revisionId: problem.revisionId, language: body.language, source: learnerSource });
  await api('/auth/logout', { method: 'POST', headers: auth, status: 204 });
  assert.deepEqual((await api('/session')).data, { user: null });
  for (const path of [sourcePath, `/executions/${done.id}`, historyPath, progress]) {
    checkError(await api(path, { status: 401 }), 'sign_in_required');
  }
});

for (const [scenario, verdict] of Object.entries({
  accepted: 'accepted', rejected: 'wrong_answer', 'runtime-error': 'runtime_error', 'time-limit': 'time_limit',
})) {
  test(`${scenario} submission follows queue states and projects ${verdict} into progress`, async t => {
    const api = await fixture(t, scenario);
    const { track, problem } = await exercise(api);
    const auth = await writer(api);
    const created = await enqueue(api, auth, execution(problem));
    const progress = `/me/tracks/${track}/progress`;
    const pending = (await api(progress)).data;
    assert.equal(pending.solved, 0);
    assert.deepEqual(pending.items, [{ problemId: problem.id, status: 'attempted', bookmarked: false }]);
    const done = await finish(api, created);
    assert.deepEqual(done, { id: created.data.id, mode: 'submit', state: 'finished', verdict, finishedAt: done.finishedAt });
    const after = (await api(progress)).data;
    const solved = verdict === 'accepted';
    assert.equal(after.solved, Number(solved));
    assert.equal(after.topics.reduce((sum, topic) => sum + topic.solved, 0), after.solved);
    assert.deepEqual(after.items, [{ problemId: problem.id, status: solved ? 'solved' : 'attempted', bookmarked: false }]);
  });
}

test('missing guest session, CSRF, and idempotency headers cannot create executions', async t => {
  const guest = await fixture(t, 'guest');
  const { problem } = await exercise(guest);
  assert.deepEqual((await guest('/session')).data, { user: null });
  checkError(await enqueue(guest, {}, execution(problem), 401), 'sign_in_required');
  const api = await fixture(t, 'signed-in');
  const { problem: ownerProblem } = await exercise(api);
  const body = execution(ownerProblem);
  checkError(await enqueue(api, {}, body, 403), 'csrf_failed');
  checkError(await api('/executions', { method: 'POST', headers: await writer(api), body, status: 422 }), 'invalid_input');
  assert.deepEqual((await api('/me/executions')).data, { items: [], nextCursor: null });
});

test('grading unavailable returns a retriable admission error with no attempt or progress', async t => {
  const api = await fixture(t, 'grading-unavailable');
  const { track, problem } = await exercise(api);
  const auth = await writer(api);
  for (const selection of [undefined, [problem.examples[0].id]]) {
    const rejected = await enqueue(api, auth, execution(problem, selection), 503);
    checkError(rejected, 'judge_unavailable');
    assert.equal(rejected.headers.get('retry-after'), '5');
  }
  assert.deepEqual((await api('/me/executions')).data, { items: [], nextCursor: null });
  const { data: progress } = await api(`/me/tracks/${track}/progress`);
  assert.equal(progress.solved, 0);
  assert.deepEqual(progress.items, []);
});
