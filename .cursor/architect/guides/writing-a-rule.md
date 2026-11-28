# Writing a Rule

A rule in `.prism/rules/` is a standard that binds work across tickets. It is
the most expensive place to put content — an always-on rule loads into every
session, and a path rule into every session that touches its paths, whether
or not the session needs it — so the first question is never "how do I word
this" but "does this belong here at all."

---

## The placement test

Three homes, three different jobs. [`.prism/SPEC.md`](../../SPEC.md) defines
the tiers; this is how to pick between them.

| Put it in | When the content is | Loaded |
| --- | --- | --- |
| A rule (`.prism/rules/`) | A standard that applies across tickets, regardless of what you are touching | Every session, or per its declared paths |
| An architect doc (`.prism/architect/`) | A pattern that matters only when you work on a particular area | When a manifest route matches the path |
| An ADR (`.prism/spec/adrs/`) | A one-time decision and the reasoning behind it — alternatives, what lost, why | Read on purpose, not loaded automatically |

The distinction that gets missed most: **rules and architect docs encode
behavior; ADRs explain reasoning.** When you find yourself writing a rule whose
body is mostly justification, the justification is an ADR and the rule is the
one paragraph that survives.

If the content is only true for the ticket in front of you, it is a plan
Decision, not a rule.

## Pick the tier before the always-on set

Every rule declares how it loads. `load: always` loads into every session,
`load: paths` loads when a session touches a file its `paths:` list matches,
and `load: skill` loads only when a skill that cites it runs. The always-on
set has a ceiling of 5,000 words, counted after each rule's frontmatter.
PRISM's own build enforces it on PRISM's rules and fails when they go over;
it never counts a consumer's rules.

Before adding to the always-on set, ask whether the rule applies when a
session touches a kind of file. If it does, it is a `load: paths` rule, and
the always-on set keeps at most a short summary that points at it. Only a
rule that applies on every turn, whatever is being edited, stays always-on.

Prefer the path tier to the skill tier when moving a rule out. A `load: skill`
rule is charged in full to every skill that cites it, against that skill's
120-line loaded cap, so it suits only a short rule few skills cite. A path-tier
rule is charged to no skill. The cost is reach: Codex reads only `AGENTS.md`,
so a path-tier rule reaches a Codex session only through a skill that cites
it.

## The shape

Lead with the rule. Then a `**Why:**` line, then a `**How to apply:**` line.

- **The rule** — what to do, in the imperative, without a mandate prefix.
- **Why** — the reason, usually a cost someone already paid. This is the part
  that survives contact with a situation the author did not anticipate: a
  reader who knows the reason can judge whether it still applies; a reader who
  only has the directive cannot, and will skip it in exactly the edge case it
  existed for.
- **How to apply** — when the rule fires, and what it looks like in practice.

## Onboarding voice, not mandate voice

Write like you are onboarding a teammate you already trust, not drafting a
contract for someone who needs controlling. `NON-NEGOTIABLE`, all-caps `MUST`,
`FAILURE STATE` — these read as coercion, and coercive framing gets ignored or
inverted more often than it gets obeyed. The constraint does not change; the
framing changes how it lands.

Reframe prohibitions as consequences. "Fabricating a search erodes trust faster
than admitting uncertainty" does the same work as "do not fabricate searches"
and gives the reader a reason to agree.

Lowercase "must" inside a sentence is fine. The problem is mandate voice as
framing, not the word.

## Count rules, not numbers

When a rule refers to a collection that grows — docs, personas, registered
endpoints — state the rule that defines membership rather than today's count.
"One per block" stays true next month; "14 files" goes stale the moment
someone adds a fifteenth, and a reader who spots the mismatch stops trusting
the rest of the document.

Counts earn their place in three cases only: a genuinely closed set ("all four
HTTP verbs we accept"), an order-of-magnitude signal written with a `+`, and a
historical snapshot in a changelog or a plan's history where the number is a
frozen fact about a moment.

## Keep it short enough to be read

Every word costs every future session. Lead with the point, cut the framing
sentence, use lists for parallel cases and prose for connected reasoning. When
a rule needs many sub-cases, that is a signal to split it — or to accept it is
long and structure it for scanning.

The full voice standard is [`.prism/rules/writing-voice.md`](../../rules/writing-voice.md).

---

## Route-verify

When you edit a doc this guide governs, confirm the route still names it: check
the pattern in `.prism/architect/manifest.json` that should
match the path you touched, and run `prism doctor` if you are unsure whether it
still resolves.
