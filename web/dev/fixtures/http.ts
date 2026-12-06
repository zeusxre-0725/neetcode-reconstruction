import { createHash } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Page } from '../../lib/types.ts';

const errors = {
    not_found: [404, 'Resource unavailable.'],
    invalid_input: [422, 'One or more request parameters are invalid.'],
    invalid_cursor: [400, 'Invalid cursor for this request.'],
    catalog_unavailable: [503, 'The catalog is temporarily unavailable.'],
    auth_unavailable: [503, 'Sign-in is temporarily unavailable.'],
    invalid_login: [400, 'This sign-in attempt could not be verified. Start sign-in again.'],
    sign_in_required: [401, 'Sign in to use this feature.'],
    csrf_failed: [403, 'Refresh your session before retrying this change.'],
    source_too_large: [413, 'The Python draft exceeds 32 KiB.'],
    precondition_required: [428, 'Request unavailable.'],
    draft_conflict: [412, 'The saved draft changed. Compare both versions before saving.'],
    idempotency_conflict: [409, 'This request key was already used for a different attempt.'],
    revision_changed: [409, 'A newer exercise revision is available. Save your draft and reopen the exercise.'],
    quota_exceeded: [429, 'A run is pending or your run limit was reached. Try again shortly.'],
    judge_unavailable: [503, 'No isolated worker is ready. Your draft is still available.'],
} as const;

export class FixtureError extends Error {
    code: keyof typeof errors;
    constructor(code: keyof typeof errors) {
        super(errors[code][1]);
        this.code = code;
    }
}

export function fail(code: keyof typeof errors): never {
    throw new FixtureError(code);
}

export function sendError(response: ServerResponse, error: FixtureError, requestId: string) {
    const [status, message] = errors[error.code];
    if (error.code === 'judge_unavailable') response.setHeader('Retry-After', '5');
    if (error.code === 'quota_exceeded') response.setHeader('Retry-After', '60');
    json(response, { error: { code: error.code, message, requestId } }, status);
}

export function json(response: ServerResponse, data: unknown, status = 200) {
    response.writeHead(status, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify(data));
}

export function publicRead(request: IncomingMessage, response: ServerResponse, data: unknown) {
    const tag = '"' + createHash('sha256').update(JSON.stringify(data)).digest('hex') + '"';
    response.setHeader('ETag', tag);
    response.setHeader('Cache-Control', 'public, no-cache');
    const tags = request.headers['if-none-match']?.split(',').map(tag => tag.trim().replace(/^W\//, ''));
    if (tags?.includes(tag) || tags?.includes('*')) {
        response.writeHead(304);
        response.end();
        return;
    }
    json(response, data);
}

// The cursor binds the last visible item to this route and filter set. The
// in-memory catalog never changes, and new history rows prepend to the list.
export function page<T>(rows: T[], key: (row: T) => string, url: URL): Page<T> {
    const limit = Number(url.searchParams.get('limit') ?? '25');
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) fail('invalid_input');
    const filters = new URLSearchParams(url.search);
    for (const field of ['limit', 'cursor']) filters.delete(field);
    filters.sort();
    function cursor(row: T) {
        return createHash('sha256').update(JSON.stringify([url.pathname, filters.toString(), key(row)])).digest('base64url');
    }
    const after = url.searchParams.get('cursor');
    const start = after === null ? 0 : rows.findIndex(row => cursor(row) === after) + 1;
    if (after !== null && !start) fail('invalid_cursor');
    const items = rows.slice(start, start + limit);
    return { items, nextCursor: start + limit < rows.length ? cursor(items[items.length - 1]) : null };
}

export async function readInput(request: IncomingMessage, fields: string[]) {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of request.iterator({ destroyOnReturn: false })) {
        const bytes = Buffer.from(chunk);
        size += bytes.length;
        if (size > 256 * 1024) fail('source_too_large');
        chunks.push(bytes);
    }
    let parsed: unknown;
    try { parsed = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
    catch { fail('invalid_input'); }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) ||
        Object.keys(parsed).some(key => !fields.includes(key))) fail('invalid_input');
    return parsed as Record<string, unknown>;
}

export function sourceText(value: unknown) {
    if (typeof value !== 'string' || value.includes('\0')) fail('invalid_input');
    if (Buffer.byteLength(value) > 32768) fail('source_too_large');
    return value;
}

export function uuid(value: unknown) {
    if (typeof value !== 'string' || !/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(value)) fail('invalid_input');
    return value.toLowerCase();
}

export function fixtureId(sequence: number) {
    return '00000000-0000-4000-8000-' + String(sequence).padStart(12, '0');
}
