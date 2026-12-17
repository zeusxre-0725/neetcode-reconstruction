import type { LabLesson } from './studio.ts';

export const lesson: LabLesson = {
    slug: 'stacks-queues',
    title: 'Stacks and queues',
    minutes: 12,
    prerequisite: 'linked-lists',
    motivation: 'An editor must undo the latest change first. A print service should handle the oldest waiting request first. How does each know which job to take?',
    objectives: [
        'Trace push and pop on a stack and enqueue and dequeue on a queue.',
        'Decide when a removal is safe and predict which job it returns.',
        'Order the same operations to reach two different target states.',
    ],
    concept: 'A stack adds and removes at the top. That gives last in, first out (LIFO). A queue adds at the back and removes at the front, giving first in, first out (FIFO). Each event here acts on both structures. A nonzero number adds a job. Zero requests a removal.',
    experiment: 'Step through Mixed arrivals until the first zero. Read the stack from the top and the queue from the front. Which job disappears from each? Then try Matching jobs. Follow the arrival numbers to tell equal values apart.',
    detail: 'This model checks for empty structures before removing. Some libraries raise an error on an empty pop, while other APIs return a special result. Both structures here always have the same size because they receive the same requests and begin empty.',
    questions: [
        {
            prompt: 'Jobs 2 and 9 arrive in that order. Which pair will the first removal return?',
            format: 'choice',
            options: ['Stack 2, queue 9', 'Stack 9, queue 2', 'Both 9'],
            answer: 'Stack 9, queue 2',
            hint: 'Push puts 9 on top. Enqueue puts 9 behind the job already waiting.',
            reason: 'Pop takes the newest arrival, 9. Dequeue takes the oldest, 2.',
        },
        {
            prompt: 'Run 0, 3, 6, 0, 8 from empty. Which value is now at the front of the queue?',
            format: 'number',
            answer: 6,
            hint: 'An empty removal does not reserve a future job. Cross out the first waiting job only when a zero meets a nonempty queue.',
            reason: 'The first zero finds no job. The second removes 3, leaving 6 ahead of the new arrival 8.',
        },
    ],
    construction: {
        type: 'construct',
        prompt: 'Start empty. Make the stack read 6, 4 from the top and the queue read 8, 6 from the front. Each step acts on both structures.',
        steps: [
            { instruction: 'push(4) and enqueue(4)', hint: 'The missing job in the final queue must arrive first. Dequeue takes the oldest job.' },
            { instruction: 'push(8) and enqueue(8)', hint: 'The final stack is missing 8. It must be on top for the one pop, while 4 is still at the front of the queue.' },
            { instruction: 'pop() and dequeue()', hint: 'The stack now has 8 on top. Adding 6 before the removal would cause pop to take 6 instead.' },
            { instruction: 'push(6) and enqueue(6)', hint: 'The last arrival belongs at the top of the stack and at the back of the queue.' },
        ],
        result: 'Pop took 8 while dequeue took 4. Adding 6 put it above 4 in the stack and behind 8 in the queue. Replay 4, 8, 0, 6 to check.',
    },
    task: 'A drawing app queues exports while you work. Which structure should store edits for Undo, and which should store export requests if earlier requests must run first?',
    check: 'Push edits onto a stack and pop the newest edit for Undo. Enqueue exports and dequeue the oldest pending request when the worker is free. Disable each action if its own structure is empty.',
    summary: 'A stack returns the newest remaining item. A queue returns the oldest. A removal needs an item to return.',
};
