import { spawnSync } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Deliberately fake values for a reproducible build. Never read or print live secrets.
const authCanary = 'batch1-audit-auth-secret-only-4fbd3e';
const dbCanary = 'batch1-audit-db-secret-only-f1d8ab';
const forbiddenContent = [
    ['synthetic identity', 'Demo Learner'],
    ['synthetic draft', 'Updated in another fixture tab'],
    ['synthetic public exercise', 'A river sensor records one reading each minute.'],
    ['backend private case schema', 'private_cases'],
    ['authentication canary', authCanary],
    ['database canary', dbCanary],
];

async function* walk(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
        const path = join(directory, entry.name);
        if (entry.isDirectory()) yield* walk(path);
        else if (entry.isFile()) yield path;
        else throw new Error('Unexpected non-regular build entry: ' + entry.name);
    }
}

function forbiddenPath(webRoot, path) {
    const name = basename(path);
    if (/^\.env(?:\.|$)|\.(?:key|p12|pfx)$/i.test(name)) return true;
    const projectPath = relative(dirname(webRoot), path).split('\\').join('/');
    const webPath = relative(webRoot, path).split('\\').join('/');
    return /^(?:dev|tests)(?:\/|$)/.test(webPath) ||
        /^(?:catalog_api|judge|publisher|tests|certificates|pgdata|migrations)(?:\/|$)/.test(projectPath);
}

export async function inspectProduction(webRoot) {
    const next = join(webRoot, '.next');
    if (!(await readFile(join(next, 'BUILD_ID'), 'utf8')).trim()) throw new Error('Missing production build ID.');
    const traces = [];
    let files = 0;
    async function inspectFile(path) {
        const label = relative(webRoot, path);
        if (forbiddenPath(webRoot, path)) throw new Error('Private file in build: ' + label);
        if (path.endsWith('.nft.json')) traces.push(path);
        const content = await readFile(path);
        for (const [description, marker] of forbiddenContent) {
            if (content.includes(marker)) throw new Error(description + ' in ' + label);
        }
        if (/-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----\s+[A-Za-z0-9+/]{32}/.test(content.toString('latin1'))) {
            throw new Error('Private key material in ' + label);
        }
        files++;
    }
    // public/ is deployed as-is, including the locally served editor assets.
    for (const dir of [join(next, 'server'), join(next, 'static'), join(webRoot, 'public')]) {
        let count = 0;
        for await (const path of walk(dir)) {
            await inspectFile(path);
            count++;
        }
        if (!count && dirname(dir) === next) throw new Error('Empty production output: ' + basename(dir));
    }
    for (const entry of await readdir(next, { withFileTypes: true })) {
        if (entry.isFile() && /\.(?:js|json)$/.test(entry.name)) await inspectFile(join(next, entry.name));
    }
    if (!traces.length) throw new Error('Missing Next.js deployment traces.');
    for (const manifest of traces) {
        const { files: dependencies } = JSON.parse(await readFile(manifest, 'utf8'));
        for (const dependency of dependencies) {
            if (forbiddenPath(webRoot, resolve(dirname(manifest), dependency))) {
                throw new Error('Private or development-only dependency in ' + relative(webRoot, manifest));
            }
        }
    }
    return { files, traces: traces.length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const webRoot = fileURLToPath(new URL('../', import.meta.url));
    if (process.argv.length > 3 || (process.argv[2] && process.argv[2] !== '--build')) {
        throw new Error('Usage: node scripts/check-production-artifacts.mjs [--build]');
    }
    if (process.argv[2] === '--build') {
        const result = spawnSync('npm', ['run', 'build'], { cwd: webRoot, stdio: 'inherit', env: {
            ...process.env, NODE_ENV: 'production', AUTH_SECRET: authCanary,
            JUDGE_DATABASE_URL: 'postgresql://batch1-audit-db-user:' + dbCanary + '@invalid/db',
        } });
        if (result.error) throw result.error;
        if (result.status !== 0) process.exit(result.status ?? 1);
    }
    const { files, traces } = await inspectProduction(webRoot);
    console.log('Checked ' + files + ' production files including ' + traces + ' Next.js deployment traces.');
}
