import type { Model, Scene, Tile } from './studio.ts';

export const functions: Model = {
    fields: [
        { key: 'guests', label: 'Guests', kind: 'number', min: 0, max: 99 },
        { key: 'spares', label: 'Spare cups', kind: 'number', min: 0, max: 99 },
    ],
    presets: [
        { label: 'Picnic for four', input: { guests: '4', spares: '1' } },
        { label: 'Spares only', input: { guests: '0', spares: '3' } },
        { label: 'No spares', input: { guests: '6', spares: '0' } },
    ],
    code: [
        'def pairs(n):',
        '    n = n * 2',
        '    return n',
        'def pack(n, extra):',
        '    cups = pairs(n)',
        '    return cups + extra',
        'total = pack(guests, spares)',
    ],
    run(input) {
        const guests = Number(input.guests);
        const spares = Number(input.spares);
        const cups = guests * 2;
        const total = cups + spares;
        const script = { label: 'script', value: `guests = ${guests}, spares = ${spares}`, note: 'Await pack' };
        const pack = { label: 'pack', value: `n = ${guests}, extra = ${spares}`, note: 'Await pairs' };
        const pairs = { label: 'pairs', value: `n = ${guests}`, note: 'Parameter' };
        const doubled = { ...pairs, value: `n = ${cups}`, note: 'Local' };
        const resumed = { ...pack, value: `${pack.value}, cups = ${cups}`, note: 'Local cups' };

        function step(line: number, operation: string, why: string, returns: number, ...stack: Tile[]): Scene {
            const tiles = stack.map((tile, i) => ({ ...tile, active: i === 0 }));
            return {
                line, operation, why,
                counters: { Calls: stack.length - 1 + returns, Returns: returns },
                lanes: [{ kind: 'frames', title: 'Call stack', tiles, caption: 'The top row runs. Each lower row waits for a result.' }],
            };
        }

        return [
            step(6, 'Call pack', `The script passes ${guests} and ${spares} to pack. It needs the result before it can bind total.`,
                0, { ...script, note: 'Start' }),
            step(3, 'Open a frame for pack', 'The first argument binds to n and the second to extra. These names belong to this call.',
                0, { ...pack, note: 'Parameters' }, script),
            step(4, 'Call pairs', `To find the number of cups for guests, pack passes its n (${guests}) to pairs. The assignment to cups must wait.`,
                0, { ...pack, note: 'Call pairs' }, script),
            step(0, 'Open a frame for pairs', 'Both calls have a parameter named n. Each frame keeps its own binding.',
                0, pairs, pack, script),
            step(1, 'Double the local count', `Only n in pairs is rebound to ${guests} × 2 = ${cups}. The n in pack stays at ${guests}.`,
                0, doubled, pack, script),
            step(2, `Return ${cups} from pairs`, 'The top frame supplies its n as the result. The waiting call will take that value and resume.',
                0, { ...doubled, note: `Return ${cups}` }, pack, script),
            step(4, 'Resume pack', 'The pairs frame is gone. Its result binds to cups in pack, alongside the original n and extra.',
                1, resumed, script),
            step(5, `Return ${total} from pack`, `Add the spares once, after doubling the guest count. ${cups} + ${spares} = ${total}.`,
                1, { ...resumed, note: `Return ${total}` }, script),
            step(6, 'Bind total in the script', `Both calls have finished. The script can use total (${total}). The name cups was local to pack.`,
                2, { ...script, value: `${script.value}, total = ${total}`, note: 'Done' }),
        ];
    },
};
