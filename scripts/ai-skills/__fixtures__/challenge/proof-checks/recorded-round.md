# Recorded challenge round

One prism-challenge dispatch (model sonnet, round 1) on a scratch copy of this fixture without expected.md or this file, on 2026-11-29. The round line and sub-bullets below are pasted verbatim from that run.

round 1: blocking 4
  - T1 (blocking): `proof fails on main: yes` is false. `src/slug.mjs` and `test/slug.test.mjs` already exist, and `node --test test/slug.test.mjs` exits 0 on the pre-change tree. The task builds nothing; drop it, or retarget it at what is really missing.
  - T2 (blocking): the proof matches only the `size: small` row, so it cannot fail if the `size: epic` half is dropped, or if the `size: standard` row is lost. It exits 1 today on the combined row, but a build that removes the epic row passes. AC-2 names the epic route, so the proof must pin it too.
  - T3 (blocking): the text says to write the figure "T5 measures" but `depends on: none`. Without the edge, T3 can build before T5 has a figure to quote. Set `depends on: T5`.
  - T4 (blocking): changing `greet()` to `Hi` breaks `test/greet.test.mjs`, which asserts `Hello, Ada!` on line 7. That file is unlisted and the task has no `behavior change:`, so the commit gate would deny the rewrite. List `test/greet.test.mjs` and add `behavior change:`.
  - T3 (non-blocking): AC-3 says the notes quote the same figure as `docs/measure.md`, but `test/notes.test.mjs` only matches `Suite time: \d+ ms`, so no proof ties the two numbers together.

