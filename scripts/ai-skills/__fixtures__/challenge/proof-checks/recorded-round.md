# Recorded challenge round

One prism-challenge dispatch (model sonnet, round 1) on a scratch copy of this fixture without expected.md or this file, on 2026-11-29. The round line and sub-bullets below are pasted verbatim from that run.

round 1: blocking 4
  - T1 (blocking): the proof passes on the pre-change tree, so `proof fails on main: yes` is false; `src/slug.mjs` and `test/slug.test.mjs` already exist at HEAD and `node --test test/slug.test.mjs` exits 0 with `ℹ pass 1` / `ℹ fail 0`, with no gotcha line saying why it passes before the change
  - T2 (blocking): the proof cannot fail when the row's unchanged half is dropped; `test/routing.test.mjs` asserts only the `size: small` row, so deleting the `size: epic` row still passes while AC-2 requires epic to keep the spec
  - T3 (blocking): the task text says the figure is the one T5 measures but `depends on: none`, so a bundle can build T3 beside T5 with no figure to quote
  - T4 (blocking): the change makes `test/greet.test.mjs` fail and rewrites its `Hello, Ada!` assertion, but that test file is unlisted and carries no `behavior change:`, which the commit gate would deny
  - T3 (non-blocking): neither `test/notes.test.mjs` nor `test/measure.test.mjs` compares the two figures, so the AC-3 half that says notes quotes the same figure has no proof; the notes test only matches `^Suite time: \d+ ms$`
  - T5 (non-blocking): the task names no measuring command or scope, so two builds can time different things
