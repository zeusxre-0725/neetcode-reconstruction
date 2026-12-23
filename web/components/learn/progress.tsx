'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, Check, RotateCcw } from 'lucide-react';
import { useSession } from '../session';
import { Button, ProgressMeter } from '../ui';
import type { PathReader } from '@/lib/learn/curriculum/journey';
import { readProgress, resume, type Outline, type Progress } from '@/lib/learn/progress';

async function storageKey(course: Outline, owner: string) {
    const prefix = 'fieldwork:learn:' + course.id + ':';
    if (!owner) return prefix + 'guest';
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(prefix + owner));
    return prefix + Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, '0')).join('');
}

function useProgress(course: Outline, lesson?: string) {
    const { session, error } = useSession();
    const owner = !session || error ? null : session.user === null ? '' : session.user.id || null;
    const [snapshot, setSnapshot] = useState<{ owner: string; key: string; data: Progress }>();
    const [failed, fail] = useState(false);
    useEffect(() => {
        if (owner === null) return;
        const identity = owner;
        let live = true;
        let key: string;
        function refresh() {
            try {
                const data = readProgress(localStorage.getItem(key), course);
                setSnapshot({ owner: identity, key, data });
            } catch { fail(true); }
        }
        function sync(event: StorageEvent) {
            if (!event.key || event.key === key) refresh();
        }
        void storageKey(course, owner).then(value => {
            if (!live) return;
            key = value;
            fail(false);
            if (lesson) {
                const data = readProgress(localStorage.getItem(key), course);
                localStorage.setItem(key, JSON.stringify({ ...data, last: lesson }));
            }
            refresh();
            window.addEventListener('storage', sync);
        }).catch(() => { if (live) fail(true); });
        return () => { live = false; window.removeEventListener('storage', sync); };
    }, [course, owner, lesson]);

    const current = snapshot?.owner === owner ? snapshot : undefined;
    function update(action: 'reset' | 'mark' | 'unmark') {
        if (!current) return;
        try {
            const { key } = current;
            if (action === 'reset') localStorage.removeItem(key);
            const data = readProgress(localStorage.getItem(key), course);
            if (action !== 'reset' && lesson) {
                data.completed = data.completed.filter(id => id !== lesson);
                if (action === 'mark') data.completed.push(lesson);
                data.last = lesson;
                localStorage.setItem(key, JSON.stringify(data));
            }
            setSnapshot({ ...current, data });
        } catch { fail(true); }
    }
    return { data: current?.data, update, unavailable: failed || Boolean(error) };
}

export function LabLink({ course }: { course: Outline }) {
    const { data, unavailable } = useProgress(course);
    const next = !unavailable && data ? resume(course, data) : undefined;
    return <Link className="action-link" href={next ? '/learn/' + next.slug : '/learn/labs'}>
        {next ? 'Continue labs' : 'Explore concept labs'} <ArrowRight size={16} aria-hidden="true" />
    </Link>;
}

export function LearningLink({ course, title }: { course: Outline; title: string }) {
    const { data, unavailable } = useProgress(course);
    const next = !unavailable && data ? resume(course, data) : undefined;
    return <div className="learning-link">
        <BookOpen aria-hidden="true" size={22} />
        <div><div className="eyebrow">Interactive learning</div>
            <h2>{title}</h2>
            <p>Trace a program, predict its next step and test your reasoning.</p>
            <small>{next ? next.title : course.lessons.length + ' interactive lessons'}
                {data && !unavailable && ' · ' + data.completed.length + ' completed in this browser'}</small></div>
        <Link className="button primary" href={next ? '/learn/' + next.slug : '/learn'}>
            {next ? 'Continue learning' : 'View module'} <ArrowRight size={16} aria-hidden="true" />
        </Link>
    </div>;
}

export function LocalProgress({ course, lesson }: { course: Outline; lesson: string }) {
    const progress = useProgress(course, lesson);
    return <ProgressPanel course={course} lesson={lesson} progress={progress} />;
}

function ProgressPanel({ course, lesson, progress }: {
    course: Outline; lesson?: string; progress: ReturnType<typeof useProgress>;
}) {
    const { data, update, unavailable } = progress;
    const [confirming, confirm] = useState(false);
    if (unavailable) return <p role="status">Local progress is unavailable. You can still use the lessons.</p>;
    if (!data) return <p role="status">Checking local progress…</p>;
    const done = lesson && data.completed.includes(lesson);
    const next = resume(course, data);
    return <div className="local-progress">
        <ProgressMeter label="lessons completed" value={data.completed.length} total={course.lessons.length} />
        <small>Saved in this browser only. Your marks track reading and do not certify mastery or earn exercise credit.</small>
        {lesson ? <Button variant={done ? 'secondary' : 'primary'} aria-pressed={!!done}
            onClick={() => update(done ? 'unmark' : 'mark')}>
            <Check size={16} aria-hidden="true" />{done ? 'Completed · Undo' : 'Mark lesson complete'}</Button>
            : <>
                <Link className="button primary" href={'/learn/' + (next ?? course.lessons[0]).slug}>
                    {next ? 'Continue learning' : data.completed.length ? 'Review lessons' : 'Start learning'} <ArrowRight size={16} aria-hidden="true" />
                </Link>
                {confirming ? <div>
                    <p>Clear all lesson marks and your place in this module?</p>
                    <Button onClick={() => { update('reset'); confirm(false); }}>Clear progress</Button>{' '}
                    <Button onClick={() => confirm(false)}>Cancel</Button>
                </div> : <Button disabled={!data.last && !data.completed.length} onClick={() => confirm(true)}>
                    <RotateCcw size={14} aria-hidden="true" /> Reset local progress</Button>}
            </>}
    </div>;
}

export function ModuleOverview({ course, minutes }: { course: Outline; minutes: number[] }) {
    // A single snapshot keeps the list and meter in sync after a reset in this tab.
    const progress = useProgress(course);
    return <div className="lesson-grid">
        <section>
            <h2>Lessons</h2>
            <LessonList course={course} minutes={minutes} completed={progress.unavailable ? [] : progress.data?.completed ?? []} />
        </section>
        <aside className="panel study-side">
            <h2>Your progress</h2>
            <ProgressPanel course={course} progress={progress} />
        </aside>
    </div>;
}

function LessonList({ course, minutes, completed }: { course: Outline; minutes: number[]; completed: string[] }) {
    return <ol className="lesson-list">
        {course.lessons.map((lesson, i) => {
            const done = completed.includes(lesson.id);
            return <li key={lesson.id}>
                <Link href={'/learn/' + lesson.slug}>
                    <span className="lesson-node" data-done={done}>
                        {done ? <Check size={18} aria-label="Completed" /> : i + 1}
                    </span>
                    <strong>{lesson.title}</strong>
                    <small>{minutes[i]} min</small>
                    <ArrowRight size={17} aria-hidden="true" />
                </Link>
            </li>;
        })}
    </ol>;
}

export function PathResume({ foundations, labs, readers }: {
    foundations: Outline; labs: Outline;
    readers: PathReader[];
}) {
    const course = useProgress(foundations);
    const lab = useProgress(labs);
    if (!readers.length) return <p>No lessons are available on this path yet.</p>;
    if (course.unavailable || lab.unavailable)
        return <p>Local marks are unavailable. Choose any available lesson or lab below.</p>;
    if (!course.data || !lab.data) return <p>Checking reading marks…</p>;
    const lessons = course.data.completed, experiments = lab.data.completed;
    const pending = readers.filter(step => !(step.kind === 'lab' ? experiments : lessons).includes(step.id));
    const next = pending[0];
    return <div className="cm-resume">
        <small>{readers.length - pending.length} of {readers.length} available lessons and labs marked in this browser.
            Planned skills are skipped.</small>
        {next ? <Link className="action-link" prefetch={false} href={next.href}>
            {next.optional ? 'Next optional ' + next.kind : 'First unmarked ' + next.kind} · {next.title}
            <ArrowRight size={16} aria-hidden="true" />
        </Link> : <p>All available lessons and labs are marked. <Link href="/learn/review" prefetch={false}>Review practice</Link></p>}
    </div>;
}
