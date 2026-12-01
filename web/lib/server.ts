import { notFound } from 'next/navigation';
import { readResponse } from './api';
export function origin() { return process.env.API_INTERNAL_URL || 'http://127.0.0.1:8000'; }
export async function published<T>(path: string): Promise<T> {
    const response = await fetch(origin() + '/api/v1' + path, { cache: 'no-store' });
    if (response.status === 404)
        notFound();
    return readResponse<T>(response);
}
