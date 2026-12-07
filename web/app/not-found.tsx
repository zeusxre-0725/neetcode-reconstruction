import Link from 'next/link';
import { PageHeader } from '@/components/ui';

export default function Missing() {
    return <section className="page-state"><PageHeader title="Page unavailable" />
        <Link className="button" href="/">Return to practice library</Link>
    </section>;
}
