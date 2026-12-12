export type Page<T> = {
    items: T[];
    nextCursor: string | null;
};
export type TrackSummary = {
    slug: string;
    title: string;
    problemCount: number;
};
export type Topic = TrackSummary & {
    id: string;
    position: number;
};
export type Track = {
    slug: string;
    title: string;
    catalogVersion: number;
    topics: Topic[];
    edges: {
        fromTopicId: string;
        toTopicId: string;
    }[];
};
export type Row = {
    id: string;
    slug: string;
    title: string;
    difficulty: string;
    topicId: string;
    status?: string;
    bookmarked?: boolean;
};
export type Problem = {
    id: string;
    slug: string;
    title: string;
    difficulty: string;
    revisionId: string;
    statementMd: string;
    hints: string[];
    examples: {
        id: string;
        input: unknown;
        expected: unknown;
    }[];
    languages: {
        id: string;
        starterSource: string;
    }[];
};
export type Progress = {
    catalogVersion: number;
    total: number;
    solved: number;
    starred: number;
    topics: {
        topicId: string;
        total: number;
        solved: number;
    }[];
    items: {
        problemId: string;
        status: string;
        bookmarked: boolean;
    }[];
};
export type Session = {
    user: {
        id: string;
        displayName: string;
    } | null;
    csrfToken?: string;
};
export type Attempt = {
    id: string;
    mode: 'sample' | 'submit';
    state: string;
    verdict: string | null;
    finishedAt: string | null;
    detailsAvailable?: boolean;
    cases?: {
        caseId: string;
        outcome: string;
        actual?: unknown;
    }[];
};
export type HistoryRow = Attempt & {
    problemId: string;
    problemSlug: string;
    revisionId: string;
    language: string;
    createdAt: string;
};
