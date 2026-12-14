'use client';

import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, SlidersHorizontal } from 'lucide-react';
import type { Block } from '@/lib/learn/content';
import { parseList, trace, type Activity, type Frame } from '@/lib/learn/simulation';
import { Button, Feedback, Input, Select } from '../ui';
import { GrowthChart } from './growth-chart';

type Model = Exclude<Activity, { kind: 'growth' }>;

function field(a: Model): [string, number] | undefined {
    switch (a.kind) {
        case 'assignment': return ['Opening tickets', a.start];
        case 'condition': return ['Reading', a.reading];
        case 'loop': return ['Rows', a.limit];
        case 'index': return ['Index', a.index];
        case 'linear':
        case 'binary': return ['Target', a.target];
    }
}

function configure(a: Model, text: string, scalar: string): Model {
    const n = /^-?\d+$/.test(scalar) ? Number(scalar) : NaN;
    switch (a.kind) {
        case 'assignment': return { kind: a.kind, start: n };
        case 'condition': return { kind: a.kind, reading: n };
        case 'loop': return { kind: a.kind, limit: n };
        case 'traversal': return { kind: a.kind, values: parseList(text) };
        case 'index': return { kind: a.kind, values: parseList(text), index: n };
        case 'linear':
        case 'binary': return { kind: a.kind, values: parseList(text), target: n };
    }
}

function Cells({ model, frame, choose }: {
    model: Extract<Model, { values: number[] }>;
    frame: Frame;
    choose: (index: number) => void;
}) {
    const [offsets, show] = useState(false);
    if (!model.values.length) return <p>Empty array · 0 elements</p>;
    return <>
        <ol className="cells" aria-label="Array positions">
            {model.values.map((value, i) => {
                const active = frame.current === i;
                const binary = model.kind === 'binary';
                const [left, right] = frame.range ?? [0, model.values.length - 1];
                const outside = i < left || i > right;
                const tags = [binary && i === left && 'L', binary && i === right && 'R',
                    active && (binary ? 'Mid' : 'Here'), frame.found === i && 'Hit',
                    !active && frame.visited?.includes(i) && 'Seen', outside && binary && 'Out'].filter(Boolean);
                const body = <><small>[{i}]</small><strong>{value}</strong>
                    {offsets && <small>+{4 * i} B</small>}<span>{tags.join(' · ')}</span></>;
                return <li key={i} data-active={active} data-out={outside} data-found={frame.found === i}>
                    {model.kind === 'index' ? <button type="button" aria-pressed={active} aria-label={'Read index ' + i + ', value ' + value}
                        onClick={() => choose(i)}>{body}</button> : body}
                </li>;
            })}
        </ol>
        {model.kind === 'binary' && <small>L and R bound the current interval. Mid is the comparison. Out marks discarded cells.</small>}
        {model.kind === 'index' && <>
            <label><input type="checkbox" checked={offsets} onChange={e => show(e.target.checked)} /> Show byte offsets</label>
            {offsets && <p>In this simplified contiguous array each slot takes 4 bytes, so offset = 4 × index.
                Python lists store references to objects and use a different representation.</p>}
        </>}
    </>;
}

function StateView({ model, frame, previous, choose }: {
    model: Model; frame: Frame; previous?: Frame; choose: (index: number) => void;
}) {
    return <div className="trace">
        {'values' in model && <Cells model={model} frame={frame} choose={choose} />}
        {model.kind === 'condition' && <div className="fork">
            {['quiet', 'loud'].map(branch => <div key={branch} data-chosen={frame.state.branch === branch}>
                {branch === 'quiet' ? '≤ 4 · Quiet' : '> 4 · Loud'}{frame.state.branch === branch && ' ✓ Selected'}
            </div>)}
        </div>}
        <dl className="registers">
            {Object.entries(frame.state).map(([name, value]) => {
                const before = previous?.state[name];
                const changed = !!previous && before !== value;
                return <div key={name} data-changed={changed}>
                    <dt>{name}</dt>
                    <dd>{changed && <small>{before ?? 'unset'} → </small>}{value}</dd>
                </div>;
            })}
        </dl>
        <div className="instruction" role="status" aria-atomic="true">
            <code>{frame.line}</code>
            <p>{frame.why}</p>
        </div>
    </div>;
}

function Stepper({ initial }: { initial: Model }) {
    const input = field(initial);
    const [list, setList] = useState('values' in initial ? initial.values.join(', ') : '');
    const [scalar, setScalar] = useState(String(input?.[1] ?? ''));
    const [step, setStep] = useState(0);
    const [playing, play] = useState(false);
    const [speed, setSpeed] = useState(1);
    let model: Model = initial, frames: Frame[] = [], error = '';
    try {
        model = configure(initial, list, scalar);
        frames = trace(model);
    } catch (e) {
        error = e instanceof Error ? e.message : 'Check your inputs.';
    }
    const end = frames.length - 1;
    useEffect(() => {
        if (!playing || step >= end) return;
        const timer = window.setTimeout(() => {
            setStep(step + 1);
            if (step + 1 === end) play(false);
        }, 1600 / speed);
        return () => window.clearTimeout(timer);
    }, [playing, step, end, speed]);

    function go(index: number) {
        play(false);
        setStep(index);
    }
    return <>
        <div className="lab-inputs">
            {'values' in initial && <label>Array values
                <Input value={list} maxLength={80} placeholder="Empty array" onChange={event => {
                    setList(event.target.value);
                    go(0);
                }} /></label>}
            {input && <label>{input[0]}
                <Input value={scalar} maxLength={4} onChange={event => { setScalar(event.target.value); go(0); }} />
            </label>}
        </div>
        {error ? <Feedback tone="error">{error}</Feedback> : <>
            <StateView frame={frames[step]} previous={frames[step - 1]} model={model}
                choose={i => { setScalar(String(i)); go(1); }} />
            <div className="transport">
                <Button aria-label="Previous step" disabled={step === 0} onClick={() => go(step - 1)}><ChevronLeft size={18} /></Button>
                <Button onClick={() => play(!playing)} disabled={step === end}>
                    {playing ? <Pause size={15} /> : <Play size={15} />}{playing ? 'Pause' : 'Play'}
                </Button>
                <Button variant="primary" aria-label="Next step" disabled={step === end} onClick={() => go(step + 1)}>
                    Next <ChevronRight size={16} />
                </Button>
                <Select aria-label="Playback speed" value={speed} onChange={event => setSpeed(Number(event.target.value))}>
                    <option value={0.5}>0.5×</option><option value={1}>1×</option><option value={2}>2×</option>
                </Select>
                <Button onClick={() => go(0)}><RotateCcw size={14} />Reset</Button>
                <small>{step === end ? 'Finished · ' : ''}Step {step + 1} of {frames.length}</small>
            </div>
        </>}
    </>;
}

export function Lab({ block }: { block: Extract<Block, { type: 'lab' }> }) {
    const { activity, title, experiment } = block;
    return <section className="panel lab">
        <h2><SlidersHorizontal size={18} aria-hidden="true" />{title}</h2>
        {activity.kind === 'growth' ? <GrowthChart initial={activity.size} /> : <Stepper initial={activity} />}
        <p className="experiment"><strong>Experiment</strong> {experiment}</p>
    </section>;
}
