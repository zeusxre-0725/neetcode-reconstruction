import type { Problem } from '../../types.ts';
import type { graph } from './graph.ts';

type Edge = { slug: string; competency: string };
type Published = Pick<Problem, 'id' | 'slug' | 'revisionId'>;

// Slugs locate candidates. Only a published problem supplies the stable ID and current revision.
// These links do not confer credit or change the availability of formative resources.
export function exerciseLinks(g: ReturnType<typeof graph>, edges: Edge[]) {
    const bySlug = new Map<string, Set<string>>(), bySkill = new Map<string, string[]>();
    for (const { slug, competency } of edges) {
        if (!g.get(competency) || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug))
            throw new Error('Invalid exercise reference ' + slug);
        const skills = bySlug.get(slug) ?? new Set<string>();
        if (skills.has(competency)) throw new Error('Duplicate exercise link ' + slug);
        bySlug.set(slug, skills.add(competency));
        bySkill.set(competency, [...bySkill.get(competency) ?? [], slug]);
    }
    return {
        candidates: (id: string) => bySkill.get(id) ?? [],
        resolve(problem: Published) {
            const skills = bySlug.get(problem.slug);
            if (!skills || !problem.id.trim() || !problem.revisionId.trim()) return undefined;
            return { problemId: problem.id, revisionId: problem.revisionId, competencyIds: [...skills] };
        },
    };
}
