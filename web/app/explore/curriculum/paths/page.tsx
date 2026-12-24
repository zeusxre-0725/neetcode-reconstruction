import { PathResume } from '@/components/learn/progress';
import { StudyFragment } from '@/components/learn/study-fragment';
import { outline } from '@/lib/learn/foundations';
import { labOutline } from '@/lib/learn/labs';
import { pathReaders } from '@/lib/learn/curriculum/journey';
import Link from 'next/link';
import { curriculum as g, paths } from '@/lib/learn/curriculum';
import { planPath } from '@/lib/learn/curriculum/graph';
import { root, Skill, Start, Status, Tabs, value, type Query } from '../shared';

export default async function Paths({ searchParams }: { searchParams: Query }) {
    const id = value((await searchParams).path);
    const path = paths.find(p => p.id === id) ?? paths[0];
    const groups = planPath(g,path);
    const { readers, total } = pathReaders(path, groups);
    const live = readers.length;
    return <>
        <Tabs current="/paths" />
        <header><h1>Learning paths</h1>
            <p>Choose a goal and follow a suggested order. Skip skills you already know. These paths are the same for everyone.</p></header>
        <div className="cm-split">
            <nav className="cm-index" aria-label="Choose a path">
                {paths.map(p => <Link key={p.id} href={root + '/paths?path=' + p.id + '#path'} prefetch={false}
                    aria-current={p.id === path.id ? 'page' : undefined}>{p.title}</Link>)}
            </nav>
            <section id="path" className="cm-plan" tabIndex={-1}>
                <StudyFragment key={path.id} />
                <h2>{path.title}</h2>
                <p>{path.goal}</p>
                <div className="cm-sample">
                    <strong>{live === total ? 'All skills available' : 'Incomplete path'}</strong> · {live} available · {total-live} planned
                    <p><strong>Starting point</strong> · {path.assumptions}</p>
                    <p><strong>Practical goal</strong> · {path.outcome}</p>
                </div>
                <PathResume foundations={outline} labs={labOutline} readers={readers} />
                {groups.map((group,i) => <section key={group.title}>
                    <div className="eyebrow">Part {i+1} · {group.optional ? 'Optional' : 'Core'}</div>
                    <h3>{group.title}</h3>
                    <ol>{group.steps.map(key => {
                        const node = g.get(key)!;
                        return <li key={key} id={'step-' + key} tabIndex={-1}><div className="section-title"><Skill id={key} />
                            <div className="cm-row"><Start node={node} path={path.id} /><Status node={node} /></div></div></li>;
                    })}</ol>
                </section>)}
            </section>
        </div>
    </>;
}
