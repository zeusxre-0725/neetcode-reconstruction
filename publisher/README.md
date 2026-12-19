# Authoring and publishing Fieldwork exercises

## Verify before publication

Run from a trusted checkout with Python 3.11 or later. Use a clean environment without database, identity or judge credentials. Verification uses the standard library and the reviewed references in this package. It validates the file and checks every authored answer locally. It never opens a database connection, launches a worker or runs the starter.

```sh
python -m publisher --verify
python -m publisher --verify publisher/dispatch-order.json
```

A verification success says nothing about the availability of a catalog position, the correctness of the prose or the acceptance of a live runtime. Review these separately.

| Exercise and reference ID | Track | Topic | Input | Output |
|---|---|---|---|---|
| `quiet-spell` | `sensor-basics` | `reading-streams` | Up to 1,000 integer readings and an integer threshold, all in −1,000,000 through 1,000,000 | Integer length of the longest contiguous run at or below the threshold, from zero through the input length |
| `dispatch-order` | `work-queues` | `stacks-and-queues` | Up to 500 integer events in −99 through 99 | Object containing exactly the ordered `stack` and `queue` dispatch logs |

Dispatch Order starts both structures empty. Every nonzero event adds one job to each, including repeated labels. Zero removes the newest stack job and the oldest queued job, or does nothing if empty. Each output array has one nonzero label per successful removal, at most 250 entries.

```json
{"events":[5,3,0,8,0]}
```

```json
{"stack":[3,8],"queue":[5,3]}
```

The exercise slug is the portable catalog key. Database-generated problem UUIDs carry solved credit across revisions. Revision UUIDs pin drafts, attempts, starters and fixtures. Curriculum associations belong in the learning application. Publishing an exercise grants no lesson or assessment credit.

## Add an exercise

1. Agree on a unique exercise slug, reference identifier, original content and catalog placement. Use the [Dispatch Order manifest](dispatch-order.json) as the field template. Keep the authored integer version separate from the reference identifier. Record authorship and licensing in provenance and review it manually.
2. Write independent expected vectors first. Include empty, extreme, malformed and adversarial cases. Keep the published suite small because each case uses a fresh guest and the whole job shares a deadline. Use synthetic data in the repository. Supply real private cases only in a protected manifest outside source control, frontend artifacts and guest releases.
3. Implement exact input and answer validation in `validators/`. Reject unexpected fields, booleans in integer positions, unsupported ranges and invalid sizes. Bound the work before reference invocation. Check answer length against the input independently of the solution.
4. Write a deterministic, bounded reference with the signature `reference_output(input_line: bytes) -> bytes`. Consume one UTF-8 JSON value and return one. Avoid I/O, logging, secrets, randomness, dynamic imports and subprocesses. Static reference code runs with the publisher process's authority. Review all code and dependencies before using a credentialed environment.
5. Add explicit imports and a frozen entry in [registry.py](registry.py). Each slug and reference ID appears once. Never discover modules from files, manifests or environment variables. Keep test substitutions in tests. Review the Python starter for safety, syntax and agreement with the statement. The publisher parses its syntax only.
6. Test the reference against independent vectors and the trusted comparator. Cover malformed reference responses, cross-exercise inputs, replay, placement conflicts, rollback, restricted reads and disclosure. Use the [disposable test instructions](../README.md) for database tests.

## Validation limits

The loader caps UTF-8 files at 256 KiB. In-memory manifests also have a 256 KiB compact UTF-8 budget. Duplicate keys, floating point values, non-finite numbers and nesting beyond depth 32 are rejected. Use exact fields, lowercase hyphenated slugs up to 80 characters, positive 32-bit versions and positions, and one of `easy`, `medium` or `hard`.

Titles allow 200 UTF-8 bytes, provenance 4,096, statements and editorials 32,768 each, and 1–16 hints 2,048 each. Use plain paragraphs and inline formatting without HTML, links or embedded resources. Supply only a Python starter up to 32,768 UTF-8 bytes.

Provide 1–10 public examples and 1–64 private cases. Each has exactly `input` and `expected`. Inputs must be unique across both suites. The compact reference input line allows 16 KiB, and raw reference output allows 4 KiB. The same exercise validator checks both authored and computed answers. Object key order is immaterial, array order and JSON types matter. Check public prose and starter content manually for copied private data.

## Maintainer publication

Use the owner connection described in the [root setup guide](../README.md) only in a trusted maintenance environment. No API, guest or worker needs publication credentials. Use a protected password file. Keep SQL parameter tracing, exception payloads and private manifests out of shared logs. CLI errors omit database diagnostics. PostgreSQL server logs and backups require independent access controls.

For an approved local catalog with migration 001 already applied, publish one manifest per transaction. Either order works.

```sh
python -m publisher
python -m publisher publisher/dispatch-order.json
```

The first command selects Quiet Spell. Both calls repeat validation before connecting. The writer lock serializes catalog changes. An existing track must already be published and match its title. Topic titles are shared globally. Existing topic positions and problem placements must match. New placements must fit unused positions. Handle deliberate curriculum edits separately. Any conflict aborts the entire transaction.

Replaying an identical published version succeeds without changing current pointers or metadata, including after supersession or withdrawal. A staged version, a different digest at the same version or an unused lower version fails. Publish corrections as higher versions. Preserve previously published data for historical jobs and drafts.

The SHA-256 digest covers canonical manifest JSON, including both suites. Reference source is reviewed separately. Preserve historical reference behavior so old manifests continue to verify. Treat changes in grading semantics as a new revision and plan explicit compatibility work before introducing an incompatible contract. Publication requires no judge admission changes.
