import type { Evidence } from './evidence.ts';

export type Check = { id: string; title: string };

// Keep authored order within each group. An earlier mistake stays in history
// but stops taking priority once the learner checks a correct response.
export function suggestCheck(checks: Check[], entries: Evidence['entries']) {
    const submitted = checks.filter(check => entries[check.id]);
    const retry = submitted.find(check => !entries[check.id].latest);
    const open = checks.find(check => !entries[check.id]);
    return { count: submitted.length, target: retry ?? open, retry: Boolean(retry) };
}
