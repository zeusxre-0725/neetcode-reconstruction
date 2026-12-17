import type { LabLesson } from './studio.ts';

export const lesson: LabLesson = {
    slug: 'references',
    title: 'References, identity and mutation',
    minutes: 10,
    prerequisite: 'offset',
    motivation: 'An editor previews a playlist. You add a song to the preview and the published playlist changes too. How could one edit reach both?',
    objectives: [
        'Follow two Python names to the lists they reference.',
        'Predict who sees an append and what survives reassignment.',
        'Use identity and equality to distinguish sharing from copying.',
    ],
    concept: 'In Python, assignment binds a name to an object. Two names for one list are aliases. An append mutates that list. Reassignment changes which object a name refers to. Follow labels like L1 to track identity. These labels are diagram keys and carry no memory address information.',
    experiment: 'In Share a list, stop at the first append. Follow a and b to the changed list. Try Copy a list at the same step. Then run Equal after rebinding and compare “a is b” (same object) with “a == b” (equal contents).',
    questions: [
        {
            prompt: 'Start with a = [3, 7]. Run b = a, then b.append(9), then b = []. What does a refer to now?',
            format: 'choice',
            options: ['[]', '[3, 7]', '[3, 7, 9]'],
            answer: '[3, 7, 9]',
            hint: 'Trace the label of the original list. Which line changes its contents? Which line moves only the binding of b?',
            reason: 'Both names reach the list during the append. Rebinding b leaves a pointing to that updated list.',
        },
        {
            prompt: 'With a = [5] and b = a.copy(), what is true immediately after the copy?',
            format: 'choice',
            options: ['Both a == b and a is b', 'Only a == b', 'Neither comparison'],
            answer: 'Only a == b',
            hint: 'Compare the ordered elements first. Then count the distinct list labels.',
            reason: 'Both lists have the single value 5. The copy has its own identity, so a is b evaluates to False.',
        },
    ],
    detail: 'A shallow copy creates a new outer list and keeps references to its elements. Try tracing a = [[5]] and b = a.copy() on paper. The two outer lists share their inner list, so b[0].append(6) makes both display [[5, 6]]. The lab uses only integers as elements.',
    task: 'The published playlist is a list of integer song IDs. Create an editable preview, add ID 12, then discard the preview. How can you keep the published order intact?',
    check: 'Bind preview = published.copy() before preview.append(12). You can discard the preview with preview = []. Starting with preview = published would change the published list during the append, even if you later rebind preview.',
    summary: 'Follow the object to understand mutation. Follow the name to understand reassignment. Distinct lists can have equal contents.',
};
