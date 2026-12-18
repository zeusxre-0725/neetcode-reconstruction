'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowRight, History } from 'lucide-react';
import type { Concept, Module, Reference } from '@/lib/learn/activities/catalog';
import { Button, LoadingState } from '../ui';
import { responses } from './assessment';
import { StorageNotice, useEvidence } from './evidence';

export function Review({ concepts, directory, modules }: {
    concepts: Concept[]; directory: Reference[]; modules: Module[];
}) {
    const { data: { entries, runs }, reset, ready } = useEvidence();
    const [confirm, ask] = useState(false);
    const [all, show] = useState(false);
    const recent = directory.filter(d => entries[d.id]).sort((a, b) => entries[b.id].time - entries[a.id].time);
    const revisit = recent.filter(({ id }) => entries[id].missed || entries[id].hints || entries[id].attempts > 1);
    return <div className="review-page">
        <Link className="back" href="/dashboard">← Learning dashboard</Link>
        <header>
            <div className="eyebrow"><History size={17} aria-hidden="true" />Practice history</div>
            <h1>Learning review</h1>
            <p>Return to an unfinished task or try a familiar idea in a different context.
                Practice history is separate from lesson marks and solved exercises.</p>
            <StorageNotice />
            <nav className="task-actions" aria-label="Review sections">
                <a href="#modules">Assessments</a><a href="#history">Previous attempts</a><a href="#practice">Practice by concept</a>
            </nav>
        </header>
        <section id="modules">
            <h2>Module assessments</h2>
            <div className="module-cards">{modules.map(module => {
                const run = runs[module.id];
                const count = responses(module, run).filter(Boolean).length;
                return <Link className="panel" key={module.id} prefetch={false} href={'/learn/assessments/' + module.id}>
                    <span className="meta">{ready ? count + ' of ' + module.items.length + ' submitted' : 'Local practice'}</span>
                    <h3>{module.title}</h3>
                    <span>{count === module.items.length ? 'Review responses' : run ? 'Continue assessment' : 'Start assessment'} →</span>
                </Link>;
            })}</div>
        </section>
        <section id="history">
            <h2>Review previous mistakes</h2>
            {!ready ? <LoadingState>Reading local history…</LoadingState> : <>
                <div className="task-actions">
                    <Button aria-pressed={!all} onClick={() => show(false)}>Hints, retries and mistakes ({revisit.length})</Button>
                    <Button aria-pressed={all} onClick={() => show(true)}>All recent practice ({recent.length})</Button>
                </div>
                {!recent.length ? <p>Check a response in any lesson or assessment to see it here.</p>
                    : !all && !revisit.length ? <p>No retries, mistakes or hints recorded. View all recent practice to revisit your answers.</p>
                    : <ol className="panel result-list">{(all ? recent : revisit).map(item => {
                        const entry = entries[item.id];
                        const concept = concepts.find(c => c.id === item.concept)!;
                        const prior = concepts.find(c => c.id === concept.prerequisite);
                        const reason = entry.hints ? 'you used a hint' : entry.missed ? 'an answer needed another look' : '';
                        return <li key={item.id}>
                            <div className="meta">{concept.title} · {item.module ? 'Assessment' : 'Lesson'} · {new Date(entry.time).toLocaleDateString()}</div>
                            <h3><Link prefetch={false} href={item.href}>{item.title} <ArrowRight size={15} aria-hidden="true" /></Link></h3>
                            <p>First {entry.first ? 'correct' : 'incorrect'}{entry.firstHint && ' with a hint'} ·
                                Latest {entry.latest ? 'correct' : 'incorrect'} · {entry.attempts}{entry.attempts === 999 && '+'}
                                {entry.attempts === 1 ? ' attempt' : ' attempts'}{entry.hints && ' · Hint used'}</p>
                            {reason && <p>Revisit <Link prefetch={false} href={'/learn/' + concept.slug}>{concept.title}</Link> because {reason}.
                                {prior && <> For the prerequisite, try <Link prefetch={false} href={'/learn/' + prior.slug}>{prior.title}</Link>.</>}</p>}
                        </li>;
                    })}</ol>}
                {(recent.length > 0 || Object.keys(runs).length > 0) && <div className="task-actions">
                    {confirm ? <>
                        <p>Clear practice history and both assessment rounds for this profile? Lesson marks will stay.</p>
                        <Button onClick={() => { reset(); ask(false); }}>Clear practice history</Button>
                        <Button onClick={() => ask(false)}>Cancel</Button>
                    </> : <Button onClick={() => ask(true)}>Reset practice history</Button>}
                </div>}
            </>}
        </section>
        <section id="practice">
            <h2>Practice a concept</h2>
            <p>Jump directly to a hands-on task in any lesson.</p>
            <div className="practice-links">{concepts.map(c =>
                <Link key={c.id} prefetch={false} href={'/learn/' + c.slug + '#practice'}>{c.title} →</Link>)}</div>
        </section>
    </div>;
}
