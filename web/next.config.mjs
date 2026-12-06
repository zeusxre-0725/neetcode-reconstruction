import { PHASE_DEVELOPMENT_SERVER } from 'next/constants.js';
import { upstream } from './lib/upstream.ts';

export default function config(phase) {
    upstream(process.env);
    if (!process.env.FIELDWORK_MOCK) return {};
    if (phase !== PHASE_DEVELOPMENT_SERVER)
        throw new Error('Fixture mode is available only with next dev.');
    return { distDir: '.next-mock' };
}
