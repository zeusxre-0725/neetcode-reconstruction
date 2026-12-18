// Server-side inventory. Send only the current task(s) and bounded storage allowlist to readers.
import { foundations } from '../foundations.ts';
import { evidence, labs } from '../labs.ts';
import { foundationAssessment, foundationPractice } from './foundations.ts';
import { labAssessment, labPractice } from './labs.ts';
import { validateActivities, type Activity } from './engine.ts';
import type { Registry } from './evidence.ts';

export const concepts = [
    ...foundations.lessons.map(({ id, slug, title, prerequisite }) => ({ id, slug, title, prerequisite })),
    ...labs.map(({ slug, title, prerequisite }) => ({ id: slug, slug, title, prerequisite })),
];
export type Concept = typeof concepts[number];
export const practice = [...foundationPractice, ...labPractice];
export const modules = [
    { id: 'foundations', title: foundations.title, back: '/learn', items: foundationAssessment },
    { id: 'labs', title: 'Concept Labs · From calls to collections', back: '/learn/labs', items: labAssessment },
];
export type Module = typeof modules[number];
export type Reference = { id: string; concept: string; title: string; href: string; module?: string };
export const directory: Reference[] = [];
export const registry: Registry = { items: {}, modules: {}, stamps: {}, mistakes: {} };

function register(id: string, concept: string, title: string, category: string, version: number, module?: string) {
    if (id in registry.items) throw new Error('Duplicate activity ' + id);
    const lesson = concepts.find(c => c.id === concept);
    if (!lesson) throw new Error('Missing concept for ' + id);
    const route = module ? '/learn/assessments/' + module : '/learn/' + lesson.slug;
    directory.push({ id, concept, title, href: route + '#' + id, module });
    registry.items[id] = [version, concept, category];
}

for (const lesson of foundations.lessons) for (const block of lesson.blocks) {
    if (block.type === 'predict') register(lesson.id + '-predict', lesson.id, block.question.prompt, 'prediction', 1);
    if (block.type === 'construct') register(lesson.id + '-build', lesson.id, block.prompt, 'construction', 1);
}
for (const lesson of labs) {
    const [, predict, reason, build] = evidence(lesson);
    register(predict.id, lesson.slug, lesson.questions[0].prompt, predict.category, 1);
    register(reason.id, lesson.slug, lesson.questions[1].prompt, reason.category, 1);
    if (lesson.construction) register(build.id, lesson.slug, lesson.construction.prompt, build.category, 1);
}

function add(activity: Activity, module?: string) {
    const { id, concept, objective, kind, version } = activity;
    register(id, concept, objective, kind, version, module);
    const options = 'choices' in activity ? activity.choices : kind === 'classify' ? activity.items : [];
    const mistakes = options.flatMap(option => option.misconception ? [option.misconception] : []);
    if (mistakes.length) registry.mistakes[id] = mistakes;
}

validateActivities([...practice, ...modules.flatMap(m => m.items)], concepts.map(c => c.id));
for (const activity of practice) add(activity);
for (const module of modules) {
    registry.modules[module.id] = module.items.map(a => a.id);
    registry.stamps[module.id] = module.items.map(a => a.id + '@' + a.version).join('/');
    for (const activity of module.items) add(activity, module.id);
}
