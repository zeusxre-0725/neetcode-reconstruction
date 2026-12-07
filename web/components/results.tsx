'use client';
import { useEffect, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import type { Attempt, Problem } from '@/lib/types';
import { sampleLabel } from '@/lib/workflow';
import { Button, Feedback } from './ui';

export function attemptTone(verdict: string | null | undefined) {
    if (!verdict) return 'info';
    return ['accepted', 'sample_passed'].includes(verdict) ? 'success' : 'warning';
}
export function Result({ id, delay = 1, examples }: {
    id: string;
    delay?: number;
    examples?: Problem['examples'];
}) {
    const [attempt, setAttempt] = useState<Attempt | null>(null), [error, fail] = useState(''), [retry, setRetry] = useState(0);
    useEffect(() => {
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
                fail('');
                finished = value.state === 'finished';
                if (!finished) {
                    interval = Math.min(5, Math.max(interval, retry));
                    timer = setTimeout(poll, interval * 1000);
                    interval = Math.min(5, interval + 1);
                }
            }
            catch (e) {
                if (live)
                    fail(errorMessage(e));
            }
            finally {
                reading = false;
            }
        }
        function visibility() { if (!document.hidden) {
            clearTimeout(timer);
            void poll();
        } }
        timer = setTimeout(poll, delay * 1000);
        document.addEventListener('visibilitychange', visibility);
        return () => { live = false; clearTimeout(timer); document.removeEventListener('visibilitychange', visibility); };
    }, [id, delay, retry]);
    return <div className="result"><h3>Execution result</h3>
        <Feedback tone={attemptTone(attempt?.verdict)}>
            {attempt?.verdict?.replaceAll('_', ' ') ?? attempt?.state ?? 'Checking execution…'}
        </Feedback>
        {error && <Feedback tone="error">{error} <Button onClick={() => setRetry(i => i + 1)}>Retry result</Button></Feedback>}
        {attempt?.mode === 'sample' && attempt.cases?.map(c => <div className="case-result" key={c.caseId}>
            <strong>{sampleLabel(c.caseId, examples)}</strong> · {c.outcome}
            {'actual' in c && <pre>{JSON.stringify(c.actual, null, 2)}</pre>}
        </div>)}
        {attempt?.detailsAvailable === false && <small>Detailed feedback has expired.</small>}
    </div>;
}
