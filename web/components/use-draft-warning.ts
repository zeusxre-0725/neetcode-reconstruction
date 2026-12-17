'use client';

import { useEffect } from 'react';

export function useDraftWarning(active: boolean) {
    useEffect(() => {
        if (!active) return;
        function unload(event: BeforeUnloadEvent) {
            event.preventDefault();
            event.returnValue = true;
        }
        // Next links can replace the editor without unloading the document.
        function navigate(event: MouseEvent) {
            if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey ||
                event.shiftKey || event.altKey || !(event.target instanceof Element)) return;
            const link = event.target.closest('a');
            if (!link || link.target || link.hasAttribute('download') || link.origin !== location.origin ||
                link.pathname.startsWith('/api/') || (link.pathname === location.pathname && link.search === location.search)) return;
            if (!window.confirm('Leave this exercise? Unsaved edits may be lost. Cancel to keep editing.')) {
                event.preventDefault();
                event.stopPropagation();
            }
        }
        window.addEventListener('beforeunload', unload);
        document.addEventListener('click', navigate, true);
        return () => {
            window.removeEventListener('beforeunload', unload);
            document.removeEventListener('click', navigate, true);
        };
    }, [active]);
}
