import { parseList } from './simulation.ts';
import type { Model, Scene } from './studio.ts';

type Node = { id: string; value: number; next: Node | null };
const name = (node: Node | null) => node?.id ?? 'null';

export const linkedLists: Model = {
    fields: [
        { key: 'values', label: 'Node values', kind: 'list', max: 6 },
        { key: 'operation', label: 'Operation', kind: 'select', options: ['Insert 7', 'Delete', 'Inspect'] },
        { key: 'index', label: 'Index', kind: 'number', min: 0, max: 6 },
    ],
    presets: [
        { label: 'Insert between nodes', input: { values: '4,9,2', operation: 'Insert 7', index: '1' } },
        { label: 'Start empty', input: { values: '', operation: 'Insert 7', index: '0' } },
        { label: 'Delete the tail', input: { values: '4,4,4', operation: 'Delete', index: '2' } },
        { label: 'Remove the only node', input: { values: '6', operation: 'Delete', index: '0' } },
        { label: 'Past the end', input: { values: '1,2', operation: 'Inspect', index: '3' } },
    ],
    code: [
        'prev, cur, i = null, head, 0',
        'while i < index and cur:',
        '  prev, cur, i = cur, cur.next, i+1',
        'if i < index: stop (past end)',
        'if inserting:',
        '  new = Node(7, next=cur)',
        '  if prev: prev.next = new',
        '  else: head = new',
        '  if not cur: tail = new',
        'else if not cur: stop (no node)',
        'else if inspecting: return cur.value',
        'else:  # delete',
        '  if prev: prev.next = cur.next',
        '  else: head = cur.next',
        '  if cur == tail: tail = prev',
        '  cur = null',
    ],
    run({ values, operation, index }) {
        const initial: Node[] = parseList(values).map((value, i) => ({
            id: String.fromCharCode(65 + i), value, next: null,
        }));
        for (let i = 1; i < initial.length; i++) initial[i - 1].next = initial[i];
        let head: Node | null = initial.at(0) ?? null;
        let tail: Node | null = initial.at(-1) ?? null;
        let prev: Node | null = null;
        let cur = head;
        let hops = 0, writes = 0;
        const scenes: Scene[] = [];

        function step(line: number, action: string, why: string, active: Node | null, extra?: Node) {
            // Follow references for the display. A staged insertion or removed node
            // can still be visible while it is unreachable from head.
            const visible: Node[] = [];
            for (let n = head; n && visible.length <= initial.length; n = n.next) visible.push(n);
            if (extra) visible.push(extra);
            const tiles = visible.map(node => ({
                id: node.id, label: node.id, value: node.value,
                to: node.next ? [node.next.id] : [],
                active: node === active,
                note: [
                    node === head && 'Head', node === tail && 'Tail', node === prev && 'Prev',
                    node === extra && (node === cur ? 'Unlinked' : 'New'),
                ].filter(Boolean).join(' · '),
            }));
            scenes.push({
                line, operation: action, why,
                counters: { Head: name(head), Tail: name(tail), Cursor: name(cur), Hops: hops, Writes: writes },
                lanes: [{ kind: 'links', title: 'Nodes and next links', tiles }],
            });
        }

        const target = Number(index);
        step(0, 'Start at the head', head
            ? 'The cursor (cur) starts at index 0. The requested index is ' + target + '.'
            : 'Both endpoints are null. Index 0 is available for a first insertion.', cur);
        while (cur && hops < target) {
            prev = cur;
            cur = prev.next;
            hops++;
            step(2, 'Follow ' + prev.id + '.next', cur
                ? 'The cursor reaches ' + cur.id + ' at index ' + hops + '. Keep ' + prev.id + ' as its predecessor.'
                : 'The last link leads to null. This gap at index ' + hops + ' can accept an append.', cur ?? prev);
        }
        if (hops < target) {
            step(3, 'Past the end', 'Index ' + target + ' would leave a gap. Stop without changing the list.', tail);
        } else if (operation === 'Insert 7') {
            const fresh: Node = { id: String.fromCharCode(65 + initial.length), value: 7, next: cur };
            writes++;
            step(5, 'Set ' + fresh.id + '.next to ' + name(cur), cur
                ? 'Save the link to ' + cur.id + ' before changing the incoming reference. The new node is still outside the chain.'
                : 'The new node has no successor. Its next link starts at null.', fresh, fresh);
            writes++;
            if (prev) {
                prev.next = fresh;
                step(6, 'Redirect ' + prev.id + '.next', 'Following ' + prev.id + '.next now reaches ' + fresh.id + '. Its next link still leads to ' + name(cur) + '.', prev);
            } else {
                head = fresh;
                step(7, 'Move the head to ' + fresh.id, 'There is no predecessor at index 0. The head reference brings the new node into the chain.', fresh);
            }
            if (!cur) {
                tail = fresh;
                writes++;
                step(8, 'Set the tail to ' + fresh.id, 'The new node is last. Update the tail so it points to the end of the chain.', fresh);
            }
        } else if (!cur) {
            step(9, 'No node here', 'The cursor is null. There is no value to inspect or node to remove at this index.', tail);
        } else if (operation === 'Inspect') {
            step(10, 'Read ' + cur.id + ' and return ' + cur.value, 'The cursor has reached index ' + hops + '. Reading its value leaves the links untouched.', cur);
        } else {
            const removed = cur;
            writes++;
            if (prev) prev.next = removed.next;
            else head = removed.next;
            const incoming = prev ? prev.id + '.next' : 'head';
            step(prev ? 12 : 13, 'Bypass ' + removed.id,
                'Set ' + incoming + ' to ' + name(removed.next) + '. The chain from head now skips ' + removed.id + '.',
                prev ?? head ?? removed, removed);
            if (cur === tail) {
                tail = prev;
                writes++;
                step(14, 'Set the tail to ' + name(tail), tail
                    ? 'The predecessor is now last. Its next link already points to null.'
                    : 'The list is empty. Both head and tail must be null.', tail ?? removed, removed);
            }
            cur = null;
            step(15, 'Clear the cursor', 'The cursor no longer needs ' + removed.id + '. Only nodes reachable from head remain in the diagram.', head);
        }
        return scenes;
    },
};
