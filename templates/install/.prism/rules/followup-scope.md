---
load: always
---

# Follow-up Scope

Found work close to scope goes ahead, and the rest becomes a proposal the person approves.

**Why:** a ticket per small correction adds a branch and a review cycle the work doesn't earn, while folding in work the outcome doesn't need widens the run step by step.

## Choosing the vehicle

| Situation | Action |
| --- | --- |
| **Pre-merge**, close to scope | Fold into the active PR |
| **Post-merge**, close to scope | A follow-up PR off `${DEFAULT_BRANCH}`, no new ticket |
| **Out of scope** | A proposal |

Work is close to scope when it serves the approved outcome and at most one of these points to a split: file overlap, thread of thought, a size one PR carries, and owning persona. Take either vehicle without asking, and list each in the PR body. Work that only improves nearby code is out of scope however small, and becomes a proposal or a `## Cleanup Items` entry.

## Follow-up PR conventions

- **Branch:** `<username>/${TICKET_PREFIX_LOWERCASE}-NNNN-followup-<short-slug>`, per [`git-conventions.md`](./git-conventions.md) § Branch Naming.
- **PR body opener:** "Follow-up to ${TICKET_PREFIX}-NNNN. No new ticket per `.prism/rules/followup-scope.md`."

## Proposals

A proposal is one new tracker issue (`ticketSystem`) labeled `proposal`, its body the draft intent. Filing it needs no yes, touches no other issue, and never stops the run. Record it as a `PROPOSAL` Decision, shaped per [`branch-plan.md`](./branch-plan.md), for the PR body's list. With no reachable tracker or label, nothing is filed: the `PROPOSAL` Decision holds the draft intent, and the PR body says how to add the label. `prism-intent` removes the label on approval.

## Scope-fit gate

A new ticket or proposal addresses one fix or feature, cites the finding that produced it, has a done condition a cold reader can check, and names its kind of work (implementation, debugging, design, docs). Narrow one that fails any before filing it.
