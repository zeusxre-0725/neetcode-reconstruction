'use client';
import Link from 'next/link';
import { Button, Feedback, PageHeader } from '@/components/ui';

export default function ErrorPage() {
    return <section className="page-state"><PageHeader title="Workspace unavailable" />
        <Feedback tone="error">The service could not load this page.</Feedback>
        <div><Button onClick={() => window.location.reload()}>Try again</Button>{' '}
            <Link className="button primary" href="/learn">Open lessons</Link></div>
    </section>;
}
