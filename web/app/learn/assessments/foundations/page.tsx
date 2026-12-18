import { Assessment } from '@/components/learn/assessment';
import { concepts, modules } from '@/lib/learn/activities/catalog';

const course = modules.find(item => item.id === 'foundations')!;
export const metadata = { title: course.title + ' · Practice · Fieldwork' };

export default function Page() {
    return <Assessment module={course} concepts={concepts} />;
}
