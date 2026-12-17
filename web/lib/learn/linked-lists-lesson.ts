import type { LabLesson } from './studio.ts';

export const lesson: LabLesson = {
    slug: 'linked-lists',
    title: 'Linked lists',
    minutes: 13,
    prerequisite: 'references',
    motivation: 'A playlist can contain the same track twice. How can a player insert a song after one occurrence or remove just the other one?',
    objectives: [
        'Follow next links from the head to a particular node.',
        'Predict which references change during insertion and deletion.',
        'Keep the head and tail correct when a list becomes empty or gains its first node.',
    ],
    concept: 'Each node has an identity (a letter), a value (a number) and a next reference. Head points to the first node. Tail points to the last node, whose next link is null. An empty list has both head and tail set to null.',
    experiment: 'Use Insert between nodes. Follow the cursor to B, then take one more step to create D. Trace the arrow from D. Which arrow must change next? Then try Delete the tail and follow the letters even though all three values match.',
    detail: 'Each move along a next link counts as one hop, even a move to null. Writes include assignments to head, tail and next links, including the new node’s first link. Finding an index can take a full traversal. Once you know the predecessor, the edit needs only a few writes. This model starts each search at head, even when appending.',
    questions: [
        {
            prompt: 'A points to B. You want to insert C between them. C.next is still null. Which first write would break the path from A to B?',
            format: 'choice',
            options: ['C.next = A.next', 'A.next = C'],
            answer: 'A.next = C',
            hint: 'Trace the only link to B. Does the write copy that link or overwrite it?',
            reason: 'Replacing A.next first cuts the only path from A to B. Set C.next to the old A.next before linking A to C.',
        },
        {
            prompt: 'A points to B and B is the tail. After bypassing B, A.next is null. Which update finishes the deletion?',
            format: 'choice',
            options: ['tail = A', 'head = null', 'tail = null'],
            answer: 'tail = A',
            hint: 'Follow the chain from head. One node remains. Which node is now last?',
            reason: 'A is now both the first and last node. Only an empty list has a null tail.',
        },
    ],
    task: 'A playlist holds track numbers 5, 2, 5. Delete only the second occurrence of track 5. Which index and references would you use? Test the edit, then try Remove the only node.',
    check: 'Use index 2, counting from zero. Change B.next to null and tail to B. The first 5 stays at A. Removing a sole node instead requires clearing both head and tail.',
    summary: 'Follow references to find a position. Preserve the rest of the chain when redirecting a link, then check both endpoints.',
};
