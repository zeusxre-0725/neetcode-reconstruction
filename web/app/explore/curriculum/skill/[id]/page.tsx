import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, Compass, Waypoints } from 'lucide-react';
import { curriculum as g, exercises } from '@/lib/learn/curriculum';
import type { Competency } from '@/lib/learn/curriculum/schema';
import { browse, detail, Skills, Start, Status, Tabs } from '../../shared';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props) {
    return { title: (g.get((await params).id)?.title ?? 'Unknown skill') + ' · Curriculum · Fieldwork' };
}

function Connections({ node }: { node: Competency }) {
    const edges = g.project(node.id);
    const groups = [
        ['Required',node.required], ['Recommended',node.recommended], ['Depends on this',g.dependents(node.id)],
        ['Related',node.related], ['Extension',node.extensions],
    ] as const;
    function column(before: boolean) {
        const subset = edges.filter(e => (e.relation === 'Required' || e.relation === 'Recommended') === before);
        return <div className="cm-edges">
            {subset.map(({ relation, node: other }) => <Link key={other.id} href={detail(other.id)} prefetch={false}>
                <small>{relation}</small><strong>{other.title}</strong><Status node={other} />
            </Link>)}
            {!subset.length && <small>{before ? 'No prior skills listed' : 'No further links yet'}</small>}
        </div>;
    }
    return <section>
        <h2>Skill connections</h2>
        <p>Select a neighbor to explore its map. You can study any skill without completing earlier lessons.</p>
        <div className="cm-map">
            {column(true)}
            <div className="cm-center"><div className="eyebrow"><Waypoints size={16} aria-hidden="true" /> Selected</div>
                <h3>{node.title}</h3><Status node={node} /><Start node={node} /></div>
            {column(false)}
        </div>
        <details><summary>All connections in a text list</summary>
            {groups.map(([title,ids]) => <p key={title}><strong>{title}</strong> · {ids.length ? <Skills ids={ids} /> : 'None'}</p>)}
        </details>
    </section>;
}

export default async function Detail({ params }: Props) {
    const c = g.get((await params).id);
    if (!c) notFound();
    const d = g.domains.find(item => item.id === c.domain)!;
    const u = d.units.find(item => item.id === c.unit)!;
    const refs = g.lookup(c.id);
    const activities = refs.filter(r => r.kind === 'activity' && !r.href.startsWith('/learn/assessments/'));
    return <>
        <Tabs current="/browse" />
        <header>
            <div className="cm-row">
                <Link prefetch={false} href={browse({domain:d.id})}>{d.title}</Link> /
                <Link prefetch={false} href={browse({domain:d.id,unit:u.id})}>{u.title}</Link>
            </div>
            <h1>{c.title}</h1>
            <div className="cm-row"><Status node={c} /><small>{c.stage}</small><Start node={c} /></div>
            <p className="cm-objective">{c.objective}</p>
        </header>
        <div className="cm-pair">
            <section><h2>Where it helps</h2><p>{c.application}</p></section>
            <section><h2>Watch for this</h2><p>{c.misconception}</p></section>
        </div>
        <Connections node={c} />
        <section className="cm-resources">
            <div className="eyebrow"><Compass size={16} aria-hidden="true" /> Learning resources</div>
            {!refs.length ? <>
                <h2>No published material yet</h2>
                <p>You can explore the connected skills or <Link prefetch={false} href={browse({availability:'available'})}>find skills with lessons</Link>.</p>
            </> : <>
                <h2>Practice {c.title.toLowerCase()}</h2>
                {refs.filter(r => r.kind !== 'activity').map(r => <Link key={r.kind + r.id} href={r.href} prefetch={false}>
                    <small>{r.kind === 'assessment' ? 'Module assessment' : 'Interactive ' + r.kind}</small>
                    {r.title} <ArrowRight size={16} aria-hidden="true" /></Link>)}
                {activities.map(r => <Link key={r.id} href={r.href} prefetch={false}><small>{r.category}</small>{r.title}</Link>)}
                {exercises.candidates(c.id).length > 0 && <p>Look for coding practice in the lesson when the catalog is available. Only the server awards exercise credit.</p>}
            </>}
        </section>
    </>;
}
