import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import nextConfig from '../next.config.mjs';
import { forward } from '../lib/proxy.ts';
import { fixtureOrigin, upstream } from '../lib/upstream.ts';
import { inspectProduction } from '../scripts/check-production-artifacts.mjs';

const webRoot = fileURLToPath(new URL('../', import.meta.url));
const marker = { 'x-fieldwork-fixture': 'development' };
const csrf = 'fieldwork-fixture-csrf';

test('development access logging excludes OIDC callbacks and keeps normal API requests', () => {
    const { ignore } = nextConfig('phase-development-server').logging.incomingRequests;
    const excluded = url => ignore.some(pattern => pattern.test(url));
    assert.ok(excluded('/api/v1/auth/callback?code=synthetic'));
    assert.ok(excluded('/api/v1/auth/%63allback/?unknown=synthetic'));
    assert.equal(excluded('/api/v1/session?view=guest'), false);
});

test('only explicit development mode selects the reserved fixture upstream', () => {
    const real = 'http://api.internal:8000';
    assert.equal(upstream({}), 'http://127.0.0.1:8000');
    assert.equal(upstream({ NODE_ENV: 'production', API_INTERNAL_URL: real }), real);
    assert.equal(upstream({ NODE_ENV: 'development', FIELDWORK_MOCK: '1' }), fixtureOrigin);
    for (const NODE_ENV of ['production', 'test', undefined]) {
        assert.throws(() => upstream({ NODE_ENV, FIELDWORK_MOCK: '1' }));
        assert.throws(() => upstream({ NODE_ENV, API_INTERNAL_URL: fixtureOrigin }));
    }
    assert.throws(() => upstream({ NODE_ENV: 'development', FIELDWORK_MOCK: '1', API_INTERNAL_URL: real }));
});

test('both fixture launchers exit before listening in production', () => {
    for (const script of ['fixture-api.mjs', 'dev-mock.mjs']) {
        const result = spawnSync(process.execPath, ['--experimental-strip-types', 'dev/' + script], {
            cwd: webRoot, env: { NODE_ENV: 'production', FIELDWORK_MOCK: '1' }, timeout: 4000,
            encoding: 'utf8',
        });
        assert.ifError(result.error);
        assert.equal(result.status, 1);
        assert.match(result.stderr, /requires NODE_ENV=development|only in a development process/);
    }
});

test('production proxy rejects fixture writes before sending and leaves authorization to its backend', async () => {
    const real = upstream({ NODE_ENV: 'production' });
    const requestUrl = 'https://learn.test/api/v1/';
    for (const [method, path] of [['PUT', 'me/drafts/id/python'], ['POST', 'executions'], ['POST', 'auth/logout']]) {
        let sent = 0;
        const response = await forward(new Request(requestUrl + path, { method, headers: {
            ...marker, cookie: '__Host-session=placeholder', 'x-csrf-token': csrf,
        } }), path.split('/'), real, () => { sent++; return new Response(); });
        assert.equal(response.status, 403);
        assert.equal(sent, 0);
    }
    let received;
    const path = ['me', 'executions'];
    const denied = await forward(new Request(requestUrl + path.join('/'), { headers: marker }),
        path, real, (url, options) => {
            received = { url, headers: [...options.headers] };
            return new Response(null, { status: 401 });
        });
    assert.deepEqual(received, { url: real + '/api/v1/me/executions', headers: [] });
    assert.equal(denied.status, 401);
});

test('fixture proxy strips browser cookies and any upstream Set-Cookie', async () => {
    let received;
    const request = new Request('http://localhost/api/v1/session', { headers: {
        cookie: '__Host-session=placeholder', 'x-fieldwork-fixture': 'untrusted',
    } });
    const response = await forward(request, ['session'], fixtureOrigin, (url, options) => {
        received = { url, headers: Object.fromEntries(options.headers) };
        return new Response(null, { headers: { 'set-cookie': 'should-never-reach-browser=1' } });
    });
    assert.deepEqual(received, { url: fixtureOrigin + '/api/v1/session', headers: marker });
    assert.equal(response.headers.get('set-cookie'), null);
    const write = new Request('http://localhost/api/v1/executions', { method: 'POST',
        headers: { 'x-csrf-token': 'real-mode-placeholder' } });
    const rejected = await forward(write, ['executions'], fixtureOrigin, () => assert.fail('Foreign token forwarded'));
    assert.equal(rejected.status, 403);
});

// Runs in a child whose only filesystem read grant is the fixture directory. The
// parent sends HTTP requests so the fixture itself never needs a client socket.
async function isolatedFixture() {
    const { Socket } = await import('node:net');
    const datagram = await import('node:dgram');
    const { default: childProcess } = await import('node:child_process');
    const { syncBuiltinESMExports } = await import('node:module');
    function forbidden() {
        process.stderr.write('Fixture attempted outbound I/O or process execution.\n');
        process.exit(91);
    }
    Socket.prototype.connect = forbidden;
    datagram.Socket.prototype.connect = datagram.Socket.prototype.send = forbidden;
    globalThis.fetch = forbidden;
    for (const method of ['spawn', 'spawnSync', 'fork', 'exec', 'execSync', 'execFile', 'execFileSync']) {
        childProcess[method] = forbidden;
    }
    syncBuiltinESMExports();
    const { createFixtureServer } = await import('./dev/fixtures/server.ts');
    const server = createFixtureServer('accepted');
    server.listen(0, '127.0.0.1', () => process.send(server.address().port));
}

test('fixture completes draft and execution traffic with outbound connections and subprocesses blocked', { timeout: 12000 }, async t => {
    const child = spawn(process.execPath, ['--permission', '--allow-fs-read=' + join(webRoot, 'dev/fixtures'),
        '--disallow-code-generation-from-strings', '--experimental-strip-types', '--input-type=module',
        '--eval', '(' + isolatedFixture.toString() + ')()'], {
        cwd: webRoot, env: { NODE_ENV: 'development' }, stdio: ['ignore', 'ignore', 'pipe', 'ipc'],
    });
    let diagnostic = '';
    child.stderr.setEncoding('utf8').on('data', chunk => { diagnostic += chunk; });
    const exited = once(child, 'exit');
    t.after(async () => { child.kill(); await exited; });
    const [port] = await Promise.race([once(child, 'message'), exited.then(() => {
        throw new Error('Isolated fixture exited before startup. ' + diagnostic);
    })]);
    const base = 'http://127.0.0.1:' + port + '/api/v1';
    assert.ok((await fetch(base + '/session')).status >= 400);
    async function api(path, status = 200, init = {}) {
        const response = await fetch(base + path, { ...init, headers: { ...marker, ...init.headers } });
        assert.equal(response.status, status, path);
        assert.equal(response.headers.get('set-cookie'), null);
        return response.json();
    }
    const session = await api('/session');
    assert.ok(session.user);
    assert.equal(session.csrfToken, csrf);
    const problem = await api('/problems/quiet-spell');
    const headers = { 'content-type': 'application/json', 'x-csrf-token': session.csrfToken };
    const source = 'raise AssertionError("learner code was executed")';
    const draft = '/me/drafts/' + problem.revisionId + '/python';
    await api(draft, 201, { method: 'PUT', headers: { ...headers, 'if-none-match': '*' }, body: JSON.stringify({ source }) });
    assert.equal((await api(draft)).source, source);
    for (const mode of ['sample', 'submit']) {
        const payload = { mode, revisionId: problem.revisionId, language: 'python', source };
        if (mode === 'sample') payload.sampleCaseIds = [problem.examples[0].id];
        const job = await api('/executions', 202, { method: 'POST', headers: {
            ...headers, 'idempotency-key': crypto.randomUUID(),
        }, body: JSON.stringify(payload) });
        assert.equal(job.state, 'queued');
        let detail;
        for (let poll = 0; poll < 5; poll++) {
            detail = await api('/executions/' + job.id);
            if (detail.state === 'finished') break;
        }
        assert.equal(detail.verdict, mode === 'sample' ? 'sample_passed' : 'accepted');
        if (mode === 'submit') assert.equal(detail.cases, undefined);
        const progress = await api('/me/tracks/sensor-basics/progress');
        assert.equal(progress.solved, mode === 'sample' ? 0 : 1);
    }
});

test('artifact inspection catches embedded data, a secret canary and a traced backend fixture', async t => {
    const root = await mkdtemp(join(tmpdir(), 'fieldwork-build-check-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    for (const dir of ['.next/server', '.next/static', 'public']) await mkdir(join(root, dir), { recursive: true });
    await writeFile(join(root, '.next/BUILD_ID'), 'test-build');
    const trace = join(root, '.next/server/page.js.nft.json');
    const chunk = join(root, '.next/static/chunk.js');
    await writeFile(trace, '{"version":1,"files":[]}');
    await writeFile(chunk, 'Demo Learner');
    await assert.rejects(inspectProduction(root), /synthetic identity/);
    await writeFile(chunk, 'batch1-audit-auth-secret-only-4fbd3e');
    await assert.rejects(inspectProduction(root), /authentication canary/);
    await writeFile(chunk, 'clean client code');
    await writeFile(trace, '{"version":1,"files":["../../../publisher/quiet-spell.json"]}');
    await assert.rejects(inspectProduction(root), /development-only dependency/);
    await writeFile(trace, '{"version":1,"files":[]}');
    assert.equal((await inspectProduction(root)).traces, 1);
});
