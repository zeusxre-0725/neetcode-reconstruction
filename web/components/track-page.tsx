import { published } from '@/lib/server';
import { problemQuery, type Filters } from '@/lib/workflow';
import type { Track, Page, Row } from '@/lib/types';
import { TrackView } from './track';
export type TrackProps = {
    params: Promise<{
        slug: string;
    }>;
    searchParams: Promise<Record<string, string | string[] | undefined>>;
};
export async function TrackPage({ params, searchParams, map = false }: TrackProps & {
    map?: boolean;
}) {
    const { slug } = await params, query = await searchParams, filters: Filters = {};
    for (const key of ['q', 'topic', 'difficulty'] as const) {
        if (typeof query[key] === 'string' && query[key])
            filters[key] = query[key];
    }
    const [track, initial] = await Promise.all([published<Track>('/tracks/' + encodeURIComponent(slug)), published<Page<Row>>(problemQuery(slug, filters))]);
    return <TrackView key={slug + JSON.stringify(filters) + map} track={track} initial={initial} filters={filters} map={map}/>;
}
