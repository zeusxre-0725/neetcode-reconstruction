import Link from 'next/link';
import { ArrowRight, Waypoints } from 'lucide-react';
import { NextCheck } from '@/components/learn/next-check';
import { StudyFragment } from '@/components/learn/study-fragment';
import type { lessonGuide } from '@/lib/learn/curriculum/journey';
import { detail, root, Skills, type Query } from '../explore/curriculum/shared';

export type ReaderProps = { searchParams: Query };
type Props = { guide: ReturnType<typeof lessonGuide> };

export function LessonShortcuts({ guide: { skill, position } }: Props) {
    return <nav className="lesson-shortcuts" aria-label="Study shortcuts">
        {position && <Link href={root + '/paths?path=' + position.pathId + '#step-' + skill.id} prefetch={false}>
            ← {position.title} · Step {position.current.index + 1} of {position.total}{position.current.optional && ' · Optional'}
        </Link>}
        <Link prefetch={false} href={detail(skill.id)}><Waypoints size={16} aria-hidden="true" />Skill map</Link>
        <a href="#model">Model</a>
        <a href="#practice">Practice</a>
        <a href="#next-steps">Next steps</a>
    </nav>;
}

export function NextSteps({ guide: { skill, checks, assessments, next, briefs, position } }: Props) {
    const context = position ? '?path=' + position.pathId + '&from=' + skill.id : '';
    return <section className="study-guide panel" id="next-steps" tabIndex={-1} aria-label="Next steps">
        <StudyFragment key={skill.id} />
        {position && <nav className="study-path" aria-label="Learning path">
            <div>
                <strong>{position.title}</strong>
                {position.gap > 0 && <p>{position.gap} planned {position.gap === 1 ? 'step has' : 'steps have'} no lesson yet.</p>}
                {!position.next && <p>This is the last available lesson on this path.</p>}
            </div>
            {position.next ? <Link prefetch={false} href={position.next.href}>
                Next available {position.next.optional ? 'optional ' : ''}{position.next.kind} · {position.next.title} →
            </Link> : <Link prefetch={false} href={root + '/paths?path=' + position.pathId + '#path'}>Review path →</Link>}
        </nav>}
        <div className="study-check">
            <NextCheck checks={checks} />
            {assessments.map(round => <Link key={round.id} prefetch={false} href={round.href + context}>
                Module assessment · {round.title} <ArrowRight size={16} aria-hidden="true" />
            </Link>)}
            <small>Practice only. Lesson marks and coding credit are separate.</small>
        </div>
        <div>
            <div className="eyebrow"><Waypoints size={16} aria-hidden="true" />Curriculum</div>
            <h2><Link prefetch={false} href={detail(skill.id)}>{skill.title}</Link></h2>
            <p>{skill.objective}</p>
            {skill.required.length > 0 && <p><strong>Prerequisites</strong> · <Skills ids={skill.required} /></p>}
            {next.length > 0 ? <p><strong>Builds on this skill</strong> · {next.map((r, index) =>
                <span key={r.id}>{index > 0 && ' · '}<Link prefetch={false} href={r.href}>{r.title}</Link></span>)}</p>
                : <p>No further lessons require this skill yet. <Link href={root + '/paths'} prefetch={false}>Explore learning paths</Link></p>}
            {briefs.length > 0 && <p><strong>Planned project briefs</strong> · {briefs.map((p, index) =>
                <span key={p.id}>{index > 0 && ' · '}<Link prefetch={false}
                    href={root + '/projects?project=' + p.id + '#project'}>{p.title}</Link></span>)}</p>}
        </div>
    </section>;
}
