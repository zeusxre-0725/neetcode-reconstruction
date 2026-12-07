export type Theme = 'system' | 'light' | 'dark';

export const themeCookie = 'fieldwork-theme';

export function readTheme(value?: string): Theme {
    return value === 'light' || value === 'dark' ? value : 'system';
}
