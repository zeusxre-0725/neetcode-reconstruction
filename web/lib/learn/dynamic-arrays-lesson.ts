import type { LabLesson } from './studio.ts';

export const lesson: LabLesson = {
    slug: 'dynamic-arrays',
    title: 'Arrays and dynamic arrays',
    minutes: 12,
    prerequisite: 'references',
    motivation: 'A recorder stores readings in time order. An occasional late reading belongs near the start. How much work can one insertion cause?',
    objectives: [
        'Distinguish valid element indices from spare slots.',
        'Trace how insertion and deletion move elements while preserving order.',
        'Count the extra copying required when storage fills up.',
    ],
    concept: 'Length counts elements. Capacity counts all allocated slots. A dynamic array can switch to larger storage when full. Here each copy transfers one element during growth. Each shift moves an existing element one slot within the array. Inserting the new value and clearing the last slot are separate writes, excluded from both counts.',
    experiment: 'Run Grow and shift. Watch the copy from A to B, then follow the read and write labels. Predict which value deletion will read after insertion. Change only Spare slots to 1 and replay. Which count changes? Try Start empty to see the first allocation.',
    questions: [
        {
            prompt: 'Start with [4, 6, 8] and two spare slots. Insert 5 at index 1. What will deletion at index 2 return?',
            format: 'number',
            answer: 6,
            hint: 'Write the updated list first. Count from index 0 and stop before the spare slots.',
            reason: 'Inserting 5 moves 6 and 8 right, giving [4, 5, 6, 8]. The third element is now 6.',
        },
        {
            prompt: 'A full array holds three elements. Append a fourth, then delete the first. What are the total copies and shifts in this model?',
            format: 'choice',
            options: ['0 copies, 3 shifts', '3 copies, 0 shifts', '3 copies, 3 shifts'],
            answer: '3 copies, 3 shifts',
            hint: 'Check capacity before appending. After the append, count how many elements must fill the gap left at the front.',
            reason: 'Growth copies the three old elements. The append needs no shift. Deleting index 0 then shifts the three remaining elements left.',
        },
    ],
    detail: 'This abstract model doubles capacity when full, starts with one slot on first growth and retains space on deletion. Python makes no promise of this exact growth policy. A full array of length n takes n copies to grow. With repeated appends from empty, doubling spreads that cost over many operations, giving constant amortized time per append.',
    task: 'A full log holds [10, 20, 40, 50]. Insert the late reading 30 in order, then discard the oldest reading. Predict both counts and the final log. Would one spare slot help?',
    check: 'Insert at index 2. Growth copies four readings, then 40 and 50 shift right. Deleting index 0 shifts four readings left. The result is [20, 30, 40, 50] with four copies and six shifts. One spare slot saves all four copies and leaves the shifts unchanged.',
    summary: 'An index locates a slot directly. Preserving order can require many shifts. Growth adds a separate copying cost when capacity runs out.',
};
