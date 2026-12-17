import type { LabLesson } from './studio.ts';

export const lesson: LabLesson = {
    slug: 'functions',
    title: 'Functions and the call stack',
    minutes: 9,
    prerequisite: 'state',
    motivation: 'A picnic needs two cups per guest plus a few spares. One helper counts pairs of cups. Another adds the spares. How does the first helper get its answer back to the second?',
    objectives: [
        'Follow an argument into a parameter in a new stack frame.',
        'Tell two local names apart even when they have the same spelling.',
        'Predict which assignment receives a return value.',
    ],
    concept: 'Calling a function pauses its caller. A new frame at the top of the stack holds the function’s parameters and local variables. Read down the stack to see who is waiting. A return removes the top frame and sends one result back to the caller.',
    experiment: 'Step through Picnic for four. Pause when pairs doubles n and compare the two rows named pairs and pack. Follow the result into cups, then into the final sum. Try Spares only. Does doubling zero skip a call?',
    detail: 'Scope tells you where a name is available. The script cannot read the local name cups from pack. The call’s frame leaves this stack when pack returns. A value can outlive the call if another name still refers to it. The counters count function calls and completed returns, excluding the script.',
    questions: [
        {
            format: 'number',
            prompt: 'With 5 guests and 2 spares, pairs has just doubled its n to 10. What is n in the waiting pack frame?',
            answer: 5,
            hint: 'Find the frame that executed n = n * 2. Which frame still holds the guest count?',
            reason: 'The two parameters started with the same value. Only pairs reassigned its own n, so pack still has 5.',
        },
        {
            format: 'choice',
            prompt: 'With 6 guests and 3 spares, what happens when pack finishes?',
            options: ['The script binds total to 12', 'The script binds total to 15', 'The script binds total to 18'],
            answer: 'The script binds total to 15',
            hint: 'Track the two returns separately. Only the guest count goes into pairs. The spare cups enter the sum once in pack.',
            reason: 'The first return gives pack 12 cups. The second gives the script 12 + 3 = 15, completing the assignment to total.',
        },
    ],
    task: 'A ticket printer needs two tickets per team and one for the referee. Reuse pairs inside a tickets function. For 7 teams, which values cross the two return boundaries?',
    check: 'Inside tickets(7), set team_tickets = pairs(7). This gives tickets 14. Return team_tickets + 1 so the printer receives 15. The printer needs only the final count.',
    summary: 'Each call gets its own local names. The latest call returns first, and its caller picks up at the waiting expression.',
};
