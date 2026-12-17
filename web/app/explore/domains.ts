import {
    Blocks, Braces, CircuitBoard, Database, GitBranch, Globe, Layers3, Network, ShieldCheck, Workflow,
    type LucideIcon,
} from 'lucide-react';

type Domain = {
    title: string;
    description: string;
    icon: LucideIcon;
    learn?: boolean;
    labs?: boolean;
    trackSlugs?: readonly string[];
};

// An editorial index. The API supplies track and topic titles, exercise counts and publication state.
export const domains: readonly Domain[] = [
    {
        title: 'Programming foundations', icon: Braces, learn: true, trackSlugs: ['sensor-basics'],
        description: 'Turn a problem into a program using conditions, loops and small functions. Trace the values as your code runs.',
    },
    {
        title: 'Data structures and algorithms', icon: GitBranch, labs: true,
        description: 'Choose a way to organize data, then compare how much time and memory different solutions need.',
    },
    {
        title: 'Computer architecture', icon: CircuitBoard,
        description: 'Follow an instruction through the processor and see how registers, caches and memory affect a program.',
    },
    {
        title: 'Operating systems', icon: Layers3,
        description: 'Trace what happens when a program opens a file, asks for memory or shares the processor with another process.',
    },
    {
        title: 'Computer networks', icon: Network,
        description: 'Follow a request across a network and use what you know about packets and protocols to diagnose delays.',
    },
    {
        title: 'Databases', icon: Database,
        description: 'Model relationships, write queries and use transactions to keep records consistent as data changes.',
    },
    {
        title: 'Software engineering', icon: Workflow,
        description: 'Break a change into reviewable pieces, test the behavior and leave the code easier for a teammate to maintain.',
    },
    {
        title: 'Web development', icon: Globe,
        description: 'Connect browser interactions to server responses and build pages that work across devices and input methods.',
    },
    {
        title: 'Cybersecurity', icon: ShieldCheck,
        description: 'Identify what a system needs to protect, reason about trust boundaries and design checks around sensitive data.',
    },
    {
        title: 'Artificial intelligence and machine learning', icon: Blocks,
        description: 'Shape examples into a dataset, train a model and examine its mistakes on data it has never seen.',
    },
];
