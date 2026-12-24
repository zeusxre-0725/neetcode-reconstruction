import { lessonGuide } from '@/lib/learn/curriculum/journey';
import { LessonShortcuts, NextSteps, type ReaderProps } from './guide';
import { Suspense } from 'react';
import Link from 'next/link';
import { Practice } from '@/components/learn/activity';
import { practice as activities } from '@/lib/learn/activities/catalog';
import { Construction } from '@/components/learn/construction';
import { ArrowLeft, ArrowRight, Code2 } from 'lucide-react';
import { foundations as course, outline } from '@/lib/learn/foundations';
import { practice, type Block, type Lesson } from '@/lib/learn/content';
import { published } from '@/lib/server';
import type { Page, Row } from '@/lib/types';
import { problemQuery, exerciseHref } from '@/lib/workflow';
import { Lab } from '@/components/learn/lab';
import { PredictionCard } from '@/components/learn/prediction';
import { LocalProgress } from '@/components/learn/progress';

async function PracticeLink({ reference }: { reference: keyof typeof practice }) {
    const { track, slug, title } = practice[reference];
    const page = await published<Page<Row>>(problemQuery(track, { q: title })).catch(() => null);
    const exercise = Array.isArray(page?.items) && page.items.find(item => item?.slug === slug && typeof item.title === 'string' && item.title.trim());
    if (!exercise) return <p className="meta">Coding practice is unavailable right now. You can still
        complete the lesson and try the module assessment.</p>;
    return <Link className="action-link" href={exerciseHref(slug, track, false, {})}>
        <Code2 size={17} aria-hidden="true" /> Practice {exercise.title}
    </Link>;
}

function LessonBlock({ block, id }: { id: string; block: Block }) {
    switch (block.type) {
        case 'concept': return <p>{block.text}</p>;
        case 'predict': return <PredictionCard id={id + '-predict'} question={block.question} />;
        case 'lab': return <Lab block={block} />;
        case 'construct': return <Construction id={id + '-build'} block={block} />;
        case 'apply': return <section className="apply-task">
            <h2>Apply it</h2><p>{block.task}</p>
            <details><summary>Check your reasoning</summary><p>{block.check}</p></details>
        </section>;
    }
}

// The finite set of filesystem routes rejects unknown URLs before streaming.
export function lessonPage(slug: string) {
    const index = course.lessons.findIndex(item => item.slug === slug);
    if (index < 0) throw new Error('Unpublished lesson route');
    const lesson: Lesson = course.lessons[index];
    return {
        metadata: { title: lesson.title + ' · Fieldwork' },
        Page: async ({ searchParams }: ReaderProps) => <Reader index={index} lesson={lesson} path={(await searchParams).path} />,
    };
}

function Reader({ index, lesson, path }: { index: number; lesson: Lesson; path?: string | string[] }) {
    const guide = lessonGuide(lesson.id, path);
    const previous = course.lessons[index - 1], next = course.lessons[index + 1];
    const prerequisite = course.lessons.find(item => item.id === lesson.prerequisite);
    return <div key={lesson.id}>
        <Link className="back" href="/learn">← {course.title}</Link>
        <article className="lesson-grid reading">
            <header>
                <div className="eyebrow">Lesson {index + 1} of {course.lessons.length} · {lesson.minutes} min estimated</div>
                <h1>{lesson.title}</h1>
                <p>{lesson.motivation}</p>
                <LessonShortcuts guide={guide} />
            </header>
            <aside className="panel study-side goals">
                <h2>Learning objectives</h2>
                <ul>{lesson.objectives.map(goal => <li key={goal}>{goal}</li>)}</ul>
                {prerequisite ? <p>Course preparation · <Link href={'/learn/' + prerequisite.slug}>{prerequisite.title}</Link></p>
                    : <p>No prior coding required.</p>}
            </aside>
            <div className="lesson-body">
                {lesson.blocks.map((block, i) => <LessonBlock key={i} id={lesson.id} block={block} />)}
                <Practice items={activities.filter(a => a.concept === lesson.id)} />
                {lesson.practice && <Suspense fallback={<p role="status">Checking practice availability…</p>}>
                    <PracticeLink reference={lesson.practice} />
                </Suspense>}
            </div>
            <aside className="panel study-side marks">
                <h2>Your progress</h2>
                <LocalProgress course={outline} lesson={lesson.id} />
            </aside>
        </article>
        <NextSteps guide={guide} />
        <nav className="lesson-nav" aria-label="Lesson navigation">
            {previous && <Link href={'/learn/' + previous.slug}><ArrowLeft size={16} /> Previous · {previous.title}</Link>}
            <Link href={next ? '/learn/' + next.slug : '/learn'}>{next ? 'Next · ' + next.title : 'Review module'} <ArrowRight size={16} /></Link>
        </nav>
    </div>;
}
