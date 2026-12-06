import { fork, spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { upstream } from '../lib/upstream.ts';

if (process.env.NODE_ENV && process.env.NODE_ENV !== 'development')
    throw new Error('Mock development requires NODE_ENV=development.');
const env = { ...process.env, NODE_ENV: 'development', FIELDWORK_MOCK: '1' };
upstream(env);

const scenario = process.argv[2] ?? 'guest';
// The fixture receives no database connection, provider setting or inherited Node options.
const fixture = fork(new URL('./fixture-api.mjs', import.meta.url), [scenario], {
    env: { NODE_ENV: 'development' },
    execArgv: ['--experimental-strip-types'],
});
let frontend;
let interrupted = false;
function stop() {
    frontend?.kill();
    fixture.kill();
}
for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
        interrupted = true;
        stop();
    });
}
try {
    const exited = once(fixture, 'exit').then(([code]) => {
        throw new Error('Fixture process stopped (exit ' + (code ?? 'signal') + ').');
    });
    await Promise.race([once(fixture, 'message'), exited]);
    await import('../scripts/prepare-editor.mjs');
    if (interrupted) throw new Error('Startup interrupted.');
    const next = createRequire(import.meta.url).resolve('next/dist/bin/next');
    frontend = spawn(process.execPath, [next, 'dev', '--webpack', '--hostname', '127.0.0.1', '--port', '3011'], { env, stdio: 'inherit' });
    console.log('Development mock API · ' + scenario);
    const [code] = await Promise.race([once(frontend, 'exit'), exited]);
    process.exitCode = code ?? 1;
} catch (error) {
    if (!interrupted) throw error;
} finally {
    stop();
}
