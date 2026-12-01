import Link from 'next/link';
import { ArrowUpRight, Layers3, Milestone, Waypoints } from 'lucide-react';
import { published } from '@/lib/server';
import type { Page, TrackSummary } from '@/lib/types';
export async function Catalog({ maps = false, cursor }: {
    maps?: boolean;
    cursor?: string;
}) {
    const tracks = await published<Page<TrackSummary>>('/tracks' + (cursor ? '?cursor=' + encodeURIComponent(cursor) : ''));
    return <section><div className="hero"><div><div className="eyebrow"><span className="dot"/> Coding workspace</div><h1>{maps ? 'Roadmaps' : 'Practice library'}</h1><p>{maps ? 'Explore each track’s topics and prerequisites.' : 'Choose a track to explore topics and practice original coding exercises.'}</p></div><div className="terrain" aria-hidden="true">{Array.from({ length: 11 }, (_, i) => <i key={i} style={{ width: 100 + i * 27, height: 54 + i * 16 }}/>)}</div></div>
  <div className="section-title"><div><span className="eyebrow">Catalog</span><h2>{maps ? 'Topic roadmaps' : 'Learning tracks'}</h2></div><Layers3 size={22}/></div>
  <div className="cards">{tracks.items.map(t => <article className="track-card" key={t.slug}><div className="card-top"><div className="track-icon">{maps ? <Milestone /> : <Waypoints />}</div><span className="meta">{t.problemCount} {t.problemCount === 1 ? 'exercise' : 'exercises'}</span></div><h3><Link href={'/tracks/' + t.slug + (maps ? '/map' : '')}>{t.title}</Link></h3><div className="card-foot"><Link className="action-link" href={'/tracks/' + t.slug + (maps ? '/map' : '')}>{maps ? 'View roadmap' : 'Open track'} <ArrowUpRight size={16}/></Link>{!maps && <Link href={'/tracks/' + t.slug + '/map'}>Roadmap</Link>}</div></article>)}</div>
  {!tracks.items.length && <p>No tracks have been published yet.</p>}{tracks.nextCursor && <Link className="button" href={'?cursor=' + encodeURIComponent(tracks.nextCursor)}>Next tracks</Link>}</section>;
}
