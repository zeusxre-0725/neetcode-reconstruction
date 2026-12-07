'use client';
import { useEffect, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import { Code2, Play, Send, Save } from 'lucide-react';
import { ApiError, api, errorMessage } from '@/lib/api';
import type { Attempt, Problem } from '@/lib/types';
import { draftHeaders, executionRequest } from '@/lib/workflow';
import { Login, useSession } from './session';
import { CodeEditor } from './code-editor';
import { Result } from './results';
import { Tabs } from './tabs';
import { Button, Card, Feedback, LoadingState, Select } from './ui';
export function Workspace({ problem }: {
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
                throw new Error('A new revision is available. Save your work and reopen this exercise.');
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
    return <div className="workspace"><Card>
        <Tabs label="Exercise resources" items={resources} onSelect={next => void selectTab(next)} />
    </Card><Card>
        <div className="editor-head"><h2><Code2 size={19} aria-hidden="true" /> Solution</h2>
            <label>Language <Select value={language} onChange={e => setLanguage(e.target.value)}>
                {problem.languages.map(l => <option key={l.id}>{l.id}</option>)}
            </Select></label></div>
        <Solution key={problem.revisionId + language} problem={problem} language={language} />
    </Card></div>;
}
function Solution({ problem, language }: {
    problem: Problem;
    language: string;
}) {
    const { session } = useSession(), userId = session?.user?.id, csrf = session?.csrfToken ?? '';
    const [source, setSource] = useState(problem.languages.find(l => l.id === language)!.starterSource);
    const [plain, setPlain] = useState(false), [ready, setReady] = useState(false), [etag, setTag] = useState<string | null>(null);
    const [alternative, setAlternative] = useState<{
        source: string;
        title: string;
    } | null>(null);
    const [example, setExample] = useState(problem.examples[0]?.id ?? ''), [running, busy] = useState(false);
    const [notice, report] = useState(''), [error, fail] = useState(''), [retryLoad, reload] = useState(0);
    const [result, setResult] = useState<{
        id: string;
        delay: number;
    } | null>(null);
    const selectedExample = problem.examples.find(item => item.id === example);
    const dirty = useRef(false);
    const url = '/me/drafts/' + encodeURIComponent(problem.revisionId) + '/' + encodeURIComponent(language);
    const guest = 'fieldwork:guest:' + url, pending = 'fieldwork:request:' + userId + url, previous = 'fieldwork:result:' + userId + url;
    useEffect(() => { setPlain(window.matchMedia('(max-width: 760px)').matches); }, []);
    useEffect(() => {
        if (!session)
            return;
        let live = true;
        const local = sessionStorage.getItem(guest);
        if (!userId) {
            if (local !== null && !dirty.current)
                setSource(local);
            setReady(true);
            return;
        }
        const last = sessionStorage.getItem(previous);
        if (last)
            setResult({ id: last, delay: 1 });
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
                sessionStorage.removeItem(guest);
            setReady(true);
        }
        void load();
        return () => { live = false; };
    }, [url, userId, guest, previous, session, retryLoad]);
    function change(v: string) {
        setSource(v);
        dirty.current = true;
        report('');
        if (!userId)
            sessionStorage.setItem(guest, v);
    }
    async function save() {
        busy(true);
        fail('');
        report('');
        try {
            const r = await api<{
                source: string;
            }>(url, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf, ...draftHeaders(etag) }, body: JSON.stringify({ source }) });
            setTag(r.etag);
            report('Draft saved.');
            sessionStorage.removeItem(guest);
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
                fail(errorMessage(e));
        }
        finally {
            busy(false);
        }
    }
    async function run(mode: 'sample' | 'submit') {
        busy(true);
        report('');
        fail('');
        try {
            const body = JSON.stringify(executionRequest(mode, problem.revisionId, language, source, example));
            const old = JSON.parse(sessionStorage.getItem(pending) ?? 'null') as {
                body: string;
                key: string;
            } | null;
            const key = old?.body === body ? old.key : crypto.randomUUID();
            sessionStorage.setItem(pending, JSON.stringify({ key, body }));
            const r = await api<Attempt>('/executions', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf, 'Idempotency-Key': key }, body });
            sessionStorage.setItem(previous, r.value.id);
            sessionStorage.removeItem(pending);
            setResult({ id: r.value.id, delay: r.retry });
        }
        catch (e) {
            fail(errorMessage(e));
        }
        finally {
            busy(false);
        }
    }
    return <><div className="editor-options"><label className="inline"><input type="checkbox" checked={plain} onChange={e => setPlain(e.target.checked)}/> Plain-text editor</label></div>
  <CodeEditor source={source} onChange={change} plain={plain} language={language} revision={problem.revisionId}/>
  <div className="editor-controls">{alternative && <div className="conflict"><h3>{alternative.title}</h3><pre>{alternative.source}</pre>
  <Button onClick={() => { change(alternative.source); setAlternative(null); sessionStorage.removeItem(guest); fail(''); }}>Use this version</Button> <Button onClick={() => { setAlternative(null); sessionStorage.removeItem(guest); fail(''); }}>Keep editor text</Button></div>}
  <label>Sample input <Select value={example} onChange={e => setExample(e.target.value)}>{problem.examples.map((e, i) => <option key={e.id} value={e.id}>Example {i + 1}</option>)}</Select></label>
  {selectedExample && <div className="sample-preview"><pre>{JSON.stringify(selectedExample.input, null, 2)}</pre><small>Expected output</small><pre>{JSON.stringify(selectedExample.expected)}</pre></div>}
  {userId ? <div className="actions"><Button disabled={!ready || running || !!alternative} onClick={() => void save()}><Save size={15} aria-hidden="true" />Save draft</Button><Button disabled={running || !example} onClick={() => void run('sample')}><Play size={15} aria-hidden="true" />Run sample</Button><Button variant="primary" disabled={running} onClick={() => void run('submit')}><Send size={15} aria-hidden="true" />Submit</Button></div> : session && <Login>Sign in to save and run</Login>}
  {notice && <Feedback tone="success">{notice}</Feedback>}{error && <Feedback tone="error">{error} {!ready && <Button onClick={() => { fail(''); reload(n => n + 1); }}>Reload draft</Button>}</Feedback>}
  {result && <Result key={result.id} id={result.id} delay={result.delay} examples={problem.examples}/>}</div></>;
}
