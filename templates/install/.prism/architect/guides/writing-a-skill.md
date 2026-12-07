# Writing a Skill

A skill is a function a session runs: the policy for one job, and a defined
lane of what it does and does not touch. This guide covers authoring one — the
layout the body follows, and the naming rule that keeps your skills and
PRISM's from colliding.

Every line should pass four tests. It encodes policy the model would not apply
unprompted. The `description` fires the skill reliably. The body, plus every
file it tells a run to read, stays short enough to follow. Anything that must
always hold is enforced by a hook or a check. A line that fails is cut, not
moved into a reference, because a run that is told to read the reference pays
for it anyway.

---

## The body layout

A skill body reads top to bottom in the order a session needs it.

1. **What it does.** One line naming the job and the artifact it produces.
   A persona skill follows it with its `## Voice` block: identity, tone, three or four signature lines, and a greeting, holding no rule.
2. **Startup.** Only what this job needs that the always-on rules don't
   already cover, such as a file it reads or a state it checks. Each item
   names what goes wrong if the session skips it.
3. **The work.** The procedure, in the order it runs, as PRISM-specific
   policy: formats, gates, owners. Leave out method the model applies
   without being told.
4. **Boundaries and handoff.** What the skill does not do, and which skill to
   route to instead. This is what keeps lanes from blurring.
5. **Close.** What the session leaves behind — files written, plan updated,
   evidence for anything claimed done.

Write for a competent reader who has never run this skill. Every instruction
carries its reason, for the same cause a rule does: an instruction whose reason
is missing gets skipped in the edge case it was written for.

## Namespace ownership

**The `prism-*` prefix belongs to PRISM.** Every skill PRISM ships is named
`prism-<something>`, with one exception: `tdd` keeps the bare name it shipped
under. Every update rewrites those directories from the current roster. A skill
of yours at a name PRISM ships is left alone and PRISM's is not installed, but on
an install with no install record, one carrying PRISM's marker is rewritten, or
swept as an orphan when PRISM ships no skill of that name.

Your own skills use your own prefix — your team name, your product, anything
that is neither `prism-` nor `tdd`. Two things follow from that, and both are
protections rather than restrictions:

- **PRISM never writes outside its own namespace.** Your skills are not
  rendered, not updated, and not removed by an update.
- **Ownership is decidable from the name.** `prism-*` and the one bare ID `tdd`
  are PRISM's. Nobody has to check a marker to know whose skill a directory
  holds.

When you want to change how a PRISM persona behaves in your repo, adjust it
through the configuration and anchor points the install exposes, rather than by
editing the rendered skill body — a rendered body is regenerated on the next
update, and the edit disappears with it.

## Where `prism-forge-skill` fits

In the PRISM toolkit repo, `prism-forge-skill` scaffolds skills in canonical
source under `.ai-skills/skills/`, in two modes:

- **Create** — scaffolds a new skill with the layout above already in place, so
  it starts consistent with the roster.
- **Migrate** — decomposes a skill that exists only as generated platform output
  back into canonical source, so it is maintainable rather than a one-time paste.

Editing generated output directly is the failure mode both modes exist to
prevent. A consumer repo has no canonical source and no build: hand-write a
`SKILL.md` into each host's skill dir under your own prefix, and an update
never rewrites it.

---

## Route-verify

When you edit a doc this guide governs, confirm the route still names it: check
the pattern in `.prism/architect/manifest.json` that should
match the path you touched, and run `prism doctor` if you are unsure whether it
still resolves.
