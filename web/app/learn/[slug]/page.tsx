import Link from 'next/link';
import { notFound } from 'next/navigation';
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
    const exercise = page?.items.find(item => item.slug === slug);
    if (!exercise) return null;
    return <Link className="action-link" href={exerciseHref(slug, track, false, {})}>
        <Code2 size={17} aria-hidden="true" /> Practice {exercise.title}
    </Link>;
}

function LessonBlock({ block }: { block: Block }) {
    switch (block.type) {
        case 'concept': return <p>{block.text}</p>;
        case 'predict': return <PredictionCard question={block.question} />;
        case 'lab': return <Lab block={block} />;
        case 'apply': return <section className="apply-task">
            <h2>Apply it</h2><p>{block.task}</p>
            <details><summary>Check your reasoning</summary><p>{block.check}</p></details>
        </section>;
    }
}

// Declare the published routes. Keep the lookup guard below for streamed requests.
export const dynamicParams = false;

export function generateStaticParams() {
    return course.lessons.map(({ slug }) => ({ slug }));
}

type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props) {
    const { slug } = await params;
    const lesson = course.lessons.find(item => item.slug === slug);
    return { title: (lesson?.title ?? 'Learn') + ' · Fieldwork' };
}

export default async function LessonPage({ params }: Props) {
    const { slug } = await params;
    const index = course.lessons.findIndex(item => item.slug === slug);
    if (index === -1) notFound();
    const lesson: Lesson = course.lessons[index];
    const previous = course.lessons[index - 1], next = course.lessons[index + 1];
    const prerequisite = course.lessons.find(item => item.id === lesson.prerequisite);
    return <div key={lesson.id}>
        <Link className="back" href="/learn">← {course.title}</Link>
        <div className="lesson-grid">
            <article className="lesson-body">
                <header>
                    <div className="eyebrow">Lesson {index + 1} of {course.lessons.length} · {lesson.minutes} min estimated</div>
                    <h1>{lesson.title}</h1>
                    <p>{lesson.motivation}</p>
                </header>
                {lesson.blocks.map((block, i) => <LessonBlock key={i} block={block} />)}
                {lesson.practice && <PracticeLink reference={lesson.practice} />}
            </article>
            <aside className="panel study-side">
                <h2>Learning objectives</h2>
                <ul>{lesson.objectives.map(goal => <li key={goal}>{goal}</li>)}</ul>
                {prerequisite ? <p>Builds on <Link href={'/learn/' + prerequisite.slug}>{prerequisite.title}</Link></p>
                    : <p>No prior coding required.</p>}
                <LocalProgress course={outline} lesson={lesson.id} />
            </aside>
        </div>
        <nav className="lesson-nav" aria-label="Lesson navigation">
            {previous && <Link href={'/learn/' + previous.slug}><ArrowLeft size={16} /> Previous · {previous.title}</Link>}
            <Link href={next ? '/learn/' + next.slug : '/learn'}>{next ? 'Next · ' + next.title : 'Review module'} <ArrowRight size={16} /></Link>
        </nav>
    </div>;
}
