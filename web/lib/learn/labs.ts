import { lesson as functions } from './functions-lesson.ts';
import { lesson as recursion } from './recursion-lesson.ts';
import { lesson as references } from './references-lesson.ts';
import { lesson as dynamicArrays } from './dynamic-arrays-lesson.ts';
import { lesson as linkedLists } from './linked-lists-lesson.ts';
import { lesson as stacksQueues } from './stacks-queues-lesson.ts';
import { lesson as sorting } from './sorting-lesson.ts';
import { validateQuestion } from './content.ts';
import type { LabLesson } from './studio.ts';
import { outline } from './foundations.ts';

export const labs = [functions, recursion, references, dynamicArrays, linkedLists, stacksQueues, sorting];

export const labOutline = {
    id: 'concept-labs', version: 1,
    lessons: labs.map(({ slug, title }) => ({ id: slug, slug, title })),
};

// Stable authoring references. The practice catalog reuses the IDs of submitted checks.
export function evidence(lesson: LabLesson) {
    return [
        { id: lesson.slug + '-trace', category: 'observation' },
        { id: lesson.slug + '-predict', category: 'prediction' },
        { id: lesson.slug + '-reason', category: 'reasoning' },
        ...lesson.construction ? [{ id: lesson.slug + '-build', category: 'construction' }] : [],
        { id: lesson.slug + '-apply', category: 'transfer' },
    ];
}

export function validateLabs(lessons: LabLesson[]) {
    const known = new Set(outline.lessons.map(l => l.id));
    const routes = new Set([...outline.lessons.map(l => l.slug), 'labs']);
    for (const lesson of lessons) {
        const { slug, prerequisite, questions, objectives, minutes, construction } = lesson;
        if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || routes.has(slug) || known.has(slug) || !known.has(prerequisite))
            throw new Error('Check lab identity or prerequisite.');
        if (!objectives.length || !Number.isInteger(minutes) || minutes < 1 ||
            [lesson.title, lesson.motivation, lesson.concept, lesson.experiment, lesson.detail, lesson.summary,
                lesson.task, lesson.check, ...objectives].some(text => !text.trim()))
            throw new Error('Incomplete lab.');
        if (questions.length !== 2 || questions[0].prompt === questions[1].prompt) throw new Error('Check lab predictions.');
        for (const question of questions) validateQuestion({ type: 'predict', question });
        if (construction) validateQuestion(construction);
        known.add(slug);
        routes.add(slug);
    }
}

validateLabs(labs);
