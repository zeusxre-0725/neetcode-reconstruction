import { published } from '@/lib/server';
import { exploreContext, problemQuery, trackFilters, type SearchParams } from '@/lib/workflow';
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
    const { slug } = await params, query = await searchParams;
    const filters = trackFilters(query), context = exploreContext(query);
    const [track, initial] = await Promise.all([published<Track>('/tracks/' + encodeURIComponent(slug)), published<Page<Row>>(problemQuery(slug, filters))]);
    return <TrackView key={slug + JSON.stringify(filters) + map} track={track} initial={initial} filters={filters} context={context} map={map}/>;
}
