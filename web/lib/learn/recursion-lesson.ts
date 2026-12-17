import type { LabLesson } from './studio.ts';

export const lesson: LabLesson = {
    slug: 'recursion',
    title: 'Recursion',
    minutes: 11,
    prerequisite: 'functions',
    motivation: 'A theatre has one seat in row 1, two in row 2 and so on. If you knew the seat count for the first three rows, how much work would it take to include row 4?',
    objectives: [
        'Identify a base case that gives the right answer without another call.',
        'Predict the deepest stack and trace results back through waiting calls.',
        'Diagnose a rule that returns too early or never matches.',
    ],
    concept: 'A recursive function calls itself. Here seats(n) asks for the count through row n − 1 and saves its own n for later. A base case answers directly. The first answer lets each waiting call add its row in turn. This lab simulates a fixed example without running Python.',
    experiment: 'Step through Four rows until a frame returns 0. Read each n from the top down. Follow prior as the frames leave. Now try Wrong base and Missing base. Which run gives a number you should distrust, and which never gets to an addition?',
    detail: 'In the pseudocode, stop(n) stands for the selected test. The lab freezes at seven open seats calls if another would be needed. Python has its own recursion limit and typically raises RecursionError when a call exceeds it. Even a correct rule can need too many frames on large inputs.',
    questions: [
        {
            format: 'number',
            prompt: 'Start with 3 rows and stop at n == 0. What is the maximum number of seats frames open at once? Exclude the script.',
            answer: 4,
            hint: 'Count the frame that checks zero too. No waiting call can finish until that frame supplies an answer.',
            reason: 'The frames for 3, 2, 1 and 0 overlap. Depth peaks at four, even though only three frames add seats.',
        },
        {
            format: 'choice',
            prompt: 'Start at 0 rows with the rule n == 1. What happens if each new call subtracts one?',
            options: ['The script receives 0 immediately', 'The next call reaches 1', 'No result reaches the script'],
            answer: 'No result reaches the script',
            hint: 'The rule requires equality. Write down the next two values after zero and check whether either gets closer to one.',
            reason: 'The calls visit 0, −1, −2 and keep moving away from 1. The lab stops the trace at its depth limit with all calls still waiting.',
        },
    ],
    task: 'A file sits inside three nested folders below the root. To count how many parent links lead from its folder to the root, what should the root return? What should each other folder add?',
    check: 'Return 0 at the root. For each other folder, count the links from its parent and add 1. The results travel back as 0, 1, 2 and 3. This assumes the parent links lead to the root without a cycle.',
    summary: 'A base case needs both a correct answer and a path to reach it. Each smaller call grows the stack. Its result lets the waiting caller finish.',
};
