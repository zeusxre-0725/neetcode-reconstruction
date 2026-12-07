import { History } from '@/components/history';
import { PageHeader } from '@/components/ui';

export default function HistoryPage() {
    return <section className="history-page"><PageHeader eyebrow="Learner workspace" title="My history" /><History /></section>;
}
