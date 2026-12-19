import { labs } from '@/lib/learn/labs';
import { foundations } from '@/lib/learn/foundations';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, Layers3, Search } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Feedback, Input, PageHeader, SectionHeader, Select } from '@/components/ui';
import { discoveryCatalog, type DiscoveryTrack } from '@/lib/explore-catalog';
import { exploreContext, exploreHref, trackHref, type ExploreContext, type SearchParams } from '@/lib/workflow';
import { domains } from './domains';
import styles from './explore.module.css';

export const metadata = { title: 'Explore computer science · Fieldwork' };

function Filters({ context }: { context: ExploreContext }) {
    return <form className="filters" action="/explore" role="search" key={exploreHref(context)}>
        <label>Search
            <span className="search"><Search size={16} aria-hidden="true" />
                <Input type="search" name="search" maxLength={200} defaultValue={context.search}
                    placeholder="Domain, lesson, track or topic" />
            </span>
        </label>
        <label>Availability
            <Select name="availability" defaultValue={context.availability ?? ''}>
                <option value="">All</option>
                <option value="available">Available</option>
                <option value="planned">Planned</option>
            </Select>
        </label>
        <Button variant="primary" type="submit">Search</Button>
        {(context.search || context.availability) && <Link className="button" href="/explore">Clear filters</Link>}
    </form>;
}

function Roadmap({ track, context }: { track: DiscoveryTrack; context: ExploreContext }) {
    const query = context.search?.trim().toLowerCase();
    const matches = query && track.topics?.filter(topic => topic.title.toLowerCase().includes(query));
    return <div className={styles.roadmap}>
        <Link className="action-link" href={trackHref(track.slug, true, {}, context)}>
            {track.title} roadmap <ArrowRight size={16} aria-hidden="true" />
        </Link>
        <span className="meta">{track.problemCount} {track.problemCount === 1 ? 'exercise' : 'exercises'}</span>
        {matches && matches.length > 0 && <span className="meta">{matches.map(topic => topic.title).join(' · ')}</span>}
    </div>;
}

export default async function Explore({ searchParams }: { searchParams: Promise<SearchParams> }) {
    const { search, availability, cursor } = await searchParams;
    const context = exploreContext({ from: 'explore', search, availability, exploreCursor: cursor })!;
    const query = context.search?.trim().toLowerCase() ?? '';
    const plannedOnly = context.availability === 'planned';
    const page = plannedOnly ? { tracks: [], nextCursor: null }
        : await discoveryCatalog(context.exploreCursor, Boolean(query)).catch(() => null);
    const tracks = page?.tracks ?? [];
    const partial = Boolean(query) && tracks.some(track => !track.topics);
    const paged = !plannedOnly && Boolean(context.exploreCursor || page?.nextCursor);
    const matches = (text: string) => text.toLowerCase().includes(query);
    const matchesTrack = (track: DiscoveryTrack) =>
        matches(track.title) || track.topics?.some(topic => matches(topic.title));

    // Unmapped tracks remain discoverable without guessing their domain.
    const other = tracks.filter(track =>
        !domains.some(domain => domain.trackSlugs?.includes(track.slug)) && matchesTrack(track));
    const results = domains.flatMap(domain => {
        const planned = !domain.trackSlugs && !domain.learn && !domain.labs;
        const domainMatch = matches(domain.title) || matches(domain.description);
        const learn = domain.learn && !plannedOnly && (domainMatch || matches(foundations.subtitle) ||
            foundations.lessons.some(lesson => matches(lesson.title)));
        const hasLabs = domain.labs && !plannedOnly && (domainMatch || matches('Concept labs') ||
            labs.some(lesson => matches(lesson.title) || lesson.objectives.some(matches)));
        const paths = tracks.filter(track => domain.trackSlugs?.includes(track.slug) && (domainMatch || matchesTrack(track)));
        const showPlanned = planned && context.availability !== 'available';
        // A track absent from one page may still be published elsewhere.
        const showUnavailable = !planned && !paged && !context.availability;
        if (!learn && !hasLabs && !paths.length && !(domainMatch && (showPlanned || showUnavailable))) return [];
        return [{ ...domain, learn, hasLabs, paths, planned }];
    });

    return <section className={styles.page}>
        <PageHeader title="Explore computer science">
            <p>Choose a domain to explore interactive lessons or open a roadmap for topics and exercises.</p>
        </PageHeader>
        <Link className="action-link" prefetch={false} href="/explore/curriculum">Browse the curriculum and learning paths <ArrowRight size={16} aria-hidden="true" /></Link>
        <Filters context={context} />
        {!page && <Feedback tone="error">
            <strong>Catalog unavailable.</strong> We couldn’t check which tracks are available.{' '}
            <a href={exploreHref(context)}>Try again</a>
        </Feedback>}
        {partial && <Feedback tone="warning">Some topics could not be searched. Results may be incomplete.</Feedback>}
        {page && !plannedOnly && !tracks.length && !paged && <Feedback>No tracks have been published yet.</Feedback>}
        {paged && <Feedback>Track and topic results cover one catalog page at a time.</Feedback>}

        {results.length > 0 && <>
            <SectionHeader title="Domains" meta={`${results.length} ${results.length === 1 ? 'domain' : 'domains'}`} />
            <div className={styles.grid}>
                {results.map(({ title, description, icon: Icon, learn, hasLabs, paths, planned }) =>
                    <Card key={title} className={learn || hasLabs || paths.length ? styles.available : styles.domain}>
                        <div className={styles.copy}>
                            <div className={styles.status}>
                                <Icon size={23} aria-hidden="true" />
                                {learn || hasLabs || paths.length ? <Badge tone="success"><CheckCircle2 size={13} aria-hidden="true" /> Available</Badge>
                                    : planned ? <Badge>Planned</Badge>
                                    : <Badge tone="warning">{page ? 'Unavailable' : 'Availability unknown'}</Badge>}
                            </div>
                            <h3>{title}</h3>
                            <p>{description}</p>
                        </div>
                        {learn && <div className={styles.roadmap}>
                            <Link className="action-link" href="/learn">Explore lessons <ArrowRight size={16} aria-hidden="true" /></Link>
                            <span className="meta">{foundations.lessons.length} interactive lessons</span>
                        </div>}
                        {hasLabs && <div className={styles.roadmap}>
                            <Link className="action-link" href="/learn/labs">Explore concept labs <ArrowRight size={16} aria-hidden="true" /></Link>
                            <span className="meta">{labs.length} interactive labs</span>
                        </div>}
                        {paths.map(track => <Roadmap key={track.slug} track={track} context={context} />)}
                    </Card>)}
            </div>
        </>}
        {other.length > 0 && <>
            <SectionHeader title="Other available tracks" />
            <div className={styles.grid}>
                {other.map(track => <Card key={track.slug}><div className={styles.other}>
                    <Layers3 aria-hidden="true" /><Roadmap track={track} context={context} />
                </div></Card>)}
            </div>
        </>}
        {!results.length && !other.length && !partial && page && (plannedOnly || tracks.length > 0 || paged) &&
            <EmptyState title={paged ? 'No matches on this page' : 'No matches'}>
                Try another search or change the availability filter.
            </EmptyState>}
        {paged && <nav className="actions" aria-label="Catalog pages">
            {context.exploreCursor && <Link className="button" href={exploreHref({ ...context, exploreCursor: undefined })}>First tracks</Link>}
            {page?.nextCursor && <Link className="button" href={exploreHref({ ...context, exploreCursor: page.nextCursor })}>Next tracks</Link>}
        </nav>}
    </section>;
}
