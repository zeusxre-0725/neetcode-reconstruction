import { published } from './server';
import type { Page, Topic, Track, TrackSummary } from './types';

export type DiscoveryTrack = TrackSummary & { topics: Topic[] | null };

export async function discoveryCatalog(cursor: string | undefined, includeTopics: boolean) {
    // Fetch exactly one cursor page. Topic titles are only available from the track detail route.
    const query = new URLSearchParams({ limit: '8' });
    if (cursor) query.set('cursor', cursor);
    const page = await published<Page<TrackSummary>>('/tracks?' + query);
    const tracks: DiscoveryTrack[] = await Promise.all(page.items.map(async summary => {
        if (!includeTopics) return { ...summary, topics: null };
        try {
            const track = await published<Track>('/tracks/' + encodeURIComponent(summary.slug));
            return { ...summary, topics: track.topics };
        } catch {
            return { ...summary, topics: null };
        }
    }));
    return { tracks, nextCursor: page.nextCursor };
}
