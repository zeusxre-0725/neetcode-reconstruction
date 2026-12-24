'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { assessmentOrigin } from '@/lib/learn/curriculum/journey';
import { Check, RotateCcw } from 'lucide-react';
import type { Concept, Module } from '@/lib/learn/activities/catalog';
import { evaluate } from '@/lib/learn/activities/engine';
import type { Run } from '@/lib/learn/activities/evidence';
import { Button, LoadingState, ProgressMeter } from '../ui';
import { useEvidence, StorageNotice } from './evidence';
import { ActivityCard } from './activity';

export function responses(module: Module, run?: Run) {
    return module.items.map(task => {
        const result = evaluate(task, run?.answers[task.id]);
        return result.valid ? result : null;
    });
}

export function Assessment({ module, concepts, origin }: {
    module: Module; concepts: Concept[]; origin?: ReturnType<typeof assessmentOrigin>;
}) {
    const { ready, data, owner, visit, reset } = useEvidence();
    const [confirm, ask] = useState(false);
    const [round, retry] = useState(0);
    const title = useRef<HTMLHeadingElement>(null);
    const summary = useRef<HTMLElement>(null);
    const { id, items } = module;
    const run = data.runs[id];
    const results = responses(module, run);
    const total = results.filter(Boolean).length;

    // A review link may target a particular question, independent of the saved cursor.
    useEffect(() => {
        if (!ready) return;
        const target = items.find(item => item.id === location.hash.slice(1));
        if (target) {
            visit(id, target.id);
            history.replaceState(history.state, '', location.pathname + location.search);
        }
    }, [ready, id, items]);

    if (!ready) return <LoadingState>Opening assessment…</LoadingState>;
    const index = Math.max(0, items.findIndex(item => item.id === run?.cursor));
    const task = items[index];
    const lesson = concepts.find(c => c.id === task.concept)!;
    const next = results.findIndex((value, i) => !value && i > index);
    const complete = total === items.length;
    function go(i: number) {
        // Commit the new task heading before focusing it, within this action.
        flushSync(() => visit(id, items[i].id));
        title.current?.focus();
    }
    return <div className="assessment-page">
        <Link className="back" href={module.back}>← Module overview</Link>
        <header>
            <div className="eyebrow">Local practice assessment</div>
            <h1>{module.title}</h1>
            <p>Check each response for feedback. Jump between tasks or return to submitted answers later.
                Answers are visible in the browser. This practice gives no verified qualification or exercise credit.</p>
            <StorageNotice />
            {origin && <Link className="action-link" prefetch={false} href={origin.href}>
                ← Return to path step · {origin.title}
            </Link>}
        </header>
        <div className="assessment-grid">
            <aside className="panel question-map">
                <ProgressMeter value={total} total={items.length} label="submitted" />
                <nav aria-label="Assessment tasks">{items.map(({ id: key }, i) =>
                    <Button key={key} aria-current={index === i ? 'step' : undefined}
                        aria-label={'Task ' + (i + 1) + (results[i] ? ', submitted' : ', open')} onClick={() => go(i)}>
                        {i + 1}{results[i] && <Check size={14} aria-hidden="true" />}
                    </Button>)}</nav>
                {complete && <Button onClick={() => summary.current?.focus()}>View results</Button>}
                <Link href="/learn/review#modules" prefetch={false}>All assessments</Link>
            </aside>
            <div className="round">
                <h2 tabIndex={-1} ref={title}>Task {index + 1} of {items.length}</h2>
                <ActivityCard key={JSON.stringify([owner, task.id, round])} task={task} module={id}
                    saved={results[index] ? run.answers[task.id] : undefined} initialHints={run?.hints[task.id]} />
                <div className="task-actions">
                    <Button disabled={!index} onClick={() => go(index - 1)}>Previous task</Button>
                    {index < items.length - 1 && <Button onClick={() => go(index + 1)}>Next task</Button>}
                    {complete ? <Button variant="primary" onClick={() => summary.current?.focus()}>Review results</Button>
                        : results[index] && <Button variant="primary" onClick={() => go(next >= 0 ? next : results.indexOf(null))}>Next open task</Button>}
                </div>
                {results[index] && <p className="meta">
                    <Link prefetch={false} href={origin?.models[lesson.id] ?? '/learn/' + lesson.slug + '#model'}>
                        Revisit the model · {lesson.title}
                    </Link>
                    {' '}Only submitted responses carry over. Check edits before leaving.
                </p>}
            </div>
        </div>
        {complete && <section className="results" tabIndex={-1} ref={summary}>
            <div className="eyebrow">Round complete · {total} submitted</div>
            <h2>Review your responses</h2>
            <p>Reopen a task to inspect your choices or try it again. Revisit the linked lesson for a worked model.</p>
            <ol className="result-list panel">{items.map((item, i) => {
                const concept = concepts.find(c => c.id === item.concept)!;
                const result = results[i]!;
                return <li key={item.id}>
                    <h3>{i + 1} · {item.objective}</h3>
                    <strong>{result.correct ? 'Correct' : 'Revisit'}{run.hints[item.id] ? ' · Hint used' : ''}</strong>
                    <p>{result.message}</p>
                    {!result.correct && <p>{item.explanation}</p>}
                    <div className="task-actions">
                        <Button onClick={() => go(i)}>Review task {i + 1}</Button>
                        <Link prefetch={false} href={'/learn/' + concept.slug}>{concept.title} →</Link>
                    </div>
                </li>;
            })}</ol>
        </section>}
        {run && <div className="task-actions">
            {confirm ? <>
                <p>Clear this round’s answers and hints? Your practice history stays.</p>
                <Button onClick={() => {
                    reset(id); ask(false); retry(round + 1); title.current?.focus();
                }}>Clear round</Button>
                <Button onClick={() => ask(false)}>Cancel</Button>
            </> : <Button onClick={() => ask(true)}><RotateCcw size={16} aria-hidden="true" />Start a new round</Button>}
        </div>}
    </div>;
}
