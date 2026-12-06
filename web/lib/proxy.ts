import { boundedBody } from './bounded-body.ts';
import { fixtureCsrfToken, fixtureOrigin, fixtureRequestHeaders } from './upstream.ts';
export async function forward(request: Request, segments: string[], origin: string, send: typeof fetch = fetch) {
    const url = new URL(request.url);
    if (segments.some(part => part === "." || part === ".." || part.includes("/")))
        return new Response(null, { status: 400 });
    const path = segments.map(encodeURIComponent).join('/');
    const fixture = origin === fixtureOrigin;
    const csrfToken = request.headers.get('x-csrf-token');
    // Each mode accepts only its own kind of write token.
    if (csrfToken && fixture !== (csrfToken === fixtureCsrfToken))
        return Response.json({ error: { code: 'csrf_failed', message: 'Invalid request token.', requestId: crypto.randomUUID() } }, { status: 403 });
    const headers = new Headers(fixture ? fixtureRequestHeaders : undefined);
    for (const name of ['accept', 'content-type', 'cookie', 'origin', 'if-match', 'if-none-match', 'idempotency-key', 'x-csrf-token']) {
        const value = request.headers.get(name);
        if (value && !(fixture && name === 'cookie'))
            headers.set(name, value);
    }
    let upstream: Response;
    try {
        upstream = await send(origin + '/api/v1/' + path + url.search, { method: request.method, headers,
            body: ['POST', 'PUT', 'PATCH'].includes(request.method) ? await boundedBody(request.body) : undefined, redirect: 'manual', cache: 'no-store' });
    }
    catch (e) {
        const tooLarge = e instanceof RangeError;
        return Response.json({ error: { code: tooLarge ? 'source_too_large' : 'service_unavailable', message: tooLarge ? 'Request too large.' : 'The API is temporarily unavailable.', requestId: crypto.randomUUID() } }, { status: tooLarge ? 413 : 503, headers: { 'cache-control': 'private, no-store' } });
    }
    const out = new Headers();
    for (const name of ['content-type', 'cache-control', 'etag', 'retry-after', 'location', 'vary', 'referrer-policy']) {
        const value = upstream.headers.get(name);
        if (value)
            out.set(name, value);
    }
    for (const cookie of fixture ? [] : upstream.headers.getSetCookie())
        out.append('set-cookie', cookie);
    return new Response(upstream.body, { status: upstream.status, headers: out });
}
