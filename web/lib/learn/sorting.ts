import { parseList } from './simulation.ts';
import type { Lane, Model } from './studio.ts';

const tags = 'ABCDEF';
const program = {
    start: 'Copy input with arrival tags',
    pass: 'Bubble: scan adjacent pairs',
    bubbleTest: '  if right < left',
    bubbleSwap: '    swap neighbors',
    passEnd: '  stop if unchanged, else end -= 1',
    select: 'Selection: scan from first unfixed item',
    selectTest: '  update minimum if item < minimum',
    selectSwap: '  swap minimum to front if needed',
    insert: 'Insertion: take next item',
    insertTest: '  while left exists and item < left',
    insertSwap: '    swap one place left',
    done: 'Return sorted items',
};

type Line = keyof typeof program;
type Sort = 'Bubble sort' | 'Selection sort' | 'Insertion sort';

function trace(title: Sort, values: number[]) {
    const items = values.map((value, i) => ({ value, tag: tags[i] }));
    const steps: Lane[] = [];
    let comparisons = 0, swaps = 0;

    function record(line: Line, caption: string, why: string, ...active: number[]) {
        steps.push({
            title, kind: 'cells', caption, why, line: Object.keys(program).indexOf(line),
            counters: { Comparisons: comparisons, Swaps: swaps },
            tiles: items.map(({ value, tag }, i) => ({
                value, label: '[' + i + ']', note: tag, active: active.includes(i),
            })),
        });
    }

    function less(i: number, j: number, line: Line, yes: string, no: string) {
        const a = items[i], b = items[j];
        const smaller = a.value < b.value;
        const sign = smaller ? '<' : a.value === b.value ? '=' : '>';
        comparisons++;
        record(line, 'Compare', `${a.tag} (${a.value}) ${sign} ${b.tag} (${b.value}). ` + (smaller ? yes : no), i, j);
        return smaller;
    }

    function exchange(i: number, j: number, line: Line, why: string) {
        [items[i], items[j]] = [items[j], items[i]];
        swaps++;
        record(line, 'Swap', why, i, j);
    }

    record('start', 'Input', 'Letters track the original order. Only numbers affect the sort.');
    if (title === 'Bubble sort') {
        for (let end = items.length - 1; end > 0; end--) {
            const before = swaps;
            record('pass', 'Start pass', `Scan from index 0 to ${end}. Larger neighbors move right.`, 0, end);
            for (let i = 0; i < end; i++) {
                if (less(i + 1, i, 'bubbleTest', 'The smaller neighbor needs to move left.', 'Keep this pair in order.'))
                    exchange(i, i + 1, 'bubbleSwap', `${items[i].tag} moves right one place.`);
            }
            if (swaps === before) {
                record('passEnd', 'Stop early', 'No swaps in a full pass means every neighboring pair is in order.');
                break;
            }
            record('passEnd', 'End pass', `${items[end].tag} is largest in this pass. Index ${end} is now final.`, end);
        }
    } else if (title === 'Selection sort') {
        for (let start = 0; start < items.length - 1; start++) {
            let min = start;
            record('select', 'Find minimum', `Start with ${items[min].tag} as the candidate for index ${start}.`, min);
            for (let i = start + 1; i < items.length; i++) {
                if (less(i, min, 'selectTest', `${items[i].tag} becomes the minimum.`, `Keep ${items[min].tag} as the minimum.`))
                    min = i;
            }
            if (min !== start)
                exchange(start, min, 'selectSwap', `Move ${items[min].tag} to index ${start}. ${items[start].tag} jumps to index ${min}.`);
            else record('selectSwap', 'Keep minimum', `${items[min].tag} is already in place. Skip the swap.`, min);
        }
    } else {
        for (let i = 1; i < items.length; i++) {
            record('insert', 'Extend prefix', `Insert ${items[i].tag} into the sorted group of ${i} on its left.`, i);
            for (let j = i; j > 0; j--) {
                if (!less(j, j - 1, 'insertTest', 'Move left past this larger item.', 'Stop here. The left group is sorted.')) break;
                exchange(j, j - 1, 'insertSwap', `${items[j].tag} moves left to index ${j - 1}.`);
            }
        }
    }
    let result = items.length < 2 ? 'There is no pair to compare.' : 'Ascending order reached. No equal keys to track.';
    for (let i = 1; i < items.length; i++) {
        const left = items[i - 1], right = items[i];
        if (left.value !== right.value) continue;
        if (left.tag > right.tag) {
            result = `${left.tag} now precedes ${right.tag} even though both have value ${left.value}. Their arrival order changed.`;
            break;
        }
        result = 'Equal keys kept their arrival order on this input.';
    }
    record('done', 'Sorted', result);
    return steps;
}

export const sorting: Model = {
    fields: [{ key: 'values', kind: 'list', label: 'Values', max: tags.length }],
    presets: [
        { label: 'Duplicates', input: { values: '3,3,1,5,4' } },
        { label: 'Sorted', input: { values: '1,2,3,4,5' } },
        { label: 'Reverse sorted', input: { values: '5,4,3,2,1' } },
        { label: 'Almost sorted', input: { values: '1,2,3,5,4' } },
    ],
    code: Object.values(program),
    run({ values }) {
        const input = parseList(values);
        if (input.length > tags.length) throw new Error('Use up to six values.');
        const traces = [trace('Bubble sort', input), trace('Selection sort', input), trace('Insertion sort', input)];
        const length = Math.max(...traces.map(steps => steps.length));
        return Array.from({ length }, (_, step) => {
            const lanes = traces.map(steps => steps[Math.min(step, steps.length - 1)]);
            const finished = traces.filter(steps => step >= steps.length - 1).length;
            return {
                lanes, line: lanes[0].line!,
                counters: { Items: input.length, Finished: finished },
                operation: step === 0 ? 'Identical input' : finished === 3 ? 'Compare totals' : 'Compare steps',
                why: step === 0 ? 'Each sort gets the same numbers and arrival tags.' :
                    finished === 3 ? 'Compare the counts, then check whether equal numbers kept their original order.' :
                        'Each unfinished sort advances one step. Compare the counters to measure work.',
            };
        });
    },
};
