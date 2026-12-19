import Link from 'next/link';
import { Button, EmptyState, Input, Select } from '@/components/ui';
import { curriculum as g } from '@/lib/learn/curriculum';
import { stages } from '@/lib/learn/curriculum/schema';
import { browse, detail, Skills, Start, Status, Tabs, value, type Query } from '../shared';

export default async function Browse({ searchParams }: { searchParams: Query }) {
    const params = await searchParams;
    const domain = value(params.domain), unit = value(params.unit);
    const d = g.domains.find(item => item.id === domain);
    const u = d?.units.find(item => item.id === unit);
    const filters = { domain, unit, q:value(params.q), stage:value(params.stage), availability:value(params.availability) };
    const { items, total, page, pages } = g.search({...filters, page:Number(value(params.page))});
    return <>
        <Tabs current="/browse" />
        <header>
            <div className="eyebrow">{d ? d.title : 'Curriculum'}{u && ' / ' + u.subdomain}</div>
            <h1>{u?.title ?? d?.title ?? 'Browse skills'}</h1>
            <p>{d?.description ?? 'Search by skill, topic or application. Skills with lessons appear first.'}</p>
        </header>
        <form key={browse(filters)} action={browse()} role="search" className="cm-filters">
            <label>Search skills<Input name="q" type="search" maxLength={100} defaultValue={filters.q} placeholder="Try binary search" /></label>
            {u ? <>
                <input type="hidden" name="domain" value={domain} /><input type="hidden" name="unit" value={unit} />
                <Link className="button" href={browse({...filters,unit:''})} prefetch={false}>All modules in {d!.title}</Link>
            </> : <label>Domain<Select name="domain" defaultValue={domain}>
                <option value="">All domains</option>
                {g.domains.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
            </Select></label>}
            <label>Stage<Select name="stage" defaultValue={filters.stage}>
                <option value="">All stages</option>
                {stages.map(stage => <option key={stage}>{stage}</option>)}
            </Select></label>
            <label>Availability<Select name="availability" defaultValue={filters.availability}>
                <option value="">All</option><option value="available">Available</option><option value="planned">Planned</option>
            </Select></label>
            <Button type="submit" variant="primary">Apply filters</Button>
            <Link href={browse()} prefetch={false}>Clear all</Link>
        </form>
        <div className={d ? 'cm-split' : ''}>
            {d && <nav className="cm-index" aria-label="Modules">
                <h2>Modules</h2>
                <Link href={browse({...filters,unit:''})} prefetch={false} aria-current={!unit ? 'page' : undefined}>All in this domain</Link>
                {d.units.map(m => <Link key={m.id} href={browse({...filters,unit:m.id})} prefetch={false}
                    aria-current={unit === m.id ? 'page' : undefined}><small>{m.subdomain}</small>{m.title}</Link>)}
            </nav>}
            <section>
                <div className="section-title"><h2>{total} {total === 1 ? 'skill' : 'skills'}</h2>
                    {pages > 1 && <span className="meta">Page {page} of {pages}</span>}</div>
                {items.map(c => <article className="cm-result" key={c.id}>
                    <div className="cm-row"><Status node={c} /><small>{g.domains.find(item => item.id === c.domain)!.title} · {c.stage}</small></div>
                    <h3><Link href={detail(c.id)} prefetch={false}>{c.title}</Link></h3>
                    <p>{c.objective}</p>
                    <div className="section-title"><small>{c.required.length ? <>Requires <Skills ids={c.required} /></> : 'No prerequisites'}</small><Start node={c} /></div>
                </article>)}
                {!total && <EmptyState title="No matching skills">Clear the filters or try a broader topic.</EmptyState>}
                {pages > 1 && <nav className="cm-row" aria-label="Skill pages">
                    {page > 1 && <Link className="button" href={browse({...filters,page:page-1})} prefetch={false}>Previous page</Link>}
                    {page < pages && <Link className="button" href={browse({...filters,page:page+1})} prefetch={false}>Next page</Link>}
                </nav>}
            </section>
        </div>
    </>;
}
