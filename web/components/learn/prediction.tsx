'use client';

import { useState } from 'react';
import { isCorrect, type Prediction } from '@/lib/learn/content';
import { Button, Input, Feedback } from '../ui';

import { useEvidence } from './evidence';

export function PredictionCard(props: { id: string; question: Prediction; title?: string }) {
    return <PredictionForm key={useEvidence().owner} {...props} />;
}

function PredictionForm({ id, question, title = 'Predict the outcome' }: { id: string; question: Prediction; title?: string }) {
    const { record, ready } = useEvidence();
    const [answer, setAnswer] = useState('');
    const [submitted, submit] = useState(false);
    const correct = isCorrect(question, answer);
    function change(value: string) {
        setAnswer(value);
        submit(false);
    }
    return <form id={id} tabIndex={-1} className="prediction" onSubmit={event => { event.preventDefault(); if (!submitted && ready) { submit(true); record(id, correct); } }}>
        <fieldset>
            <legend>{title}</legend>
            <p>{question.prompt}</p>
            <div className="answer-row">
                {question.format === 'number' ?
                    <Input aria-label="Your prediction" required maxLength={8} pattern="-?[0-9]+" title="Enter a whole number"
                        inputMode="numeric" placeholder="Whole number" value={answer} onChange={e => change(e.target.value)} /> :
                    question.options.map(option => <label key={option}>
                        <input type="radio" name="prediction" required checked={answer === option} onChange={() => change(option)} />
                        {option}
                    </label>)}
                <Button type="submit" disabled={!ready}>Check prediction</Button>
                {submitted && <Button type="button" onClick={() => change('')}>Try again</Button>}
            </div>
        </fieldset>
        {submitted && <Feedback tone={correct ? 'success' : 'warning'}>
            {correct ? 'Correct. ' + question.reason : 'Try again. ' + question.hint}
        </Feedback>}
    </form>;
}
