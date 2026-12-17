'use client';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import Link from 'next/link';
import { Splitter, useSplit } from './workspace-split';
import Markdown from 'react-markdown';
import { Code2, Play, Send, Save, History, Maximize2, Minimize2 } from 'lucide-react';
import { ApiError, api, errorMessage } from '@/lib/api';
import type { Attempt, Problem } from '@/lib/types';
import { draftHeaders, executionRequest } from '@/lib/workflow';
import { readTab, writeTab, requestKey } from '@/lib/draft-storage';
import { useDraftWarning } from './use-draft-warning';
import { Login, useSession } from './session';
import { CodeEditor } from './code-editor';
import { Result, SampleValue } from './results';
import { Tabs } from './tabs';
import { Button, Difficulty, IconButton, Feedback, LoadingState, Select } from './ui';
export function Workspace({ problem, back, historyHref }: {
    back: ReactNode;
    historyHref: string;
    problem: Problem;
}) {
    const [language, setLanguage] = useState(problem.languages[0].id);
    const [editorial, setEditorial] = useState(''), [readerError, failReader] = useState('');
    async function selectTab(next: string) {
        if (next !== 'Editorial' || editorial)
            return;
        failReader('');
        try {
            const r = await api<{
                revisionId: string;
                bodyMd: string;
            }>('/problems/' + encodeURIComponent(problem.slug) + '/editorial');
            if (r.value.revisionId !== problem.revisionId)
                return failReader('A new revision is available. Save your work and reopen this exercise.');
            setEditorial(r.value.bodyMd);
            failReader('');
        }
        catch (e) {
            failReader(errorMessage(e));
        }
    }
    const resources = [
        { label: 'Statement', content: <>
            <h2>Problem statement</h2><Markdown skipHtml>{problem.statementMd}</Markdown>
            <h2>Examples</h2>{problem.examples.map((e, i) => <details key={e.id} open={i === 0}>
                <summary>Example {i + 1}</summary><small>Input</small><pre>{JSON.stringify(e.input, null, 2)}</pre>
                <small>Expected output</small><pre>{JSON.stringify(e.expected, null, 2)}</pre>
            </details>)}
        </> },
        { label: 'Hints', content: <><h2>Hints</h2>
            {problem.hints.length ? problem.hints.map((hint, i) => <details key={i}>
                <summary>Hint {i + 1}</summary><Markdown skipHtml>{hint}</Markdown>
            </details>) : <p>No hints available.</p>}
        </> },
        { label: 'Editorial', content: <><h2>Editorial</h2>
            {readerError ? <Feedback tone="error">{readerError} <Button onClick={() => void selectTab('Editorial')}>Retry editorial</Button></Feedback>
                : editorial ? <Markdown skipHtml>{editorial}</Markdown> : <LoadingState>Loading editorial…</LoadingState>}
        </> },
    ];
    return <Solution key={problem.revisionId + language} problem={problem} language={language}
        setLanguage={setLanguage} back={back} historyHref={historyHref}
        reader={<Tabs label="Exercise resources" items={resources} onSelect={next => void selectTab(next)} />} />;
}

function Solution({ problem, language, setLanguage, reader, back, historyHref }: {
    problem: Problem;
    language: string;
    setLanguage: (language: string) => void;
    reader: ReactNode;
    back: ReactNode;
    historyHref: string;
}) {
    const { session, error: authError, refresh } = useSession();
    const userId = session?.user?.id, csrf = session?.csrfToken ?? '';
    const [source, setSource] = useState(problem.languages.find(l => l.id === language)!.starterSource);
    const [plain, setPlain] = useState<boolean | null>(null), [ready, setReady] = useState(false), [etag, setTag] = useState<string | null>(null);
    const [alternative, setAlternative] = useState<{
        source: string;
        title: string;
    } | null>(null);
    const [example, setExample] = useState(problem.examples[0]?.id ?? ''), [running, busy] = useState(false);
    const [notice, report] = useState(''), [error, fail] = useState(''), [retryLoad, reload] = useState(0);
    const [result, setResult] = useState<{
        id: string;
        delay: number;
        initial?: Attempt;
    } | null>(null);
    const selectedExample = problem.examples.find(item => item.id === example);
    const dirty = useRef(false);
    const earlyEdit = useRef<string | null>(null);
    const edits = useRef(0);
    const url = '/me/drafts/' + encodeURIComponent(problem.revisionId) + '/' + encodeURIComponent(language);
    const guest = 'fieldwork:guest:' + url, pending = 'fieldwork:request:' + userId + url, previous = 'fieldwork:result:' + userId + url;
    const width = useSplit('reader', 41, 34, 54);
    const height = useSplit('editor', 60, 42, 68);
    const [maximized, maximize] = useState(false);
    const [tab, select] = useState('Samples');
    const [view, setView] = useState('problem');
    const focusButton = useRef<HTMLButtonElement>(null);
    const [execution, setExecution] = useState('');
    // Guard synchronous repeated activation before React commits disabled controls.
    const sending = useRef(false);
    const writing = useRef(false);
    const [saving, setSaving] = useState(false);
    const [requestError, setRequestError] = useState('');
    const locked = running || execution === 'queued' || execution === 'running' || execution === 'Checking execution';
    const [storageFailed, setStorageFailed] = useState(false);
    const unsaved = dirty.current && (!!userId || !session || storageFailed);
    useDraftWarning(unsaved || saving);

    useEffect(() => { setPlain(window.matchMedia('(max-width: 760px)').matches); }, []);
    useEffect(() => {
        if (!session)
            return;
        let live = true;
        const stored = readTab(guest);
        if (stored === undefined) setStorageFailed(true);
        const local = stored ?? null;
        if (!userId) {
            if (earlyEdit.current !== null) {
                // Keep typing possible while the initial session request is in flight.
                if (local !== null && local !== earlyEdit.current) {
                    setAlternative({ source: local, title: 'Earlier draft in this tab' });
                    setStorageFailed(true);
                } else setStorageFailed(!writeTab(guest, earlyEdit.current));
            } else if (local !== null && !dirty.current) setSource(local);
            setReady(true);
            return;
        }
        const last = readTab(previous);
        if (last) {
            setExecution('Checking execution');
            setResult({ id: last, delay: 1 });
            select('Results');
        }
        async function load() {
            let remote: {
                source: string;
            } | null = null;
            try {
                const r = await api<{
                    source: string;
                }>(url);
                if (!live)
                    return;
                remote = r.value;
                setTag(r.etag);
            }
            catch (e) {
                if (!live)
                    return;
                if (!(e instanceof ApiError && e.status === 404)) {
                    fail(errorMessage(e));
                    return;
                }
            }
            if (!live)
                return;
            if (remote) {
                if (dirty.current)
                    setAlternative({ source: remote.source, title: 'Saved draft' });
                else {
                    setSource(remote.source);
                    if (local !== null && local !== remote.source)
                        setAlternative({ source: local, title: 'Draft from before sign-in' });
                }
            }
            else if (local !== null && !dirty.current) {
                setSource(local);
                dirty.current = true;
            }
            if (remote && local === remote.source)
                writeTab(guest, null);
            setReady(true);
        }
        void load();
        return () => { live = false; };
    }, [url, userId, guest, previous, session, retryLoad]);
    function change(v: string) {
        edits.current++;
        setSource(v);
        dirty.current = true;
        report('');
        if (!session) earlyEdit.current = v;
        if (session?.user === null && !alternative) setStorageFailed(!writeTab(guest, v));
    }
    function resolveDraft(useAlternative: boolean) {
        if (alternative && useAlternative) change(alternative.source);
        if (userId) writeTab(guest, null);
        else {
            earlyEdit.current = null;
            setStorageFailed(!writeTab(guest, useAlternative && alternative ? alternative.source : source));
        }
        setAlternative(null);
        fail('');
    }
    async function save() {
        if (writing.current || !ready || alternative) return;
        writing.current = true;
        const version = edits.current;
        setSaving(true);
        fail('');
        report('');
        try {
            const r = await api<{
                source: string;
            }>(url, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf, ...draftHeaders(etag) }, body: JSON.stringify({ source }) });
            setTag(r.etag);
            if (version === edits.current) {
                dirty.current = false;
                report('Draft saved.');
            }
            writeTab(guest, null);
        }
        catch (e) {
            if (e instanceof ApiError && e.status === 412) {
                try {
                    const latest = await api<{
                        source: string;
                    }>(url);
                    setTag(latest.etag);
                    setAlternative({ source: latest.value.source, title: 'Updated server draft' });
                    fail('Your saved draft changed. Compare the versions before saving.');
                }
                catch (readError) {
                    fail(errorMessage(readError));
                }
            }
            else
                fail('Draft save unconfirmed. Copy your edits before leaving. ' + errorMessage(e));
        }
        finally {
            writing.current = false;
            setSaving(false);
        }
    }
    async function run(mode: 'sample' | 'submit') {
        if (locked || sending.current) return;
        sending.current = true;
        busy(true);
        maximize(false);
        select('Results');
        setRequestError('');
        setExecution('');
        setResult(null);
        if (window.matchMedia('(max-width: 960px), (max-height: 639px)').matches)
            requestAnimationFrame(() => visit('results'));
        try {
            const body = JSON.stringify(executionRequest(mode, problem.revisionId, language, source, example));
            const pendingRequest = readTab(pending);
            const key = pendingRequest === undefined ? undefined : requestKey(pendingRequest, body);
            if (!key || !writeTab(pending, JSON.stringify({ key, body }))) {
                setRequestError('Cannot safely track this request in tab storage. No code was sent. Check history and copy your edits before reopening the exercise.');
                return;
            }
            const r = await api<Attempt>('/executions', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf, 'Idempotency-Key': key }, body });
            if (writeTab(previous, r.value.id)) writeTab(pending, null);
            setExecution(r.value.verdict ?? r.value.state);
            setResult({ id: r.value.id, delay: r.retry, initial: r.value });
        }
        catch (e) {
            if (e instanceof ApiError && e.status === 429)
                setRequestError('Too many requests. Wait before trying again.');
            else if (e instanceof ApiError && e.status === 401)
                setRequestError('Your session has expired. Sign in again to run code.');
            else setRequestError(e instanceof ApiError ? errorMessage(e) :
                'The request may have reached the service. Check My attempts before retrying.');
        }
        finally {
            sending.current = false;
            busy(false);
        }
    }
    const toolbar = useRef<HTMLElement>(null);
    useEffect(() => {
        const bar = toolbar.current!;
        const workspace = bar.parentElement!;
        const observer = new ResizeObserver(() => {
            workspace.style.setProperty('--toolbar-height', bar.offsetHeight + 'px');
        });
        observer.observe(bar);
        return () => observer.disconnect();
    }, []);

    function visit(id: string) {
        setView(id);
        const panel = document.getElementById(id);
        panel?.focus({ preventScroll: true });
        panel?.scrollIntoView({ block: 'start' });
    }
    function restore() {
        maximize(false);
        focusButton.current?.focus();
    }
    const sample = selectedExample && <div className="sample-preview" key={example}>
        <div className="sample-values">
            <SampleValue label="Input" value={selectedExample.input} />
            <SampleValue label="Expected output" value={selectedExample.expected} />
        </div>
        <small>Run sample checks this example. Only an accepted submission earns credit.</small>
    </div>;
    const feedback = running ? <LoadingState>Sending code…</LoadingState>
        : requestError ? <Feedback tone="error">{requestError}</Feedback>
        : result ? <Result key={result.id} {...result} examples={problem.examples} onUpdate={setExecution} />
        : <p>Run a public sample or submit for grading to see feedback here.</p>;

    const style = {
        '--reader': width.value + 'fr', '--coding': (100 - width.value) + 'fr',
        '--editor': height.value + 'fr', '--tests': (100 - height.value) + 'fr',
    } as CSSProperties;
    return <div className="workspace" data-maximized={maximized} style={style}
        onKeyDown={event => {
            if (event.key === 'Escape' && maximized && !event.defaultPrevented) restore();
        }}>
        <section className="panel problem-pane" id="problem" aria-label="Learning materials" tabIndex={-1}>
            {reader}
        </section>
        <Splitter vertical panel="problem" label="Reader width" split={width} />
        <section className="panel code-pane" id="code" aria-label="Code" tabIndex={-1}>
            <div className="editor-head">
                <h2><Code2 size={18} aria-hidden="true" /> Solution</h2>
                <Select aria-label="Language" value={language} disabled={locked || saving || unsaved || !!alternative}
                    onChange={event => setLanguage(event.target.value)}>
                    {problem.languages.map(item => <option key={item.id}>{item.id}</option>)}
                </Select>
                {plain !== null && <label><input type="checkbox" checked={plain}
                    onChange={event => setPlain(event.target.checked)} /> Plain-text editor</label>}
                <IconButton ref={focusButton} label={maximized ? 'Restore workspace' : 'Maximize editor'}
                    aria-pressed={maximized} onClick={() => maximized ? restore() : maximize(true)}>
                    {maximized ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
                </IconButton>
            </div>
            {plain === null ? <div className="editor" role="status">Preparing editor…</div> :
                <CodeEditor source={source} onChange={change} plain={plain} language={language} revision={problem.revisionId} />}
            <div className="draft-line">
                <span role="status">{saving ? 'Saving draft…' : alternative ? 'Compare drafts' : notice ||
                    (authError ? 'Account unavailable' : !session ? 'Checking account…' : !userId ? (storageFailed ? 'Tab storage unavailable · Copy edits before leaving' : 'Guest draft · This tab only') :
                        !ready ? (error ? 'Draft unavailable' : 'Loading draft…') :
                        unsaved ? 'Unsaved changes' : etag ? 'Saved draft' : 'Starter code')}</span>
                {userId && <Link href={historyHref}><History size={14} aria-hidden="true" /> My attempts</Link>}
            </div>
            {(error || alternative) && <div className="recovery">
                {error && <Feedback tone="error">{error} {!ready && <Button onClick={() => {
                    fail(''); reload(n => n + 1);
                }}>Reload draft</Button>}</Feedback>}
                {alternative && <div className="conflict">
                    <h3>{alternative.title}</h3><pre>{alternative.source}</pre>
                    <Button onClick={() => resolveDraft(true)}>Use this version</Button>{' '}
                    <Button onClick={() => resolveDraft(false)}>Keep editor text</Button>
                </div>}
            </div>}
        </section>
        <header ref={toolbar} className="workspace-bar">
            <div className="exercise-title">{back}<h1>{problem.title}</h1><Difficulty level={problem.difficulty} /></div>
            <div className="workspace-actions">
                {userId ? <>
                    <Button disabled={!ready || saving || !!alternative} onClick={() => void save()}>
                        <Save size={15} aria-hidden="true" />Save draft
                    </Button>
                    <Button className="run" disabled={locked || !example} onClick={() => void run('sample')}>
                        <Play size={15} aria-hidden="true" />Run sample
                    </Button>
                    <Button variant="primary" disabled={locked} onClick={() => void run('submit')}>
                        <Send size={15} aria-hidden="true" />Submit
                    </Button>
                </> : session ? <Login>Sign in to save and run</Login> :
                    authError && <Button onClick={() => void refresh()}>Retry sign-in</Button>}
            </div>
            {!maximized && <nav aria-label="Workspace views">
                {['problem', 'code', 'results'].map(id => <button key={id} aria-controls={id}
                    aria-current={view === id ? 'location' : undefined} onClick={() => visit(id)}>{id[0].toUpperCase() + id.slice(1)}</button>)}
            </nav>}
        </header>
        <Splitter panel="code" label="Editor height" split={height} />
        <section className="panel tests-pane" id="results" aria-label="Tests and feedback" tabIndex={-1}>
            <Tabs label="Test console" active={tab} onSelect={select} keepMounted items={[
                { label: 'Samples', content: sample || <p>No public samples available.</p> },
                { label: 'Results', content: feedback },
            ]} />
            {problem.examples.length > 0 && <Select className="sample-select" aria-label="Sample input" value={example}
                onChange={event => { setExample(event.target.value); select('Samples'); }}>
                {problem.examples.map((item, index) => <option key={item.id} value={item.id}>Example {index + 1}</option>)}
            </Select>}
            {tab === 'Samples' && execution && <small className="execution-state" role="status">
                {execution.replaceAll('_', ' ')}
            </small>}
        </section>
    </div>;
}
