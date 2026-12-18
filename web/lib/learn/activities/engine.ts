export type Choice = {
    text: string;
    feedback: string;
    misconception?: string;
};

export type Operation =
    | { end: 'front' | 'back'; action: 'take' }
    | { end: 'front' | 'back'; action: 'add'; value: number };

export type Activity = {
    id: string;
    version: number;
    concept: string;
    objective: string;
    difficulty: 'intro' | 'core' | 'stretch';
    prompt: string;
    hints: [string, string, string];
    explanation: string;
    transfer: string;
    code?: string[];
} & (
    | { kind: 'predict' | 'complete' | 'compare' | 'transfer'; choices: Choice[]; answer: number }
    | { kind: 'debug'; code: string[]; line: number; choices: Choice[]; answer: number }
    | { kind: 'order'; steps: string[]; before: [number, number][]; feedback: string }
    | { kind: 'classify'; labels: string[]; items: (Choice & { answer: number })[] }
    | { kind: 'build'; initial: number[]; target: number[]; operations: Operation[]; limit: number; feedback: string }
);

export type Result = { valid: boolean; correct: boolean; message: string; misconception?: string };

type Build = Extract<Activity, { kind: 'build' }>;

function index(value: number, length: number) {
    return Number.isInteger(value) && value >= 0 && value < length;
}

// Check the bound before inspecting entries. Array.every skips holes.
function list(value: unknown, min = 2, max = 6): value is unknown[] {
    if (!Array.isArray(value) || value.length < min || value.length > max) return false;
    for (let i = 0; i < value.length; i++) if (!Object.hasOwn(value, i)) return false;
    return true;
}

function sameState(a: number[], b: number[]) {
    return a.length === b.length && a.every((item, i) => item === b[i]);
}

function move(state: number[], operation: Operation) {
    if (operation.action === 'add')
        return operation.end === 'front' ? [operation.value, ...state] : [...state, operation.value];
    if (!state.length) return null;
    return operation.end === 'front' ? state.slice(1) : state.slice(0, -1);
}

export function construct(activity: Build, response: number[]): number[] | null {
    if (!list(response, 0, activity.limit)) return null;
    let state = [...activity.initial];
    for (const step of response) {
        if (!index(step, activity.operations.length)) return null;
        const next = move(state, activity.operations[step]);
        if (!next) return null;
        state = next;
    }
    return state;
}

function invalid(message: string): Result {
    return { valid: false, correct: false, message };
}

function retry(message: string, misconception?: string): Result {
    return { valid: true, correct: false, message, misconception };
}

// Responses contain only zero-based indices. Incomplete submissions do not produce evidence.
export function evaluate(activity: Activity, response: unknown): Result {
    if (!list(response, 0, 6) || !response.every((i): i is number => Number.isInteger(i)))
        return invalid('Complete the task using the available controls before checking.');

    const success = { valid: true, correct: true, message: activity.explanation };
    switch (activity.kind) {
        case 'order': {
            const { steps, before } = activity;
            if (response.length !== steps.length || new Set(response).size !== steps.length ||
                !response.every(i => index(i, steps.length))) return invalid('Use each instruction exactly once.');
            const conflict = before.find(([a, b]) => response.indexOf(a) > response.indexOf(b));
            if (!conflict) return success;
            return retry('“' + steps[conflict[1]] + '” comes too early. ' + activity.feedback);
        }
        case 'build': {
            if (!response.length) return invalid('Choose at least one operation before checking the result.');
            const state = construct(activity, response);
            if (!state) return invalid('Stay within the move limit and only take from a nonempty collection.');
            if (sameState(state, activity.target)) return success;
            return retry('You reached [' + state.join(', ') + ']. ' + activity.feedback);
        }
        case 'classify': {
            const { labels, items } = activity;
            if (response.length !== items.length || !response.every(i => index(i, labels.length)))
                return invalid('Choose one label for each item.');
            const missed = items.find((item, i) => item.answer !== response[i]);
            if (!missed) return success;
            return retry('Revisit “' + missed.text + '”. ' + missed.feedback, missed.misconception);
        }
        default: {
            const debug = activity.kind === 'debug';
            const answer = response[debug ? 1 : 0];
            if (response.length !== (debug ? 2 : 1) || !index(answer, activity.choices.length) ||
                (debug && !index(response[0], activity.code.length)))
                return invalid(debug ? 'Select a line and a correction.' : 'Select one choice.');
            if (debug && response[0] !== activity.line)
                return retry('Line ' + (response[0] + 1) + ' can stay. Trace the first point where the state or control flow goes wrong.');
            const choice = activity.choices[answer];
            if (answer !== activity.answer) return retry(choice.feedback, choice.misconception);
            return { ...success, message: choice.feedback + ' ' + activity.explanation };
        }
    }
}

function identifier(value: string) {
    return typeof value === 'string' && value.length <= 64 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value);
}

function text(value: string) {
    return typeof value === 'string' && value.length <= 500 && value.trim().length > 0;
}

function distinct(values: string[]) {
    return values.every(text) && new Set(values.map(value => value.trim())).size === values.length;
}

// Check that a dependency can always be satisfied next until none remain.
function cyclic(before: [number, number][]) {
    let pending = before;
    while (pending.length) {
        const blocked = new Set(pending.map(([, step]) => step));
        const remaining = pending.filter(([step]) => blocked.has(step));
        if (remaining.length === pending.length) return true;
        pending = remaining;
    }
    return false;
}

// At most four operations and six moves. Use the same transitions as the learner.
function reachable(activity: Build, state = activity.initial, left = activity.limit): boolean {
    if (sameState(state, activity.target)) return true;
    if (!left) return false;
    return activity.operations.some(operation => {
        const next = move(state, operation);
        return next !== null && reachable(activity, next, left - 1);
    });
}

export function validateActivities(activities: Activity[], concepts: string[]): void {
    const ids = new Set<string>();
    for (const activity of activities) {
        if (!identifier(activity?.id)) throw new Error('Invalid activity id. Use up to 64 lowercase letters, digits and separating hyphens.');
        function check(ok: boolean, error: string) {
            if (!ok) throw new Error(activity.id + ' — ' + error);
        }
        check(!ids.has(activity.id), 'Duplicate activity id');
        ids.add(activity.id);
        check(activity.version === 1, 'Unsupported activity version');
        check(concepts.includes(activity.concept), 'Unknown concept');
        check(['intro', 'core', 'stretch'].includes(activity.difficulty), 'Invalid difficulty');
        for (const field of ['objective', 'prompt', 'explanation', 'transfer'] as const)
            check(text(activity[field]), 'Provide ' + field + ' in 1–500 characters');
        check(list(activity.hints, 3, 3) && distinct(activity.hints), 'Provide three distinct hints');
        if (activity.code !== undefined || activity.kind === 'debug')
            check(list(activity.code, 1, 10) && activity.code.every(line => text(line) && !/[\r\n]/.test(line)),
                'Provide 1–10 nonempty code lines with one line per entry');

        switch (activity.kind) {
            case 'order': {
                const { steps, before } = activity;
                check(list(steps) && distinct(steps), 'Provide 2–6 distinct steps');
                check(list(before, 1, 15) && before.every(pair => list(pair, 2, 2) && pair.every(i => index(i, steps.length))),
                    'Provide before pairs of valid step indices');
                check(!cyclic(before), 'Cyclic step dependencies');
                check(before.some(([a, b]) => a > b), 'Starting order already satisfies all dependencies');
                check(text(activity.feedback), 'Missing or oversized ordering feedback');
                break;
            }
            case 'build': {
                for (const field of ['initial', 'target'] as const) {
                    const state = activity[field];
                    check(list(state, 0, 6) && state.every(n => index(n, 100)), 'Invalid ' + field + ' state. Use up to six integers from 0 to 99');
                }
                check(index(activity.limit, 7) && activity.limit > 0, 'Set the move limit between 1 and 6');
                const { operations, initial, target } = activity;
                check(list(operations, 2, 4) && operations.every(op => (op?.end === 'front' || op?.end === 'back') &&
                    (op.action === 'take' || (op.action === 'add' && index(op.value, 100)))), 'Provide 2–4 valid operations');
                const keys = operations.map(op => op.end + (op.action === 'take' ? 'take' : 'add' + op.value));
                check(new Set(keys).size === keys.length, 'Duplicate operation');
                check(text(activity.feedback), 'Missing or oversized construction feedback');
                check(!sameState(initial, target), 'Starting state already matches target');
                check(reachable(activity), 'Target unreachable within move limit');
                break;
            }
            case 'predict':
            case 'complete':
            case 'compare':
            case 'transfer':
            case 'debug':
            case 'classify': {
                const field = activity.kind === 'classify' ? 'items' : 'choices';
                const options = activity.kind === 'classify' ? activity.items : activity.choices;
                check(list(options) && distinct(options.map(option => option?.text)), 'Provide 2–6 distinct ' + field);
                for (const option of options) {
                    check(text(option.feedback), 'Missing or oversized feedback for ' + option.text);
                    check(option.misconception === undefined || identifier(option.misconception), 'Invalid misconception id');
                }
                if (activity.kind === 'classify') {
                    const { labels, items } = activity;
                    check(list(labels) && distinct(labels), 'Provide 2–6 distinct labels');
                    check(items.every(item => index(item.answer, labels.length)), 'Invalid classification answer index');
                } else {
                    check(index(activity.answer, options.length), 'Invalid choice answer index');
                    check(!options[activity.answer].misconception, 'Remove misconception id from the correct choice');
                    if (activity.kind === 'debug') check(index(activity.line, activity.code.length), 'Invalid debug line index');
                }
                break;
            }
            default:
                check(false, 'Unsupported activity kind');
        }
    }
}
