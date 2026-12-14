'use client';

import { useState } from 'react';
import { growth } from '@/lib/learn/simulation';
import { Button } from '../ui';

const series = [
    ['Constant', '1', 'var(--text-muted)'],
    ['Logarithmic', 'log₂ n', 'var(--success)'],
    ['Linear', 'n', 'var(--info)'],
    ['Linearithmic', 'n log₂ n', 'var(--accent)'],
    ['Quadratic', 'n²', 'var(--warning)'],
];
const points = Array.from({ length: 127 }, (_, i) => growth(i + 2));
// Stabilize SVG coordinates across server and browser math implementations.
const x = (n: number) => (50 + (Math.log2(n) - 1) * 53).toFixed(3);
const y = (value: number) => (196 - Math.log2(value) * 12).toFixed(3);

export function GrowthChart({ initial }: { initial: number }) {
    const [size, setSize] = useState(initial);
    const values = points[size - 2];
    return <>
        <div className="growth-input">
            <label>Input size n = {size}
                <input type="range" min="2" max="128" value={size} onChange={e => setSize(Number(e.target.value))} />
            </label>
            <Button onClick={() => setSize(initial)}>Reset</Button>
        </div>
        <figure className="growth">
            <svg viewBox="0 0 390 242" role="img" aria-label="Growth versus input size. Both axes use logarithmic scales. Values for the selected size follow.">
                <text x="50" y="13">Model value</text>
                {[1, 4, 16, 64, 256, 1024, 4096, 16384].map(v => <g key={v}>
                    <line x1="50" x2="368" y1={y(v)} y2={y(v)} stroke="var(--border)" />
                    <text x="44" y={y(v) + 4} textAnchor="end">{v}</text>
                </g>)}
                {[2, 4, 8, 16, 32, 64, 128].map(n =>
                    <text key={n} x={x(n)} y="214" textAnchor="middle">{n}</text>)}
                <text x="209" y="235" textAnchor="middle">Input size n</text>
                <line x1={x(size)} x2={x(size)} y1="23" y2="196" stroke="currentColor" strokeDasharray="3 3" />
                {series.map(([name, formula, color], i) => <g key={name} stroke={color}>
                    <polyline fill="none" strokeWidth="2" strokeDasharray={['', '3 2', '7 2', '9 2 2 2', ''][i]}
                        points={points.map((row, j) => x(j + 2) + ',' + y(row[i])).join(' ')} />
                    <circle cx={x(size)} cy={y(values[i])} r="3" fill={color}><title>{formula}</title></circle>
                </g>)}
            </svg>
            <figcaption>Both axes use log scales. One tick doubles n horizontally and multiplies the model value by four vertically. These curves model mathematical growth. Actual timings depend on hardware and implementation.</figcaption>
        </figure>
        <table className="growth-table">
            <thead><tr><th>Growth</th><th>Formula</th><th>n = {size}</th></tr></thead>
            <tbody>{series.map(([name, formula, color], i) =>
                <tr key={name}><th scope="row"><span style={{ background: color }} />{name}</th><td>{formula}</td>
                    <td>{Number(values[i].toFixed(2))}</td></tr>)}</tbody>
        </table>
        <small>Values rounded to two decimal places.</small>
    </>;
}
