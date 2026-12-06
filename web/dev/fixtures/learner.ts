import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Attempt, HistoryRow, Problem, Progress } from '../../lib/types.ts';
import { problems, rows, track } from './catalog.ts';
import { fail, fixtureId, json, page, readInput, sourceText, uuid } from './http.ts';

type Draft = { source: string; version: number; updatedAt: string };
type Job = {
    history: HistoryRow;
    source: string;
    examples: Problem['examples'];
    reads: number;
};

export class Learner {
    private scenario: string;
    private sequence = 0;
    private drafts = new Map<string, Draft>();
    private jobs = new Map<string, Job>();
    private requests = new Map<string, { id: string; fingerprint: string }>();
    private conflicts = new Set<string>();

    constructor(scenario: string) {
        this.scenario = scenario;
        if (scenario === 'draft-conflict') {
            for (const problem of problems) {
                this.storeDraft(problem.revisionId, '# Previously saved fixture draft\n');
                this.conflicts.add(problem.revisionId);
            }
        }
    }

    private timestamp() {
        // Advance logical time one second per write, including submission completion.
        return new Date(Date.UTC(2026, 0, 1) + 1000 * this.sequence++).toISOString();
    }

    private storeDraft(revision: string, source: string) {
        const version = (this.drafts.get(revision)?.version ?? 0) + 1;
        const draft = { source, version, updatedAt: this.timestamp() };
        this.drafts.set(revision, draft);
        return draft;
    }

    async draft(request: IncomingMessage, response: ServerResponse, revision: string, language: string) {
        revision = uuid(revision);
        if (language !== 'python') fail('invalid_input');
        if (!problems.some(problem => problem.revisionId === revision)) fail('not_found');
        let draft = this.drafts.get(revision);
        let status = 200;
        if (request.method === 'PUT') {
            const input = await readInput(request, ['source']);
            const source = sourceText(input.source);
            const replace = request.headers['if-match'], create = request.headers['if-none-match'];
            if (!replace && !create) fail('precondition_required');
            // Resolve the precondition against current state AFTER reading the request body.
            if (this.conflicts.delete(revision)) this.storeDraft(revision, '# Updated in another fixture tab\n');
            draft = this.drafts.get(revision);
            if (create === '*' && replace === undefined && !draft) status = 201;
            else if (create !== undefined || !draft || replace !== '"' + draft.version + '"') fail('draft_conflict');
            draft = this.storeDraft(revision, source);
        }
        if (!draft) fail('not_found');
        response.setHeader('ETag', '"' + draft.version + '"');
        json(response, { source: draft.source, updatedAt: draft.updatedAt }, status);
    }

    draftHistory(problemId: string, url: URL) {
        const problem = problems.find(item => item.id === uuid(problemId));
        const draft = problem && this.drafts.get(problem.revisionId);
        return page(problem && draft ? [{ revisionId: problem.revisionId, versionNumber: 1, language: 'python', updatedAt: draft.updatedAt }] : [], item => item.revisionId, url);
    }

    async createExecution(request: IncomingMessage, response: ServerResponse) {
        const key = uuid(request.headers['idempotency-key']);
        const input = await readInput(request, ['revisionId', 'language', 'source', 'mode', 'sampleCaseIds']);
        const revision = uuid(input.revisionId), source = sourceText(input.source), mode = input.mode;
        if (input.language !== 'python' || (mode !== 'sample' && mode !== 'submit')) fail('invalid_input');
        const selection = input.sampleCaseIds;
        if (mode === 'submit' && selection !== undefined) fail('invalid_input');
        if (mode === 'sample' && (!Array.isArray(selection) || !selection.length || selection.length > 10)) fail('invalid_input');
        const ids: string[] = Array.isArray(selection) ? selection.map(uuid) : [];
        if (new Set(ids).size !== ids.length) fail('invalid_input');

        const fingerprint = JSON.stringify([revision, input.language, mode, source, ids]);
        const replay = this.requests.get(key);
        let job: Job;
        if (replay) {
            if (replay.fingerprint !== fingerprint) fail('idempotency_conflict');
            job = this.jobs.get(replay.id)!;
        } else {
            const problem = problems.find(item => item.revisionId === revision);
            if (!problem) fail('revision_changed');
            const examples = ids.map(id => problem.examples.find(e => e.id === id) ?? fail('invalid_input'));
            if (this.scenario === 'grading-unavailable') fail('judge_unavailable');
            if ([...this.jobs.values()].some(item => item.history.state !== 'finished')) fail('quota_exceeded');
            const id = fixtureId(1000 + this.jobs.size);
            job = {
                history: {
                    id, mode, state: 'queued', verdict: null, finishedAt: null, createdAt: this.timestamp(),
                    problemId: problem.id, problemSlug: problem.slug, revisionId: revision, language: input.language,
                },
                source, examples, reads: 0,
            };
            this.jobs.set(id, job);
            this.requests.set(key, { id, fingerprint });
        }
        response.setHeader('Location', '/api/v1/executions/' + job.history.id);
        this.detail(response, job, job.history.state === 'finished' ? 200 : 202);
    }

    readExecution(response: ServerResponse, id: string, sourceOnly: boolean) {
        const job = this.jobs.get(uuid(id));
        if (!job) fail('not_found');
        const row = job.history;
        if (sourceOnly) {
            json(response, { revisionId: row.revisionId, language: row.language, source: job.source });
            return;
        }
        // Reads drive this synthetic queue, so each status is observable even on a slow machine.
        if (row.state !== 'finished') {
            job.reads++;
            if (job.reads === 2) row.state = 'running';
            if (job.reads === 3) {
                const outcomes: Record<string, string> = { rejected: 'wrong_answer', 'runtime-error': 'runtime_error', 'time-limit': 'time_limit' };
                row.state = 'finished';
                row.verdict = row.mode === 'sample' ? 'sample_passed' : outcomes[this.scenario] ?? 'accepted';
                row.finishedAt = this.timestamp();
            }
        }
        this.detail(response, job, 200);
    }

    private detail(response: ServerResponse, job: Job, status: number) {
        const { id, mode, state, verdict, finishedAt } = job.history;
        const detail: Attempt = { id, mode, state, verdict, finishedAt };
        if (state !== 'finished') response.setHeader('Retry-After', '1');
        else if (mode === 'sample') {
            detail.detailsAvailable = true;
            detail.cases = job.examples.map(example => ({ caseId: example.id, outcome: 'passed', actual: example.expected }));
        }
        json(response, detail, status);
    }

    history(url: URL) {
        const mode = url.searchParams.get('mode'), id = url.searchParams.get('problemId');
        if (mode !== null && mode !== 'sample' && mode !== 'submit') fail('invalid_input');
        const problemId = id === null ? null : uuid(id);
        const matches = [...this.jobs.values()].reverse().map(job => job.history)
            .filter(row => (mode === null || row.mode === mode) && (problemId === null || row.problemId === problemId));
        return page(matches, row => row.id, url);
    }

    progress(slug: string) {
        if (slug !== track.slug) fail('not_found');
        const submissions = [...this.jobs.values()].map(job => job.history).filter(row => row.mode === 'submit');
        const items: Progress['items'] = [];
        const topics = track.topics.map(topic => {
            const members = rows.filter(row => row.topicId === topic.id);
            let solved = 0;
            for (const row of members) {
                const attempts = submissions.filter(attempt => attempt.problemId === row.id);
                if (!attempts.length) continue;
                const accepted = attempts.some(attempt => attempt.verdict === 'accepted');
                if (accepted) solved++;
                items.push({ problemId: row.id, status: accepted ? 'solved' : 'attempted', bookmarked: false });
            }
            return { topicId: topic.id, total: members.length, solved };
        });
        return { catalogVersion: track.catalogVersion, total: rows.length, solved: topics.reduce((n, topic) => n + topic.solved, 0), starred: 0, topics, items };
    }
}
