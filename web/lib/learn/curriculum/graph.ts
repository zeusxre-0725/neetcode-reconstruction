import { stages, lifecycle, type Competency, type Domain, type PathTemplate, type Project, type Resource } from './schema.ts';

export type Filters = { domain?: string; unit?: string; stage?: string; availability?: string; q?: string; page?: number };
export const pageSize = 12;
export type Relation = 'Required' | 'Recommended' | 'Related' | 'Depends on this' | 'Extension';

function check(ok: unknown, issue: string): asserts ok {
    if (!ok) throw new Error('Curriculum · ' + issue);
}

function unique(items: string[], parent: string) {
    check(new Set(items).size === items.length, 'Duplicate reference in ' + parent);
}

function identity(item: { id: string; title: string; version?: number }, ids: Set<string>) {
    check(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(item.id) && item.id.length <= 80, 'Invalid ID ' + item.id);
    check(!ids.has(item.id), 'Duplicate ID ' + item.id);
    ids.add(item.id);
    check(item.title?.trim(), 'Missing title on ' + item.id);
    check(Number.isSafeInteger(item.version) && Number(item.version) > 0, 'Invalid version on ' + item.id);
}

function append<T>(map: Map<string,T[]>, key: string, value: T) {
    const list = map.get(key) ?? [];
    list.push(value);
    map.set(key, list);
}

// Each walk queues a vertex at most once, including in a diamond or a soft-link cycle.
function walk(start: string, edges: Map<string,string[]>) {
    const parents = new Map<string,string>();
    const queue = [start];
    for (let i = 0; i < queue.length; i++) {
        const from = queue[i];
        for (const to of edges.get(from) ?? []) {
            if (to === start || parents.has(to)) continue;
            parents.set(to, from);
            queue.push(to);
        }
    }
    return parents;
}

export function graph(domains: Domain[], resources: Resource[] = [], extensions: Record<string, string[]> = {}) {
    const ids = new Set<string>(), records = new Map<string,Competency>();
    const incoming = new Map<string,string[]>(), outgoing = new Map<string,string[]>();
    const attached = new Map<string,Resource[]>(), linked = new Set<string>();
    const searchText = new Map<string,string>();
    const resourceIds = new Set<string>();
    for (const r of resources) {
        check(!resourceIds.has(r.kind + '/' + r.id), 'Duplicate resource ' + r.id);
        resourceIds.add(r.kind + '/' + r.id);
        check(['lesson','lab','activity','assessment','project'].includes(r.kind)
            && r.skills.length && r.title.trim() && r.category.trim() && /^[a-z0-9-]+$/.test(r.id)
            && Number.isSafeInteger(r.version) && r.version > 0
            && /^\/(learn|projects)\/[a-z0-9-]+(\/[a-z0-9-]+)*(#[a-z0-9-]+)?$/.test(r.href),
        'Invalid resource ' + r.id);
        unique(r.skills, r.id);
        for (const id of r.skills) append(attached, id, r);
    }
    for (const d of domains) {
        identity(d, ids);
        check(d.units.length && d.description.trim(), 'Empty domain ' + d.id);
        for (const u of d.units) {
            identity(u, ids);
            check(u.skills.length && u.subdomain.trim() && stages.includes(u.stage), 'Invalid module ' + u.id);
            for (const s of u.skills) {
                identity(s, ids);
                for (const field of ['objective','application','misconception'] as const)
                    check(s[field]?.trim(), 'Missing ' + field + ' on ' + s.id);
                const refs = attached.get(s.id) ?? [];
                const status = s.status ?? (refs.length ? 'available' : 'planned');
                check(lifecycle.includes(status) && (status === 'available' || status === 'revised') === !!refs.length,
                    'Resource and status disagree for ' + s.id);
                check((status === 'superseded') === !!s.replacement, 'Invalid replacement for ' + s.id);
                const evidence = s.evidence ?? (refs.length ? [...new Set(refs.map(r => r.category))] : ['Worked example', 'Explain a failure case']);
                check(evidence.length && evidence.every(e => e.trim()), 'Missing evidence for ' + s.id);
                const c: Competency = { ...s, domain: d.id, unit: u.id, stage: u.stage, status, evidence, extensions: s.extensions ?? extensions[s.id] ?? [] };
                records.set(s.id, c);
                searchText.set(s.id, [s.title, s.objective, s.application, u.title, u.subdomain, d.title, s.id,
                    ...refs.filter(r=>r.kind!=='assessment').map(r=>r.title)].join(' ').toLowerCase());
                incoming.set(s.id, s.required);
            }
        }
    }
    for (const id of Object.keys(extensions)) check(records.has(id), 'Unknown extension source ' + id);
    for (const id of attached.keys()) check(records.has(id), 'Unknown resource competency ' + id);
    const remaining = new Map<string,number>(), order: string[] = [];
    for (const c of records.values()) {
        const edges = [...c.required, ...c.recommended, ...c.related, ...c.extensions];
        unique(edges,c.id);
        for (const id of edges.concat(c.replacement ?? [])) {
            check(c.id !== id, 'Self reference on ' + id);
            check(records.has(id), 'Unknown reference ' + id + ' from ' + c.id);
            linked.add(id);
            linked.add(c.id);
        }
        if (c.replacement) check(records.get(c.replacement)?.status !== 'superseded', 'Use a current replacement on ' + c.id);
        remaining.set(c.id,c.required.length);
        if (!c.required.length) order.push(c.id);
        for (const id of c.required) append(outgoing, id, c.id);
    }
    for (let i = 0; i < order.length; i++) {
        for (const id of outgoing.get(order[i]) ?? []) {
            const left = remaining.get(id)! - 1;
            remaining.set(id,left);
            if (left === 0) order.push(id);
        }
    }
    check(order.length === records.size, 'Required cycle affecting ' + [...remaining].filter(([,n])=>n).map(([id])=>id).slice(0,6).join(', '));

    function ancestors(id: string) {
        const found = walk(id,incoming);
        return order.filter(key=>found.has(key));
    }
    function chain(from: string, to: string) {
        if (!records.has(from) || !records.has(to)) return [];
        const parents = walk(from,outgoing);
        if (from !== to && !parents.has(to)) return [];
        const sequence = [to];
        while (parents.has(to)) sequence.push(to = parents.get(to)!);
        return sequence.reverse();
    }
    // Interleave relationship types so one large set of dependents cannot crowd out all other links.
    function project(id: string) {
        const c = records.get(id);
        if (!c) return [];
        const buckets: [Relation,string[]][] = [
            ['Required',c.required], ['Recommended',c.recommended], ['Depends on this',outgoing.get(id) ?? []],
            ['Related',c.related], ['Extension',c.extensions],
        ];
        const result: {relation: Relation; node: Competency}[] = [];
        const seen = new Set<string>();
        for (let i=0; i<Math.max(...buckets.map(([,list])=>list.length)); i++) {
            for (const [relation,list] of buckets) {
                const target = list[i];
                if (!target || seen.has(target)) continue;
                seen.add(target);
                result.push({relation,node:records.get(target)!});
                if (result.length === pageSize) return result;
            }
        }
        return result;
    }
    const all = [...records.values()];
    function search(filters: Filters = {}) {
        const terms = (filters.q ?? '').slice(0,100).toLowerCase().trim().split(/\s+/);
        const hits = all.filter(c => (!filters.domain || c.domain === filters.domain)
            && (!filters.unit || c.unit === filters.unit) && (!filters.stage || c.stage === filters.stage)
            && (!filters.availability || (filters.availability === 'available' ? attached.has(c.id) : c.status === filters.availability))
            && terms.every(word=>searchText.get(c.id)!.includes(word)));
        hits.sort((a,b)=>Number(attached.has(b.id))-Number(attached.has(a.id)));
        const pages = Math.max(1,Math.ceil(hits.length / pageSize));
        const page = Number.isSafeInteger(filters.page) ? Math.min(pages,Math.max(1,filters.page!)) : 1;
        return { total:hits.length, page, pages, items:hits.slice((page-1)*pageSize,page*pageSize) };
    }
    return {
        domains, units:domains.flatMap(d=>d.units), order, all, isolated:order.filter(id=>!linked.has(id)),
        get:(id:string)=>records.get(id), lookup:(id:string)=>attached.get(id) ?? [],
        direct:(id:string)=>incoming.get(id) ?? [], dependents:(id:string)=>outgoing.get(id) ?? [],
        reachable:(id:string)=>[...walk(id,outgoing).keys()],
        missing:(id:string, demonstrated:string[])=>{
            const known = new Set(demonstrated);
            return ancestors(id).filter(key=>!known.has(key));
        },
        ancestors, chain, project, search,
    };
}

type Graph = ReturnType<typeof graph>;

export function planPath(g: Graph, path: PathTemplate) {
    const seen = new Set<string>();
    let optional = false;
    unique(path.groups.flatMap(group=>group.targets),path.id);
    return path.groups.map(group=>{
        check(group.title.trim() && group.targets.length, 'Empty group in ' + path.id);
        check(!optional || group.optional, 'Required group after optional in ' + path.id);
        optional = !!group.optional;
        const needed = new Set<string>();
        for(const id of group.targets) {
            check(g.get(id), 'Unknown path target ' + id);
            needed.add(id);
            for(const ancestor of g.ancestors(id)) needed.add(ancestor);
        }
        const steps = g.order.filter(id=>needed.has(id) && !seen.has(id));
        check(steps.length,'Redundant group ' + group.title + ' in ' + path.id);
        for(const id of steps) seen.add(id);
        return {...group,steps};
    });
}

export function validateTemplates(g: Graph, paths: PathTemplate[], projects: Project[]) {
    const ids = new Set<string>();
    for(const path of paths) {
        identity({...path,version:1},ids);
        check(path.goal.trim() && path.assumptions.trim() && path.outcome.trim() && path.groups.length
            && !path.groups[0].optional, 'Incomplete path ' + path.id);
        planPath(g,path);
    }
    for(const p of projects) {
        identity({...p,version:1},ids);
        check(p.status === 'planned' && stages.includes(p.stage) && p.objective.trim() &&
            [p.required,p.skills,p.deliverables,p.milestones,p.acceptance,p.evidence].every(values=>values.length && values.every(v=>v.trim())),
        'Invalid project ' + p.id);
        const refs = [...p.required,...p.recommended,...p.skills];
        unique(refs,p.id);
        for (const id of refs) check(g.get(id),'Unknown project competency ' + id);
    }
}
