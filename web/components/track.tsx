'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowRight, ArrowUpRight, Check, Circle, CircleDot, GitBranch, List, Map as MapIcon, Search } from 'lucide-react';
import { api, ApiError, errorMessage } from '@/lib/api';
import type { Track, Row, Page, Progress } from '@/lib/types';
import { exerciseHref, problemQuery, trackHref, type Filters } from '@/lib/workflow';
import { useSession } from './session';
import { Button, Difficulty, EmptyState, Feedback, Input, PageHeader, ProgressMeter, SectionHeader, Select } from './ui';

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
    }, [base, signed]);
    async function more() {
        if (!rows.nextCursor) return;
        busy(true);
        fail('');
        try {
            const r = await api<Page<Row>>(problemQuery(track.slug, filters, rows.nextCursor));
            setRows({ items: [...rows.items, ...r.value.items], nextCursor: r.value.nextCursor });
        }
        catch (e) {
            if (e instanceof ApiError && e.code === 'catalog_changed') location.reload();
            else fail(errorMessage(e));
        }
        finally {
            busy(false);
        }
    }
    const stats = new Map(progress?.items.map(item => [item.problemId, item]));
    const topicsById = new Map(track.topics.map(topic => [topic.id, topic.title]));
    const count = track.topics.reduce((n, t) => n + t.problemCount, 0);
    return <section className="track-page">
        <Link href={map ? '/roadmaps' : '/'} className="back">← {map ? 'Roadmaps' : 'Practice library'}</Link>
        <PageHeader eyebrow="Learning track" title={track.title} action={
            <Link className="button" href={trackHref(track.slug, !map, filters)}>
                {map ? <List size={16} aria-hidden="true" /> : <MapIcon size={16} aria-hidden="true" />}
                {map ? 'Practice list' : 'View roadmap'}
            </Link>}>
            <div className="track-stats">
                <div><b>{count}</b> {count === 1 ? 'exercise' : 'exercises'}</div>
                <div><b>{track.topics.length}</b> {track.topics.length === 1 ? 'topic' : 'topics'}</div>
                {signed && progress && <ProgressMeter value={progress.solved} total={progress.total} label="solved" />}
            </div>
        </PageHeader>
        {map && <section className="roadmap-section"><SectionHeader title="Topic roadmap" />
            {track.topics.length === 0 ? <EmptyState title="No topics have been published yet." /> : <ol className="map">
                {track.topics.map(t => {
                    const before = track.edges.filter(e => e.toTopicId === t.id).map(e => topicsById.get(e.fromTopicId)).filter(Boolean);
                    return <li key={t.id}><Link href={trackHref(track.slug, true, { ...filters, topic: t.slug })}
                        aria-current={filters.topic === t.slug ? 'true' : undefined}>
                        <span className="node" aria-hidden="true"><GitBranch size={16} /></span>
                        <span className="map-copy"><strong>{t.title}</strong>
                            <small>{before.length ? 'After ' + before.join(', ') : 'Starting topic'}</small></span>
                        <ArrowRight size={16} aria-hidden="true" />
                    </Link></li>;
                })}
            </ol>}
        </section>}
        <section className="exercise-list"><SectionHeader title={map ? 'Topic exercises' : 'Practice exercises'} />
            <form className="filters" action={base + (map ? '/map' : '')}>
                <label><span>Search titles</span><span className="search"><Search size={16} aria-hidden="true" />
                    <Input name="q" defaultValue={filters.q} placeholder="Find an exercise" /></span></label>
                <label><span>Topic</span><Select name="topic" defaultValue={filters.topic}><option value="">All topics</option>
                    {track.topics.map(t => <option key={t.id} value={t.slug}>{t.title}</option>)}</Select></label>
                <label><span>Difficulty</span><Select name="difficulty" defaultValue={filters.difficulty}><option value="">All levels</option>
                    {['easy', 'medium', 'hard'].map(d => <option key={d}>{d}</option>)}</Select></label>
                <Button type="submit">Apply filters</Button>
            </form>
            {error && <Feedback tone="error">{error}</Feedback>}
            {track.topics.map(t => {
                const group = rows.items.filter(r => r.topicId === t.id);
                return group.length > 0 && <div className="group" key={t.id}><h3>{t.title}</h3>
                    {group.map(r => {
                        const status = stats.get(r.id)?.status ?? r.status ?? 'unattempted';
                        const StatusIcon = status === 'solved' ? Check : status === 'attempted' ? CircleDot : Circle;
                        return <div className="problem-row" key={r.id}>
                            {signed && <span role="img" aria-label={status} className="solve-indicator"><StatusIcon size={15} aria-hidden="true" /></span>}
                            <Link href={exerciseHref(r.slug, track.slug, map, filters)}>{r.title} <ArrowUpRight size={15} aria-hidden="true" /></Link>
                            <Difficulty level={r.difficulty} />
                        </div>;
                    })}
                </div>;
            })}
            {rows.items.length === 0 && <EmptyState title="No matching exercises." />}
            {rows.nextCursor && <Button disabled={loading} onClick={() => void more()}>Load more exercises</Button>}
        </section>
    </section>;
}
