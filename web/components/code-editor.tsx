'use client';
import { useEffect, useRef, useState } from 'react';
import type * as Monaco from 'monaco-editor';
type Library = typeof Monaco;
type Loader = {
    config: (o: object) => void;
    (modules: string[], done: (library: Library) => void, fail: (e: unknown) => void): void;
};
let loading: Promise<Library> | undefined;
function load() {
    if (!loading) {
        loading = new Promise<Library>((resolve, reject) => {
            const script = document.createElement('script');
            script.src = '/monaco/vs/loader.js';
            script.onload = () => {
                const loader = (window as unknown as {
                    require: Loader;
                }).require;
                loader.config({ paths: { vs: '/monaco/vs' } });
                loader(['vs/editor/editor.main'], resolve, reject);
            };
            script.onerror = () => reject(new Error('Editor unavailable.'));
            document.head.append(script);
        });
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
