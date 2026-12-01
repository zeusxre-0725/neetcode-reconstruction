export type Filters = {
    q?: string;
    topic?: string;
    difficulty?: string;
};
export function problemQuery(slug: string, filters: Filters, cursor?: string) {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(filters))
        if (value)
            query.set(key, value);
    if (cursor)
        query.set('cursor', cursor);
    return '/tracks/' + encodeURIComponent(slug) + '/problems' + (query.size ? '?' + query : '');
}
export function draftHeaders(etag: string | null): Record<string, string> {
    return etag ? { 'If-Match': etag } : { 'If-None-Match': '*' };
}
export function executionRequest(mode: 'sample' | 'submit', revisionId: string, language: string, source: string, example: string) {
    const common = { mode, revisionId, language, source };
    return mode === 'sample' ? { ...common, sampleCaseIds: [example] } : common;
}
