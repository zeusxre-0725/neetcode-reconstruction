'use client';

import { useEffect, useRef, useState, type PointerEvent } from 'react';

export function useSplit(name: string, initial: number, min: number, max: number) {
    const key = 'fieldwork:layout:' + name;
    const [value, setValue] = useState(initial);
    useEffect(() => {
        try {
            const saved = Number(localStorage.getItem(key));
            if (saved >= min && saved <= max) setValue(saved);
        } catch { /* Layout remains usable with storage disabled. */ }
    }, [key, min, max]);

    function resize(next: number) {
        const size = Math.max(min, Math.min(max, Math.round(next)));
        setValue(size);
        try { localStorage.setItem(key, String(size)); } catch { /* Session only. */ }
    }
    return { value, min, max, resize };
}

export function Splitter({ split, vertical, panel, label }: {
    split: ReturnType<typeof useSplit>;
    vertical?: boolean;
    panel: string;
    label: string;
}) {
    const drag = useRef({ start: 0, size: 0, value: 0 });
    const coordinate = (event: PointerEvent) => vertical ? event.clientX : event.clientY;
    const { value, min, max, resize } = split;
    return <div className={vertical ? 'split columns' : 'split rows'} tabIndex={0}
        role="separator" aria-label={label} aria-controls={panel}
        aria-orientation={vertical ? 'vertical' : 'horizontal'}
        aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} aria-valuetext={value + '%'}
        title={label + ' · Drag or use arrow keys'}
        onPointerDown={event => {
            if (event.button !== 0 || !event.isPrimary) return;
            const handle = event.currentTarget;
            const container = handle.parentElement!;
            const size = vertical ? container.clientWidth - handle.offsetWidth :
                container.querySelector('#problem')!.clientHeight - handle.offsetHeight;
            drag.current = { start: coordinate(event), size, value };
            handle.focus();
            handle.setPointerCapture(event.pointerId);
        }}
        onPointerMove={event => {
            if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
            const { start, size, value } = drag.current;
            if (size > 0) resize(value + 100 * (coordinate(event) - start) / size);
        }}
        onKeyDown={event => {
            if (event.altKey || event.ctrlKey || event.metaKey) return;
            const smaller = vertical ? 'ArrowLeft' : 'ArrowUp';
            const larger = vertical ? 'ArrowRight' : 'ArrowDown';
            const sizes: Record<string, number> = { Home: min, End: max, [smaller]: value - 2, [larger]: value + 2 };
            if (Object.hasOwn(sizes, event.key)) {
                event.preventDefault();
                resize(sizes[event.key]);
            }
        }} />;
}
