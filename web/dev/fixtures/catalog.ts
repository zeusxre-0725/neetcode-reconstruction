import type { Problem, Row, Track, TrackSummary } from '../../lib/types.ts';
import { fail, fixtureId, page } from './http.ts';

export const track: Track = {
    slug: 'sensor-basics', title: 'Sensor Basics', catalogVersion: 1,
    topics: [
        { id: fixtureId(11), slug: 'reading-streams', title: 'Reading Streams', position: 1, problemCount: 1 },
        { id: fixtureId(12), slug: 'comparing-readings', title: 'Comparing Readings', position: 2, problemCount: 1 },
    ],
    edges: [{ fromTopicId: fixtureId(11), toTopicId: fixtureId(12) }],
};

// Authored for development. Only visible examples and blank starter sources live here.
export const problems: Problem[] = [
    {
        id: fixtureId(21), revisionId: fixtureId(31), slug: 'quiet-spell', title: 'Quiet Spell', difficulty: 'easy',
        statementMd: 'A river sensor records one reading each minute. A minute is quiet when its reading is at or below the threshold. Return the length of the longest uninterrupted quiet spell.',
        hints: ['Mark each minute that meets the threshold. Which marked minutes are consecutive?'],
        examples: [
            { id: fixtureId(41), input: { readings: [7, 2, 6], threshold: 4 }, expected: 1 },
            { id: fixtureId(42), input: { readings: [3, 2, 4, 8], threshold: 4 }, expected: 3 },
        ],
        languages: [{ id: 'python', starterSource: '# Read the sensor observations and report the longest quiet spell.\n' }],
    },
    {
        id: fixtureId(22), revisionId: fixtureId(32), slug: 'rising-readings', title: 'Rising Readings', difficulty: 'medium',
        statementMd: 'Two sensors report hourly readings. Return the number of hours when both readings increased from the previous hour.',
        hints: ['The first hour has no previous observation.'],
        examples: [
            { id: fixtureId(43), input: { north: [1, 3, 2], south: [2, 4, 5] }, expected: 1 },
            { id: fixtureId(44), input: { north: [3, 1], south: [1, 2] }, expected: 0 },
        ],
        languages: [{ id: 'python', starterSource: '# Compare the paired observations.\n' }],
    },
];

export const rows: Row[] = problems.map(({ id, slug, title, difficulty }, i) => ({
    id, slug, title, difficulty, topicId: track.topics[i].id,
}));

const editorial = [
    'In the second example the first three readings meet the threshold. The final reading ends that spell.',
    'In the first example, both sensors record an increase between the first two hours.',
];

export function catalog(path: string[], url: URL, empty: boolean) {
    if (path[0] === 'tracks' && path.length === 1) {
        const summary: TrackSummary = { slug: track.slug, title: track.title, problemCount: rows.length };
        return page(empty ? [] : [summary], row => row.slug, url);
    }
    if (empty) fail('not_found');
    if (path[0] === 'tracks' && path[1] === track.slug) {
        if (path.length === 2) return track;
        if (path.length === 3 && path[2] === 'problems') {
            const q = url.searchParams.get('q') ?? '';
            const topic = url.searchParams.get('topic');
            const difficulty = url.searchParams.get('difficulty');
            if (q.length > 200 || q.includes('\0') || (topic && (topic.length > 80 || topic.includes('\0'))) ||
                (difficulty !== null && !['easy', 'medium', 'hard'].includes(difficulty))) fail('invalid_input');
            const topicId = track.topics.find(item => item.slug === topic)?.id;
            const matches = rows.filter(row => row.title.toLowerCase().includes(q.toLowerCase())
                && (topic === null || row.topicId === topicId) && (difficulty === null || row.difficulty === difficulty));
            return page(matches, row => row.id, url);
        }
    }
    if (path[0] === 'problems') {
        const index = problems.findIndex(problem => problem.slug === path[1]);
        const problem = problems[index];
        if (!problem) fail('not_found');
        if (path.length === 2) return problem;
        if (path.length === 3 && path[2] === 'editorial') return { revisionId: problem.revisionId, bodyMd: editorial[index] };
    }
    fail('not_found');
}
