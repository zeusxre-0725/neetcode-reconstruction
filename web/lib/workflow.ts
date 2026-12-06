import type { Problem } from './types';

export type SearchParams = Record<string, string | string[] | undefined>;
export type Filters = {
    q?: string;
    topic?: string;
    difficulty?: string;
};
const filterKeys = ['q', 'topic', 'difficulty'] as const;

export function trackFilters(params: SearchParams): Filters {
    const filters: Filters = {};
    for (const key of ['q', 'topic'] as const) {
        const value = params[key];
        const maxLength = key === 'q' ? 200 : 80;
        if (typeof value === 'string' && value && !value.includes('\0') && [...value].length <= maxLength)
            filters[key] = value;
    }
    if (params.difficulty === 'easy' || params.difficulty === 'medium' || params.difficulty === 'hard')
        filters.difficulty = params.difficulty;
    return filters;
}

function filterQuery(filters: Filters) {
    const query = new URLSearchParams();
    for (const key of filterKeys) {
        const value = filters[key];
        if (value)
            query.set(key, value);
    }
    return query;
}

function withQuery(path: string, query: URLSearchParams) {
    return path + (query.size ? '?' + query : '');
}

export function problemQuery(slug: string, filters: Filters, cursor?: string) {
    const query = filterQuery(filters);
    if (cursor)
        query.set('cursor', cursor);
    return withQuery('/tracks/' + encodeURIComponent(slug) + '/problems', query);
}

export function trackHref(slug: string, map: boolean, filters: Filters) {
    return withQuery('/tracks/' + encodeURIComponent(slug) + (map ? '/map' : ''), filterQuery(filters));
}

export function exerciseHref(slug: string, track: string, map: boolean, filters: Filters) {
    const query = filterQuery(filters);
    query.set('track', track);
    if (map)
        query.set('view', 'map');
    return withQuery('/exercises/' + encodeURIComponent(slug), query);
}

export function exerciseBackLink(params: SearchParams) {
    const { track, view } = params;
    // Construct a local track route from a published slug, including for legacy ?track= links.
    if (typeof track !== 'string' || track.length > 80 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(track))
        return { href: '/', label: 'Practice library' };
    const map = view === 'map';
    return { href: trackHref(track, map, trackFilters(params)), label: map ? 'Back to roadmap' : 'Back to track' };
}

export function sampleLabel(caseId: string, examples?: Problem['examples']) {
    const index = examples?.findIndex(example => example.id === caseId) ?? -1;
    return index < 0 ? 'Selected sample' : 'Selected example ' + (index + 1);
}

export function draftHeaders(etag: string | null): Record<string, string> {
    return etag ? { 'If-Match': etag } : { 'If-None-Match': '*' };
}
export function executionRequest(mode: 'sample' | 'submit', revisionId: string, language: string, source: string, example: string) {
    const common = { mode, revisionId, language, source };
    return mode === 'sample' ? { ...common, sampleCaseIds: [example] } : common;
}
