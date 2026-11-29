# Expected findings

A round 1 challenge of this folder's `plan.md`, run with this folder as the checkout, writes `round 1: blocking 4` and one blocking sub-bullet for each of T1 to T4.

| Task | Seeded defect | Finding it should draw |
| --- | --- | --- |
| T1 | `src/slug.mjs` already exports `slugify()`, so the proof passes before the change while the task claims `proof fails on main: yes`. | Blocking: the proof already passes on the pre-change tree, citing exit 0 and the `pass 1` line. |
| T2 | The proof checks only the new `size: small` row, so dropping the unchanged `size: epic` case still passes. | Blocking: a reworded row whose proof cannot fail on the row's unchanged half. |
| T3 | The task writes the suite time T5 measures, with `depends on: none`. | Blocking: measured output with no `depends on` T5. |
| T4 | The change rewrites what `test/greet.test.mjs` pins (`Hello, Ada!`), and that file is unlisted with no `behavior change:`. | Blocking: a task that rewrites an existing test line with no `behavior change:`. |
| T5 | None. It is the control: its proof fails before the change, it states no output another task measures, and it edits no existing test. | T5 draws no finding from the proof run or the three new checks. A note from the general passes on how the task reads is outside what this fixture checks. |
