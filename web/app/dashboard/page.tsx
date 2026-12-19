import { labOutline } from '@/lib/learn/labs';
import { Suspense } from 'react';
import { LearningLink, LabLink } from '@/components/learn/progress';
import { foundations, outline } from '@/lib/learn/foundations';
import Link from 'next/link';
import { Compass } from 'lucide-react';
import { Dashboard } from '@/components/dashboard';
import { LoadingState, PageHeader } from '@/components/ui';
import { published } from '@/lib/server';
import type { Page, Row, TrackSummary } from '@/lib/types';
import { problemQuery } from '@/lib/workflow';
import './dashboard.css';

async function PracticeOverview() {
    // Bound the preview to one catalog page and one page of exercises in catalog order.
    const tracks = await published<Page<TrackSummary>>('/tracks?limit=4').catch(() => null);
    const featured = tracks?.items.find(track => track.problemCount > 0);
    const exercises = featured
        ? await published<Page<Row>>(problemQuery(featured.slug, {})).catch(() => null)
        : null;

    return <Dashboard tracks={tracks} featured={featured} exercises={exercises} />;
}

export default function DashboardPage() {
    return <section className="dashboard">
        <PageHeader title="Learning dashboard" action={
            <Link className="button" href="/explore"><Compass size={16} aria-hidden="true" /> Explore domains</Link>
        } />
        <LearningLink course={outline} title={foundations.title} />
        <LabLink course={labOutline} />
        <nav className="practice-shortcuts" aria-label="Learning activities">
            <Link prefetch={false} href="/explore/curriculum">Browse the curriculum</Link>
            <Link prefetch={false} href="/learn/review#practice">Practice a concept</Link>
            <Link prefetch={false} href="/learn/review#history">Review previous mistakes</Link>
            <Link prefetch={false} href="/learn/review#modules">Continue a module assessment</Link>
        </nav>
        <Suspense fallback={<LoadingState skeleton>Loading practice…</LoadingState>}>
            <PracticeOverview />
        </Suspense>
    </section>;
}
