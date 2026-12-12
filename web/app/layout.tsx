import type { ReactNode } from 'react';
import { cookies } from 'next/headers';
import { FlaskConical } from 'lucide-react';
import { readTheme, themeCookie } from '@/components/theme-preference';
import { Shell } from '@/components/shell';
import { SessionProvider } from '@/components/session';
import { fixtureOrigin } from '@/lib/upstream';
import { origin } from '@/lib/server';
import './style.css';
import './shell.css';

export const metadata = {
    title: 'Fieldwork · Computer science learning',
    description: 'Explore computer science domains, follow learning paths and practice programming.',
};

export default async function Layout({ children }: { children: ReactNode }) {
    const theme = readTheme((await cookies()).get(themeCookie)?.value);

    return (
        <html lang="en" data-theme={theme}>
            <body>
                {origin() === fixtureOrigin && (
                    <aside className="fixture-banner" aria-label="Development environment">
                        <FlaskConical size={13} aria-hidden="true" />
                        Development mock API · Synthetic data
                    </aside>
                )}
                <SessionProvider><Shell initialTheme={theme}>{children}</Shell></SessionProvider>
            </body>
        </html>
    );
}
