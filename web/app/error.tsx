'use client';
import { Button, Feedback, PageHeader } from '@/components/ui';

export default function ErrorPage({ reset }: { reset: () => void }) {
    return <section className="page-state"><PageHeader title="Workspace unavailable" />
        <Feedback tone="error">The service could not load this page.</Feedback>
        <Button onClick={reset}>Try again</Button>
    </section>;
}
