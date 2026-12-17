import { parseList } from './simulation.ts';
import type { Model, Scene } from './studio.ts';

type Job = { value: number; label: string };

export const stacksQueues: Model = {
    fields: [{ key: 'events', label: 'Jobs (0 removes)', kind: 'list', max: 8 }],
    presets: [
        { label: 'Mixed arrivals', input: { events: '5,3,0,8,0' } },
        { label: 'Drain both', input: { events: '1,2,3,0,0,0' } },
        { label: 'Empty removal', input: { events: '0,9,0,0' } },
        { label: 'Matching jobs', input: { events: '5,5,0' } },
    ],
    code: [
        'stack, queue = Stack(), Queue()',
        'for job in events:',
        '  if job != 0:',
        '    stack.push(job), queue.enqueue(job)',
        '  else if stack.empty() and queue.empty():',
        '    report empty and continue',
        '  else:',
        '    stack.pop(), queue.dequeue()',
    ],
    run({ events }) {
        const stream = parseList(events);
        const stack: Job[] = [], queue: Job[] = [];
        const popped: number[] = [], dequeued: number[] = [];
        const scenes: Scene[] = [];
        let added = 0, underflows = 0;
        function step(line: number, operation: string, why: string, arrival?: Job) {
            scenes.push({
                line, operation, why,
                counters: { Added: added, Removed: popped.length, Underflows: underflows },
                lanes: [
                    {
                        kind: 'stack', title: 'Stack · LIFO',
                        tiles: stack.map((job, i) => ({
                            ...job, note: i === 0 ? 'Top' : undefined, active: arrival ? job === arrival : i === 0,
                        })),
                        caption: popped.length ? 'Popped in order · ' + popped.join(', ') : 'Push and pop at the top.',
                    },
                    {
                        kind: 'queue', title: 'Queue · FIFO',
                        tiles: queue.map((job, i) => ({
                            ...job, active: arrival ? job === arrival : i === 0,
                            note: queue.length === 1 ? 'Front · Back' : i === 0 ? 'Front' : i === queue.length - 1 ? 'Back' : undefined,
                        })),
                        caption: dequeued.length ? 'Dequeued in order · ' + dequeued.join(', ') : 'Enqueue at the back and dequeue at the front.',
                    },
                ],
            });
        }

        step(0, 'Start empty', 'Both structures receive the same events. Each label counts arrivals. Each counter applies to one structure.');
        if (!stream.length) step(1, 'No events', 'There is nothing to process. Add a nonzero job number to see its arrival.');
        for (const value of stream) {
            if (value !== 0) {
                const job = { value, label: 'Arrival ' + ++added };
                stack.unshift(job);
                queue.push(job);
                step(3, 'Push and enqueue ' + value, stack.length === 1
                    ? 'The only job is both the newest and the oldest. A removal would return it from each structure.'
                    : 'Push makes this job the next to leave. Enqueue puts it behind the jobs already waiting.', job);
            } else if (!stack.length) {
                underflows++;
                step(5, 'Empty removal', 'Both structures are empty. Count an underflow and skip this request without removing anything.');
            } else {
                const top = stack.shift()!;
                const front = queue.shift()!;
                popped.push(top.value);
                dequeued.push(front.value);
                step(7, 'Pop ' + top.value + ' and dequeue ' + front.value, top === front
                    ? top.label + ' is both on top of the stack and at the front of the queue. Both removals take that arrival.'
                    : top.label + ' was newest on the stack. ' + front.label + ' was oldest in the queue. '
                      + (stack.length ? 'The next jobs to leave are highlighted.' : 'Both are now empty.'));
            }
        }
        return scenes;
    },
};
