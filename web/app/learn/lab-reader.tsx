import { lessonGuide } from '@/lib/learn/curriculum/journey';
import { LessonShortcuts, NextSteps, type ReaderProps } from './guide';
import Link from 'next/link';
import { ArrowRight, ArrowLeft } from 'lucide-react';
import { labs, labOutline } from '@/lib/learn/labs';
import { outline } from '@/lib/learn/foundations';
import { LocalProgress } from '@/components/learn/progress';
import { Studio } from '@/components/learn/studio';
import { PredictionCard } from '@/components/learn/prediction';
import { Practice } from '@/components/learn/activity';
import { practice as activities } from '@/lib/learn/activities/catalog';
import { Construction } from '@/components/learn/construction';
import './studio.css';

export function labPage(slug: string) {
    const index = labs.findIndex(l => l.slug === slug);
    const lesson = labs[index];
    if (!lesson) throw new Error('Unpublished lab');
    const previous = labs[index - 1], next = labs[index + 1];
    const prerequisite = [...outline.lessons, ...labOutline.lessons].find(l => l.id === lesson.prerequisite)!;
    async function Page({ searchParams }: ReaderProps) {
        const guide = lessonGuide(slug, (await searchParams).path);
        return <article className="lab-reader" key={slug}>
            <header>
                <div className="lab-path">
                    <Link href="/learn/labs">← Concept labs</Link>
                    <span>Lab {index + 1} of {labs.length} · {lesson.minutes} min</span>
                    <span>Course preparation · <Link href={'/learn/' + prerequisite.slug}>{prerequisite.title}</Link></span>
                </div>
                <h1>{lesson.title}</h1>
                <p>{lesson.motivation}</p>
                <details><summary>Learning objectives</summary>
                    <ul>{lesson.objectives.map(goal => <li key={goal}>{goal}</li>)}</ul>
                </details>
                <LessonShortcuts guide={guide} />
            </header>
            <p className="mental-model">{lesson.concept}</p>
            <Studio key={slug} slug={slug} experiment={lesson.experiment} />
            <div className="lesson-grid">
                <div className="lesson-body">
                    <details><summary>Look closer at this model</summary><p>{lesson.detail}</p></details>
                    <h2>Test your reasoning</h2>
                    <PredictionCard id={slug + '-predict'} question={lesson.questions[0]} title="Make a prediction" />
                    <PredictionCard id={slug + '-reason'} question={lesson.questions[1]} title="Check your mental model" />
                    {lesson.construction && <Construction id={slug + '-build'} block={lesson.construction} />}
                    <Practice items={activities.filter(a => a.concept === slug)} />
                    <section className="apply-task">
                        <h2>Apply it</h2><p>{lesson.task}</p>
                        <details><summary>Check your reasoning</summary><p>{lesson.check}</p></details>
                    </section>
                    <section><h2>Takeaway</h2><p>{lesson.summary}</p></section>
                </div>
                <aside className="panel study-side">
                    <h2>Your progress</h2>
                    <LocalProgress course={labOutline} lesson={slug} />
                </aside>
            </div>
            <NextSteps guide={guide} />
            <nav className="lesson-nav" aria-label="Lesson navigation">
                <Link href={previous ? '/learn/' + previous.slug : '/learn'}>
                    <ArrowLeft size={16} />{previous ? 'Previous · ' + previous.title : 'Programming Foundations'}
                </Link>
                <Link href={next ? '/learn/' + next.slug : '/learn/labs'}>
                    {next ? 'Next · ' + next.title : 'Review concept labs'} <ArrowRight size={16} />
                </Link>
            </nav>
        </article>;
    }
    return { metadata: { title: lesson.title + ' · Concept labs · Fieldwork' }, Page };
}
