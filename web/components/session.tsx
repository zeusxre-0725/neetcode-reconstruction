'use client';
import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from 'react';
import { api, errorMessage } from '@/lib/api';
import type { Session } from '@/lib/types';
type State = {
    session: Session | null;
    error: string;
    refresh: () => Promise<void>;
    logout: () => Promise<void>;
};
const Context = createContext<State | null>(null);
export function SessionProvider({ children }: {
    children: ReactNode;
}) {
    const [session, set] = useState<Session | null>(null), [error, fail] = useState('');
    const refresh = useCallback(async () => { try {
        set((await api<Session>('/session')).value);
        fail('');
    }
    catch (e) {
        fail(errorMessage(e));
    } }, []);
    useEffect(() => { void refresh(); }, [refresh]);
    async function logout() {
        try {
            await api('/auth/logout', { method: 'POST', headers: { 'X-CSRF-Token': session?.csrfToken ?? '' } });
            for (const key of Object.keys(sessionStorage))
                if (key.startsWith('fieldwork:'))
                    sessionStorage.removeItem(key);
            window.location.assign('/');
        }
        catch (e) {
            fail(errorMessage(e));
        }
    }
    return <Context.Provider value={{ session, error, refresh, logout }}>{children}</Context.Provider>;
}
export function useSession() { return useContext(Context)!; }
export function Login({ children = 'Sign in' }: {
    children?: ReactNode;
}) {
    return <a className="button primary" href="/api/v1/auth/login" onClick={event => {
        // The backend currently accepts return paths for the practice routes only.
        if (location.pathname === '/dashboard' || location.pathname === '/explore' || location.pathname.startsWith('/explore/') ||
            location.pathname === '/learn' || location.pathname.startsWith('/learn/')) {
            event.currentTarget.href = '/api/v1/auth/login';
            return;
        }
        const destination = location.pathname + location.search;
        event.currentTarget.href = '/api/v1/auth/login?returnTo=' +
            encodeURIComponent(destination.length <= 2048 ? destination : location.pathname);
    }}>{children}</a>;
}
