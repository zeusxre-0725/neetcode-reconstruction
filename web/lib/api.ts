export class ApiError extends Error {
    status: number;
    code: string;
    constructor(status: number, code: string, message: string) { super(message); this.status = status; this.code = code; }
}
export async function readResponse<T>(r: Response): Promise<T> {
    if (!r.ok) {
        const body = await r.json().catch(() => null);
        throw new ApiError(r.status, body?.error?.code ?? 'request_failed', body?.error?.message ?? 'Request failed (HTTP ' + r.status + ').');
    }
    return r.status === 204 ? undefined as T : await r.json();
}
export async function api<T>(path: string, options: RequestInit = {}) {
    const response = await fetch('/api/v1' + path, { ...options, cache: 'no-store' });
    return { value: await readResponse<T>(response), etag: response.headers.get('etag'), retry: Number(response.headers.get('retry-after')) || 1 };
}

// The upstream message and browser exceptions can contain internal diagnostics.
export function errorMessage(e: unknown) {
    if (!(e instanceof ApiError)) return 'Unable to reach the service. Check your connection and try again.';
    if (e.status === 401) return 'Your session has expired. Sign in again to continue.';
    if (e.status === 403) return 'Your session could not be verified. Refresh before trying again.';
    if (e.status === 429) return 'Too many requests. Wait before trying again.';
    switch (e.code) {
        case 'auth_unavailable': return 'Sign-in is temporarily unavailable.';
        case 'judge_unavailable': return 'No isolated worker is ready. Keep your draft and try again later.';
        case 'source_too_large': return 'The Python draft exceeds 32 KiB.';
        case 'revision_changed': return 'A newer exercise revision is available. Save your draft and reopen the exercise.';
        case 'idempotency_conflict': return 'Check your attempt history before trying again.';
        case 'not_found': return 'This item is unavailable.';
        case 'invalid_input': return 'Check the values and try again.';
        default: return 'The service is temporarily unavailable. Try again later.';
    }
}
