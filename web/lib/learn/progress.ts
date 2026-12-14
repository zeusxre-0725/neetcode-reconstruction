export type Outline = {
    id: string;
    version: number;
    lessons: { id: string; slug: string; title: string }[];
};
export type Progress = { schema: 2; version: number; completed: string[]; last?: string };

export function readProgress(raw: string | null, course: Outline): Progress {
    const empty: Progress = { schema: 2, version: course.version, completed: [] };
    if (!raw || raw.length > 4096) return empty;
    try {
        const record = JSON.parse(raw);
        if (record?.version !== course.version || ![1, 2].includes(record.schema)) return empty;
        // Schema 1 used lesson slugs. Resolve to stable IDs only within a matching content version.
        const resolve = (value: unknown) => course.lessons.find(lesson =>
            (record.schema === 1 ? lesson.slug : lesson.id) === value)?.id;
        if (!Array.isArray(record.completed)) return empty;
        const completed = course.lessons.filter(lesson =>
            record.completed.some((value: unknown) => resolve(value) === lesson.id)).map(lesson => lesson.id);
        return { ...empty, completed, last: resolve(record.last) };
    } catch {
        return empty;
    }
}

export function resume(course: Outline, progress: Progress) {
    const last = course.lessons.find(lesson => lesson.id === progress.last);
    const pending = (lesson: { id: string }) => !progress.completed.includes(lesson.id);
    if (last && pending(last)) return last;
    if (last || progress.completed.length) return course.lessons.find(pending);
}
