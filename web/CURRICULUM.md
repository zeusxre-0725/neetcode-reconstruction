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
3. Reference an existing published exercise only through the practice registry. Conditions and traversal look up Quiet Spell in Sensor Basics. A missing match or unavailable catalog hides the optional link. The workspace still controls drafts, execution and grading.
4. Create `app/learn/<slug>/page.tsx` following the variables entry and pass the slug to `lessonPage` in `app/learn/reader.tsx`. Keep one file per published slug. Run the checks below. Update expected answers, outline and route coverage. Validation runs when the module loads and checks IDs, ordering, references, required blocks and model inputs. Only repository-authored content is supported.

## Extend the engine

Add a tagged configuration to `Activity` in `lib/learn/simulation.ts` and define finite bounds in `validateActivity`. Write a pure transformation from inputs to snapshots. For example, a scheduling model could accept a small queue and emit the running process, remaining time and the reason for each dispatch. Test each transition, ties, empty input and the maximum trace length.

In `components/learn/lab.tsx`, add the editable controls and parse their values before tracing. Use the shared stepper and state view or add a specialized view inside Lab, as the growth chart does. Supply text for each important diagram state. The reader needs no new block type for another simulation. A second module would also need a route and discovery entry to select its outline.

The optional `construct` block in Variables and Loops lists two to six distinct instructions in execution order. Supply one hint per position and a result. The client rotates the choices and compares selected indices against the original sequence. Author only tasks with a single valid order. Labels are plain text. Undo or restart to experiment without changing progress.

Inputs are data. There is no code evaluator or judge request. Lists allow ten integers from −99 through 99, loops allow 0–12 iterations, and chart sizes run from 2 through 128. Invalid configurations suspend playback. Edits rewind the model. Reset replays from the first snapshot with the edited inputs. Playback requires an explicit action and uses one cancellable timeout. Manual stepping works without animation. Refresh starts a new experiment.

## Progress and limits

The browser waits for session resolution. One guest record is shared by guests in that origin and profile. Signed-in records use distinct keys derived from the module and a SHA-256 digest of the account identifier with a module prefix. This separates accounts in the UI. Anyone with access to that browser's storage can inspect or clear these records. Guest records never transfer automatically. Storage or Web Crypto failure leaves lessons usable.

The schema 2 record contains a content version, the last opened lesson ID and manually completed IDs. The reader accepts same-version schema 1 slugs and maps them to current IDs on read. The next write saves schema 2. It ignores unknown lessons, duplicate marks, invalid records, incompatible versions and oversized records. Answers and simulation inputs stay in memory. Opening a lesson remembers the location. Continue selects the last unfinished location or the first remaining lesson. Undo removes one mark. **Reset local progress** on the overview clears the current profile's module after confirmation.

Marks are self-reported, local to this browser and independent of exercise credit. There is no enrollment, mastery assessment or cross-device sync. See [backend proposals](LEARNING.md) for future durable progress.

## Verify

From `web/`, run `npm test` and then `python3 tests/browser/curriculum.py`. The latter starts the isolated guest fixture, tests in Chromium and accepts `--screenshots /tmp/fieldwork-curriculum`. [Development instructions](DEVELOPMENT.md) cover prerequisites, the browser suites, type checks, lint, the production scan and sanitizer comparison.
