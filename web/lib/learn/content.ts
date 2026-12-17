import { validateActivity, type Activity } from './simulation.ts';

export type Prediction = {
    prompt: string;
    reason: string;
    hint: string;
} & ({ format: 'number'; answer: number } | { format: 'choice'; options: string[]; answer: string });

export type ConstructionTask = {
    type: 'construct';
    prompt: string;
    // Authored dependency order. The choice list uses a separate fixed permutation.
    steps: { instruction: string; hint: string }[];
    result: string;
};

export function checkOrder(task: ConstructionTask, order: number[]) {
    if (order.length > task.steps.length) return { complete: false, message: 'Remove the extra instruction.' };
    const wrong = order.findIndex((choice, position) => choice !== position);
    if (wrong !== -1) return { complete: false, message: task.steps[wrong].hint };
    if (order.length < task.steps.length) return { complete: false, message: 'Use each instruction once.' };
    return { complete: true, message: task.result };
}

export type Block =
    | ConstructionTask
    | { type: 'concept'; text: string }
    | { type: 'lab'; title: string; activity: Activity; experiment: string }
    | { type: 'predict'; question: Prediction }
    | { type: 'apply'; task: string; check: string };

export type Lesson = {
    id: string;
    slug: string;
    title: string;
    motivation: string;
    objectives: string[];
    prerequisite?: string;
    minutes: number;
    blocks: Block[];
    practice?: keyof typeof practice;
};

export const practice = {
    quiet: { track: 'sensor-basics', slug: 'quiet-spell', title: 'Quiet Spell' },
};

export type Curriculum = {
    id: string;
    version: number;
    title: string;
    subtitle: string;
    description: string;
    lessons: Lesson[];
};

export function isCorrect(q: Prediction, input: string) {
    return q.format === 'choice' ? input === q.answer :
        /^-?\d+$/.test(input.trim()) && Number(input) === q.answer;
}

export function validateCourse(course: Curriculum) {
    const ids = new Set<string>(), slugs = new Set<string>();
    const key = /^[a-z0-9]+(-[a-z0-9]+)*$/;
    if (!course.title.trim() || !course.subtitle.trim() || !course.description.trim() || !key.test(course.id) || !Number.isSafeInteger(course.version) || course.version < 1 || !course.lessons.length)
        throw new Error('Invalid module');
    for (const lesson of course.lessons) {
        const { id, slug, prerequisite, blocks } = lesson;
        if (!key.test(id) || !key.test(slug) || ids.has(id) || slugs.has(slug)) throw new Error('Invalid or duplicate lesson identity');
        if (prerequisite !== undefined && !ids.has(prerequisite)) throw new Error('Prerequisite must precede lesson');
        if (lesson.practice !== undefined && !Object.hasOwn(practice, lesson.practice)) throw new Error('Unknown practice reference');
        if (!lesson.title.trim() || !lesson.motivation.trim() || !lesson.objectives.length || lesson.objectives.some(goal => !goal.trim()) || !Number.isInteger(lesson.minutes) || lesson.minutes < 1)
            throw new Error('Incomplete lesson metadata');
        for (const type of ['concept', 'predict', 'lab', 'apply'])
            if (!blocks.some(block => block.type === type)) throw new Error('Missing ' + type);
        for (const block of blocks) {
            if (block.type === 'concept' && !block.text.trim()) throw new Error('Missing explanation');
            if (block.type === 'apply' && (!block.task.trim() || !block.check.trim())) throw new Error('Incomplete task');
            if (block.type === 'construct' || block.type === 'predict') validateQuestion(block);
            if (block.type === 'lab') {
                if (!block.title.trim() || !block.experiment.trim()) throw new Error('Incomplete lab');
                validateActivity(block.activity);
            }
        }
        ids.add(id);
        slugs.add(slug);
    }
    return course;
}

export function validateQuestion(block: Extract<Block, { type: 'construct' | 'predict' }>) {
    if (block.type === 'construct') {
        const { steps } = block;
        if (!block.prompt.trim() || !block.result.trim() || steps.length < 2 || steps.length > 6 ||
            steps.some(s => !s.instruction.trim() || !s.hint.trim()) ||
            new Set(steps.map(s => s.instruction.trim())).size !== steps.length)
            throw new Error('Invalid construction task');
    }
    if (block.type === 'predict') {
        const q = block.question;
        if (!q.prompt.trim() || !q.reason.trim() || !q.hint.trim() || (q.format === 'number' ?
            !Number.isSafeInteger(q.answer) : q.options.length < 2 || q.options.some(option => !option.trim()) || new Set(q.options).size !== q.options.length || !q.options.includes(q.answer)))
            throw new Error('Invalid prediction');
    }
}
