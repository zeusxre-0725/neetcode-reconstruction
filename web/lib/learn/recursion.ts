import type { Model, Scene, Tile } from './studio.ts';

const limit = 7;

export const recursion: Model = {
    fields: [
        { key: 'rows', label: 'Rows', kind: 'number', min: 0, max: limit - 1 },
        { key: 'stop', label: 'Stop rule • stop(n)', kind: 'select', options: ['n == 0', 'n == 1', 'Never'] },
    ],
    presets: [
        { label: 'Four rows', input: { rows: '4', stop: 'n == 0' } },
        { label: 'No rows', input: { rows: '0', stop: 'n == 0' } },
        { label: 'Wrong base', input: { rows: '4', stop: 'n == 1' } },
        { label: 'Missing base', input: { rows: '2', stop: 'Never' } },
    ],
    code: [
        'def seats(n):',
        '    if stop(n):',
        '        return 0',
        '    prior = seats(n - 1)',
        '    return n + prior',
        'total = seats(rows)',
    ],
    run(input) {
        const rows = Number(input.rows);
        const base = input.stop === 'n == 0' ? 0 : input.stop === 'n == 1' ? 1 : null;
        const scenes: Scene[] = [];
        const stack: number[] = [];
        let peak = 0;

        function step(line: number, operation: string, why: string, note: string, received?: number) {
            const depth = stack.length;
            const tiles: Tile[] = stack.map((n, i) => ({
                label: 'seats',
                value: i === 0 && received !== undefined ? `n = ${n}, prior = ${received}` : `n = ${n}`,
                active: i === 0,
                note: i === 0 ? note : `Await seats(${n - 1})`,
            }));
            tiles.push({
                label: 'script', active: depth === 0,
                value: depth === 0 && received !== undefined ? `rows = ${rows}, total = ${received}` : `rows = ${rows}`,
                note: depth ? `Await seats(${rows})` : note,
            });
            scenes.push({
                line, operation, why,
                counters: { Depth: depth, 'Max depth': peak, Returns: peak - depth },
                lanes: [{ kind: 'frames', title: 'Call stack', tiles, caption: 'Depth counts open seats calls. The script sits below them.' }],
            });
        }

        step(5, `Call seats(${rows})`, 'The script needs a seat count. Each row has as many seats as its row number.', 'Start');
        // Simulate a single chain of calls with an explicit, bounded stack.
        for (let depth = 1; depth <= limit; depth++) {
            const n = rows - depth + 1;
            stack.unshift(n);
            peak = depth;
            step(0, `Enter seats(${n})`, `A new frame binds n to ${n}. Check the stop rule before making another call.`, 'Parameter');
            if (n === base) {
                step(1, 'Stop rule matches', `${n} == ${base} is true. This call can return directly.`, 'True');
                step(2, 'Return 0', n === 0 ? 'No rows means no seats. This result lets the caller resume.'
                    : 'One row has one seat. Returning zero here loses that seat from the final count.', 'Return 0');
                break;
            }
            step(1, 'Stop rule fails', base === null ? 'The “Never” rule fails even at zero. Every call asks for another.'
                : n < base ? `${n} is already below ${base}. Subtracting one moves farther from the base case.`
                : `${n} == ${base} is false. Count the first ${n - 1} rows before adding row ${n}.`, 'False');
            if (depth === limit) {
                step(3, 'Depth limit reached', `The lab blocks seats(${n - 1}) at ${limit} open calls. No call returned, so there is no total. Try n == 0.`, 'Blocked');
                return scenes;
            }
            step(3, `Call seats(${n - 1})`, `This frame keeps n = ${n} while it waits for the smaller call to supply prior.`, 'Call');
        }

        let result = 0;
        stack.shift();
        while (stack.length) {
            const n = stack[0];
            step(3, `Resume seats(${n})`, `The smaller frame leaves the stack. Its result, ${result}, becomes prior in this frame.`, 'Resume', result);
            step(4, `Return ${n + result}`, `Add row ${n} to the smaller count. ${n} + ${result} = ${n + result}.`, `Return ${n + result}`, result);
            result += n;
            stack.shift();
        }
        step(5, `Bind total to ${result}`, base === 1
            ? 'The calls finished, but the count is one short. Change the rule to n == 0 and compare.'
            : 'The outermost call has returned. The script now has the full seat count.', 'Done', result);
        return scenes;
    },
};
