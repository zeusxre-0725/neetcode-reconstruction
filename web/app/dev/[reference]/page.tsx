import { notFound } from 'next/navigation';
import { Badge, Button, Card, EmptyState, Feedback, Input, LoadingState, PageHeader, ProgressMeter, SectionHeader, Select } from '@/components/ui';
import './reference.css';

// Resolve the development path at the router boundary, before the app streams its loading UI.
export const dynamicParams = false;

export function generateStaticParams() {
    return process.env.NODE_ENV === 'development' ? [{ reference: 'components' }] : [];
}

const feedback = {
    info: 'Choose a status and preview it here.',
    success: 'Your draft was saved.',
    warning: 'The saved version changed in another tab.',
    error: 'The service is temporarily unavailable.',
} as const;

export default async function ComponentReference({ searchParams }: {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
    if (process.env.NODE_ENV !== 'development') notFound();
    const query = await searchParams;
    const tone = typeof query.status === 'string' && Object.hasOwn(feedback, query.status)
        ? query.status as keyof typeof feedback : 'info';
    const label = typeof query.label === 'string' ? query.label.slice(0, 40) : '';
    return <section className="component-reference">
        <PageHeader title="Component reference"><p>Use Appearance to compare themes. Change the status below to inspect its feedback.</p></PageHeader>
        <SectionHeader title="Typography and color" />
        <Card className="reference-card">
            <h3>Topic heading</h3>
            <p>Body text explains a concept. <small>Supporting text adds context.</small></p>
            <code>problem.revisionId</code>
            <ul className="reference-palette" aria-label="Semantic colors">
                {['bg', 'surface', 'surface-muted', 'text', 'text-muted', 'accent'].map(token =>
                    <li key={token}><span aria-hidden="true" style={{ backgroundColor: 'var(--' + token + ')' }} /> <code>{token}</code></li>)}
            </ul>
            <div className="reference-samples">
                <Badge>Neutral</Badge><Badge tone="info">Information</Badge><Badge tone="success">Success</Badge>
                <Badge tone="warning">Warning</Badge><Badge tone="error">Error</Badge>
            </div>
        </Card>
        <SectionHeader title="Controls and feedback" />
        <Card className="reference-card">
            <form action="/dev/components" className="reference-form">
                <label>Badge label<Input name="label" defaultValue={label} maxLength={40} placeholder="Optional label" /></label>
                <label>Status<Select name="status" defaultValue={tone}>
                    {Object.keys(feedback).map(key => <option key={key} value={key}>{key}</option>)}
                </Select></label>
                <Button type="submit" variant="primary">Preview</Button>
                <Button type="button" disabled>Disabled</Button>
            </form>
            {label && <Badge tone={tone}>{label}</Badge>}
            <Feedback tone={tone}>{feedback[tone]}</Feedback>
            <ProgressMeter value={2} total={5} label="Example progress" />
        </Card>
        <SectionHeader title="Loading and empty states" />
        <div className="reference-grid"><LoadingState skeleton>Loading exercises…</LoadingState>
            <EmptyState title="No matching exercises">Try another topic or difficulty.</EmptyState></div>
    </section>;
}
