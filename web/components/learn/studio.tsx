'use client';

import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, FlaskConical } from 'lucide-react';
import { models } from '@/lib/learn/models';
import { simulate, treeLevels, type Inputs, type Lane, type Model, type Scene } from '@/lib/learn/studio';
import { Button, Feedback, Input, Select } from '../ui';
import { usePlayback } from './use-playback';

function Settings({ model, input, change }: { model: Model; input: Inputs; change: (values: Inputs) => void }) {
    const selected = model.presets.findIndex(p => model.fields.every(f => p.input[f.key] === input[f.key]));
    return <div className="studio-settings">
        <label>Example
            <Select value={selected} onChange={e => change(model.presets[Number(e.target.value)].input)}>
                {selected < 0 && <option value={-1} disabled>Custom</option>}
                {model.presets.map(({ label }, i) => <option key={label} value={i}>{label}</option>)}
            </Select>
        </label>
        {model.fields.map(f => {
            const update = (value: string) => change({ ...input, [f.key]: value });
            return <label key={f.key} data-kind={f.kind}>{f.label}
                {f.kind === 'select' ? <Select value={input[f.key]} onChange={e => update(e.target.value)}>
                    {f.options?.map(o => <option key={o}>{o}</option>)}
                </Select> : <Input maxLength={f.kind === 'number' ? 4 : 48}
                    inputMode={f.kind === 'number' && (f.min ?? -99) >= 0 ? 'numeric' : 'text'}
                    placeholder={f.kind === 'list' ? 'Empty list' : undefined}
                    value={input[f.key]} onChange={e => update(e.target.value)} />}
            </label>;
        })}
    </div>;
}

function Counts({ values }: { values: Scene['counters'] }) {
    return <dl className="lab-counts">
        {Object.entries(values).map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}
    </dl>;
}

// Show directed edges by destination ID. This stays readable when nodes wrap
// or a graph has cycles, shared children, or a disconnected component.
function Diagram({ lane, selected }: { lane: Lane; selected: boolean }) {
    const linked = ['links', 'tree', 'graph'].includes(lane.kind);
    const rows = lane.kind === 'tree' && lane.tiles.length ? treeLevels(lane.tiles) : [lane.tiles];
    return <section className="diagram" data-kind={lane.kind} data-selected={selected}>
        <header><h3>{lane.title}</h3>
            {lane.counters && <Counts values={lane.counters} />}
        </header>
        {lane.tiles.length ? rows.map((row, level) => <ol className="tiles" key={level}
            aria-label={lane.kind === 'tree' ? 'Level ' + level : undefined}>
            {row.map((t, i) => <li key={i} data-active={t.active} data-muted={t.muted}>
                {t.active && <span className="visually-hidden">Highlighted </span>}
                <span>
                    {lane.kind === 'cells' && <span className="visually-hidden">Index </span>}
                    {linked ? t.id : t.label}
                </span>
                {lane.kind === 'bindings' && <>
                    <span aria-hidden="true">→</span><span className="visually-hidden"> refers to </span>
                </>}
                <strong>{t.muted ? <><span aria-hidden="true">{t.value}</span>
                    <span className="visually-hidden">Unused slot</span></> : t.value}</strong>
                {linked && <span className="edge">
                    <span aria-hidden="true">→ </span>
                    <span className="visually-hidden">{lane.kind === 'links' ? 'Next points to ' : 'Edges to '}</span>
                    {t.to?.length ? t.to.join(', ') : 'null'}
                </span>}
                {t.note && <span>{t.note}</span>}
            </li>)}
        </ol>) : <p className="vacant">Empty</p>}
        {lane.caption && <p>{lane.caption}</p>}
    </section>;
}

function Inspector({ scene, step, model, focus, inspect }: {
    step: number;
    scene: Scene; model: Model; focus: number; inspect: (i: number) => void;
}) {
    const selected = scene.lanes[focus];
    const line = selected.line ?? scene.line;
    return <>
        <div className="lab-reason" role="status" aria-atomic="true">
            <span className="visually-hidden">Step {step + 1}, line {line + 1}. </span>
            <strong>{scene.operation}</strong>
            <span>{scene.why} {selected.why && selected.title + ' · ' + selected.why}</span>
            {scene.lanes.map(lane => lane.counters && <span className="visually-hidden" key={lane.title}>
                {lane.title}, {lane.caption}. {Object.entries(lane.counters).map(([k, v]) => k + ' ' + v).join(', ')}.
            </span>)}
        </div>
        <div className="lab-stage">
            <div className="visual">
                <Counts values={scene.counters} />
                {scene.lanes.map((lane, i) => <Diagram key={i} lane={lane} selected={lane.line !== undefined && focus === i} />)}
            </div>
            <div className="pseudo">
                <h3>Pseudocode</h3>
                {selected.line !== undefined && <label>Inspect algorithm
                    <Select value={focus} onChange={e => inspect(Number(e.target.value))}>
                        {scene.lanes.map((l, i) => <option key={i} value={i}>{l.title}</option>)}
                    </Select>
                </label>}
                <ol>{model.code.map((text, i) =>
                    <li key={i} aria-current={i === line ? 'step' : undefined}>
                        <span aria-hidden="true">{i + 1}</span><code>{text}</code>
                    </li>)}</ol>
            </div>
        </div>
    </>;
}

export function Studio({ slug, experiment }: { slug: string; experiment: string }) {
    const model = models[slug];
    const [input, setInput] = useState(model.presets[0].input);
    const [focus, inspect] = useState(0);
    const { scenes, error } = useMemo(() => {
        try { return { scenes: simulate(model, input) }; }
        catch (e) { return { scenes: [], error: e instanceof Error ? e.message : 'Check your inputs.' }; }
    }, [model, input]);
    const end = scenes.length - 1;
    const { step, playing, play, speed, setSpeed, go } = usePlayback(end);
    return <section className="panel studio" id="model" tabIndex={-1} aria-label="Concept laboratory">
        <header><h2><FlaskConical size={18} aria-hidden="true" /> Experiment</h2>
            <small>Guided simulation · No code runs</small></header>
        <p>{experiment}</p>
        <Settings model={model} input={input} change={values => { go(0); setInput(values); }} />
        {error ? <Feedback tone="error">{error}</Feedback> : <>
            <div className="transport">
                <Button aria-label="Previous step" disabled={!step} onClick={() => go(step - 1)}><ChevronLeft size={18} /></Button>
                <Button disabled={step === end} onClick={() => play(!playing)}>
                    {playing ? <Pause size={15} /> : <Play size={15} />}{playing ? 'Pause' : 'Play'}
                </Button>
                <Button variant="primary" aria-label="Next step" disabled={step === end} onClick={() => go(step + 1)}>
                    Next <ChevronRight size={16} />
                </Button>
                <Button onClick={() => go(0)}><RotateCcw size={15} />Restart</Button>
                <Select aria-label="Playback speed" value={speed} onChange={e => setSpeed(Number(e.target.value))}>
                    <option value={0.5}>0.5×</option><option value={1}>1×</option><option value={2}>2×</option>
                </Select>
                <input type="range" aria-label="Timeline" min={1} max={end + 1} value={step + 1}
                    aria-valuetext={'Step ' + (step + 1) + ' of ' + (end + 1)}
                    onChange={e => go(Number(e.target.value) - 1)} />
                <small>Step {step + 1} of {end + 1}</small>
            </div>
            <Inspector step={step} scene={scenes[step]} model={model} focus={focus} inspect={inspect} />
        </>}
    </section>;
}
