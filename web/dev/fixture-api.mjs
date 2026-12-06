import { pathToFileURL } from 'node:url';
import { fixtureOrigin } from '../lib/upstream.ts';

export async function startFixture(scenario) {
    if (process.env.NODE_ENV !== 'development')
        throw new Error('Start fixtures only in a development process.');
    const { createFixtureServer } = await import('./fixtures/server.ts');
    const server = createFixtureServer(scenario);
    const { hostname, port } = new URL(fixtureOrigin);
    await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(Number(port), hostname, resolve);
    });
    return server;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
    const server = await startFixture(process.argv[2] ?? 'guest');
    if (process.send) {
        process.once('disconnect', () => { server.close(); server.closeAllConnections(); });
        process.send('ready');
    }
    console.log('Development fixture API listening on ' + fixtureOrigin);
}
