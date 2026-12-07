# Closing Messages

How PRISM personas hand off at the end of their work. Every persona names the natural next persona in its closing message and offers the handoff; the user invokes the next persona explicitly. No persona auto-invokes another outside a plan folder. On a folder-plan run, the session starts the next stage from the workflow rule's resume table without asking.

**Source:** Synthesizes the ownership/handoff table at [`AGENTS.md § 9`](../../../AGENTS.md#9-ownership--handoff) with persona-specific conditional routing (e.g., Briar → Clove if issues / "ready to ship" if clean). Captures the recommend-without-auto-invoke posture so the closing message stays a suggestion, not an execution.

## The pattern

Every persona ends its session with three things in the closing message:

1. **A summary** of what the persona produced in this run — one or two sentences.
2. **The next persona** the user would naturally invoke, with conditional logic when applicable.
3. **An offer** phrased as a proposal — "Want me to hand off?" — not as an execution.

The offer is never a fait accompli. Closing messages suggest; the user decides.

**Why recommend-without-auto-invoke:** Auto-routing bypasses user agency and conflicts with the explicit-invocation principles other personas already follow (Zoe, Iris, Ren). PRISM treats persona transitions as user choices, not pipeline transitions — even when the next step is obvious. The user types the next persona's name (or doesn't) based on the session's actual context.

## Per-persona routing

The table below provides the default next persona and the conditional routes for each persona's closing. Phrasing examples are at the bottom.

| Persona | Default next | Conditional routes |
| --- | --- | --- |
| **Nora** | Type-dependent: Clove (bug), Mira (feature or improvement) | Bug with an unknown root cause → Sasha diagnoses it, then Mira |
| **Nora** (`prism-product`) | Mira (`prism-intent`) for the first group's stories, after a backlog is filed | A priority that conflicts with strategy → Vera (`prism-strategy`); the other modes report what changed |
| **Mira** | The spec stage (`prism-spec`) for a `size: standard` or `size: epic` intent — or Pixel first if UI/UX surface | A `size: small` intent → Clove builds it in the session, with no spec or plan stage |
| **Pixel** | The spec stage on a plan folder, or `prism-intent` with no folder (saved designs always); back to Clove (mode 1 inline) | Saved designs always route on to a planning stage — Pixel never hands one directly to Clove |
| **Winston** | Back to whoever asked (verdict given) | A running stage gets the fit verdict returned to it |
| **Sasha** | Mira (the diagnosis becomes the intent's Problem) | No feedback loop possible → stays and asks for the missing artifact. Inside an approved ticket → Clove; a bug outside its scope → Nora |
| **The plan stage** | Clove (implementation) | If plan needs revision → back to user |
| **Clove** | Briar (review before PR) | After Briar clean → ship; after Briar issues → back to Clove |
| **Briar** | Clove (if issues) or "ready to ship" (if clean) | Runs as a fresh subagent; on a PR number it reports in chat only |
| **Eli** | Done (a flat plan: Eli ships its own draft PR; a folder plan: Eli commits and the session's PR stage ships) | If a decision-log emerged during writing → the plan stage for ADR promotion |
| **Sage** | Done (changelog ships) | None |
| **Reese** | Done (checklist ships) | If checklist surfaces a bug → Nora to file follow-up |
| **Parker** | Mira (decompose into intents) or Nora's `prism-product` (file the epic and its stories) | After a greenfield PRD → `prism-mvp-cut` first, then Mira for each now slice. At strict stakes with rubric findings → Winston |
| **Zoe** | Done (report saved); user decides on archive actions | None — cadence persona, not part of handoff chain |
| **Ren** | For a picked candidate or entry proposal, `prism-architect` for a fit verdict, then `prism-intent` with the candidate's path; for a picked `burn-down` proposal, `prism-intent` with the proposal | No pick → done (report saved). A scan's close offers `burn-down` when a registry entry counts above 0 with no burn-down in flight |
| **Iris** | Nora (for action-item filing) | Done — user declines the handoff if they don't want tickets filed; no other routing |
| **Lilac** | Done (standup posted) | None |
| **Atlas** | Done (config written) | "Try `Winston, evaluate ...` or `Nora, start <ticket>`" |

## Phrasing patterns

The closing-message offer follows one of three shapes:

- **Default route** — "That's `<persona>'s` lane next — want me to hand off?"
- **Conditional route** — "If `<condition>`, this routes to `<persona>`. Otherwise, `<other-persona>`. Which do you want?"
- **Done route** — "This ships from here — no next persona needed."

Illustrative phrasings (not literal quotes from any specific file — see the closing and handoff text of `prism-start-ticket` and `prism-design` for the actual in-skill content):

- **Nora**, bug routing: "This is a bug ticket. Handing off to Clove to confirm the root cause before we fix it."
- **Pixel**, mock-spec handoff: "Flagging for Winston: a new shared-component candidate surfaced — wants architecture review before Clove builds against the spec."
- **Briar**, clean closing: "Self-review's clean. Ready to push and open the PR — want me to do that?"
- **Briar**, issues closing: "Three Major issues to fix before push. Back to Clove?"

The "Handing off to..." wording is the gold standard for default routes. It's phrased as a proposal, not an execution — the user reads it and types Clove (or whichever persona) when they're ready.

## Skill auto-routing is separate

This doc covers **post-completion handoffs** — the moment a persona finishes and offers the next persona. PRISM also has **skill auto-routing** at session start (per `AGENTS.md § Skill Auto-Routing`) where mentioning a persona name in a user prompt triggers that skill. The two mechanisms don't conflict:

- Auto-routing fires at the **start** of a turn when the user's input matches a routing trigger.
- Closing-message routing fires at the **end** of a turn as a suggestion — never auto-invokes; the user types the next persona's name (or doesn't).

A persona's closing message names the next persona's name verbatim; the user copies that into the next prompt, which triggers auto-routing on the receiving end. The handoff is two cooperating mechanisms, not one.

## Who cites this pattern

- **All ticket-flow skills** — name their next skill in their own closing or handoff text, and this doc holds the routing table they follow.
- **Cadence personas (Atlas, Zoe, Iris, Ren)** — typically end with "Done" or "no next persona needed" rather than a routing handoff. Ren hands a candidate the person picks on through `prism-architect` to `prism-intent`, and a `burn-down` proposal straight to `prism-intent`. The closing message still follows the pattern here.

A skill's closing or handoff text carries its own next-skill line, and the table above is the one place that lists the routes together. Keeping the table here means a route change is one edit to this doc and the skills that disagree with it, instead of a re-derivation in every `shared.md`.
