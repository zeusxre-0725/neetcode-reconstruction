'use client';

import { ChevronDown, Monitor, Moon, Sun } from 'lucide-react';
import { useState } from 'react';
import { Select } from './ui';
import { readTheme, themeCookie, type Theme } from './theme-preference';

export function ThemeControl({ initialTheme }: { initialTheme: Theme }) {
    const [theme, setTheme] = useState(initialTheme);
    const Icon = { system: Monitor, light: Sun, dark: Moon }[theme];

    function changeTheme(input: string) {
        const value = readTheme(input);
        document.documentElement.dataset.theme = value;
        const secure = location.protocol === 'https:' ? '; Secure' : '';
        document.cookie = themeCookie + '=' + value + '; Path=/; Max-Age=31536000; SameSite=Lax' + secure;
        setTheme(value);
    }

    return (
        <label className="appearance-control">
            <Icon size={15} aria-hidden="true" />
            <Select aria-label="Appearance" value={theme} onChange={event => changeTheme(event.target.value)}>
                <option value="system">System</option>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
            </Select>
            <ChevronDown size={13} aria-hidden="true" />
        </label>
    );
}
