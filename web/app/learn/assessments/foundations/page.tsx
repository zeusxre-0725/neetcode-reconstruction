import { assessmentOrigin } from '@/lib/learn/curriculum/journey';
import type { ReaderProps } from '../../guide';
import { Assessment } from '@/components/learn/assessment';
import { concepts, modules } from '@/lib/learn/activities/catalog';

const course = modules.find(item => item.id === 'foundations')!;
export const metadata = { title: course.title + ' · Practice · Fieldwork' };

export default async function Page({ searchParams }: ReaderProps) {
    return <Assessment module={course} concepts={concepts} origin={assessmentOrigin(course.id, await searchParams)} />;
}
