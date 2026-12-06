'use client';
import { useEffect, useRef, useState } from 'react';
import type * as Monaco from 'monaco-editor';
type Library = typeof Monaco;
let loading: Promise<Library> | undefined;
function load() {
    if (!loading) {
        const workers: Record<string, string> = {
            css: 'css', scss: 'css', less: 'css', html: 'html', handlebars: 'html',
            razor: 'html', json: 'json', typescript: 'ts', javascript: 'ts',
        };
        globalThis.MonacoEnvironment = {
            getWorkerUrl: (_, label) => '/monaco/' + (workers[label] ?? 'editor') + '.worker.js',
        };
        const stylesheet = new Promise<void>((resolve, reject) => {
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = '/monaco/editor.css';
            link.onload = () => resolve();
            link.onerror = () => reject(new Error('Editor styles unavailable.'));
            document.head.append(link);
        });
        const url = '/monaco/editor.js';
        loading = Promise.all([stylesheet, import(/* webpackIgnore: true */ url)])
            .then(([, library]) => library as Library);
    }
    return loading;
}
export function CodeEditor({ source, onChange, language, revision, plain }: {
    source: string;
    onChange: (v: string) => void;
    language: string;
    revision: string;
    plain: boolean;
}) {
    const host = useRef<HTMLDivElement>(null), model = useRef<Monaco.editor.ITextModel | null>(null);
    const current = useRef(source), change = useRef(onChange);
    const [failed, setFailed] = useState(false);
    useEffect(() => { change.current = onChange; current.current = source; if (model.current && model.current.getValue() !== source)
        model.current.setValue(source); }, [source, onChange]);
    useEffect(() => {
        if (plain || failed)
            return;
        let live = true, dispose = () => { };
        load().then(lib => {
            if (!live || !host.current)
                return;
            const file = lib.editor.createModel(current.current, language, lib.Uri.parse('inmemory://fieldwork/' + revision + '/solution.' + language));
            model.current = file;
            const editor = lib.editor.create(host.current, { model: file, theme: 'vs-dark', automaticLayout: true, minimap: { enabled: false }, fontSize: 14, ariaLabel: 'Solution source', scrollBeyondLastLine: false, tabSize: 4, padding: { top: 14 }, wordWrap: 'on' });
            const listener = file.onDidChangeContent(() => change.current(file.getValue()));
            dispose = () => { listener.dispose(); editor.dispose(); file.dispose(); model.current = null; };
        }).catch(() => { if (live)
            setFailed(true); });
        return () => { live = false; dispose(); };
    }, [plain, failed, revision, language]);
    return plain || failed ? <><textarea aria-label="Solution source" className="source" spellCheck={false} value={source} onChange={e => onChange(e.target.value)}/>{failed && <small>Using the plain-text editor.</small>}</> : <div className="editor" ref={host}/>;
}
