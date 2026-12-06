import { published } from '@/lib/server';
import { problemQuery, trackFilters, type SearchParams } from '@/lib/workflow';
import type { Track, Page, Row } from '@/lib/types';
import { TrackView } from './track';
export type TrackProps = {
    params: Promise<{
        slug: string;
    }>;
    searchParams: Promise<SearchParams>;
};
export async function TrackPage({ params, searchParams, map = false }: TrackProps & {
    map?: boolean;
}) {
    const { slug } = await params, filters = trackFilters(await searchParams);
    const [track, initial] = await Promise.all([published<Track>('/tracks/' + encodeURIComponent(slug)), published<Page<Row>>(problemQuery(slug, filters))]);
    return <TrackView key={slug + JSON.stringify(filters) + map} track={track} initial={initial} filters={filters} map={map}/>;
}
