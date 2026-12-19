import test from 'node:test';
import assert from 'node:assert/strict';
import { domain, unit, skill } from '../lib/learn/curriculum/schema.ts';
import { graph, planPath } from '../lib/learn/curriculum/graph.ts';
import { exerciseLinks } from '../lib/learn/curriculum/exercises.ts';
import { curriculum, projects, paths, resources, exercises } from '../lib/learn/curriculum/index.ts';
import { directory, registry, concepts, modules } from '../lib/learn/activities/catalog.ts';
import { readProgress } from '../lib/learn/progress.ts';
import { outline } from '../lib/learn/foundations.ts';
import { labOutline } from '../lib/learn/labs.ts';
import { empty, readEvidence, submit } from '../lib/learn/activities/evidence.ts';
import { existsSync } from 'node:fs';

const node = (id, required=[], recommended=[], related=[]) =>
    skill(id, 'Trace ' + id, 'Trace the output of ' + id, 'Review a change', 'A snapshot can differ from the live value', required, recommended, related);
const make = (...nodes) => [domain('sample', 'Example', 'Small graph', [unit('intro', 'Basics', 'Introduction', 'Foundation', nodes)])];

test('a diamond has one copy of each ancestor, a shortest chain, and no soft gates', () => {
    const g = graph(make(node('d',['b','c'],['extra']), node('c',['a']), node('b',['a']), node('a',[],[],['extra']), node('extra',[],[],['a']), node('alone')));
    assert.deepEqual(g.direct('d'), ['b','c']);
    assert.deepEqual(g.ancestors('d').sort(), ['a','b','c']);
    assert.deepEqual(g.missing('d',['a','b']), ['c']);
    assert.deepEqual(g.dependents('a').sort(), ['b','c']);
    assert.deepEqual(g.reachable('a').sort(), ['b','c','d']);
    assert.equal(g.chain('a','d').length,3);
    assert.deepEqual(g.chain('extra','d'),[]);
    assert.deepEqual(g.isolated,['alone']);
    assert.ok(g.order.indexOf('a') < g.order.indexOf('c') && g.order.indexOf('c') < g.order.indexOf('d'));
    assert.deepEqual(g.order,graph(g.domains).order);
    assert.equal(g.get('missing'),undefined);
    assert.deepEqual(g.project('missing'),[]);
    assert.deepEqual(g.lookup('missing'),[]);
});

test('invalid authorship rejects duplicate identities, relationships, cycles and lifecycle mistakes', () => {
    assert.throws(()=>graph(make(node('a'),node('a'))),/duplicate/i);
    assert.throws(()=>graph(make(node('a',[],['absent']))),/unknown/i);
    assert.throws(()=>graph(make(node('a',[],[],['a']))),/self/i);
    assert.throws(()=>graph(make(node('a',['b']),node('b',['a']))),/cycle/i);
    assert.throws(()=>graph(make(node('a',['b'],['b']),node('b'))),/duplicate/i);
    assert.throws(()=>graph(make({...node('a'),version:0})),/version/i);
    assert.throws(()=>graph(make({...node('a'),objective:' '})),/objective/i);
    assert.throws(()=>graph(make({...node('a'),status:'available'})),/resource|status/i);
    assert.throws(()=>graph(make({...node('a'),status:'superseded'})),/replacement/i);
    const bad = make(node('a'));
    bad[0].units.push({...bad[0].units[0]});
    assert.throws(()=>graph(bad),/duplicate/i);
    assert.throws(()=>graph(make(node('a')),[{...resources[0],skills:['missing']}]),/unknown/i);
    assert.throws(()=>graph(make(node('a')),[{...resources[0],skills:['a'],href:'javascript:alert(0)'}]),/resource/i);
});

test('bounded local projection and iterative traversal stay finite on wide and deep graphs', () => {
    const nodes = Array.from({length:500},(_,i)=>node('n-'+i,i?['n-'+(i-1)]:[]));
    const g = graph(make(...nodes));
    assert.equal(g.ancestors('n-499').length,499);
    assert.equal(g.chain('n-0','n-499').length,500);
    const wide=graph(make(node('hub'), ...nodes.map(n=>node(n.id,['hub']))));
    assert.ok(wide.project('hub').length<=12);
    assert.equal(wide.dependents('hub').length,500);
});

test('every published activity, lesson and assessment resolves to a real route and one canonical concept identity', () => {
    const lessons = resources.filter(r=>r.kind==='lesson'||r.kind==='lab');
    const checks = resources.filter(r=>r.kind==='activity');
    const rounds = resources.filter(r=>r.kind==='assessment');
    assert.equal(lessons.length,15);
    assert.equal(checks.length,62);
    assert.equal(rounds.length,2);
    for(const r of resources) {
        assert.ok(existsSync(new URL('../app'+r.href.split('#')[0]+'/page.tsx',import.meta.url)),r.href);
        for (const id of r.skills) assert.equal(curriculum.get(id).status,'available');
    }
    for(const c of concepts) {
        const l=lessons.find(r=>r.id===c.id);
        assert.equal(l.href,'/learn/'+c.slug);
        for(const entry of directory.filter(e=>e.concept===c.id)){
            const r=checks.find(r=>r.id===entry.id);
            assert.equal(r.href,entry.href);
            assert.deepEqual(r.skills,l.skills);
            assert.equal(r.category,registry.items[entry.id][2]);
            assert.equal(r.version,registry.items[entry.id][0]);
        }
    }
    for(const m of modules)assert.deepEqual(new Set(rounds.find(r=>r.id===m.id).skills),new Set(m.items.flatMap(a=>checks.find(r=>r.id===a.id).skills)));
});

test('all published and planned entries have an honest status and consistent cross-domain dependencies', () => {
    const g=curriculum;
    assert.equal(g.domains.length,22);
    assert.equal(g.units.length,66);
    assert.equal(g.order.length,270);
    assert.deepEqual(g.isolated,[]);
    assert.equal(g.all.flatMap(c=>c.required).length,301);
    assert.equal(g.all.flatMap(c=>c.recommended).length,245);
    assert.equal(new Set(g.order).size,g.order.length);
    assert.ok(g.order.some(id=>g.direct(id).some(r=>g.get(r).domain!==g.get(id).domain)));
    for(const id of g.order) {
        const c=g.get(id);
        assert.equal(g.lookup(id).length>0,c.status==='available');
        assert.ok(c.required.every(r=>g.order.indexOf(r)<g.order.indexOf(id)));
        if(c.status==='available') assert.ok(g.ancestors(id).every(r=>g.get(r).status==='available'),id);
        assert.ok(g.project(id).length<=12);
    }
});

test('case-insensitive discovery supports combined filters, no-match and bounded paging', () => {
    const g=curriculum;
    assert.equal(g.search({availability:'available'}).total,15);
    assert.deepEqual(g.search({q:'fifo'}).items.map(c=>c.id),['ds-worklists','ds-fifo']);
    const bin=g.get('alg-bisect');
    assert.ok(g.search({q:'  BINARY Search ',domain:bin.domain,unit:bin.unit,stage:bin.stage}).items.includes(bin));
    assert.equal(g.search({q:'zzzz-no-such-subject'}).total,0);
    assert.equal(g.search({domain:'unknown'}).total,0);
    assert.equal(g.search({availability:'planned'}).total,g.order.length-15);
    assert.equal(g.search({page:Infinity}).page,1);
    assert.ok(g.search({}).items.length<=12);
    assert.ok(!g.search({page:2}).items.includes(g.search({}).items[0]));
});

test('all paths insert requirements before use and optional branches never supply core requirements', () => {
    assert.equal(paths.length,10);
    assert.equal(projects.length,8);
    const g=curriculum;
    for(const p of paths){
        const seen=new Set();
        for (const group of planPath(g,p))for(const id of group.steps){
            assert.ok(!seen.has(id));
            assert.ok(g.direct(id).every(r=>seen.has(r)));
            seen.add(id);
        }
    }
    assert.throws(()=>planPath(g,{...paths[0],groups:[{title:'Bad',targets:['missing']}]}),/unknown/i);
    for(const p of projects)assert.equal(p.status,'planned');
});

test('mapping preserves both manual completion schemas and owner-scoped evidence IDs', () => {
    for(const course of [outline,labOutline]){
        const {id,slug}=course.lessons[0];
        for(const schema of [1,2]){
            const key=schema===1?slug:id;
            assert.deepEqual(readProgress(JSON.stringify({schema,version:course.version,last:key,completed:[key]}),course).completed,[id]);
        }
    }
    let data=empty();
    for(const d of directory)data=submit(data,registry,d.id,true,false,1);
    assert.deepEqual(readEvidence(JSON.stringify(data),registry),data);
});


test('graded candidates reuse the reader and never invent a publication or change formative coverage', () => {
    const first = {slug:'quiet-spell', id:'stable', revisionId:'first'};
    assert.deepEqual(exercises.resolve(first), {
        problemId:'stable', revisionId:'first', competencyIds:['prog-branch','ds-sum'],
    });
    assert.equal(exercises.resolve({...first,revisionId:'next'}).problemId,'stable');
    assert.equal(exercises.resolve({...first,revisionId:'next'}).revisionId,'next');
    assert.equal(exercises.resolve({...first,revisionId:''}),undefined);
    assert.equal(exercises.resolve({...first,slug:'unpublished'}),undefined);
    assert.deepEqual(exercises.candidates('ds-worklists'),[]);
    assert.equal(curriculum.get('ds-fifo').status,'planned');
    assert.equal(curriculum.lookup('ds-worklists')[0].id,'stacks-queues');
});

test('many-to-many exercise references reject duplicates and unknown competencies', () => {
    const edge = {slug:'demo',competency:'a'};
    const g = graph(make(node('a'),node('b')));
    const links = exerciseLinks(g,[edge,{...edge,competency:'b'},{...edge,slug:'another'}]);
    assert.deepEqual(links.candidates('a'),['demo','another']);
    assert.deepEqual(links.resolve({id:'p',slug:'demo',revisionId:'r'}).competencyIds,['a','b']);
    assert.equal(g.get('a').status,'planned');
    assert.throws(()=>exerciseLinks(g,[edge,edge]),/duplicate/i);
    assert.throws(()=>exerciseLinks(g,[{...edge,competency:'absent'}]),/invalid/i);
});

test('revised resources remain discoverable while drafts and superseded skills cannot advertise lessons', () => {
    const source = {...resources[0], skills:['new']};
    const g = graph(make(
        {...node('old'), status:'superseded', replacement:'new'},
        {...node('next'), status:'in-development'},
        {...node('new'), status:'revised', version:2},
    ), [source]);
    assert.deepEqual(g.search({availability:'available'}).items.map(n=>n.id), ['new']);
    assert.equal(g.get('old').replacement,'new');
    assert.deepEqual(g.lookup('old'),[]);
    assert.deepEqual(g.lookup('next'),[]);
    assert.throws(()=>graph(make({...node('new'),status:'planned'}),[source]),/disagree/i);
    assert.throws(()=>graph(make(node('new')),[],{missing:['new']}),/unknown/i);
});
