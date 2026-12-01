import type { ReactNode } from 'react';
import { Shell } from '@/components/shell';
import { SessionProvider } from '@/components/session';
import './style.css';
export const metadata = { title: 'Fieldwork · Coding practice', description: 'An original coding practice workspace.' };
export default function Layout({ children }: {
    children: ReactNode;
}) { return <html lang="en"><body><SessionProvider><Shell>{children}</Shell></SessionProvider></body></html>; }
