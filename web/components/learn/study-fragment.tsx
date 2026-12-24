'use client';

import { useEffect } from 'react';

// The browser can resolve a hash inside a hidden streaming segment before
// React commits the reader or path. Resolve it again in the mounted page.
export function StudyFragment() {
    useEffect(() => {
        const id = location.hash.slice(1);
        if (!id) return;
        const target = document.querySelector<HTMLElement>(`main #${CSS.escape(id)}[tabindex="-1"]`);
        if (!target) return;
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: 'start' });
    }, []);
    return null;
}
