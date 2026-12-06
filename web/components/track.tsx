'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowUpRight, Check, Map as MapIcon, Search, List } from 'lucide-react';
import { api, ApiError, errorMessage } from '@/lib/api';
import type { Track, Row, Page, Progress } from '@/lib/types';
import { exerciseHref, problemQuery, trackHref, type Filters } from '@/lib/workflow';
import { useSession } from './session';
export function TrackView({ track, initial, filters, map }: {
    track: Track;
    initial: Page<Row>;
    filters: Filters;
    map: boolean;
}) {
    const { session } = useSession();
    const [rows, setRows] = useState(initial), [progress, setProgress] = useState<Progress | null>(null);
    const [error, fail] = useState(''), [loading, busy] = useState(false);
    const signed = Boolean(session?.user), base = '/tracks/' + encodeURIComponent(track.slug);
    useEffect(() => {
        let live = true;
        if (signed)
            api<Progress>('/me' + base + '/progress').then(r => live && setProgress(r.value)).catch(e => live && fail(errorMessage(e)));
        return () => { live = false; };
    }, [base, signed, filters, track.slug]);
    async function more() {
        if (!rows.nextCursor)
            return;
        busy(true);
        fail('');
        try {
            const r = await api<Page<Row>>(problemQuery(track.slug, filters, rows.nextCursor));
            setRows({ items: [...rows.items, ...r.value.items], nextCursor: r.value.nextCursor });
        }
        catch (e) {
            if (e instanceof ApiError && e.code === 'catalog_changed')
                location.reload();
            else
                fail(errorMessage(e));
        }
        finally {
            busy(false);
        }
    }
    const stats = new Map(progress?.items.map(item => [item.problemId, item]));
    const count = track.topics.reduce((n, t) => n + t.problemCount, 0);
    return <section><Link href={map ? '/roadmaps' : '/'} className="back">← {map ? 'Roadmaps' : 'Practice library'}</Link><div className="title-line"><div><div className="eyebrow">Learning track</div><h1>{track.title}</h1></div><Link className="button" href={trackHref(track.slug, !map, filters)}>{map ? <List size={16}/> : <MapIcon size={16}/>} {map ? 'Practice list' : 'View roadmap'}</Link></div>
    <div className="track-stats"><div><b>{count}</b> exercises</div><div><b>{track.topics.length}</b> topics</div>{progress && <div><b>{progress.solved}/{progress.total}</b> solved</div>}</div>
    {map && <><h2>Topic roadmap</h2><ol className="map">{track.topics.map(t => {
                const before = track.edges.filter(e => e.toTopicId === t.id).map(e => track.topics.find(i => i.id === e.fromTopicId)?.title).filter(Boolean);
                return <li key={t.id}><Link href={trackHref(track.slug, true, { ...filters, topic: t.slug })} aria-current={filters.topic === t.slug ? 'true' : undefined}><span className="node"/><strong>{t.title}</strong><small>{before.length ? 'After ' + before.join(', ') : 'Starting topic'}</small></Link></li>;
            })}</ol></>}
    <h2>{map ? 'Topic exercises' : 'Practice exercises'}</h2>
    <form className="filters" action={base + (map ? '/map' : '')}><label><span>Search titles</span><div className="search"><Search size={16}/><input name="q" defaultValue={filters.q} placeholder="Find an exercise"/></div></label>
    <label><span>Topic</span><select name="topic" defaultValue={filters.topic}><option value="">All topics</option>{track.topics.map(t => <option key={t.id} value={t.slug}>{t.title}</option>)}</select></label>
    <label><span>Difficulty</span><select name="difficulty" defaultValue={filters.difficulty}><option value="">All levels</option>{['easy', 'medium', 'hard'].map(d => <option key={d}>{d}</option>)}</select></label>
    <button>Apply filters</button></form>
    {error && <p role="alert">{error}</p>}
    {<>{track.topics.map(t => {
                const group = rows.items.filter(r => r.topicId === t.id);
                return group.length > 0 && <div className="group" key={t.id}><h3>{t.title}</h3>{group.map(r => {
                        const status = stats.get(r.id)?.status ?? r.status ?? 'unattempted';
                        return <div className="problem-row" key={r.id}>{signed && <span aria-label={status} className="solve-indicator">{status === 'solved' ? <Check size={15}/> : status === 'attempted' ? '◐' : '○'}</span>}<Link href={exerciseHref(r.slug, track.slug, map, filters)}>{r.title} <ArrowUpRight size={15}/></Link><span className={'pill ' + r.difficulty}>{r.difficulty}</span></div>;
                    })}</div>;
            })}{rows.items.length === 0 && <p>No matching exercises.</p>}{rows.nextCursor && <button disabled={loading} onClick={() => void more()}>Load more exercises</button>}</>}</section>;
}
