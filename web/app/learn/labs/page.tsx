import Link from 'next/link';
import { FlaskConical } from 'lucide-react';
import { labs, labOutline } from '@/lib/learn/labs';
import { ModuleOverview } from '@/components/learn/progress';

export const metadata = { title: 'Concept labs · Learn · Fieldwork' };

export default function Labs() {
    const minutes = labs.map(l => l.minutes);
    return <>
        <Link className="back" href="/learn">← Programming Foundations</Link>
        <header className="module-intro">
            <div className="eyebrow"><FlaskConical size={17} aria-hidden="true" />Concept labs</div>
            <h1>From calls to collections</h1>
            <p>Follow a return value through nested calls, watch two names change the same list,
                then compare three sorts on identical data. Pause anywhere to explain what changed.</p>
            <div className="meta">7 interactive labs · {minutes.reduce((a, b) => a + b)} min estimated · Familiarity with variables, loops and arrays recommended</div>
            <div className="task-actions">
                <Link className="button" prefetch={false} href="/learn/assessments/labs">Practice assessment</Link>
                <Link prefetch={false} href="/learn/review">Learning review</Link>
            </div>
        </header>
        <ModuleOverview course={labOutline} minutes={minutes} />
    </>;
}
