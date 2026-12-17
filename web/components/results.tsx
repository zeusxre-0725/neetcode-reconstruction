'use client';
import { useEffect, useState } from 'react';
import { Copy } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import type { Attempt, Problem } from '@/lib/types';
import { sampleLabel } from '@/lib/workflow';
import { Button, Feedback } from './ui';

export function attemptTone(verdict: string | null | undefined) {
    if (!verdict) return 'info';
    return ['accepted', 'sample_passed'].includes(verdict) ? 'success' : 'warning';
}
const explanations: Record<string, string> = {
    accepted: 'Your submission passed grading. This exercise counts as solved.',
    sample_passed: 'The selected sample passed. Submit for grading to earn credit.',
    wrong_answer: 'An output differed from the expected result. Trace the public examples and check boundary cases.',
    runtime_error: 'The program stopped with an error. Check your syntax, indexing and input assumptions.',
    time_limit: 'Execution exceeded the time limit. Check loop termination and repeated work.',
    memory_limit: 'Execution exceeded the memory limit. Check how your data structures grow with the input.',
    output_limit: 'The program produced too much output. Check for repeated printing or large return values.',
    system_error: 'The grading service could not complete this attempt. Check history before trying again.',
};

export function SampleValue({ label, value }: { label: string; value: unknown }) {
    const [message, setMessage] = useState('');
    const text = JSON.stringify(value);
    async function copy() {
        try {
            await navigator.clipboard.writeText(text);
            setMessage('Copied');
        } catch {
            setMessage('Select text to copy');
        }
    }
    return <div className="sample-value">
        <div><small>{label}</small>
            <button type="button" aria-label={'Copy ' + label} onClick={() => void copy()}>
                <Copy size={14} aria-hidden="true" />{message || 'Copy'}
            </button>
        </div>
        <pre tabIndex={0}>{text}</pre>
    </div>;
}

export function Result({ id, delay = 1, examples, initial, onUpdate }: {
    initial?: Attempt;
    onUpdate?: (state: string) => void;
    id: string;
    delay?: number;
    examples?: Problem['examples'];
}) {
    const [attempt, setAttempt] = useState<Attempt | null>(initial ?? null), [error, fail] = useState(''), [retry, setRetry] = useState(0);
    useEffect(() => {
        if (initial?.state === 'finished') return;
        let live = true, timer: ReturnType<typeof setTimeout>, interval = Math.min(5, Math.max(1, delay)), finished = false, reading = false;
        async function poll() {
            if (!live || finished || reading || document.hidden)
                return;
            reading = true;
            try {
                const { value, retry } = await api<Attempt>('/executions/' + encodeURIComponent(id));
                if (!live)
                    return;
                setAttempt(value);
                onUpdate?.(value.verdict ?? value.state);
                fail('');
                finished = value.state === 'finished';
                if (!finished) {
                    interval = Math.min(5, Math.max(interval, retry));
                    timer = setTimeout(poll, interval * 1000);
                    interval = Math.min(5, interval + 1);
                }
            }
            catch (e) {
                if (live) {
                    onUpdate?.('Status unavailable');
                    fail(errorMessage(e));
                }
            }
            finally {
                reading = false;
            }
        }
        function visibility() { if (!document.hidden) {
            clearTimeout(timer);
            void poll();
        } }
        timer = setTimeout(poll, interval * 1000);
        document.addEventListener('visibilitychange', visibility);
        return () => { live = false; clearTimeout(timer); document.removeEventListener('visibilitychange', visibility); };
    }, [id, delay, retry, initial, onUpdate]);
    return <div className="result">
        <h3>{attempt?.mode === 'sample' ? 'Public sample' : attempt ? 'Graded submission' : 'Execution result'}</h3>
        {error ? <Feedback tone="error">{error} <Button onClick={() => setRetry(i => i + 1)}>Retry result</Button></Feedback>
            : <Feedback tone={attemptTone(attempt?.verdict)}>
                {attempt?.verdict?.replaceAll('_', ' ') ?? attempt?.state ?? 'Checking execution…'}
            </Feedback>}
        {attempt?.verdict && <p>{explanations[attempt.verdict]}</p>}
        {attempt?.mode === 'sample' && attempt.cases?.map(c => {
            const example = examples?.find(item => item.id === c.caseId);
            return <div className="case-result" key={c.caseId}>
                <strong>{sampleLabel(c.caseId, examples)}</strong> · {c.outcome.replaceAll('_', ' ')}
                <div className="sample-values">
                    {example && <SampleValue label="Expected output" value={example.expected} />}
                    {'actual' in c && <SampleValue label="Actual output" value={c.actual} />}
                </div>
            </div>;
        })}
        {attempt?.detailsAvailable === false && <small>Detailed feedback has expired.</small>}
    </div>;
}
