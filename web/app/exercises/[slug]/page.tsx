import Link from 'next/link';
import { published } from '@/lib/server';
import type { Problem } from '@/lib/types';
import { Workspace } from '@/components/workspace';
export default async function Exercise({ params, searchParams }: {
    params: Promise<{
        slug: string;
    }>;
    searchParams: Promise<{
        track?: string;
    }>;
}) {
    const { slug } = await params, { track } = await searchParams;
    const problem = await published<Problem>('/problems/' + encodeURIComponent(slug));
    return <section><Link href={track ? '/tracks/' + encodeURIComponent(track) : '/'} className="back">← {track ? 'Back to track' : 'Practice library'}</Link>
  <div className="eyebrow">Exercise workspace</div><div className="title-line exercise-title"><h1>{problem.title}</h1><span className={'pill ' + problem.difficulty}>{problem.difficulty}</span></div><Workspace key={problem.revisionId} problem={problem}/></section>;
}
