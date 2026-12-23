'use client';

import { useState } from 'react';
import { checkOrder, type ConstructionTask } from '@/lib/learn/content';
import { Button, Feedback } from '../ui';

import { useEvidence } from './evidence';

export function Construction(props: { id: string; block: ConstructionTask }) {
    return <Sequence key={useEvidence().owner} {...props} />;
}

function Sequence({ id, block }: { id: string; block: ConstructionTask }) {
    const { record, ready } = useEvidence();
    const [order, setOrder] = useState<number[]>([]);
    const [checked, setChecked] = useState(false);
    const choices = block.steps.map((_, i) => (i + 1) % block.steps.length);
    const answer = checkOrder(block, order);
    function update(next: number[]) {
        setChecked(false);
        setOrder(next);
    }
    return <section id={id} tabIndex={-1} className="panel construction" aria-label="Build the sequence">
        <h2>Build the sequence</h2>
        <p>{block.prompt}</p>
        <p>Choose each instruction in the order it should run.</p>
        <div className="choices">{choices.map(i =>
            <Button key={i} disabled={order.includes(i)} onClick={() => update([...order, i])}>
                <code>{block.steps[i].instruction}</code>
            </Button>)}</div>
        <div role="status" aria-atomic="true">
            <strong>Your sequence · {order.length} of {choices.length}</strong>
            <ol>{order.map(i => <li key={i}><code>{block.steps[i].instruction}</code></li>)}</ol>
        </div>
        <div className="choices">
            <Button variant="primary" disabled={!ready || order.length !== choices.length} onClick={() => { if (!checked) record(id, answer.complete); setChecked(true); }}>Check order</Button>
            <Button disabled={!order.length} onClick={() => update(order.slice(0, -1))}>Undo step</Button>
            <Button disabled={!order.length} onClick={() => update([])}>Start over</Button>
        </div>
        {checked && <Feedback tone={answer.complete ? 'success' : 'warning'}>
            {answer.complete ? 'Correct. ' : 'Try again. '}{answer.message}
        </Feedback>}
    </section>;
}
