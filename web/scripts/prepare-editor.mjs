import assert from 'node:assert/strict';
import { copyFile, mkdir, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'esbuild';

const monaco = 'node_modules/monaco-editor';
const vs = monaco + '/esm/vs';
const outdir = 'public/monaco';
const sanitizerUrl = '/monaco/purify.es.mjs';

// Monaco's published AMD bundle and its ESM source both vendor DOMPurify.
// Redirect the ESM import before bundling and serve the locked module verbatim.
await rm(outdir, { recursive: true, force: true });
await mkdir(outdir, { recursive: true });
const { metafile } = await build({
    entryPoints: {
        editor: vs + '/editor/editor.main.js',
        'editor.worker': vs + '/editor/common/services/editorWebWorkerMain.js',
        'css.worker': vs + '/languages/features/css/css.worker.js',
        'html.worker': vs + '/languages/features/html/html.worker.js',
        'json.worker': vs + '/languages/features/json/json.worker.js',
        'ts.worker': vs + '/languages/features/typescript/ts.worker.js',
    },
    outdir,
    bundle: true,
    format: 'esm',
    splitting: true,
    minify: true,
    loader: { '.ttf': 'file' },
    metafile: true,
    plugins: [{
        name: 'locked-dompurify',
        setup(build) {
            build.onResolve({ filter: /^\.\/dompurify\/dompurify\.js$/ }, args => {
                assert.equal(args.importer, resolve(vs, 'base/browser/domSanitize.js'));
                return { path: sanitizerUrl, external: true };
            });
        },
    }],
});
assert(!Object.keys(metafile.inputs).some(path => path.startsWith(vs + '/base/browser/dompurify/')),
    'Build included Monaco’s vendored DOMPurify');
assert(Object.values(metafile.outputs).some(output =>
    output.imports.some(entry => entry.external && entry.path === sanitizerUrl)),
    'Build omitted the external DOMPurify module');
await copyFile(new URL(import.meta.resolve('dompurify')), outdir + '/purify.es.mjs');
await copyFile(monaco + '/LICENSE', outdir + '/monaco-LICENSE');
await copyFile(monaco + '/ThirdPartyNotices.txt', outdir + '/ThirdPartyNotices.txt');
await copyFile('node_modules/dompurify/LICENSE', outdir + '/dompurify-LICENSE');
