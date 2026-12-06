import { createServer } from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';
import type { Session } from '../../lib/types.ts';
import { catalog } from './catalog.ts';
import { fail, FixtureError, fixtureId, json, publicRead, sendError } from './http.ts';
import { Learner } from './learner.ts';

const guestScenarios = ['guest', 'empty', 'delayed', 'auth-unavailable', 'catalog-error'];
const signedScenarios = ['signed-in', 'draft-conflict', 'accepted', 'rejected', 'runtime-error', 'time-limit', 'grading-unavailable'];
const csrfToken = 'fieldwork-fixture-csrf';

export function createFixtureServer(scenario: string) {
    if (process.env.NODE_ENV === 'production') throw new Error('Fixture API is disabled in production.');
    const scenarios = [...guestScenarios, ...signedScenarios];
    if (!scenarios.includes(scenario)) throw new Error('Choose a fixture scenario from ' + scenarios.join(', '));
    let signedIn = signedScenarios.includes(scenario);
    let requestNumber = 100000;
    const learner = new Learner(scenario);

    return createServer(async (request, response) => {
        response.setHeader('Cache-Control', 'private, no-store');
        try {
            if (request.headers['x-fieldwork-fixture'] !== 'development') fail('csrf_failed');
            const url = new URL(request.url ?? '/', 'http://127.0.0.1');
            if (!url.pathname.startsWith('/api/v1/')) fail('not_found');
            let path: string[];
            try { path = url.pathname.slice('/api/v1/'.length).split('/').map(decodeURIComponent); }
            catch { fail('invalid_input'); }
            const [resource, key, action, detail] = path;
            const method = request.method;
            if (scenario === 'delayed') await sleep(1500);
            if (method === 'GET' && (resource === 'tracks' || resource === 'problems')) {
                if (scenario === 'catalog-error') fail('catalog_unavailable');
                publicRead(request, response, catalog(path, url, scenario === 'empty'));
                return;
            }

            if (resource === 'auth' || resource === 'session') response.setHeader('Referrer-Policy', 'no-referrer');
            // This process never issues a credential. Launch a signed-in scenario to exercise owner UI.
            if (resource === 'auth' && key === 'login' && method === 'GET') fail('auth_unavailable');
            if (resource === 'auth' && key === 'callback' && method === 'GET') fail('invalid_login');
            if (scenario === 'auth-unavailable') fail('auth_unavailable');
            if (resource === 'session' && path.length === 1 && method === 'GET') {
                const session: Session = signedIn ? { user: { id: fixtureId(1), displayName: 'Demo Learner' }, csrfToken } : { user: null };
                json(response, session);
                return;
            }
            if (!['auth', 'me', 'executions'].includes(resource)) fail('not_found');
            if (!signedIn) fail('sign_in_required');
            if (method !== 'GET' && request.headers['x-csrf-token'] !== csrfToken) fail('csrf_failed');

            if (resource === 'auth' && key === 'logout' && path.length === 2 && method === 'POST') {
                signedIn = false;
                response.writeHead(204);
                response.end();
            } else if (resource === 'me' && key === 'drafts' && path.length === 4 && (method === 'GET' || method === 'PUT')) {
                await learner.draft(request, response, action, detail);
            } else if (resource === 'me' && key === 'problems' && detail === 'drafts' && path.length === 4 && method === 'GET') {
                json(response, learner.draftHistory(action, url));
            } else if (resource === 'me' && key === 'tracks' && detail === 'progress' && path.length === 4 && method === 'GET') {
                json(response, learner.progress(action));
            } else if (resource === 'me' && key === 'executions' && path.length === 2 && method === 'GET') {
                json(response, learner.history(url));
            } else if (resource === 'executions' && path.length === 1 && method === 'POST') {
                await learner.createExecution(request, response);
            } else if (resource === 'executions' && method === 'GET' && (path.length === 2 || (path.length === 3 && action === 'source'))) {
                learner.readExecution(response, key, action === 'source');
            } else {
                fail('not_found');
            }
        } catch (error) {
            if (error instanceof FixtureError) sendError(response, error, fixtureId(requestNumber++));
            else {
                response.writeHead(500);
                response.end();
                console.error('Unexpected fixture API error.', error instanceof Error ? error.name : 'Unknown error');
            }
        }
    });
}
