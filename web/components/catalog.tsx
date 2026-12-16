import Link from 'next/link';
import { ArrowRight, BookOpen, Braces, GitBranch, Layers3, Map as MapIcon, Network } from 'lucide-react';
import { published } from '@/lib/server';
import type { Page, TrackSummary } from '@/lib/types';
import { Card, EmptyState, SectionHeader } from './ui';

// A schematic of the catalog's hierarchy, independent of the contents of any one track.
function CurriculumDiagram() {
    return <svg className="curriculum-diagram" viewBox="0 0 376 182" role="img"
        aria-label="A track groups topics, and each topic contains exercises." focusable="false">
        <g fill="none" stroke="var(--border-strong)" strokeWidth="1.5" strokeLinejoin="round">
            <path d="M73 82H106Q111 82 111 77V49Q111 44 116 44H166M106 82Q111 82 111 87V115Q111 120 116 120H166"/>
            <path d="M204 44H244Q249 44 249 39V30Q249 25 254 25H303M244 44Q249 44 249 49V65Q249 70 254 70H303M204 120H303"/>
        </g>
        <g fill="var(--surface)" stroke="var(--border-strong)">
            <rect x="22" y="61" width="51" height="51" rx="7" />
            <rect x="26" y="57" width="51" height="51" rx="7" stroke="var(--accent)" fill="var(--accent-soft)" />
            <rect x="166" y="26" width="38" height="36" rx="5" />
            <rect x="166" y="102" width="38" height="36" rx="5" />
            {[25, 70, 120].map(y => <rect key={y} x="301" y={y - 14} width="41" height="28" rx="4" />)}
        </g>
        <g color="var(--accent)" fill="none">
            <Layers3 x="39" y="70" width="25" height="25" strokeWidth={1.6}/>
            {[44, 120].map(y => <BookOpen key={y} x="176" y={y - 9} width="18" height="18" strokeWidth={1.6}/>)}
            {[25, 70, 120].map(y => <Braces key={y} x="314" y={y - 8} width="16" height="16" strokeWidth={1.6}/>)}
        </g>
        <g fill="var(--accent)"><circle cx="111" cy="82" r="3" /><circle cx="249" cy="44" r="3" /></g>
        <g fill="var(--text-muted)" fontFamily="var(--font-mono)" fontSize="10" textAnchor="middle" letterSpacing="1">
            <text x="50" y="164">TRACK</text><text x="185" y="164">TOPICS</text><text x="322" y="164">EXERCISES</text>
        </g>
    </svg>;
}

export async function Catalog({ maps = false, cursor }: { maps?: boolean; cursor?: string }) {
    const tracks = await published<Page<TrackSummary>>('/tracks' + (cursor ? '?cursor=' + encodeURIComponent(cursor) : ''));
    const count = tracks.items.length;

    return <section className="catalog-page"><header className="hero">
        <div className="hero-copy"><div className="eyebrow"><Network size={16} aria-hidden="true" /> Computer science</div>
            <h1>{maps ? 'Roadmaps' : 'Practice library'}</h1>
            <p>{maps ? 'Explore each track’s topics and prerequisites.' : 'Practice Python with original exercises or start with an interactive lesson.'}</p>
            {!maps && <Link className="action-link" href="/learn">Explore Programming Foundations <ArrowRight size={16} aria-hidden="true" /></Link>}
        </div><CurriculumDiagram />
    </header>
    <SectionHeader title={maps ? 'Topic roadmaps' : 'Learning tracks'}
        meta={count > 0 ? `${count} ${count === 1 ? 'track' : 'tracks'}${tracks.nextCursor || cursor ? ' on this page' : ''}` : undefined} />
    {count === 0 ? <EmptyState title="No tracks have been published yet." /> : <div className="catalog-list">
        {tracks.items.map(track => {
            const path = '/tracks/' + encodeURIComponent(track.slug);
            return <Card className="track-card" key={track.slug}>
                <div className="track-icon" aria-hidden="true">{maps ? <GitBranch /> : <Layers3 />}</div>
                <div className="track-info"><h3><Link href={maps ? path + '/map' : path}>{track.title}</Link></h3>
                    <span className="meta">{track.problemCount} {track.problemCount === 1 ? 'exercise' : 'exercises'}</span></div>
                <div className="card-foot">
                    {!maps && <Link className="action-link" href={path + '/map'}><MapIcon size={15} aria-hidden="true" /> Roadmap</Link>}
                    <Link className="button primary" href={maps ? path + '/map' : path}>
                        {maps ? 'View roadmap' : 'Open track'} <ArrowRight size={15} aria-hidden="true" />
                    </Link>
                </div>
            </Card>;
        })}
    </div>}
    {tracks.nextCursor && <Link className="button" href={'?cursor=' + encodeURIComponent(tracks.nextCursor)}>Next tracks</Link>}
    </section>;
}
