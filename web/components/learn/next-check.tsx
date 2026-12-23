'use client';

import { suggestCheck, type Check } from '@/lib/learn/activities/suggestion';
import { useEvidence } from './evidence';

export function NextCheck({ checks }: { checks: Check[] }) {
    const { data, ready, key } = useEvidence();
    if (!ready) return <p>Checking local practice…</p>;
    const { count, target, retry } = suggestCheck(checks, data.entries);
    return <>
        <small>{count} of {checks.length} lesson checks attempted · {key ? 'This browser' : 'In memory only'}</small>
        {target ? <>
            <h2>{retry ? 'Revisit a missed check' : 'Try this next'}</h2>
            <a href={'#' + target.id}>{target.title}</a>
        </> : <>
            <h2>Try a new context</h2>
            <p>You’ve checked each answer correctly. Test the same ideas in the module assessment.</p>
        </>}
    </>;
}
