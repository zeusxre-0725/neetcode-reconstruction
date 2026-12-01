import { Catalog } from '@/components/catalog';
export default async function Maps({ searchParams }: {
    searchParams: Promise<{
        cursor?: string;
    }>;
}) { return <Catalog maps cursor={(await searchParams).cursor}/>; }
