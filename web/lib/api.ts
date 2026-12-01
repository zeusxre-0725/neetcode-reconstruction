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
export const errorMessage = (e: unknown) => e instanceof Error ? e.message : 'Unable to reach the service.';
