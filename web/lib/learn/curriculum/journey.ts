// Resolve the graph on the server. Only the current lesson's check IDs and titles
// cross the client boundary for local suggestions.
import { curriculum, projects, resources } from './index.ts';

export function lessonGuide(concept: string) {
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
    return { skill, checks, assessments, next, briefs };
}
