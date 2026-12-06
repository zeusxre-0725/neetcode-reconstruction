import Link from 'next/link';
import { published } from '@/lib/server';
import type { Problem } from '@/lib/types';
import { exerciseBackLink, type SearchParams } from '@/lib/workflow';
import { Workspace } from '@/components/workspace';
export default async function Exercise({ params, searchParams }: {
    params: Promise<{
        slug: string;
    }>;
    searchParams: Promise<SearchParams>;
}) {
    const { slug } = await params, back = exerciseBackLink(await searchParams);
    const problem = await published<Problem>('/problems/' + encodeURIComponent(slug));
    return <section><Link href={back.href} className="back">← {back.label}</Link>
  <div className="eyebrow">Exercise workspace</div><div className="title-line exercise-title"><h1>{problem.title}</h1><span className={'pill ' + problem.difficulty}>{problem.difficulty}</span></div><Workspace key={problem.revisionId} problem={problem}/></section>;
}
