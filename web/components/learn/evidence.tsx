'use client';

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { empty, readEvidence, restart, storageKey, submit, type Evidence, type Registry, type Run } from '@/lib/learn/activities/evidence';
import { useSession } from '../session';

type State = { owner: string | null; data: Evidence; key?: string };
type Actions = {
    ready: boolean;
    record: (id: string, correct: boolean, hints?: number, mistake?: string, module?: string, answer?: number[]) => void;
    visit: (module: string, id: string, hints?: number) => void;
    reset: (module?: string) => void;
};
const Context = createContext<(State & Actions) | null>(null);
export function useEvidence() { return useContext(Context)!; }

export function EvidenceProvider({ registry, children }: { registry: Registry; children: ReactNode }) {
    const { session, error } = useSession();
    const owner = error || !session ? null : session.user === null ? '' : session.user.id || null;
    const [snapshot, set] = useState<State>();
    const latest = useRef<State | undefined>(undefined);
    function publish(state: State) {
        latest.current = state;
        set(state);
    }
    useEffect(() => {
        let active = true;
        const memory = { owner, data: empty() };
        if (owner === null) {
            if (error || session) publish(memory);
            return;
        }
        function refresh(key: string) {
            try { publish({ owner, key, data: readEvidence(localStorage.getItem(key), registry) }); }
            catch { publish(memory); }
        }
        function sync(event: StorageEvent) {
            const key = latest.current?.key;
            if (key && (!event.key || event.key === key)) refresh(key);
        }
        void storageKey(owner).then(key => {
            if (!active) return;
            refresh(key);
            window.addEventListener('storage', sync);
        }).catch(() => { if (active) publish(memory); });
        return () => { active = false; window.removeEventListener('storage', sync); };
    }, [owner, registry, error, session]);

    const ready = snapshot?.owner === owner;
    const current = ready ? snapshot! : { owner, data: empty() };
    function update(fn: (data: Evidence) => Evidence, remove = false) {
        const state = latest.current;
        if (!ready || !state || state.owner !== owner) return;
        const { key } = state;
        if (key) {
            try {
                const data = fn(readEvidence(localStorage.getItem(key), registry));
                if (remove) localStorage.removeItem(key);
                else localStorage.setItem(key, JSON.stringify(data));
                publish({ owner, key, data });
                return;
            } catch { /* Continue in memory without falling back to guest storage. */ }
        }
        publish({ owner, data: fn(state.data) });
    }
    function patch(data: Evidence, module: string, id: string, hints?: number, answer?: number[]) {
        const run: Run = data.runs[module] ?? { cursor: id, stamp: registry.stamps[module], answers: {}, hints: {} };
        const next = { ...run, cursor: id };
        if (hints) next.hints = { ...run.hints, [id]: hints };
        if (answer) next.answers = { ...run.answers, [id]: answer };
        return { ...data, runs: { ...data.runs, [module]: next } };
    }
    const actions: Actions = {
        ready,
        record: (id, correct, hints, mistake, module, answer) => update(data => {
            const next = submit(data, registry, id, correct, !!hints, Date.now(), mistake);
            return module ? patch(next, module, id, hints, answer) : next;
        }),
        visit: (module, id, hints) => update(data => patch(data, module, id, hints)),
        reset: module => update(data => module ? restart(data, module) : empty(), !module),
    };
    return <Context.Provider value={{ ...current, ...actions }}>{children}</Context.Provider>;
}

export function StorageNotice() {
    const { ready, key, owner } = useEvidence();
    return <p className="meta" role="status">{!ready ? 'Opening local practice…' : key
        ? (owner ? 'Account practice on this browser only.' : 'Guest practice on this browser only.')
        : 'Practice is available in memory. Changes and resets cannot be saved on this browser.'}</p>;
}
