import { integer, parseList } from './simulation.ts';
import type { Prediction, ConstructionTask } from './content.ts';

export type LabLesson = {
    slug: string;
    title: string;
    minutes: number;
    prerequisite: string;
    motivation: string;
    objectives: string[];
    concept: string;
    experiment: string;
    questions: [Prediction, Prediction];
    task: string;
    check: string;
    summary: string;
    detail: string;
    construction?: ConstructionTask;
};

export type Tile = {
    value: string | number;
    label?: string;
    note?: string;
    active?: boolean;
    muted?: boolean;
    id?: string;
    to?: string[];
};

export type Lane = {
    title: string;
    kind: 'cells' | 'frames' | 'links' | 'queue' | 'stack' | 'bindings' | 'tree' | 'graph';
    tiles: Tile[];
    caption?: string;
    counters?: Record<string, number>;
    line?: number;
    why?: string;
};

export type Scene = {
    line: number;
    operation: string;
    why: string;
    counters: Record<string, number | string>;
    lanes: Lane[];
};

export type Field = {
    key: string;
    label: string;
    kind: 'number' | 'list' | 'select';
    min?: number;
    max?: number;
    options?: string[];
};

export type Inputs = Record<string, string>;
export type Model = {
    fields: Field[];
    presets: { label: string; input: Inputs }[];
    code: string[];
    run: (input: Inputs) => Scene[];
};

// A tree has exactly one root, at most one incoming edge per child and
// no unreachable cycles. General graphs instead use adjacency lists.
export function treeLevels(nodes: Tile[]) {
    const children = nodes.flatMap(node => node.to ?? []);
    const ids = new Set(children);
    let row = nodes.filter(node => !ids.has(node.id!));
    if (row.length !== 1 || ids.size !== children.length) throw new Error('Check tree parents.');
    const levels: Tile[][] = [];
    const lookup = new Map(nodes.map(node => [node.id, node]));
    let count = 0;
    while (row.length) {
        levels.push(row);
        count += row.length;
        row = row.flatMap(parent => (parent.to ?? []).map(id => lookup.get(id)!));
    }
    if (count !== nodes.length) throw new Error('Disconnected tree.');
    return levels;
}

export function simulate(model: Model, input: Inputs): Scene[] {
    for (const field of model.fields) {
        const value = input[field.key];
        if (typeof value !== 'string' || value.length > 48) throw new Error('Check ' + field.label + '.');
        if (field.kind === 'select') {
            if (!field.options?.includes(value)) throw new Error('Choose a listed option.');
        } else if (field.kind === 'number') {
            const min = field.min ?? -99, max = field.max ?? 99;
            if (!/^-?\d{1,2}$/.test(value) || !integer(Number(value), min, max))
                throw new Error(field.label + ' needs a whole number from ' + min + ' to ' + max + '.');
        } else {
            const max = field.max ?? 6;
            const message = 'Use up to ' + max + ' comma-separated integers from −99 to 99.';
            let list: number[];
            try { list = parseList(value); }
            catch { throw new Error(message); }
            if (list.length > max) throw new Error(message);
        }
    }
    const scenes = model.run(input);
    if (scenes.length < 2 || scenes.length > 160) throw new Error('Invalid timeline length.');
    for (const scene of scenes) {
        if (!model.code[scene.line] || !scene.lanes.length || scene.lanes.length > 8)
            throw new Error('Invalid step.');
        for (const lane of scene.lanes) {
            if (lane.tiles.length > 16 || (lane.line !== undefined && !model.code[lane.line]))
                throw new Error('Invalid diagram.');
            if (['links', 'tree', 'graph'].includes(lane.kind)) {
                const ids = new Set(lane.tiles.map(t => t.id));
                if (ids.has(undefined) || ids.has('') || ids.size !== lane.tiles.length ||
                    lane.tiles.some(tile => tile.to?.some(target => !ids.has(target))))
                    throw new Error('Check diagram references.');
                if (lane.kind === 'tree' && lane.tiles.length) treeLevels(lane.tiles);
            }
        }
    }
    return scenes;
}
