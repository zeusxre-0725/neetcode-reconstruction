import { integer, parseList } from './simulation.ts';
import type { Lane, Model, Scene } from './studio.ts';

type Slots = (number | undefined)[];

function storage(title: string, slots: Slots, read?: number, write?: number): Lane {
    return {
        kind: 'cells', title,
        tiles: slots.map((value, i) => ({
            label: '[' + i + ']', value: value ?? '–',
            muted: value === undefined,
            active: i === read || i === write,
            note: i === read ? 'Read' : i === write ? value === undefined ? 'Clear' : 'Write' : undefined,
        })),
    };
}

export const dynamicArrays: Model = {
    fields: [
        { key: 'values', label: 'Initial elements', kind: 'list', max: 6 },
        { key: 'spare', label: 'Spare slots', kind: 'number', min: 0, max: 2 },
        { key: 'insert', label: 'Insertion index', kind: 'number', min: 0, max: 6 },
        { key: 'value', label: 'New value', kind: 'number' },
        { key: 'remove', label: 'Deletion index after insert', kind: 'number', min: 0, max: 6 },
    ],
    presets: [
        { label: 'Grow and shift', input: { values: '4, 6, 8', spare: '0', insert: '1', value: '5', remove: '2' } },
        { label: 'Spare capacity', input: { values: '4, 6, 8', spare: '1', insert: '3', value: '9', remove: '3' } },
        { label: 'Start empty', input: { values: '', spare: '0', insert: '0', value: '7', remove: '0' } },
    ],
    code: [
        'A = reserve(values, spare)',
        'if length == capacity:',
        '    B = slots(max(1, 2 × capacity))',
        '    copy A to B in index order',
        '    A = B',
        'shift right from last to insert',
        'A[insert] = value, length += 1',
        'removed = A[remove]',
        'shift left from remove + 1 to last',
        'length -= 1, clear A[length]',
    ],
    run(input) {
        const scenes: Scene[] = [];
        const spare = Number(input.spare);
        const insert = Number(input.insert);
        const remove = Number(input.remove);
        const value = Number(input.value);
        let slots: Slots = parseList(input.values);
        let length = slots.length;
        if (!integer(spare, 0, 2) || length > 6) throw new Error('Use up to six elements and two spare slots.');
        if (!integer(insert, 0, length)) throw new Error(`Choose an insertion index from 0 to ${length}, including the end.`);
        if (!integer(remove, 0, length)) throw new Error(`After insertion, choose a deletion index from 0 to ${length}.`);
        slots.push(...Array(spare).fill(undefined));
        let copies = 0, shifts = 0;
        let removed: number | undefined;

        function step(line: number, operation: string, why: string, focus: { read?: number; write?: number; next?: Slots } = {}) {
            const { read, write, next } = focus;
            const counters: Scene['counters'] = { Length: length, Capacity: slots.length, Copies: copies, Shifts: shifts };
            if (removed !== undefined) counters.Removed = removed;
            const lanes = [storage('Storage A', slots, read, next ? undefined : write)];
            if (next) lanes.push(storage(`New storage B · ${next.length} slots`, next, undefined, write));
            scenes.push({ line, operation, why, counters, lanes });
        }

        step(0, 'Inspect the slots', `Plan to insert ${value} at index ${insert}. ` + (spare
            ? 'A dash marks a spare slot. Only indices below the length hold elements.'
            : 'There are no spare slots. Compare the length with the capacity.'));
        step(1, 'Check for space', spare
            ? 'The next element fits. Keep this storage and skip the copy.'
            : 'Length equals capacity. Make room before moving any elements.');
        if (!spare) {
            const next: Slots = Array(Math.max(1, slots.length * 2)).fill(undefined);
            step(2, 'Allocate new storage', length
                ? 'Double the number of slots. A remains in use until the copy finishes.'
                : 'Doubling zero would give zero. Reserve one slot to get started.', { next });
            for (let i = 0; i < length; i++) {
                next[i] = slots[i];
                copies++;
                step(3, `Copy index ${i}`, `Read ${slots[i]} from A and write it to the same index in B to preserve order.`, { read: i, write: i, next });
            }
            slots = next;
            step(4, 'Switch storage', `A now refers to the new storage. Capacity is ${slots.length} and length is still ${length}.`);
        }

        for (let i = length - 1; i >= insert; i--) {
            slots[i + 1] = slots[i];
            shifts++;
            step(5, `Shift index ${i} to ${i + 1}`, 'Work from right to left so each original value is read before its slot is overwritten.', { read: i, write: i + 1 });
        }
        slots[insert] = value;
        length++;
        step(6, `Insert ${value} at index ${insert}`, shifts
            ? 'Replace the leftover value in the gap and increase the length by one.'
            : 'Appending uses the next available slot. No existing element needs to shift.', { write: insert });

        removed = slots[remove];
        step(7, `Read index ${remove}`, `Save ${removed} for return before deleting it. The index refers to the list after insertion.`, { read: remove });
        for (let i = remove + 1; i < length; i++) {
            slots[i - 1] = slots[i];
            shifts++;
            step(8, `Shift index ${i} to ${i - 1}`, 'Work from left to right to close the gap. The old slot is still visible until overwritten or cleared.', { read: i, write: i - 1 });
        }
        length--;
        slots[length] = undefined;
        step(9, 'Clear the old last slot', remove === length
            ? 'Deleting the last element needs no shifts. Reduce length by one and keep the capacity.'
            : 'The suffix moved left. Drop the duplicate at the end and keep the spare space for later.', { write: length });
        return scenes;
    },
};
