import Link from 'next/link';
import { ArrowRight, ChevronRight, Waypoints } from 'lucide-react';
import { curriculum as g } from '@/lib/learn/curriculum';
import { browse, detail, root, Tabs } from './shared';

const sections = [
    ['Foundations', ['math','programming','structures','algorithms']],
    ['Machines and infrastructure', ['architecture','systems','databases','networks','distributed','parallel','cloud']],
    ['Building software', ['engineering','web','security','languages','theory']],
    ['Data, people and applications', ['ai','ml','graphics','interaction','data','ethics']],
] as const;

export default function Overview() {
    const available = g.search({availability:'available'}).total;
    return <>
        <Tabs current="" />
        <div className="cm-hero">
            <div>
                <div className="eyebrow">{g.domains.length} domains · {g.units.length} modules</div>
                <h1>Computer science curriculum</h1>
                <p>Find a skill to practice or follow its connections to see what to learn next. This first map includes {available} skills with learning material and {g.search({availability:'planned'}).total} planned skills.</p>
                <div className="cm-row">
                    <Link className="button primary" prefetch={false} href={browse({availability:'available'})}>See available skills <ArrowRight size={16} aria-hidden="true" /></Link>
                    <Link className="button" prefetch={false} href={root + '/paths'}>Start as a beginner</Link>
                </div>
            </div>
            <aside className="cm-sample">
                <div className="eyebrow"><Waypoints size={18} aria-hidden="true" /> Try a connection</div>
                <h2>How do you cut a search in half?</h2>
                <p>Trace the array positions and loop that make binary search work.</p>
                <Link className="action-link" prefetch={false} href={detail('alg-bisect')}>Explore binary search <ArrowRight size={16} aria-hidden="true" /></Link>
            </aside>
        </div>
        {sections.map(([title,ids]) => <section key={title}>
            <h2>{title}</h2>
            <div className="cm-domains">
                {ids.map(id => {
                    const d = g.domains.find(item => item.id === id)!;
                    const live = g.search({domain:id,availability:'available'}).total;
                    return <Link key={id} href={browse({domain:id})} prefetch={false}>
                        <div><strong>{d.title}</strong>
                            <div className="meta">{d.units.length} modules · {live > 0 && <span className="cm-live">{live} available · </span>}
                                {g.search({domain:id,availability:'planned'}).total} planned</div>
                        </div>
                        <ChevronRight size={18} aria-hidden="true" />
                    </Link>;
                })}
            </div>
        </section>)}
    </>;
}
