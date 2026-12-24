# Programming Foundations — From Program State to Algorithms

Open `/learn` for the module and `/learn/[slug]` for a lesson. Each lesson includes an estimate, a practical question, learning objectives, a prediction with feedback, an editable model and a transfer task with a reasoning check. Prerequisites are suggestions. Learners can revisit any lesson. Each published slug has a thin App Router entry pointing at the shared reader. Unpublished lessons miss the route before streaming and return HTTP 404 with no indexing.

| Slug | Experiment |
| --- | --- |
| variables | Change the opening backlog, then compare the snapshot and live count. |
| conditions | Try values below, at and above the quiet threshold. |
| loops | Vary the number of rows and inspect the final failed test. |
| arrays | Select a zero-based index and optionally inspect simplified four-byte offsets. |
| traversal | Accumulate signed inventory changes and check the empty sum. |
| linear-search | Locate the earliest scan, including duplicates and misses. |
| binary-search | Discard intervals of sorted IDs. A matching midpoint may have earlier duplicates. |
| time-complexity | Compare five mathematical growth functions on log scales. The table gives numeric values. |

## Author a lesson

1. Add a typed entry in `lib/learn/foundations.ts`. Choose a stable unique ID and URL slug, an earlier prerequisite ID if needed, objectives, motivation and estimated minutes. Preserve IDs through editorial changes. Bump the module version when the meaning of completion changes.
2. Compose ordered `concept`, `predict`, `lab` and `apply` blocks from `lib/learn/content.ts`. Include a hint addressing a specific mistake and a reason for the correct answer. Use plain text. The server reader dispatches blocks and derives navigation from the ordered outline.
3. Reference an existing published exercise only through the practice registry. Conditions and traversal look up Quiet Spell in Sensor Basics. A missing match or unavailable catalog replaces the optional link with an availability message. The workspace still controls drafts, execution and grading.
4. Create `app/learn/<slug>/page.tsx` following the variables entry and pass the slug to `lessonPage` in `app/learn/reader.tsx`. Keep one file per published slug. Run the checks below. Update expected answers, outline and route coverage. Validation runs when the module loads and checks IDs, ordering, references, required blocks and model inputs. Only repository-authored content is supported.

## Extend the engine

Add a tagged configuration to `Activity` in `lib/learn/simulation.ts` and define finite bounds in `validateActivity`. Write a pure transformation from inputs to snapshots. For example, a scheduling model could accept a small queue and emit the running process, remaining time and the reason for each dispatch. Test each transition, ties, empty input and the maximum trace length.

In `components/learn/lab.tsx`, add the editable controls and parse their values before tracing. Use the shared stepper and state view or add a specialized view inside Lab, as the growth chart does. Supply text for each important diagram state. The reader needs no new block type for another simulation. A second module would also need a route and discovery entry to select its outline.

The optional `construct` block in Variables and Loops lists two to six distinct instructions in execution order. Supply one hint per position and a result. The client rotates the choices and compares selected indices against the original sequence. Author only tasks with a single valid order. Labels are plain text. Undo or restart to experiment without changing progress.

Inputs are data. There is no code evaluator or judge request. Lists allow ten integers from −99 through 99, loops allow 0–12 iterations, and chart sizes run from 2 through 128. Invalid configurations suspend playback. Edits rewind the model. Reset replays from the first snapshot with the edited inputs. Playback requires an explicit action and uses one cancellable timeout. Manual stepping works without animation. Refresh starts a new experiment.

## Progress and limits

The browser waits for session resolution. One guest record is shared by guests in that origin and profile. Signed-in records use distinct keys derived from the module and a SHA-256 digest of the account identifier with a module prefix. This separates accounts in the UI. Anyone with access to that browser's storage can inspect or clear these records. Guest records never transfer automatically. Storage or Web Crypto failure leaves lessons usable.

The schema 2 record contains a content version, the last opened lesson ID and manually completed IDs. The reader accepts same-version schema 1 slugs and maps them to current IDs on read. The next write saves schema 2. It ignores unknown lessons, duplicate marks, invalid records, incompatible versions and oversized records. Legacy prediction inputs and simulation inputs stay in memory. Practice evidence and module assessment choices have their own schema below. Opening a lesson remembers the location. Continue selects the last unfinished location or the first remaining lesson. Undo removes one mark. **Reset local progress** on the overview clears the current profile's module after confirmation.

Marks are self-reported, local to this browser and independent of exercise credit. There is no enrollment, mastery assessment or cross-device sync. See [backend proposals](LEARNING.md) for future durable progress.

## Verify

From `web/`, run `npm test` and then `python3 tests/browser/curriculum.py`. The latter starts the isolated guest fixture, tests in Chromium and accepts `--screenshots /tmp/fieldwork-curriculum`. [Development instructions](DEVELOPMENT.md) cover prerequisites, the browser suites, type checks, lint, the production scan and sanitizer comparison.

## Concept labs · From calls to collections

The second module lives at `/learn/labs`. Each row below has an explicit `/learn/<slug>` route. Estimates and objectives live in the corresponding `lib/learn/<slug>-lesson.ts`. The independent `concept-labs` version 1 record reuses the same guest and account rules. Foundations records and URLs retain their meaning. Dashboard can resume each module separately.

| Slug | Suggested prerequisite | Experiment |
| --- | --- | --- |
| functions | Variables and program state | Compare two local bindings during a nested call and follow a result back. |
| recursion | Functions | Count seats with a correct, early or missing stop rule. Seven open calls is the simulation limit. |
| references | Arrays and indexing | Compare aliases, shallow list copies and rebinding with symbolic object labels. |
| dynamic-arrays | References | Insert and delete at chosen indices. Count copies and shifts in an abstract doubling model. |
| linked-lists | References | Follow a cursor and inspect individual link writes for insertion, deletion and endpoint repair. |
| stacks-queues | Linked lists | Replay arrivals and removals in both policies, then order four operations to reach two target states. |
| sorting | Dynamic arrays | Inspect three simultaneous traces. Count value comparisons and swaps. Follow arrival tags through ties. |

### Authoring and evidence

1. Add a stable concept slug and a `LabLesson` in `labs.ts` via a separate content file. Specify an earlier concept or foundation ID. Keep reasoning, answers, hints, transfer prompts and optional construction steps in authored data. Use the existing reader and explicit page pattern. The final lesson links back to the module for further experiments.
2. Register one trusted `Model` in `models.ts`. Its pure run function produces a finite sequence of scenes. Choose shorter model-specific bounds before writing loops. Keep each snapshot independent of later mutations. Only `simulate` dispatches edited data. It checks select choices, integer ranges, 48-character inputs and up to six list values by default, eight for jobs. Each trace allows 2–160 scenes, up to eight lanes per scene and sixteen tiles per lane. Pseudocode strings are display text. There is no interpreter, generated program, API call or user-defined operation.
3. Represent state with ordered tiles for bindings, frames, indexed cells, stack or queue. Link nodes by symbolic ID. Trees group children by level and require one connected root. Directed graphs display adjacency by destination ID and may include cycles. These two primitives have no published tree or graph lesson. For comparisons, supply the current line and reason per lane. Hold completed lanes at their final state. Only the chosen algorithm controls the highlighted line. Steps are teaching units, never elapsed work.
4. Test expected transitions, predictions, empty and maximum inputs, ties and invalid data. Exercise keyboard and touch navigation. The shared playback hook schedules a single timeout. Manual navigation, edits and unmounting cancel it. Editing restarts with the new data. Restart preserves inputs. There is no autoplay or animated interpolation.

The lab slug is also its concept ID. The versioned outline, objectives, prerequisites and stable activity IDs from `evidence()` could connect future diagnostic prompts to earlier concepts. Categories distinguish observation, prediction, reasoning, construction and transfer. Observation and open-ended transfer prompts remain authoring references. Submitted checks now feed the local review described below.

### Competency map

See [the curriculum architecture and contributor guide](COMPETENCIES.md) for the domain map, graph, lifecycle and learning paths. The [exercise coordination proposal](EXERCISE_MAPPING.md) explains the boundary between lesson practice and graded results.

## Practice and local assessment

The 15 lessons contain 46 checked tasks. These include the 22 existing predictions and reasoning questions, three single-order constructions and 21 new activities. Reading, running simulations, seeing a worked example and manually marking a lesson complete do not count as a checked task. Two separate eight-task rounds bring the total to 62 distinct checks.

| Entry | What to do |
| --- | --- |
| `/learn/<published slug>#practice` | Try the new controls on that lesson. Deep links use the actual activity ID. |
| `/learn/assessments/foundations` | Apply program state, boundaries, traversal, search and cost models to new situations. |
| `/learn/assessments/labs` | Follow calls, diagnose missing stops and broken links, classify state, build a stack and reason about stable sorting. |
| `/learn/review` | Open a round, revisit recent attempts or jump directly to concept practice. |

Learners may move between tasks in any order. A check with an incomplete response shows a validation message and records no attempt. A complete response receives immediate feedback. Retry unlocks the controls. Another submission replaces the round response and retains first-attempt history. The round summary opens once every task has a valid submission, including any mistakes. Reopen a task to see the actual selection, compare the explanation and try again. Only submitted answers, the current round position and requested round hints resume. A new round clears those fields. Reset practice history clears both rounds and all practice evidence for this local profile. The module progress controls remain independent.

### Author a checked task

1. In `lib/learn/activities/foundations.ts` or `labs.ts`, choose the lesson practice list or the separate assessment list. Use a fresh lowercase hyphenated ID, a published concept ID, version 1 and a difficulty of `intro`, `core` or `stretch`. The concept points to its existing lesson prerequisite. The kind supplies the evidence category. `catalog.ts` joins these to the lesson routes and preserves older check IDs.
2. State one measurable objective, explicit assumptions and a prompt. Write three distinct hints, progressing from observation to strategy to a worked example. Include an explanation of the invariant or calculation and a transfer example with its limits. Write actionable feedback for plausible mistakes. Attach a stable misconception ID only where a response gives specific evidence. Avoid attributing traits or skill levels.
3. Pick one interaction from the table. Use plain text of up to 500 characters per field and up to ten code lines. All references are zero-based. The browser renders snippets as text. It never executes them. Choices and answers are inspectable, so these activities cannot support secure grading, certification or authoritative exercise credit.
4. Add a hand-worked solution, plausible mistakes and edge cases in the activity tests. Check numerical claims against the existing model when relevant. Verify both themes, keyboard flow and narrow widths. For assessment work, test resume and feedback after navigation. Update the route inventory and browser keys intentionally.
5. Keep the stable ID through copy edits. For incompatible changes to semantics, options or ordering, introduce a new ID or explicitly extend supported versions in the validator and tests, then bump the activity version. A mismatched entry is ignored. Changes to a round's ordered ID/version list invalidate that round. Legacy IDs and versions live in the catalog.

| Kind | Authored constraints and validation |
| --- | --- |
| `predict`, `complete`, `compare`, `transfer` | Offer 2–6 distinct choices and one defensible option under stated assumptions. Completion checks just the supplied alternatives. Compare counted operations, never playback speed. |
| `debug` | Mark a faulty line and one repair. Learners must select both. Include the failing boundary or state. |
| `order` | Shuffle 2–6 steps. Each `before` pair is a required dependency. Every permutation respecting all edges passes. Reject cycles and solved starting orders. Undo keeps at most 24 moves. |
| `classify` | Use 2–6 items and 2–6 labels. Check one label per item. Explain the first mismatch. |
| `build` | Choose 2–4 distinct front/back operations, values 0–99, up to six starting and target entries and at most six moves. The author check searches for a reachable target. Reject underflow and accept every legal path to the target. |

### Evidence boundaries

`lib/learn/activities/evidence.ts` reads schema 1 from a separate guest or SHA-256 account namespace after session resolution. The prefix distinguishes these keys from lesson progress and drafts. No guest import occurs. Key hashing separates UI profiles and provides no confidentiality against someone with browser access. Clearing browser data loses the evidence. Sessions with unavailable identity or storage can practice in memory. Simultaneous tab writes can race, so use one tab for a round.

The reader ignores malformed data, records over 65,536 code units, unknown IDs, out-of-range counters, unexpected fields and outdated versions. It reconstructs only allowlisted entries. Each contains version, concept, category, first and latest outcomes, first and cumulative hint flags, whether any check missed, attempts capped at 999, last submission time and an optional authored mistake ID. Explicit hint requests accompanying submissions count as assistance. Automatic corrective feedback is separate. Submitted round choices are at most six small integer indices and are checked again before display. No source text, free responses, network events or learner identifiers are saved as evidence.

The review orders by last submission. Its default filter includes mistakes, requested help and retries, even after later success. It explains recommendations using the event and the lesson's direct prerequisite. All recent practice is available without the filter. These signals cannot establish mastery. Future curriculum work can join objectives, transfer tasks and prerequisite references by concept and content version, keeping first independent reasoning distinct from assisted retries. Any durable synchronization would need a separate consent, authorization, retention and conflict policy.

## Following a learning path

Open a lesson or lab from a learning path to keep the path in the URL. The path suggests the first available step without a manual reading mark across both modules. Within a reader, the next path link follows the authored sequence regardless of marks. It identifies optional steps and reports gaps in published material. The ordinary previous and next links still follow the module sequence.

Use **Next steps** to revisit the first check whose latest submitted response was incorrect, then the first unattempted check in lesson order. Earlier misses stay in practice history. Graph prerequisites describe the skill, while course preparation follows the author's lesson sequence. Project links lead to planned briefs. Opening an assessment from a path adds a return link only when the path contains the originating skill and the assessment covers it. These links never select a task, submit an answer or change a mark.

After submitting a response, **Revisit the model** keeps the path if the task’s lesson belongs to it. A resumed assessment may show a task outside that path. In that case the link opens the standalone model. Reopening an assessment from a path lesson restores the return link for that lesson and keeps submitted answers.

Run `python3 tests/browser/journey.py` to check both readers, path continuation, the model round trip, isolation and reflow. Pass `--axe /path/to/axe.min.js` for automated accessibility checks. Both this suite and `python3 tests/browser/production.py` check desktop and mobile fragment navigation on direct loads, refreshes, new tabs and in-app transitions. Run `python3 tests/browser/activities.py` at normal speed to check that a subsequent keyboard action retains focus when tasks or feedback change.
