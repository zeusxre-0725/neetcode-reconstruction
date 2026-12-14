// Inputs are data. Each model produces a bounded trace of independent snapshots.
export type Activity =
    | { kind: 'assignment'; start: number }
    | { kind: 'condition'; reading: number }
    | { kind: 'loop'; limit: number }
    | { kind: 'index'; values: number[]; index: number }
    | { kind: 'traversal'; values: number[] }
    | { kind: 'linear' | 'binary'; values: number[]; target: number }
    | { kind: 'growth'; size: number };

export type Frame = {
    line: string;
    why: string;
    state: Record<string, number | string>;
    current?: number;
    visited?: number[];
    range?: [number, number];
    found?: number | null;
};

export function integer(value: number, min = -99, max = 99) {
    return Number.isInteger(value) && value >= min && value <= max;
}

export function parseList(text: string) {
    if (!text.trim()) return [];
    const parts = text.split(',').map(item => item.trim());
    if (text.length > 80 || parts.length > 10 || parts.some(item => !/^-?\d{1,2}$/.test(item)))
        throw new Error('Use up to 10 comma-separated integers from −99 to 99.');
    return parts.map(Number);
}

export function validateActivity(a: Activity) {
    if (['index', 'traversal', 'linear', 'binary'].includes(a.kind) && !('values' in a))
        throw new Error('Missing array values.');
    if ('values' in a && (!Array.isArray(a.values) || a.values.length > 10 || !a.values.every(x => integer(x))))
        throw new Error('Use up to 10 integers from −99 to 99.');
    switch (a.kind) {
        case 'condition':
            if (!integer(a.reading)) throw new Error('Use a reading from −99 to 99.');
            break;
        case 'assignment':
            if (!integer(a.start, 0, 99)) throw new Error('Start with 0 to 99 tickets.');
            break;
        case 'loop':
            if (!integer(a.limit, 0, 12)) throw new Error('Use a whole number from 0 to 12.');
            break;
        case 'index':
            if (!a.values.length) throw new Error('An empty array has no valid index.');
            if (!integer(a.index, 0, a.values.length - 1)) throw new Error('Choose an index from 0 to ' + (a.values.length - 1) + '.');
            break;
        case 'traversal': break;
        case 'linear':
        case 'binary':
            if (!integer(a.target)) throw new Error('Use a target from −99 to 99.');
            if (a.kind === 'binary' && a.values.some((x, i) => i > 0 && x < a.values[i - 1]))
                throw new Error('Binary search needs sorted values. Rearrange them in ascending order so a comparison can rule out one side.');
            break;
        case 'growth':
            if (!integer(a.size, 2, 128)) throw new Error('Choose an input size from 2 to 128.');
            break;
        default: throw new Error('Unknown activity.');
    }
}

export function growth(n: number) {
    validateActivity({ kind: 'growth', size: n });
    return [1, Math.log2(n), n, n * Math.log2(n), n * n];
}

function search({ kind, values, target }: Extract<Activity, { target: number }>): Frame[] {
    const binary = kind === 'binary';
    const visited: number[] = [];
    let left = 0;
    let right = values.length - 1;
    const bounds = (): Record<string, number> => binary ? { left, right } : {};
    const frames: Frame[] = [{
        line: 'Find ' + target, why: binary ? 'Both bounds are inclusive. Round the midpoint down.' : 'Read from left to right. Stop at the first match.',
        state: { ...bounds(), comparisons: 0 }, range: [left, right],
    }];
    while (left <= right) {
        const i = binary ? Math.floor((left + right) / 2) : left;
        const value = values[i];
        visited.push(i);
        const match = value === target;
        const lower = value < target;
        const frame: Frame = {
            line: 'values[' + i + '] = ' + value + (match ? ' = ' : lower ? ' < ' : ' > ') + target,
            current: i, visited: [...visited], range: [left, right],
            state: { ...bounds(), [binary ? 'mid' : 'index']: i, comparisons: visited.length },
            why: match ? 'Found ' + target + ' at index ' + i + '. ' + (binary ? 'This midpoint matches. An earlier duplicate may exist.' : 'Every earlier position has already been checked.')
                : !binary ? 'No match here. Advance one position.'
                : lower ? 'Everything through index ' + i + ' is too small. Move left to ' + (i + 1) + '.'
                : 'Everything from index ' + i + ' onward is too large. Move right to ' + (i - 1) + '.',
        };
        frames.push(frame);
        if (match) {
            frame.found = i;
            return frames;
        }
        if (binary && !lower) right = i - 1;
        else left = i + 1;
    }
    frames.push({
        line: 'Target absent', why: !values.length ? 'There are no elements to compare.' :
            binary ? 'Left has passed right. No candidate remains.' : 'All positions have been checked.',
        range: [left, right], visited, found: null, state: { ...bounds(), comparisons: visited.length },
    });
    return frames;
}

export function trace(a: Exclude<Activity, { kind: 'growth' }>): Frame[] {
    validateActivity(a);
    switch (a.kind) {
        case 'assignment': {
            const tickets = a.start;
            return [
                { line: 'tickets = ' + tickets, state: { tickets }, why: 'Start the shift with this many open tickets.' },
                { line: 'at_open = tickets', state: { tickets, at_open: tickets }, why: 'Record the current number under a second name.' },
                { line: 'tickets = tickets + 3', state: { tickets: tickets + 3, at_open: tickets }, why: 'Read the old count, add three arrivals, then replace tickets. The opening count stays fixed.' },
                { line: 'tickets = tickets - 2', state: { tickets: tickets + 1, at_open: tickets }, why: 'Two tickets closed. Only tickets changes, leaving one more open than at the start.' },
            ];
        }
        case 'condition': {
            const quiet = a.reading <= 4;
            const state = { reading: a.reading };
            return [
                { line: 'if reading <= 4', state, why: 'Decide whether this minute counts as quiet.' },
                { line: a.reading + ' ≤ 4 → ' + quiet, state: { ...state, test: String(quiet) },
                    why: a.reading === 4 ? 'Equality is included by ≤. A strict < would exclude 4.' : quiet ? 'The reading is below the cutoff.' : 'The reading exceeds the cutoff.' },
                { line: quiet ? 'if → quiet' : 'else → loud', state: { ...state, test: String(quiet), branch: quiet ? 'quiet' : 'loud' },
                    why: quiet ? 'Take the quiet branch and skip the alternative.' : 'The test failed, so take the loud branch.' },
            ];
        }
        case 'loop': {
            let total = 0;
            const frames: Frame[] = [{ line: 'i = 1, total = 0', state: { i: 1, total }, why: 'Check the counter before adding any rows.' }];
            for (let i = 1; i <= a.limit; i++) {
                total += i;
                frames.push({ line: i + ' ≤ ' + a.limit + ' → true', state: { i: i + 1, total },
                    why: 'Add row ' + i + ' (' + (total - i) + ' + ' + i + '). Advance i to ' + (i + 1) + ' for the next check.' });
            }
            frames.push({ line: (a.limit + 1) + ' ≤ ' + a.limit + ' → false', state: { i: a.limit + 1, total },
                why: 'Stop before adding another row. The loop ran ' + a.limit + ' times.' });
            return frames;
        }
        case 'index': return [
            { line: 'values[' + a.index + ']', state: { length: a.values.length }, why: 'Count offsets from zero, or select a cell to change the index.' },
            { line: 'values[' + a.index + '] = ' + a.values[a.index], state: { length: a.values.length, index: a.index, value: a.values[a.index] },
                current: a.index, why: 'Offset ' + a.index + ' identifies item number ' + (a.index + 1) + '. No earlier element needs to be read.' },
        ];
        case 'traversal': {
            let total = 0;
            const frames: Frame[] = [{ line: 'total = 0', state: { total, processed: 0 }, why: 'The sum of zero readings is zero.' }];
            a.values.forEach((x, i) => {
                const before = total;
                total += x;
                frames.push({ line: 'total = total + values[' + i + ']', state: { total, processed: i + 1 },
                    current: i, visited: a.values.slice(0, i + 1).map((_, j) => j),
                    why: before + ' + (' + x + ') = ' + total + '. The total now covers indices 0 through ' + i + '.' });
            });
            frames.push({ line: 'Return ' + total, state: { total, processed: a.values.length },
                visited: a.values.map((_, i) => i), why: 'Every element contributed exactly once.' });
            return frames;
        }
        case 'linear':
        case 'binary': return search(a);
    }
}
