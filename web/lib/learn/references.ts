import { parseList } from './simulation.ts';
import type { Lane, Model, Scene, Tile } from './studio.ts';

export const references: Model = {
    fields: [
        { key: 'values', label: 'Starting list', kind: 'list' },
        { key: 'mode', label: 'How to bind b', kind: 'select', options: ['Share', 'Copy'] },
        { key: 'value', label: 'Item to append', kind: 'number' },
    ],
    presets: [
        { label: 'Share a list', input: { values: '3, 7', mode: 'Share', value: '9' } },
        { label: 'Copy a list', input: { values: '3, 7', mode: 'Copy', value: '9' } },
        { label: 'Equal after rebinding', input: { values: '', mode: 'Share', value: '4' } },
    ],
    code: [
        'a = list(values)',
        'if mode == "Share":',
        '    b = a',
        'else:',
        '    b = a.copy()',
        'b.append(item)',
        'b = []',
        'b.append(item)',
    ],
    run(input) {
        const scenes: Scene[] = [];
        const share = input.mode === 'Share';
        const item = Number(input.value);
        let mutations = 0;
        const a = { id: 'L1', values: parseList(input.values) };
        let b: typeof a | undefined;

        function equalContents(other: typeof a) {
            return other.values.length === a.values.length && other.values.every((v, i) => v === a.values[i]);
        }

        function step(line: number, operation: string, why: string, append = false) {
            const names: Tile[] = [{ label: 'a', value: a.id, active: !b || (append && a === b) }];
            const counters: Scene['counters'] = { Mutations: mutations };
            if (b) {
                names.push({ label: 'b', value: b.id, active: true });
                counters['a is b'] = a === b ? 'True' : 'False';
                counters['a == b'] = equalContents(b) ? 'True' : 'False';
            }
            const lanes: Lane[] = [{ kind: 'bindings', title: 'Name bindings', tiles: names }];
            for (const list of b && b !== a ? [a, b] : [a]) {
                lanes.push({
                    kind: 'cells',
                    title: 'List ' + list.id,
                    tiles: list.values.map((value, i) => ({
                        label: '[' + i + ']', value,
                        active: append && list === b && i === list.values.length - 1,
                    })),
                });
            }
            scenes.push({ line, operation, why, counters, lanes });
        }

        step(0, 'Bind a to L1', 'Create a list from the input. L1 is a label we can follow even if the contents change.');
        step(1, 'Choose how to bind b', share
            ? 'Share selects the first branch. Follow the label beside a.'
            : 'Copy selects the else branch. Watch how many lists appear.');
        b = share ? a : { id: 'L2', values: [...a.values] };
        if (share) {
            step(2, 'Give L1 another name', 'Both names refer to L1. Assigning b = a creates an alias without copying any elements.');
        } else {
            step(4, 'Make a shallow copy', 'L2 has the same elements in the same order as L1. Equality is true, but identity is false.');
        }

        b.values.push(item);
        mutations++;
        step(5, `Append ${item} to ${b.id}`, share
            ? 'One append changes one list. Reading through either name now reveals the new item.'
            : 'The append changes L2 alone. Read a to see the original contents of L1.', true);

        b = { id: share ? 'L2' : 'L3', values: [] };
        step(6, 'Rebind b to ' + b.id, share
            ? 'The empty list is new. The earlier append stays in L1, which a still names.'
            : 'Only lists reachable through a or b are shown. Neither name now refers to L2.');
        b.values.push(item);
        mutations++;
        step(7, `Append ${item} to ${b.id}`, equalContents(b)
            ? 'Both lists now hold the same single value. Their labels still differ, so a is b remains false.'
            : 'Follow b to its new list. This append leaves L1 unchanged.', true);
        return scenes;
    },
};
