import type { ReactNode } from 'react';
import { EvidenceProvider } from '@/components/learn/evidence';
import { registry } from '@/lib/learn/activities/catalog';
import './learn.css';
import './activities.css';

export default function LearnLayout({ children }: { children: ReactNode }) {
    return <section className="learn"><EvidenceProvider registry={registry}>{children}</EvidenceProvider></section>;
}
