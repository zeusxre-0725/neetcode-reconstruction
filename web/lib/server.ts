import { notFound } from 'next/navigation';
import { readResponse } from './api';
import { fixtureOrigin, fixtureRequestHeaders, upstream } from './upstream';
export function origin() { return upstream(process.env); }
export async function published<T>(path: string): Promise<T> {
    const target = origin();
    const response = await fetch(target + '/api/v1' + path, {
        cache: 'no-store',
        headers: target === fixtureOrigin ? fixtureRequestHeaders : undefined,
    });
    if (response.status === 404)
        notFound();
    return readResponse<T>(response);
}
