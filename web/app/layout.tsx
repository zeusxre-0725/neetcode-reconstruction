import type { ReactNode } from 'react';
import { Shell } from '@/components/shell';
import { SessionProvider } from '@/components/session';
import './style.css';
import { fixtureOrigin } from '@/lib/upstream';
import { origin } from '@/lib/server';
export const metadata = { title: 'Fieldwork · Coding practice', description: 'An original coding practice workspace.' };
export default function Layout({ children }: {
    children: ReactNode;
}) { return <html lang="en"><body>{origin() === fixtureOrigin && <aside className="fixture-banner">Development mock API · Synthetic data</aside>}<SessionProvider><Shell>{children}</Shell></SessionProvider></body></html>; }
