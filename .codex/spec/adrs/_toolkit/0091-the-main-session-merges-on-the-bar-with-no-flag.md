---
Number: 0091
Title: The Main Session Merges on the Bar, With No Flag
Status: accepted
Date: 2026-12-06
---

> Amends [ADR-0078](./0078-main-session-holds-merge-authority-and-the-conductor-is-retired.md) and [ADR-0087](./0087-one-review-replaces-the-pr-reviewer-and-labels.md).

> Amended by [ADR-0092](./0092-the-architect-rules-what-review-leaves-open.md): the bar still fails on a last review line that is not a bare `clean` and on a source commit after the reviewed sha, but a recorded `prism-architect` merge ruling now settles those cases, and a person merges only when he escalates.

## Context

ADR-0078 gave the main session merge authority behind `features.mainSessionMayMerge`, a config key that was absent by default, so a consumer kept the human merge gate unless it set the key by hand. ADR-0087 kept the flag and changed the bar it guarded to a `clean` last review line and green CI. The bar later moved into `merge-bar.mjs`, which also checks that the review still holds at the PR head and that the retro's `Retro:` line is filled.

PRISM's own config set the flag to `true` and never turned it off. Hunter is PRISM's only user, and the trust model he set on 2026-12-06 puts the risk of a merge into mechanical checks and evidence rather than a human review tier. So the flag was a switch nobody turned off, and every merge decision checked a config key before it checked the bar that does the real work. The intent that removes it, approved by Hunter on 2026-12-06, covers PRISM and consumers alike.

## Decision

**The flag is removed. The main session may flip a PR ready and squash-merge it whenever the review bar holds at the PR head and CI is green on that head, in every repo PRISM installs into.**

- On a folder plan the bar is `merge-bar.mjs` exiting 0 at the head. On a flat plan it is the last `## Review Issues` entry reading `No issues found — <date>`.
- The bar's failure cases are unchanged. A source commit after the last recorded review round, or a Critical or Major still open after review round 2, hands the merge to a person.
- A reviewer or a subagent never merges, and approving a PR stays a human act, per [ADR-0011](./0011-eric-never-approves-prs.md).
- The `features` object leaves `config.json` and the schema, because it held no other key and nothing reads it. A later flag can add it back.

Alternatives considered:

- **Keep the human-merge default in the consumer install template.** Rejected. With no flag, only a second wording of "Who merges", kept in sync by hand, would tell the two rules apart, and the reason for the change (one user, merge on the bar) covers Hunter's consumer repos too.
- **Keep the key but stop checking it.** Rejected. A key no code reads tells every reader that something depends on it.

## Consequences

- **Positive:** "Who merges" states one condition, the bar plus green CI, and the schema loses a key nothing else used.
- **Negative:** A consumer whose config never set the flag now gets a main session that merges once the bar holds and CI is green, where before a person merged. That change arrives on `prism update` with no opt-in. The controls left are the merge bar, required CI, and whatever branch protection the consumer sets on GitHub, which this change does not touch. The CHANGELOG entry names the change.
- **Negative:** ADR-0078 relied on ADR-0061's finding that the auto-mode classifier ignores agent-written authority, so each session still needs an explicit in-session yes before it merges. Removing the flag leaves that property as the remaining per-session check, and this ADR has not re-tested it.
- **Neutral:** A config that still holds `features.mainSessionMayMerge` keeps validating, because the schema's root sets no `additionalProperties` limit, and nothing reads the key.

## References

- `.prism/plans/prism-670/intent.md`
- `.prism/rules/git-conventions.md` § Who merges
- [ADR-0078](./0078-main-session-holds-merge-authority-and-the-conductor-is-retired.md) and [ADR-0087](./0087-one-review-replaces-the-pr-reviewer-and-labels.md), the decisions whose flag clause this removes
