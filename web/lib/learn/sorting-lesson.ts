import type { LabLesson } from './studio.ts';

export const lesson: LabLesson = {
    slug: 'sorting',
    title: 'Comparing sorting algorithms',
    minutes: 14,
    prerequisite: 'dynamic-arrays',
    motivation: 'A repair desk handles lower priority numbers first. Two customers have the same number. Can sorting the tickets quietly send the later arrival to the front?',
    objectives: [
        'Trace how bubble, selection and insertion sort put values in ascending order.',
        'Compare work on sorted and reverse-sorted inputs.',
        'Use arrival tags to spot when a sort changes the order of ties.',
    ],
    concept: 'Bubble sort moves a largest remaining value to the right on each pass. Selection sort finds a minimum and puts it at the front of the remaining group. Insertion sort takes the next item and moves it left into the sorted group.',
    experiment: 'With Duplicates, track letters A and B through the first selection swap. Brackets show indices. Then compare Sorted and Reverse sorted. Count one comparison per test of two values and one swap per exchange of two positions. Loop checks and playback time do not count.',
    detail: 'A stable sort preserves the input order of equal keys on every input. Bubble and insertion here swap only strictly out-of-order neighbors, so tied items cannot cross. Selection can jump over a tie. It always makes n(n − 1)/2 comparisons, while these bubble and insertion variants need only n − 1 on sorted, nonempty input. All three have quadratic worst-case comparison counts.',
    questions: [
        {
            format: 'choice',
            prompt: 'For A = 2, B = 2, C = 1 in that order, what is the tag order after the first selection swap?',
            options: ['C, A, B', 'C, B, A', 'A, C, B'],
            answer: 'C, B, A',
            hint: 'Selection exchanges the first ticket with the minimum ticket. The middle ticket stays where it is.',
            reason: 'C trades places with A. That sends A past B even though neither 2 was smaller than the other.',
        },
        {
            format: 'choice',
            prompt: 'On [1, 2, 3, 4], which sorts finish with exactly three value comparisons?',
            options: ['All three', 'Only insertion', 'Bubble and insertion'],
            answer: 'Bubble and insertion',
            hint: 'Bubble can stop after a pass without swaps. Insertion tests each new item against its neighbor. Selection still scans every remaining group.',
            reason: 'Bubble checks three pairs once. Each of the three insertions stops at its first comparison. Selection compares 3 + 2 + 1 pairs even though it never swaps.',
        },
    ],
    task: 'Tickets arrive with priorities [1, 2, 3, 4, 1]. Keep earlier arrivals first on ties. Which of the stable sorts here needs fewer comparisons? Predict the tag order, then test it.',
    check: 'Both give A, E, B, C, D. Insertion uses seven comparisons, three for the sorted start and four to place E after A. Bubble uses ten because E can move left only once per pass.',
    summary: 'The same sorted numbers can hide different tie orders and costs. Next, move the last ticket one position earlier in the input and predict which counters change.',
};
