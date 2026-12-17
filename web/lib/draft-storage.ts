// Storage can be blocked by privacy settings or fail mid-session due to quota.
export function readTab(key: string) {
    try { return sessionStorage.getItem(key); }
    catch { return undefined; }
}

export function writeTab(key: string, value: string | null) {
    try {
        if (value === null) sessionStorage.removeItem(key);
        else sessionStorage.setItem(key, value);
        return true;
    } catch { return false; }
}

export function requestKey(raw: string | null, body: string) {
    if (raw === null) return crypto.randomUUID();
    // Never mint a second key when we cannot identify the result of a previous request.
    try {
        const record = JSON.parse(raw);
        if (typeof record?.body !== 'string' || typeof record.key !== 'string' ||
            !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(record.key)) return;
        return record.body === body ? record.key : crypto.randomUUID();
    } catch { return; }
}
