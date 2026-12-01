import { Catalog } from '@/components/catalog';
export default async function Home({ searchParams }: {
    searchParams: Promise<{
        cursor?: string;
    }>;
}) { return <Catalog cursor={(await searchParams).cursor}/>; }
