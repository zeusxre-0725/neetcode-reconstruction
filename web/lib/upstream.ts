export const fixtureOrigin = 'http://127.0.0.1:43119';
export const fixtureCsrfToken = 'fieldwork-fixture-csrf';
export const fixtureRequestHeaders = { 'x-fieldwork-fixture': 'development' };

export function upstream(env: {
    NODE_ENV?: string;
    FIELDWORK_MOCK?: string;
    API_INTERNAL_URL?: string;
}) {
    const configured = env.API_INTERNAL_URL;
    if (env.FIELDWORK_MOCK) {
        if (env.FIELDWORK_MOCK !== '1' || env.NODE_ENV !== 'development')
            throw new Error('Fixture mode requires an explicit development launch.');
        if (configured && configured !== fixtureOrigin)
            throw new Error('Fixture mode requires the isolated loopback upstream.');
        return fixtureOrigin;
    }
    const target = configured || 'http://127.0.0.1:8000';
    if (new URL(target).port === '43119')
        throw new Error('Port 43119 is reserved for the development fixture service.');
    return target;
}
