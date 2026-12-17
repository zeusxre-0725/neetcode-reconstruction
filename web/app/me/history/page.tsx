import Link from 'next/link';
import { exerciseBackLink, type SearchParams } from '@/lib/workflow';
import { History } from '@/components/history';
import { PageHeader } from '@/components/ui';

export default async function HistoryPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
    const back = exerciseBackLink(await searchParams);
    return <section className="history-page">
        {back.href !== '/' && <Link href={back.href} className="back"><span aria-hidden="true">← </span>{back.label}</Link>}
        <PageHeader eyebrow="Learner workspace" title="My history" /><History /></section>;
}
