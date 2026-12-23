import Link from 'next/link';
import { ArrowRight, Waypoints } from 'lucide-react';
import { NextCheck } from '@/components/learn/next-check';
import type { lessonGuide } from '@/lib/learn/curriculum/journey';
import { detail, root, Skills } from '../explore/curriculum/shared';

type Props = { guide: ReturnType<typeof lessonGuide> };

export function LessonShortcuts({ guide: { skill } }: Props) {
    return <nav className="lesson-shortcuts" aria-label="Study shortcuts">
        <Link prefetch={false} href={detail(skill.id)}><Waypoints size={16} aria-hidden="true" />Skill map</Link>
        <a href="#model">Model</a>
        <a href="#practice">Practice</a>
        <a href="#next-steps">Next steps</a>
    </nav>;
}

export function NextSteps({ guide: { skill, checks, assessments, next, briefs } }: Props) {
    return <section className="study-guide panel" id="next-steps" tabIndex={-1} aria-label="Next steps">
        <div className="study-check">
            <NextCheck checks={checks} />
            {assessments.map(round => <Link key={round.id} prefetch={false} href={round.href}>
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
