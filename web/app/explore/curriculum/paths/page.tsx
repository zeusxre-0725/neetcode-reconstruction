import Link from 'next/link';
import { curriculum as g, paths } from '@/lib/learn/curriculum';
import { planPath } from '@/lib/learn/curriculum/graph';
import { root, Skill, Start, Status, Tabs, value, type Query } from '../shared';

export default async function Paths({ searchParams }: { searchParams: Query }) {
    const id = value((await searchParams).path);
    const path = paths.find(p => p.id === id) ?? paths[0];
    const groups = planPath(g,path);
    const steps = groups.flatMap(group => group.steps);
    const live = steps.filter(key => g.lookup(key).length).length;
    return <>
        <Tabs current="/paths" />
        <header><h1>Learning paths</h1>
            <p>Choose a goal and follow a suggested order. Skip skills you already know. These paths are the same for everyone.</p></header>
        <div className="cm-split">
            <nav className="cm-index" aria-label="Choose a path">
                {paths.map(p => <Link key={p.id} href={root + '/paths?path=' + p.id + '#path'} prefetch={false}
                    aria-current={p.id === path.id ? 'page' : undefined}>{p.title}</Link>)}
            </nav>
            <section id="path" className="cm-plan">
                <h2>{path.title}</h2>
                <p>{path.goal}</p>
                <div className="cm-sample">
                    <strong>{live === steps.length ? 'All skills available' : 'Incomplete path'}</strong> · {live} available · {steps.length-live} planned
                    <p><strong>Starting point</strong> · {path.assumptions}</p>
                    <p><strong>Practical goal</strong> · {path.outcome}</p>
                </div>
                {groups.map((group,i) => <section key={group.title}>
                    <div className="eyebrow">Part {i+1} · {group.optional ? 'Optional' : 'Core'}</div>
                    <h3>{group.title}</h3>
                    <ol>{group.steps.map(key => {
                        const node = g.get(key)!;
                        return <li key={key}><div className="section-title"><Skill id={key} />
                            <div className="cm-row"><Start node={node} /><Status node={node} /></div></div></li>;
                    })}</ol>
                </section>)}
            </section>
        </div>
    </>;
}
