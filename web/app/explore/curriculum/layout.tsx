import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import './curriculum.css';

export const metadata = { title: 'Curriculum · Fieldwork' };

export default function Layout({ children }: { children: ReactNode }) {
    return <section className="cm">
        <Link className="action-link" prefetch={false} href="/explore"><ArrowLeft size={16} aria-hidden="true" /> Explore</Link>
        {children}
    </section>;
}
