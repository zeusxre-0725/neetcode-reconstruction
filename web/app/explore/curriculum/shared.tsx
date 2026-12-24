import Link from 'next/link';
import { ArrowRight, BookOpen, Compass, FolderKanban, Route, Search } from 'lucide-react';
import { Badge } from '@/components/ui';
import { curriculum as g } from '@/lib/learn/curriculum';
import type { Competency } from '@/lib/learn/curriculum/schema';
import type { Filters } from '@/lib/learn/curriculum/graph';

export const root = '/explore/curriculum';
export type Query = Promise<Record<string, string | string[] | undefined>>;
export const value = (param: string | string[] | undefined) => typeof param === 'string' ? param.slice(0,100).trim() : '';
export const detail = (id: string) => root + '/skill/' + id;

export function browse(filters: Filters = {}) {
    const params = new URLSearchParams();
    for (const [key, item] of Object.entries(filters)) if (item) params.set(key, String(item));
    return root + '/browse' + (params.size ? '?' + params : '');
}

const tabs = [
    ['', 'Overview', Compass], ['/browse', 'Browse skills', Search],
    ['/paths', 'Learning paths', Route], ['/projects', 'Projects', FolderKanban],
] as const;

export function Tabs({ current }: { current: typeof tabs[number][0] }) {
    return <nav className="cm-tabs" aria-label="Curriculum">
        {tabs.map(([path, label, Icon]) => <Link key={path} prefetch={false} href={root + path}
            aria-current={path === current ? 'page' : undefined}><Icon size={16} aria-hidden="true" />{label}</Link>)}
    </nav>;
}

export function Status({ node }: { node: Competency }) {
    return <Badge tone={g.lookup(node.id).length ? 'success' : 'neutral'}>{node.status.replace('-', ' ')}</Badge>;
}

export function Skill({ id }: { id: string }) {
    const c = g.get(id)!;
    return <Link href={detail(id)} prefetch={false}>{c.title}</Link>;
}

export function Skills({ ids }: { ids: string[] }) {
    return ids.map((id,i) => <span key={id}>{i > 0 && ' · '}<Skill id={id} /></span>);
}

export function Start({ node, path }: { node: Competency; path?: string }) {
    const resource = g.lookup(node.id).find(r => r.kind === 'lesson' || r.kind === 'lab');
    return resource && <Link className="action-link" prefetch={false}
        aria-label={path ? 'Open ' + resource.kind + ' · ' + resource.title : undefined}
        href={resource.href + (path ? '?path=' + path : '')}>
        <BookOpen size={16} aria-hidden="true" /> Open {resource.kind} <ArrowRight size={15} aria-hidden="true" />
    </Link>;
}
