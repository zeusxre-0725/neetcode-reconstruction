import { PHASE_DEVELOPMENT_SERVER } from 'next/constants.js';
import { upstream } from './lib/upstream.ts';

// The dev server logs the raw URL. Match percent-encoded spellings of the path too.
const callbackPath = [...'/api/v1/auth/callback'].map(char =>
    `(?:${char}|%${char.charCodeAt(0).toString(16)})`).join('');
const logging = { incomingRequests: { ignore: [new RegExp(`^${callbackPath}/?(?:[?]|$)`, 'i')] } };

export default function config(phase) {
    upstream(process.env);
    if (!process.env.FIELDWORK_MOCK) return { logging };
    if (phase !== PHASE_DEVELOPMENT_SERVER)
        throw new Error('Fixture mode is available only with next dev.');
    return { logging, distDir: '.next-mock' };
}
