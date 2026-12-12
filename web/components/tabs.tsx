'use client';

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

export function Tabs({ label, items, onSelect, active, keepMounted }: {
    label: string;
    items: { label: string; content: ReactNode }[];
    active?: string;
    keepMounted?: boolean;
    onSelect?: (label: string) => void;
}) {
    const id = useId();
    const [index, setSelected] = useState(0);
    const selected = active ? items.findIndex(item => item.label === active) : index;
    const [focused, setFocused] = useState<number | null>(null);
    const refs = useRef<(HTMLButtonElement | null)[]>([]);

    function move(event: KeyboardEvent<HTMLButtonElement>, index: number) {
        const last = items.length - 1;
        const positions: Record<string, number> = {
            ArrowRight: (index + 1) % items.length,
            ArrowLeft: (index + last) % items.length,
            Home: 0,
            End: last,
        };
        if (!(event.key in positions)) return;
        event.preventDefault();
        refs.current[positions[event.key]]?.focus();
    }

    return <><div className="tabs" role="tablist" aria-label={label}
        onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(null); }}>
        {items.map((item, i) => <button type="button" role="tab" key={item.label}
            id={`${id}-tab-${i}`} aria-controls={`${id}-panel-${i}`} aria-selected={selected === i}
            tabIndex={(focused ?? selected) === i ? 0 : -1} onFocus={() => setFocused(i)} ref={node => { refs.current[i] = node; }}
            onKeyDown={event => move(event, i)}
            onClick={() => { setSelected(i); onSelect?.(item.label); }}>{item.label}</button>)}
    </div>{items.map((item, i) => <div key={item.label} role="tabpanel" className="reader"
        hidden={selected !== i} id={`${id}-panel-${i}`} aria-labelledby={`${id}-tab-${i}`}
        tabIndex={0}>{keepMounted || selected === i ? item.content : null}</div>)}</>;
}
