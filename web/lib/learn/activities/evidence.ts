// Storage is untrusted. Only reconstruct known fields for current content.
export type Registry = {
    items: Record<string, [version: number, concept: string, category: string]>;
    modules: Record<string, string[]>;
    stamps: Record<string, string>;
    mistakes: Record<string, string[]>;
};

export type Entry = {
    version: number; concept: string; category: string;
    first: boolean; latest: boolean; missed: boolean; hints: boolean; firstHint: boolean;
    attempts: number; time: number; mistake?: string;
};
export type Run = {
    stamp: string; cursor: string;
    answers: Record<string, number[]>;
    hints: Record<string, number>;
};
export type Evidence = { schema: 1; entries: Record<string, Entry>; runs: Record<string, Run> };

export function empty(): Evidence {
    return { schema: 1, entries: {}, runs: {} };
}

export async function storageKey(owner: string) {
    const prefix = 'fieldwork:practice:';
    if (!owner) return prefix + 'guest';
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(prefix + owner));
    return prefix + Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, '0')).join('');
}

function object(value: unknown): value is Record<string, unknown> {
    return !!value && typeof value === 'object' && !Array.isArray(value);
}

function integer(value: unknown, max: number, min = 0): value is number {
    return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;
}

export function readEvidence(raw: string | null, registry: Registry): Evidence {
    const data = empty();
    if (!raw || raw.length > 65536) return data;
    let record: unknown;
    try { record = JSON.parse(raw); } catch { return data; }
    if (!object(record) || record.schema !== 1) return data;
    if (object(record.entries)) for (const [id, [version, concept, category]] of Object.entries(registry.items)) {
        const entry = record.entries[id];
        if (!object(entry) || entry.version !== version || entry.concept !== concept || entry.category !== category) continue;
        const { first, latest, missed, hints, firstHint, attempts, time, mistake } = entry;
        if (typeof first !== 'boolean' || typeof latest !== 'boolean' || typeof hints !== 'boolean'
            || typeof firstHint !== 'boolean' || typeof missed !== 'boolean' || !integer(attempts, 999, 1)
            || !integer(time, 8640000000000000) || (firstHint && !hints) || ((!first || !latest) && !missed)
            || (attempts === 1 && (first !== latest || hints !== firstHint || missed === first))) continue;
        data.entries[id] = { version, concept, category, first, latest, missed, hints, firstHint, attempts, time };
        if (typeof mistake === 'string' && registry.mistakes[id]?.includes(mistake)) data.entries[id].mistake = mistake;
    }
    if (object(record.runs)) for (const [module, ids] of Object.entries(registry.modules)) {
        const run = record.runs[module];
        const stamp = registry.stamps[module];
        if (!object(run) || run.stamp !== stamp || typeof run.cursor !== 'string' || !ids.includes(run.cursor)
            || !object(run.answers) || !object(run.hints)) continue;
        const clean: Run = { stamp, cursor: run.cursor, answers: {}, hints: {} };
        for (const id of ids) {
            const answer = run.answers[id], hints = run.hints[id];
            // Each widget rechecks the exact shape and indices with its own validator.
            if (Array.isArray(answer) && answer.length > 0 && answer.length <= 6 && answer.every(n => integer(n, 9)))
                clean.answers[id] = answer;
            if (integer(hints, 3, 1)) clean.hints[id] = hints;
        }
        data.runs[module] = clean;
    }
    return data;
}

export function submit(data: Evidence, registry: Registry, id: string, correct: boolean, assisted: boolean,
    time: number, misconception?: string): Evidence {
    const [version, concept, category] = registry.items[id];
    const old = data.entries[id];
    const entry: Entry = {
        version, concept, category, first: old?.first ?? correct, latest: correct,
        missed: old?.missed || !correct, hints: old?.hints || assisted, firstHint: old?.firstHint ?? assisted,
        attempts: Math.min(999, (old?.attempts ?? 0) + 1), time,
    };
    const mistake = misconception ?? old?.mistake;
    if (mistake && registry.mistakes[id]?.includes(mistake)) entry.mistake = mistake;
    return { ...data, entries: { ...data.entries, [id]: entry } };
}

export function restart(data: Evidence, module: string) {
    const runs = { ...data.runs };
    delete runs[module];
    return { ...data, runs };
}
