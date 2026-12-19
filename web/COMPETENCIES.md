# Computer science curriculum

Start at `/explore/curriculum`. Find a skill through a domain, a module, a practical goal or a search. A learner interested in a fair printer queue can search for **FIFO**, trace the available Stacks and queues lab, then read the planned implementation objective. The two steps require different demonstrations. Only the first currently has learning material.

## What the graph represents

The typed [schema](lib/learn/curriculum/schema.ts) defines curriculum version 1. All domain outlines are preliminary. The initial 22 domains contain 44 named subdomains and 66 modules. Of 270 observable abilities, 15 have published material and 255 are planned. These numbers describe coverage, independent of deployment, verification and learner progress.

| Source | Domains and examples of shared knowledge |
| --- | --- |
| [Core](lib/learn/curriculum/core.ts) | Computational thinking and mathematics, programming, data structures, algorithms. A graph representation requires the mathematical idea of vertices and edges. |
| [Infrastructure](lib/learn/curriculum/infrastructure.ts) | Architecture, operating systems, databases, networks. Paging and subnetting both draw on binary representation. |
| [Building software](lib/learn/curriculum/software.ts) | Software engineering, web applications, security, programming languages, theory of computation. A compiler uses the same tree concepts as other applications. |
| [Scale](lib/learn/curriculum/scale.ts) | Distributed systems, parallel computing, cloud and DevOps, artificial intelligence. Trace failures before reasoning about safe retries. |
| [Applications](lib/learn/curriculum/applied.ts) | Machine learning and data science, graphics, human-computer interaction, data engineering, ethics and professional practice. Statistics support evaluation across groups. |

A domain groups related subdomains. A subdomain groups modules by its name within one domain. Each module owns its competencies once. For example, **Algorithms → Search and analysis → Searching, sorting and cost → Binary search** points to the ability to trace inclusive bounds and justify each discarded interval. Its competency ID is `alg-bisect`. Its existing concept ID `bisect` describes the knowledge taught at `/learn/binary-search`. The published course sequence and its progress keys remain separate from these topic groupings.

The [adapter](lib/learn/curriculum/index.ts) joins the existing activity catalog with the graph. Lessons include the seven laboratories. Each of the 46 lesson checks and 16 assessment checks inherits its concept's skill and retains the catalog's category and version. Each practice assessment addresses the union of its items' skills. The detail view sends learners to the assessment start or resume flow rather than skipping ahead. Lesson checks link to individual prompts. The [graded exercise contract](EXERCISE_MAPPING.md) covers independent coding results.

## Navigation rules

- Required edges describe prior abilities needed for the objective. A learner can already have those abilities. There is no completion lock. Recommended edges suggest helpful preparation. Related links can run in either direction. Extensions identify useful next steps without adding requirements.
- [Graph construction](lib/learn/curriculum/graph.ts) validates names, versions, lifecycle, references and ownership. It rejects duplicate and self references and topologically sorts only required edges. Cycles in those edges fail the build. Iterative searches track visited nodes and follow required edges for ancestors, dependents, shortest chains and reachability. Inspect `isolated` for disconnected skills. Keep genuine entry skills discoverable and review isolated additions explicitly.
- `missing(id, demonstrated)` returns the transitive prerequisites absent from a supplied set of abilities. A missing record indicates uncertainty. Never equate that output to a learner deficit.
- Search uses at most 100 characters, combines terms with AND, filters on the server, sorts available skills first and returns up to 12 results. Maps show at most 12 neighbors and offer the direct relationships as text. Links move the focus of the map. The graph stays out of learner bundles. Unknown skills call Next's unavailable handler. The shared streaming shell can send HTTP 200 before the lookup. Check the unavailable heading, robots noindex and absence of learning controls. Explicit lesson routes retain HTTP 404 for unknown lessons.
- [Ten path templates](lib/learn/curriculum/templates.ts) specify an audience, starting assumptions, practical outcome and ordered groups. Each group expands required ancestors in deterministic topological order and removes previous steps. Core groups come first. Optional groups follow in sequence. Only the beginner path currently has material for every step. Eight project briefs show intended applications without a build or grading action.

## Contributor workflow

1. Choose an existing domain where possible. To add one, use `domain` in a map file, give it an immutable kebab-case ID, a plain title and a description of what learners can do. Register a new source file in the adapter if needed and place the ID in the [overview](app/explore/curriculum/page.tsx). Use `unit` to add a module, reusing the subdomain label for siblings. Set a progression stage based on the activity, independent of availability.
2. Use `skill` with a globally unique durable identifier. Include the observable task, a concrete engineering application and a useful correction to a plausible mistake. Write “Trace the queue after each arrival and name the next job” in preference to “Know queues”. The title summarizes the skill. The objective describes its expected practical performance. Leave time estimates out until learners can actually try the material.
3. List requirements, recommendations and related IDs in that order. Ask what would make this particular task impossible without extra explanation. For binary search, indexing and iteration are required. Linear search makes a useful comparison. Add optional extensions in the adapter. Reference an existing cross-domain skill by ID.
4. Without resources the default is `planned`. Set `in-development` explicitly while writing. Add real material using the [lesson and visualization guide](CURRICULUM.md), including a typed lesson, ordered outline, explicit route, bounded model, keyboard controls, text equivalent, prediction and feedback. Register its concept in the adapter. The existing directory supplies the URLs and checks. Resources derive `available` status. Use `revised` for a current published replacement version or `superseded` with a current replacement ID after retiring the old mappings. Keep original IDs reserved.
5. Use the existing practice arrays and assessment items for new checks. Reference the canonical concept, supply a category or activity kind, include misconception feedback and test valid alternatives. For example, `bisect-stall` checks a boundary update. Give a changed scoring rule a new activity version. Preserve IDs across wording edits. Update the competency version when its meaning changes. Give a materially different skill a new ID. Keep the course version stable unless completion semantics change. Test old records before changing any storage contract.
6. For graded practice follow the [publication proposal](EXERCISE_MAPPING.md). For a project add a planned brief to `templates.ts`. Separate skills already needed, helpful preparation and skills the deliverable will demonstrate. Specify observable milestones, artifacts, acceptance criteria and evidence. A listed brief confers no credit.
7. Run `npm test` from `web`. The competency tests validate the live graph, all templates and real resource routes. Review count changes and add an expected example for each new relationship or activity. Run the [browser, production and accessibility checks](DEVELOPMENT.md) and review the layout on narrow screens. Never import the full adapter in a client component.

## Future personalization

Batch 11 could let a learner choose a project goal and declare prior experience. Expand the target prerequisites, show the reasons for each suggestion and allow skipping. Where the learner opts in, consider first attempts, hints, specific misconceptions, transfer tasks and the age and version of recent practice. An old mistake could prompt an optional refresher. A successful transfer could suggest moving ahead. Offer an available resource or identify a gap. Keep recommendations explainable, revisable and account scoped. Missing evidence says nothing about ability. Local records can be cleared or edited and never establish verified mastery.

## Coverage and sequencing references

Reviewed the following public repository materials for structure and scope. All Fieldwork objectives, examples and relationships were written for this map.

| Accessible reference | Design decision |
| --- | --- |
| MIT OCW 6.006 [syllabus](https://github.com/mitocwcontent/6.006-spring-2020/blob/85059ce0456ac80323dda767286fc9623e491414/content/pages/syllabus.md) and [calendar](https://github.com/mitocwcontent/6.006-spring-2020/blob/85059ce0456ac80323dda767286fc9623e491414/content/pages/calendar.md) | Connect algorithms to programming and discrete reasoning. Progress from tracing search and sorting to trees and design strategies. |
| MIT OCW [6.042J syllabus](https://github.com/mitocwcontent/6.042j-spring-2015/blob/e3b87a08f06f0d7833d7c678c3ab0733bcb0b4fc/content/pages/syllabus.md) | Place logic and sets before proofs, discrete structures and probability tasks that use them. |
| OSSU [degree-scale plan](https://github.com/ossu/computer-science/blob/17275e47f3279992637d35383e6ac103f153d56e/README.md) and [curricular guidelines](https://github.com/ossu/computer-science/blob/17275e47f3279992637d35383e6ac103f153d56e/CURRICULAR_GUIDELINES.md) | Compare breadth across introductory, core, advanced and project work. Let mathematics develop alongside programming. Its discussion of CS2013 and CS2023 is secondary evidence. |
| Teach Yourself CS [English mirror](https://github.com/izackwu/TeachYourselfCS-CN/blob/4b76d9bb0a5994cc7d5a39d112a6ed655dc7527f/TeachYourselfCS.md) | Let practical work motivate mathematical questions and connect core subjects to systems topics. |
| Monzo [engineering progression framework](https://github.com/monzo/progression-framework/blob/689e6224a1a0b477ac3a1f326f1beef7494a4efa/frameworks/engineering/backend.md) | Include observable review, debugging, documentation and communication behaviors in engineering practice. |

Direct requests to the CS2023 site, ACM recommendations, MIT course website and degree chart, Teach Yourself CS site, IEEE Computer Society and UK government capability framework were blocked by the network proxy. The official ACM/IEEE-CS/AAAI report and a university degree audit remain outstanding. No standards alignment or exhaustive coverage is claimed.
