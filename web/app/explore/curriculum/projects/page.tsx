import Link from 'next/link';
import { projects } from '@/lib/learn/curriculum';
import { root, Skills, Tabs, value, type Query } from '../shared';

export default async function Projects({ searchParams }: { searchParams: Query }) {
    const id = value((await searchParams).project);
    const project = projects.find(item => item.id === id) ?? projects[0];
    return <>
        <Tabs current="/projects" />
        <header><h1>Practical projects</h1>
            <p>These planned projects show how skills fit together. Guided builds and grading are unavailable.</p></header>
        <div className="cm-split">
            <nav className="cm-index" aria-label="Choose a project">
                {projects.map(p => <Link key={p.id} href={root + '/projects?project=' + p.id + '#project'} prefetch={false}
                    aria-current={p.id === project.id ? 'page' : undefined}>{p.title}</Link>)}
            </nav>
            <section id="project" className="cm-plan">
                <div className="eyebrow">Planned · {project.stage}</div>
                <h2>{project.title}</h2>
                <p>{project.objective}</p>
                <div className="cm-sample">
                    <strong>Required</strong> · <Skills ids={project.required} />
                    {project.recommended.length > 0 && <p><strong>Recommended</strong> · <Skills ids={project.recommended} /></p>}
                    <p><strong>Skills to practice</strong> · <Skills ids={project.skills} /></p>
                </div>
                <h3>Milestones</h3>
                <ol>{project.milestones.map(step => <li key={step}>{step}</li>)}</ol>
                {([['Deliverables',project.deliverables],['Acceptance criteria',project.acceptance],['Evidence to collect',project.evidence]] as const)
                    .map(([title,items]) => <section key={title}><h3>{title}</h3><ul>{items.map(item => <li key={item}>{item}</li>)}</ul></section>)}
            </section>
        </div>
    </>;
}
