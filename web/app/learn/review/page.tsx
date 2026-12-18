import { Review } from '@/components/learn/review';
import { concepts, directory, modules } from '@/lib/learn/activities/catalog';

export const metadata = { title: 'Learning review · Fieldwork' };

export default function Page() {
    return <Review concepts={concepts} directory={directory} modules={modules} />;
}
