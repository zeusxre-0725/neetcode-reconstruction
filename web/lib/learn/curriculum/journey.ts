// Resolve the graph on the server. Only the current lesson's check IDs and titles
// cross the client boundary for local suggestions.
import { curriculum, paths, projects, resources } from './index.ts';
import { planPath } from './graph.ts';
import type { PathTemplate } from './schema.ts';

export function lessonGuide(concept: string, path?: string | string[]) {
    const lesson = resources.find(r => (r.kind === 'lesson' || r.kind === 'lab') && r.id === concept);
    if (!lesson) throw new Error('Missing curriculum resource for ' + concept);
    const [id] = lesson.skills;
    const skill = curriculum.get(id)!;
    const attached = curriculum.lookup(id);
    const checks = attached.filter(r => r.kind === 'activity' && r.href.startsWith(lesson.href + '#'))
        .map(({ id, title }) => ({ id, title }));
    const assessments = attached.filter(r => r.kind === 'assessment');
    const next = curriculum.dependents(id).flatMap(key =>
        curriculum.lookup(key).filter(r => r.kind === 'lesson' || r.kind === 'lab'));
    const briefs = projects.filter(p => p.required.includes(id) || p.recommended.includes(id) || p.skills.includes(id));
    return { skill, checks, assessments, next, briefs, position: pathPosition(id, path) };
}

// Positions include planned material so a jump to the next reader never
// implies that the intervening skills have been taught or completed.
export function pathReaders(path: PathTemplate, groups = planPath(curriculum, path)) {
    const steps = groups.flatMap(group => group.steps.map(skill => ({ skill, optional: !!group.optional })));
    const readers = steps.flatMap(({ skill, optional }, index) => {
        const resource = curriculum.lookup(skill).find(r => r.kind === 'lesson' || r.kind === 'lab');
        if (!resource) return [];
        const { id, title, kind, href } = resource;
        return [{ skill, optional, index, id, title, kind, href: href + '?path=' + path.id }];
    });
    return { readers, total: steps.length };
}

export type PathReader = ReturnType<typeof pathReaders>['readers'][number];

export function pathPosition(skill: string, requested?: string | string[]) {
    const path = paths.find(p => p.id === requested);
    if (!path) return;
    const { readers, total } = pathReaders(path);
    const i = readers.findIndex(item => item.skill === skill);
    if (i < 0) return;
    const current = readers[i], next = readers[i + 1];
    return {
        title: path.title, pathId: path.id, current, total, next,
        gap: (next?.index ?? total) - current.index - 1,
    };
}

// Resolve both query fields against the selected round. Never accept a return URL.
export function assessmentOrigin(round: string, query: Record<string, string | string[] | undefined>) {
    const path = paths.find(p => p.id === query.path);
    if (!path || typeof query.from !== 'string') return;
    // A resumed assessment can be on a different concept from the entry step.
    // Only offer path context for models that belong to both this path and round.
    const covered = pathReaders(path).readers.filter(reader =>
        curriculum.lookup(reader.skill).some(r => r.kind === 'assessment' && r.id === round));
    const current = covered.find(reader => reader.skill === query.from);
    if (!current) return;
    const models = Object.fromEntries(covered.map(reader => [reader.id, reader.href + '#model']));
    return { title: current.title, href: current.href + '#next-steps', models };
}
