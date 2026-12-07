'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import type { HistoryRow, Page } from '@/lib/types';
import { Login, useSession } from './session';
import { Result, attemptTone } from './results';
import { Badge, Button, Card, EmptyState, Feedback, LoadingState, Select } from './ui';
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
    if (!session) return authError ? <Feedback tone="error">{authError}</Feedback> : <LoadingState>Checking session…</LoadingState>;
    if (!signed) return <EmptyState title="Sign in to view your attempts" action={<Login />}>
        Your sample runs and graded submissions appear here.
    </EmptyState>;

    return <><label className="mode">Execution type
        <Select disabled={busy} value={mode} onChange={e => setMode(e.target.value)}>
            <option value="">All attempts</option><option value="sample">Sample runs</option><option value="submit">Submissions</option>
        </Select></label>
        {error && <Feedback tone="error">{error} <Button onClick={() => retry(n => n + 1)}>Retry</Button></Feedback>}
        {!page && !error && <LoadingState skeleton>Loading history…</LoadingState>}
        {page?.items.length === 0 && <EmptyState title="Your first execution will appear here." />}
        {page?.items.map(r => <Card className="attempt" key={r.id}><div>
            <span className="eyebrow">{r.mode === 'sample' ? 'Sample run' : 'Submission'} · {r.language}</span>
            <h2>{r.problemSlug}</h2><time dateTime={r.createdAt}>{new Date(r.createdAt).toLocaleString()}</time>
            <small>Revision {r.revisionId}</small>
        </div><div className="attempt-links">
            <Badge tone={attemptTone(r.verdict)}>{r.verdict?.replaceAll('_', ' ') ?? r.state}</Badge>
            <Button onClick={() => select(selected === r.id ? '' : r.id)} aria-expanded={selected === r.id}>Attempt details</Button>
            <Link href={'/exercises/' + encodeURIComponent(r.problemSlug)}>Resume exercise</Link>
        </div>{selected === r.id && <AttemptDetail key={r.id} id={r.id} />}</Card>)}
        {page?.nextCursor && <Button disabled={busy} onClick={() => void more()}>Load more attempts</Button>}
    </>;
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
    return <div className="attempt-detail"><Result id={id}/>{source === null ? <Button onClick={() => void read()}>View submitted source</Button> : <pre>{source}</pre>}{error && <Feedback tone="error">{error}</Feedback>}</div>;
}
