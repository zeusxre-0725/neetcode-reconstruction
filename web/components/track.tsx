'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowRight, ArrowUpRight, Check, Circle, CircleDot, List, Map as MapIcon, Search } from 'lucide-react';
import { api, ApiError, errorMessage } from '@/lib/api';
import type { Track, Row, Page, Progress } from '@/lib/types';
import { exerciseHref, exploreHref, problemQuery, trackHref, type ExploreContext, type Filters } from '@/lib/workflow';
import { useSession } from './session';
import { Button, Difficulty, EmptyState, Feedback, Input, PageHeader, ProgressMeter, SectionHeader, Select } from './ui';

function TopicRoadmap({ track, filters, context, progress }: {
    track: Track;
    filters: Filters;
    context?: ExploreContext;
    progress?: Progress;
}) {
    const topics = new Map(track.topics.map(topic => [topic.id, topic.title]));
    const counts = new Map(progress?.topics.map(topic => [topic.topicId, topic]));
    const prerequisites = new Map<string, string[]>();
    for (const edge of track.edges) {
        const before = prerequisites.get(edge.toTopicId) ?? [];
        before.push(edge.fromTopicId);
        prerequisites.set(edge.toTopicId, before);
    }
    function completed(id: string) {
        const count = counts.get(id);
        return count && count.total > 0 && count.solved === count.total;
    }
    const next = track.topics.find(topic => topic.problemCount && !completed(topic.id) &&
        (prerequisites.get(topic.id) ?? []).every(completed));

    return <section className="roadmap-section">
        <SectionHeader title="Topic roadmap" />
        {!track.topics.length ? <EmptyState title="No topics have been published yet." /> :
            <ol className="map">
                {track.topics.map((topic, index) => {
                    const before = prerequisites.get(topic.id) ?? [];
                    const count = counts.get(topic.id);
                    return <li key={topic.id}>
                        <Link href={trackHref(track.slug, true, { ...filters, topic: topic.slug }, context)}
                            aria-current={filters.topic === topic.slug ? 'true' : undefined}>
                            <span className="node" aria-hidden="true">{completed(topic.id) ? <Check size={16} /> : index + 1}</span>
                            <span className="map-copy">
                                <strong>{topic.title}</strong>
                                <small>{before.length ? 'After ' + before.map(id => topics.get(id)).join(', ') : 'Starting topic'}</small>
                                {next === topic && <span className="path-suggestion">{progress ? 'Suggested next' : 'Start here'}</span>}
                            </span>
                            <small className="topic-count">{count ? count.solved + '/' + count.total + ' solved' :
                                topic.problemCount + (topic.problemCount === 1 ? ' exercise' : ' exercises')}</small>
                            <ArrowRight size={16} aria-hidden="true" />
                        </Link>
                    </li>;
                })}
            </ol>}
    </section>;
}

export function TrackView({ track, initial, filters, context, map }: {
    track: Track;
    initial: Page<Row>;
    filters: Filters;
    context?: ExploreContext;
    map: boolean;
}) {
    const { session, error: sessionError } = useSession();
    const [rows, setRows] = useState(initial);
    const [error, fail] = useState(''), [loading, busy] = useState(false);
    const [personal, setPersonal] = useState<{ owner: string; data?: Progress }>();
    const owner = session?.user?.id;
    const base = '/tracks/' + encodeURIComponent(track.slug);
    useEffect(() => {
        if (!owner) return;
        const controller = new AbortController();
        api<Progress>('/me' + base + '/progress', { signal: controller.signal }).then(({ value }) => {
            if (!controller.signal.aborted)
                setPersonal({ owner, data: value.catalogVersion === track.catalogVersion ? value : undefined });
        }).catch(() => {
            if (!controller.signal.aborted) setPersonal({ owner });
        });
        return () => controller.abort();
    }, [base, owner, track.catalogVersion]);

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
    const progress = personal?.owner === owner ? personal?.data : undefined;
    const pending = owner && personal?.owner !== owner;
    const stats = new Map(progress?.items.map(item => [item.problemId, item.status]));
    const count = track.topics.reduce((n, t) => n + t.problemCount, 0);
    const visible = rows.items.filter(row => !filters.completion || !progress ||
        (stats.get(row.id) ?? 'unattempted') === filters.completion);
    const waitingForFilter = filters.completion && ((!session && !sessionError) || pending);
    const back = context ? { href: exploreHref(context), title: 'Explore' } :
        { href: map ? '/roadmaps' : '/', title: map ? 'Roadmaps' : 'Practice library' };

    return <section className="track-page">
        <Link href={back.href} className="back">← {back.title}</Link>
        <PageHeader eyebrow="Learning track" title={track.title} action={
            <Link className="button" href={trackHref(track.slug, !map, filters, context)}>
                {map ? <List size={16} aria-hidden="true" /> : <MapIcon size={16} aria-hidden="true" />}
                {map ? 'Practice list' : 'View roadmap'}
            </Link>}>
            {map && track.slug === 'sensor-basics' && <p>Practice writing loops over sensor readings. Compare each observation with a threshold and keep track of consecutive matches.</p>}
            <div className="track-stats">
                <div><b>{count}</b> {count === 1 ? 'exercise' : 'exercises'}</div>
                <div><b>{track.topics.length}</b> {track.topics.length === 1 ? 'topic' : 'topics'}</div>
                {pending && <span role="status">Loading progress…</span>}
                {progress && <ProgressMeter value={progress.solved} total={progress.total} label="solved" />}
            </div>
        </PageHeader>
        {owner && !pending && !progress && <Feedback tone="warning">Progress unavailable. <a href={trackHref(track.slug, map, filters, context)}>Reload track</a></Feedback>}
        {map && <TopicRoadmap track={track} filters={filters} context={context} progress={progress} />}
        <section className="exercise-list">
            <SectionHeader title={map ? 'Topic exercises' : 'Practice exercises'} />
            <form className="filters" action={base + (map ? '/map' : '')}>
                <label><span>Search titles</span><span className="search"><Search size={16} aria-hidden="true" />
                    <Input name="q" maxLength={200} defaultValue={filters.q} placeholder="Find an exercise" /></span></label>
                <label><span>Topic</span><Select name="topic" defaultValue={filters.topic}><option value="">All topics</option>
                    {track.topics.map(t => <option key={t.id} value={t.slug}>{t.title}</option>)}</Select></label>
                <label><span>Difficulty</span><Select name="difficulty" defaultValue={filters.difficulty}><option value="">All levels</option>
                    {['easy', 'medium', 'hard'].map(d => <option key={d}>{d}</option>)}</Select></label>
                {progress && <label>Completion<Select name="completion" defaultValue={filters.completion}>
                    <option value="">All exercises</option>
                    <option value="unattempted">Unattempted</option>
                    <option value="attempted">Attempted</option>
                    <option value="solved">Solved</option>
                </Select></label>}
                {context && Object.entries(context).map(([key, value]) =>
                    <input key={key} type="hidden" name={key} value={value} />)}
                <Button type="submit">Apply filters</Button>
            </form>
            {filters.completion && !waitingForFilter && !progress &&
                <Feedback>Showing all matching exercises because completion data is unavailable.</Feedback>}
            {progress && filters.completion && rows.nextCursor &&
                <Feedback>Completion filters apply to loaded exercises. Load more to check the next page.</Feedback>}
            {error && <Feedback tone="error">{error}</Feedback>}
            {waitingForFilter ? <p role="status">Checking completion…</p> : track.topics.map(t => {
                const group = visible.filter(r => r.topicId === t.id);
                return group.length > 0 && <div className="group" key={t.id}><h3>{t.title}</h3>
                    {group.map(r => {
                        const status = stats.get(r.id) ?? 'unattempted';
                        const StatusIcon = status === 'solved' ? Check : status === 'attempted' ? CircleDot : Circle;
                        return <div className="problem-row" key={r.id}>
                            {progress && <span role="img" aria-label={status} className="solve-indicator"><StatusIcon size={15} aria-hidden="true" /></span>}
                            <Link href={exerciseHref(r.slug, track.slug, map, filters, context)}>{r.title} <ArrowUpRight size={15} aria-hidden="true" /></Link>
                            <Difficulty level={r.difficulty} />
                        </div>;
                    })}
                </div>;
            })}
            {!waitingForFilter && !visible.length && <EmptyState title={rows.nextCursor ? 'No matches loaded yet.' : 'No matching exercises.'}
                action={<Link href={trackHref(track.slug, map, {}, context)}>Clear exercise filters</Link>} />}
            {rows.nextCursor && <Button disabled={loading} onClick={() => void more()}>Load more exercises</Button>}
        </section>
    </section>;
}
