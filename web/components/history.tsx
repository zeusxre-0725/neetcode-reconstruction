'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import type { HistoryRow, Page } from '@/lib/types';
import { Login, useSession } from './session';
import { Result } from './results';
export function History() {
    const { session, error: authError } = useSession(), signed = Boolean(session?.user);
    const [page, setPage] = useState<Page<HistoryRow> | null>(null), [error, fail] = useState(''), [mode, setMode] = useState(''), [busy, loading] = useState(false), [selected, select] = useState(''), [nonce, retry] = useState(0);
    const route = '/me/executions?' + new URLSearchParams(mode ? { mode } : undefined);
    useEffect(() => {
        if (!signed)
            return;
        let live = true;
        setPage(null);
        fail('');
        select('');
        loading(false);
        api<Page<HistoryRow>>(route).then(r => live && setPage(r.value)).catch(e => live && fail(errorMessage(e)));
        return () => { live = false; };
    }, [signed, route, nonce]);
    async function more() {
        if (!page?.nextCursor)
            return;
        loading(true);
        fail('');
        try {
            const r = await api<Page<HistoryRow>>(route + '&cursor=' + encodeURIComponent(page.nextCursor));
            setPage({ items: [...page.items, ...r.value.items], nextCursor: r.value.nextCursor });
        }
        catch (e) {
            fail(errorMessage(e));
        }
        finally {
            loading(false);
        }
    }
    if (!session)
        return <p>{authError || 'Checking session…'}</p>;
    if (!signed)
        return <div className="empty"><h2>Sign in to view your attempts</h2><p>Your sample runs and graded submissions appear here.</p><Login /></div>;
    return <><label className="mode">Execution type <select disabled={busy} value={mode} onChange={e => setMode(e.target.value)}><option value="">All attempts</option><option value="sample">Sample runs</option><option value="submit">Submissions</option></select></label>
  {error && <p role="alert">{error} <button onClick={() => retry(n => n + 1)}>Retry</button></p>}{!page && !error && <p>Loading history…</p>}{page?.items.length === 0 && <p className="empty">Your first execution will appear here.</p>}
  {page?.items.map(r => <article className="attempt" key={r.id}><div><span className="eyebrow">{r.mode} · {r.language}</span><h3>{r.problemSlug}</h3><time dateTime={r.createdAt}>{new Date(r.createdAt).toLocaleString()}</time><small>Revision {r.revisionId}</small></div><div className="attempt-links"><span className="pill">{r.verdict?.replaceAll('_', ' ') ?? r.state}</span><button onClick={() => select(selected === r.id ? '' : r.id)} aria-expanded={selected === r.id}>Attempt details</button><Link href={'/exercises/' + r.problemSlug}>Resume exercise</Link></div>{selected === r.id && <AttemptDetail key={r.id} id={r.id}/>}</article>)}
  {page?.nextCursor && <button disabled={busy} onClick={() => void more()}>Load more attempts</button>}</>;
}
function AttemptDetail({ id }: {
    id: string;
}) {
    const [source, set] = useState<string | null>(null), [error, fail] = useState('');
    async function read() { try {
        const r = await api<{
            source: string;
        }>('/executions/' + id + '/source');
        set(r.value.source);
        fail('');
    }
    catch (e) {
        fail(errorMessage(e));
    } }
    return <div className="attempt-detail"><Result id={id}/>{source === null ? <button onClick={() => void read()}>View submitted source</button> : <pre>{source}</pre>}{error && <p role="alert">{error}</p>}</div>;
}
