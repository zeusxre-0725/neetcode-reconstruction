import type { Model } from './studio.ts';
import { functions } from './functions.ts';
import { recursion } from './recursion.ts';
import { references } from './references.ts';
import { dynamicArrays } from './dynamic-arrays.ts';
import { linkedLists } from './linked-lists.ts';
import { stacksQueues } from './stacks-queues.ts';
import { sorting } from './sorting.ts';

export const models: Record<string, Model> = {
    'functions': functions,
    'recursion': recursion,
    'references': references,
    'dynamic-arrays': dynamicArrays,
    'linked-lists': linkedLists,
    'stacks-queues': stacksQueues,
    'sorting': sorting,
};
