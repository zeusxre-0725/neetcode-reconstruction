export const stages = ['Foundation', 'Intermediate', 'Advanced'] as const;
export type Stage = typeof stages[number];
export const lifecycle = ['planned', 'in-development', 'available', 'revised', 'superseded'] as const;
export type Availability = typeof lifecycle[number];

export function skill(id: string, title: string, objective: string, application: string, misconception: string,
    required: string[] = [], recommended: string[] = [], related: string[] = []) {
    return { id, title, objective, application, misconception, required, recommended, related, version: 1 };
}
export type Skill = ReturnType<typeof skill> & {
    status?: Availability; replacement?: string; evidence?: string[]; extensions?: string[];
};
export function unit(id: string, subdomain: string, title: string, stage: Stage, skills: Skill[]) {
    return { id, subdomain, title, stage, skills, version: 1 };
}
export type Unit = ReturnType<typeof unit>;
export function domain(id: string, title: string, description: string, units: Unit[]) {
    return { id, title, description, units, version: 1, preliminary: true };
}
export type Domain = ReturnType<typeof domain>;
export type Competency = Skill & {
    domain: string; unit: string; stage: Stage; status: Availability; extensions: string[]; evidence: string[];
};
export type Resource = {
    kind: 'lesson' | 'lab' | 'activity' | 'assessment' | 'project';
    id: string; title: string; skills: string[]; version: number; href: string; category: string;
};
export type PathTemplate = {
    id: string; title: string; goal: string; assumptions: string; outcome: string;
    groups: { title: string; targets: string[]; optional?: boolean }[];
};
export type Project = {
    id: string; title: string; objective: string; required: string[]; recommended: string[];
    skills: string[]; deliverables: string[]; milestones: string[]; acceptance: string[]; evidence: string[];
    stage: Stage; status: 'planned';
};
