import Link from 'next/link';
import { published } from '@/lib/server';
import type { Problem } from '@/lib/types';
import { exerciseBackLink, exerciseHistoryHref, type SearchParams } from '@/lib/workflow';
import './workspace.css';
import { Workspace } from '@/components/workspace';

export default async function Exercise({ params, searchParams }: {
    params: Promise<{ slug: string }>;
    searchParams: Promise<SearchParams>;
}) {
    const { slug } = await params, query = await searchParams, back = exerciseBackLink(query);
    const problem = await published<Problem>('/problems/' + encodeURIComponent(slug));
    return <section className="exercise-page">
        <Workspace key={problem.revisionId} problem={problem} historyHref={exerciseHistoryHref(query)}
            back={<Link href={back.href} className="back"><span aria-hidden="true">← </span>{back.label}</Link>} />
    </section>;
}
