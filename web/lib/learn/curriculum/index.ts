// Server-side integration. Existing lesson and evidence IDs remain authoritative.
import { concepts, directory, modules, registry } from '../activities/catalog.ts';
import { foundations } from '../foundations.ts';
import { practice } from '../content.ts';
import { exerciseLinks } from './exercises.ts';
import { labOutline } from '../labs.ts';
import { core } from './core.ts';
import { infrastructure } from './infrastructure.ts';
import { software } from './software.ts';
import { scale } from './scale.ts';
import { applied } from './applied.ts';
import { paths, projects } from './templates.ts';
import { graph, validateTemplates } from './graph.ts';
import type { Resource } from './schema.ts';

export { paths, projects };
export const curriculumVersion = 1;
const abilities: Record<string,string> = {
    state:'prog-state', branch:'prog-branch', iteration:'prog-iteration', functions:'prog-functions',
    recursion:'prog-recursion', references:'prog-references', offset:'ds-offset', sum:'ds-sum',
    'dynamic-arrays':'ds-dynamic', 'linked-lists':'ds-links', 'stacks-queues':'ds-worklists',
    scan:'alg-scan', bisect:'alg-bisect', cost:'alg-cost', sorting:'alg-sort',
};

export const resources: Resource[] = [
    ...concepts.map((c): Resource => ({
        kind: labOutline.lessons.some(l=>l.id===c.id) ? 'lab' : 'lesson',
        id:c.id, title:c.title, href:'/learn/'+c.slug, skills:[abilities[c.id]], version:1, category:'observation',
    })),
    ...directory.map((d): Resource => ({
        kind:'activity', id:d.id, title:d.title, href:d.href, skills:[abilities[d.concept]],
        version:registry.items[d.id][0], category:registry.items[d.id][2],
    })),
    ...modules.map((m): Resource => ({
        kind:'assessment', id:m.id, title:m.title, href:'/learn/assessments/'+m.id,
        skills:[...new Set(m.items.map(a=>abilities[a.concept]))], version:1, category:'practice assessment',
    })),
];

const extensions: Record<string,string[]> = {
    'alg-bisect':['ds-balanced'], 'ds-offset':['ds-hash'], 'prog-functions':['lang-runtime'],
    'ds-worklists':['alg-graph'], 'alg-sort':['db-index'], 'prog-references':['os-memory'],
    'prog-branch':['eng-test'], 'net-http':['dist-failures'], 'db-transactions':['dist-consensus'],
};
const domains = [...core,...infrastructure,...software,...scale,...applied];
export const curriculum = graph(domains, resources, extensions);
validateTemplates(curriculum, paths, projects);

// Reuse the reader's editorial links. Only the catalog can confirm a published exercise.
export const exercises = exerciseLinks(curriculum, foundations.lessons.flatMap(lesson =>
    lesson.practice ? [{ slug: practice[lesson.practice].slug, competency: abilities[lesson.id] }] : []));
