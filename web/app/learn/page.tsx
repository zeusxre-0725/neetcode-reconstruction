import Link from 'next/link';
import { Clock, BookOpen } from 'lucide-react';
import { foundations as course, outline } from '@/lib/learn/foundations';
import { ModuleOverview } from '@/components/learn/progress';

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
            <Link className="action-link" href="/learn/labs">Explore concept labs →</Link>
            <div className="task-actions">
                <Link className="button" prefetch={false} href="/learn/assessments/foundations">Practice assessment</Link>
                <Link prefetch={false} href="/learn/review">Learning review</Link>
            </div>
        </header>
        <ModuleOverview course={outline} minutes={minutes} />
    </>;
}
