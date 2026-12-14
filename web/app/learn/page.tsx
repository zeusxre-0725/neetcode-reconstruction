import { Clock, BookOpen } from 'lucide-react';
import { foundations as course, outline } from '@/lib/learn/foundations';
import { LessonList, LocalProgress } from '@/components/learn/progress';

export const metadata = { title: 'Programming Foundations · Learn · Fieldwork' };

export default function Learn() {
    const minutes = course.lessons.map(lesson => lesson.minutes);
    return <>
        <header className="module-intro">
            <div className="eyebrow"><BookOpen size={17} aria-hidden="true" />{course.title}</div>
            <h1>{course.subtitle}</h1>
            <p>{course.description}</p>
            <div className="meta"><Clock size={15} aria-hidden="true" />
                {minutes.reduce((total, n) => total + n, 0)} min estimated · No prior coding required</div>
        </header>
        <div className="lesson-grid">
            <section>
                <h2>Lessons</h2>
                <LessonList course={outline} minutes={minutes} />
            </section>
            <aside className="panel study-side">
                <h2>Your progress</h2>
                <LocalProgress course={outline} />
            </aside>
        </div>
    </>;
}
