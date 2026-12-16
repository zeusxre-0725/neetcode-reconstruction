import type { Problem } from './types';

export type SearchParams = Record<string, string | string[] | undefined>;
export type Filters = {
    q?: string;
    topic?: string;
    difficulty?: string;
    completion?: 'unattempted' | 'attempted' | 'solved';
};
export type ExploreContext = {
    from: 'explore';
    search?: string;
    availability?: 'available' | 'planned';
    exploreCursor?: string;
};

export function exploreContext(params: SearchParams): ExploreContext | undefined {
    if (params.from !== 'explore') return;
    const context: ExploreContext = { from: 'explore' };
    const { search, availability, exploreCursor } = params;
    if (typeof search === 'string' && search && !search.includes('\0') && [...search].length <= 200)
        context.search = search;
    if (availability === 'available' || availability === 'planned')
        context.availability = availability;
    if (typeof exploreCursor === 'string' && /^[a-zA-Z0-9_-]{1,2048}$/.test(exploreCursor))
        context.exploreCursor = exploreCursor;
    return context;
}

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
    if (params.completion === 'unattempted' || params.completion === 'attempted' || params.completion === 'solved')
        filters.completion = params.completion;
    return filters;
}

function filterQuery(filters: Filters) {
    const query = new URLSearchParams();
    for (const key of ['q', 'topic', 'difficulty'] as const) {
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

function navigationQuery(filters: Filters, context?: ExploreContext) {
    const query = filterQuery(filters);
    if (filters.completion) query.set('completion', filters.completion);
    if (context) {
        for (const [key, value] of Object.entries(context)) {
            if (value) query.set(key, value);
        }
    }
    return query;
}

export function exploreHref(context: ExploreContext) {
    const query = new URLSearchParams();
    if (context.search) query.set('search', context.search);
    if (context.availability) query.set('availability', context.availability);
    if (context.exploreCursor) query.set('cursor', context.exploreCursor);
    return withQuery('/explore', query);
}

export function trackHref(slug: string, map: boolean, filters: Filters, context?: ExploreContext) {
    return withQuery('/tracks/' + encodeURIComponent(slug) + (map ? '/map' : ''), navigationQuery(filters, context));
}

export function exerciseHref(slug: string, track: string, map: boolean, filters: Filters, context?: ExploreContext) {
    const query = navigationQuery(filters, context);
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
    return { href: trackHref(track, map, trackFilters(params), exploreContext(params)), label: map ? 'Back to roadmap' : 'Back to track' };
}

export function exerciseHistoryHref(params: SearchParams) {
    if (exerciseBackLink(params).href === '/') return '/me/history';
    const query = navigationQuery(trackFilters(params), exploreContext(params));
    query.set('track', String(params.track));
    if (params.view === 'map') query.set('view', 'map');
    return withQuery('/me/history', query);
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
