'use client';

import Link from 'next/link';
import { useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { ArrowDown, ArrowUp, Braces, Lightbulb, Undo2 } from 'lucide-react';
import { construct, evaluate, type Activity, type Operation } from '@/lib/learn/activities/engine';
import { Button, Feedback, IconButton } from '../ui';
import { StorageNotice, useEvidence } from './evidence';

const labels = {
    predict: 'Prediction', complete: 'Code completion', compare: 'Compare approaches', transfer: 'In practice',
    order: 'Instruction order', classify: 'Classification', build: 'Construction', debug: 'Debugging',
};

function Options({ title, options, value, select, code = false }: {
    title: string; options: string[]; value?: number; select: (index: number) => void; code?: boolean;
}) {
    const name = useId();
    return <fieldset className="option-set">
        <legend>{title}</legend>
        {options.map((text, i) => <label key={i}>
            <input type="radio" name={name} checked={value === i} onChange={() => select(i)} />
            {code ? <code>{i + 1}  {text}</code> : <span>{text}</span>}
        </label>)}
    </fieldset>;
}

function operation(op: Operation) {
    return op.action === 'add' ? 'Add ' + op.value + ' to ' + op.end : 'Take from ' + op.end;
}

function StateRow({ title, values }: { title: string; values: number[] }) {
    return <div className="state-row"><strong>{title}</strong>
        {values.length ? values.map((n, i) => <span key={i}>{n}</span>) : 'Empty'}
    </div>;
}

function Controls({ task, answer, change }: { task: Activity; answer: number[]; change: (next: number[]) => void }) {
    function choose(index: number, value: number) {
        const next = [...answer];
        while (next.length <= index) next.push(-1);
        next[index] = value;
        change(next);
    }
    if (task.kind === 'order') {
        function move(from: number, to: number) {
            const next = [...answer];
            next.splice(to, 0, ...next.splice(from, 1));
            change(next);
        }
        return <>
            <p className="meta">Move instructions up or down. Run them from top to bottom.</p>
            <ol className="order-list">{answer.map((n, i) => <li key={n}>
                <span>{i + 1}</span><code>{task.steps[n]}</code>
                <IconButton label={'Move ' + task.steps[n] + ' up'} disabled={!i} onClick={() => move(i, i - 1)}><ArrowUp size={17} /></IconButton>
                <IconButton label={'Move ' + task.steps[n] + ' down'} disabled={i + 1 === answer.length} onClick={() => move(i, i + 1)}><ArrowDown size={17} /></IconButton>
            </li>)}</ol>
            <span className="sr-only" role="status">{answer.map(n => task.steps[n]).join(', then ')}</span>
        </>;
    }
    if (task.kind === 'build') return <>
        <div className="machine" role="status" aria-atomic="true">
            <p className="meta">Front → Back · {answer.length} of {task.limit} operations used</p>
            <StateRow title="Target" values={task.target} />
            <StateRow title="Current" values={construct(task, answer)!} />
            {answer.length > 0 && <p>{answer.map(n => operation(task.operations[n])).join(' → ')}</p>}
        </div>
        <div className="task-actions">{task.operations.map((op, i) =>
            <Button key={i} disabled={!construct(task, [...answer, i])} onClick={() => change([...answer, i])}>{operation(op)}</Button>)}</div>
    </>;
    if (task.kind === 'classify') return <>{task.items.map((item, i) =>
        <Options key={i} title={item.text} options={task.labels} value={answer[i]} select={value => choose(i, value)} />)}</>;
    const index = task.kind === 'debug' ? 1 : 0;
    return <>
        {task.kind === 'debug' && <Options title="Which line needs repair?" code options={task.code}
            value={answer[0]} select={i => choose(0, i)} />}
        <Options title={task.kind === 'debug' ? 'Choose the replacement' : task.kind === 'complete'
            ? 'Fill the gap with one of these options' : 'Choose one response'}
            options={task.choices.map(c => c.text)} value={answer[index]} select={i => choose(index, i)} />
    </>;
}

export function ActivityCard({ task, module, saved, initialHints = 0 }: {
    task: Activity; module?: string; saved?: number[]; initialHints?: number;
}) {
    const { record, ready, visit } = useEvidence();
    const start = task.kind === 'order' ? task.steps.map((_, i) => i) : [];
    const [answer, set] = useState(saved ?? start);
    const [history, remember] = useState<number[][]>([]);
    const [hints, reveal] = useState(initialHints);
    const [checked, check] = useState(!!saved);
    const result = checked ? evaluate(task, answer) : null;
    const heading = useRef<HTMLHeadingElement>(null);
    const feedback = useRef<HTMLDivElement>(null);
    function edit(next: number[]) {
        if (task.kind === 'order' || task.kind === 'build') remember([...history.slice(-23), answer]);
        set(next);
        check(false);
    }
    function send() {
        const outcome = evaluate(task, answer);
        // Announce the updated result in this interaction, before the learner
        // can focus another control. A queued frame could steal the next key.
        flushSync(() => {
            if (outcome.valid) record(task.id, outcome.correct, hints, outcome.misconception, module, answer);
            check(true);
        });
        feedback.current?.focus();
    }
    return <section className="panel activity" tabIndex={-1} data-kind={task.kind} id={task.id} aria-labelledby={task.id + '-title'}>
        <div className="task-title">
            <div className="eyebrow"><Braces size={17} aria-hidden="true" />{labels[task.kind]} · {task.difficulty}</div>
            <h2 ref={heading} tabIndex={-1} id={task.id + '-title'}>{task.objective}</h2>
        </div>
        <div className="task-content">
            <p>{task.prompt}</p>
            {task.code && task.kind !== 'debug' && <pre><code>{task.code.join('\n')}</code></pre>}
            <fieldset className="task-controls" disabled={result?.valid}>
                <legend className="sr-only">{labels[task.kind]} response</legend>
                <Controls task={task} answer={answer} change={edit} />
                {(task.kind === 'order' || task.kind === 'build') && <div className="task-actions">
                    <Button disabled={!history.length} onClick={() => {
                        set(history[history.length - 1]); remember(history.slice(0, -1)); check(false);
                    }}><Undo2 size={16} aria-hidden="true" />Undo</Button>
                    <Button onClick={() => { set(start); remember([]); check(false); }}>Reset task</Button>
                </div>}
            </fieldset>
            {hints > 0 && <div className="hint-box" role="status">
                <strong>Hint {hints} of 3</strong> · {task.hints[hints - 1]}
            </div>}
            <div ref={feedback} tabIndex={-1} className="task-response">
                {result && <Feedback tone={!result.valid ? 'error' : result.correct ? 'success' : 'warning'}>
                    <strong>{!result.valid ? 'Incomplete' : result.correct ? 'Correct' : 'Try a different approach'}</strong>
                    <p>{result.message}</p>
                    {result.correct && <p><b>Apply it elsewhere</b> · {task.transfer}</p>}
                </Feedback>}
            </div>
            <div className="task-actions">
                {result?.valid ? <Button onClick={() => {
                    check(false);
                    heading.current?.focus();
                }}>Retry activity</Button> : <Button variant="primary" disabled={!ready} onClick={send}>Check response</Button>}
                {!result?.correct && hints < 3 && <Button disabled={!ready} onClick={() => {
                    reveal(hints + 1);
                    if (module) visit(module, task.id, hints + 1);
                }}><Lightbulb size={16} aria-hidden="true" />Hint {hints + 1} of 3</Button>}
            </div>
        </div>
    </section>;
}

export function Practice({ items }: { items: Activity[] }) {
    const { owner } = useEvidence();
    return <>
        <div className="practice-heading" tabIndex={-1} id="practice">
            <h2>Practice this concept</h2>
            <StorageNotice />
            <Link href="/learn/review" prefetch={false}>Review previous attempts →</Link>
        </div>
        {items.map(task => <ActivityCard key={JSON.stringify([owner, task.id])} task={task} />)}
    </>;
}
