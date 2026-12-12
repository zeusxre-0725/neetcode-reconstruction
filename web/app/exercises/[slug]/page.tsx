import Link from 'next/link';
import { published } from '@/lib/server';
import type { Problem } from '@/lib/types';
import { exerciseBackLink, type SearchParams } from '@/lib/workflow';
import './workspace.css';
import { Workspace } from '@/components/workspace';

export default async function Exercise({ params, searchParams }: {
    params: Promise<{ slug: string }>;
    searchParams: Promise<SearchParams>;
}) {
    const { slug } = await params, back = exerciseBackLink(await searchParams);
    const problem = await published<Problem>('/problems/' + encodeURIComponent(slug));
    return <section className="exercise-page">
        <Workspace key={problem.revisionId} problem={problem}
            back={<Link href={back.href} className="back">← {back.label}</Link>} />
    </section>;
}
