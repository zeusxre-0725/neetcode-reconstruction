# Curriculum and graded exercises

## Current behavior

Fieldwork owns its competency and concept identifiers. The catalog owns publication, stable problem identity, exercise revisions and routing. The grading service alone can award exercise credit. Searching, opening a lesson, marking it complete, answering every assessment correctly or following a practice link cannot create a solve.

The only existing reference is Quiet Spell. The lesson reader checks the published Sensor Basics track for the exact `quiet-spell` slug before offering coding practice. A missing match or failed catalog read hides the link. The graph derives both edges from those same lesson references. There is no second list of problem assignments.

| Concept ID | Competency ID | Use |
| --- | --- | --- |
| `branch` | `prog-branch` | Compare a reading with an inclusive threshold. |
| `sum` | `ds-sum` | Transfer a running update to a sequence of readings. A run can reset. |

The local [exercise index](lib/learn/curriculum/exercises.ts) looks up candidate slugs from a competency. Given a confirmed public problem it can also return several competencies, the stable `Problem.id` and the independent `Problem.revisionId`. Slugs are discovery keys. Neither a title nor a track placement identifies a result. No IDs or revisions are inferred from local content. The existing workspace still uses its server revision and handles changes to that revision. The explorer makes no additional catalog or learner requests.

## Milestone 2A proposal for discussion

The backend developer is planning multi-exercise publishing. Keep one authoritative set of associations. Until a publisher contract exists, derive candidates from the existing lesson registry. If the publisher takes over, replace that adapter and have both lesson and competency views consume its output together. Do not keep a frontend fallback table that could reintroduce withdrawn links.

Proposed read-only public projection for a published problem, expressed as a type rather than a new endpoint. No API changes ship here.

```ts
type PublishedExerciseMapping = {
    schema: 1
    trackSlug: string
    catalogVersion: number
    curriculumVersion: number
    problemId: string
    revisionId: string
    slug: string
    title: string
    competencyIds: string[]
}
```

- Use stable problem IDs for the many-to-many association. Each problem may exercise several competencies, and several problems may exercise one competency. A given pair occurs once. Track slug and numeric catalog version identify the current navigation snapshot. A second placement of a problem does not create another association or solve.
- Publish a reviewed snapshot with the current revision. Recheck the bindings when the exercise changes meaning. Retain earlier results against their original identity and revision. Let the backend choose any credit carryover policy.
- Validate referenced competency IDs against a versioned export from the curriculum at publication time. Avoid independently maintaining a backend copy of competency definitions. Reject duplicates, dangling IDs and invalid pairings. A current publication can have no links.
- A future public read needs bounded lookup by competency or problem, pagination, a consistent catalog version and withdrawal semantics. Return only published records. Revalidate active revision when opening an exercise. Ignore malformed, unknown or incompatible mappings, suppress stale links, and keep lessons usable offline from the catalog.
- Never expose grading cases, solutions, submissions, scores or account information in this projection. A separate authenticated, owner-scoped read would supply accepted results with problem and revision IDs. Browser-local formative records cannot be imported as coding results.

## Proposed Dispatch Order alignment

Dispatch Order is a tentative title. There is no confirmed publication, stable problem ID, revision, route or canonical edge. Never infer a publication from a title match.

| Stable identifier | Meaning and proposed role |
| --- | --- |
| `structures` → `ds-sequences` | Data structures domain and sequential collections module |
| `stacks-queues` | Existing concept and lab at `/learn/stacks-queues` |
| `ds-worklists` | Available. Trace FIFO against LIFO, including empty removal. Candidate preparation. |
| `ds-fifo` | Planned. Implement a queue that preserves arrival order across duplicate labels, emptying and refilling. Candidate coding objective if the specification requires this. |
| `prog-iteration` | Trace a loop over the input. Consider only if the actual task exercises this skill. |

The existing `stacks-queues-dispatch` activity and `l-undo` assessment item are formative checks. Their IDs and the `labs` assessment remain unchanged. Before linking a new exercise, agree on target skills, verify a published public problem and revision, test both lookup directions, withdrawal, revision rollover and existing Quiet Spell discovery, and repeat guest isolation checks. Deployment and execution authorization are separate decisions.
