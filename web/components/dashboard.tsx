'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowRight, Braces, History, Layers3, Map as MapIcon, UserRound } from 'lucide-react';
import { api } from '@/lib/api';
import type { HistoryRow, Page, Progress, Row, TrackSummary } from '@/lib/types';
import { exerciseHref, trackHref } from '@/lib/workflow';
import { attemptTone } from './results';
import { Login, useSession } from './session';
import { Badge, Button, Card, Difficulty, EmptyState, Feedback, LoadingState, ProgressMeter, SectionHeader } from './ui';

type Catalog = {
    tracks: Page<TrackSummary> | null;
    featured?: TrackSummary;
    exercises: Page<Row> | null;
};

function useLearnerData<T>(path: string | null) {
    const [data, setData] = useState<T | null>(null);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        if (!path) return;
        const controller = new AbortController();
        api<T>(path, { signal: controller.signal })
            .then(({ value }) => setData(value))
            .catch(() => { if (!controller.signal.aborted) setFailed(true); });
        return () => controller.abort();
    }, [path]);
    return { data, failed };
}

function RecentActivity({ exercises, featured }: Pick<Catalog, 'exercises' | 'featured'>) {
    const { data, failed } = useLearnerData<Page<HistoryRow>>('/me/executions?limit=1');
    const latest = data?.items[0];
    const row = exercises?.items.find(item => item.id === latest?.problemId);
    return <Card className="dashboard-side">
        <h2><History size={19} aria-hidden="true" /> Recent activity</h2>
        {failed ? <Feedback tone="error">Activity is unavailable.</Feedback>
            : !data ? <LoadingState>Loading activity…</LoadingState>
            : !latest ? <p>Your first sample run or submission will appear here.</p>
            : <div>
                <Link className="action-link" href={row && featured ? exerciseHref(row.slug, featured.slug, false, {})
                    : '/exercises/' + encodeURIComponent(latest.problemSlug)}>
                    Reopen {row?.title ?? latest.problemSlug} <ArrowRight size={15} aria-hidden="true" />
                </Link>
                <p>{latest.mode === 'sample' ? 'Sample run' : 'Submission'} · <time dateTime={latest.createdAt}>
                    {new Date(latest.createdAt).toLocaleString()}</time></p>
                <Badge tone={attemptTone(latest.verdict)}>{latest.verdict?.replaceAll('_', ' ') ?? latest.state}</Badge>
            </div>}
        <Link className="action-link" href="/me/history">View history <ArrowRight size={15} aria-hidden="true" /></Link>
    </Card>;
}

function Recommendation({ track, exercises, progress, signed }: {
    track: TrackSummary;
    exercises: Page<Row> | null;
    progress: Progress | null;
    signed: boolean;
}) {
    if (!exercises) return <Feedback tone="error">Practice suggestions are unavailable. <Link href="/">Browse practice</Link></Feedback>;
    const solved = new Set(progress?.items.filter(item => item.status === 'solved').map(item => item.problemId));
    const next = exercises.items.find(item => !solved.has(item.id));
    const complete = progress && progress.total > 0 && progress.solved === progress.total;

    return <Card className="dashboard-practice">
        <div className="eyebrow"><Braces size={18} aria-hidden="true" /> {complete ? 'Track complete' : 'Recommended practice'}</div>
        {next && !complete ? <>
            <h2>{next.title}</h2>
            <div className="meta">{track.title} <Difficulty level={next.difficulty} /></div>
            <Link className="button primary" href={exerciseHref(next.slug, track.slug, false, {})}>
                {signed ? 'Open exercise' : 'Start practice'} <ArrowRight size={16} aria-hidden="true" />
            </Link>
        </> : <>
            <h2>{track.title}</h2>
            <p>{complete ? 'You’ve solved every exercise in this track.' : 'Browse the track to choose your next exercise.'}</p>
            <Link className="button" href={trackHref(track.slug, false, {})}>{complete ? 'Review track' : 'Browse track'}</Link>
        </>}
    </Card>;
}

export function Dashboard(props: Catalog) {
    const { session, error, refresh } = useSession();
    if (!session && !error) return <LoadingState skeleton>Checking session…</LoadingState>;
    // Reset private data if the account or featured track changes.
    return <>
        {error && <Feedback tone="error">{error} <Button onClick={() => void refresh()}>Retry session</Button></Feedback>}
        <Overview key={JSON.stringify([session?.user?.id, props.featured?.slug])} {...props}
            signed={Boolean(session?.user)} guest={session?.user === null} />
    </>;
}

function Overview({ tracks, featured, exercises, signed, guest }: Catalog & { signed: boolean; guest: boolean }) {
    const { data: progress, failed } = useLearnerData<Progress>(signed && featured
        ? '/me/tracks/' + encodeURIComponent(featured.slug) + '/progress' : null);

    return <>
        <div className="dashboard-grid">
            {featured && (signed && !progress && !failed ? <LoadingState skeleton>Loading track progress…</LoadingState>
                : <Recommendation track={featured} exercises={exercises} progress={progress} signed={signed} />)}
            {guest && <Card className="dashboard-side">
                <h2><UserRound size={19} aria-hidden="true" /> Practice as a guest</h2>
                <p>Write Python in this tab. Sign in to save drafts and track solved exercises. Running code requires an available worker.</p>
                <Login>Sign in to save progress</Login>
            </Card>}
            {signed && <RecentActivity exercises={exercises} featured={featured} />}
        </div>
        <SectionHeader title="Learning tracks" meta={<Link className="action-link" href="/">Browse practice <ArrowRight size={15} aria-hidden="true" /></Link>} />
        {!tracks ? <Feedback tone="error">Learning tracks are unavailable. <Button onClick={() => location.reload()}>Try again</Button></Feedback>
            : !tracks.items.length ? <EmptyState title="No tracks have been published yet." />
            : <div className="catalog-list">
                {tracks.items.map(track => <Card className="track-card" key={track.slug}>
                    <div className="track-icon"><Layers3 aria-hidden="true" /></div>
                    <div className="track-info">
                        <h3><Link href={trackHref(track.slug, false, {})}>{track.title}</Link></h3>
                        <span className="meta">{track.problemCount} {track.problemCount === 1 ? 'exercise' : 'exercises'}</span>
                        {track.slug === featured?.slug && failed && <Feedback tone="error">Track progress is unavailable.</Feedback>}
                        {track.slug === featured?.slug && progress && <ProgressMeter value={progress.solved} total={progress.total} label="solved" />}
                    </div>
                    <div className="card-foot">
                        <Link className="action-link" href={trackHref(track.slug, true, {})}><MapIcon size={16} aria-hidden="true" /> View roadmap</Link>
                        <Link className="button" href={trackHref(track.slug, false, {})}>Open track <ArrowRight size={15} aria-hidden="true" /></Link>
                    </div>
                </Card>)}
            </div>}
    </>;
}
