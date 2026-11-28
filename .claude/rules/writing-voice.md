---
load: paths
paths:
  - "*.md"
  - "**/*.md"
  - ".ai-skills/skills/**"
  - ".prism/templates/**"
  - "docs/**"
---

# Writing Voice

Write durable communication like you're onboarding a teammate, not drafting a compliance contract. Durable means anything a future reader loads as context: skills, rules, docs, ADRs, templates, plans, PR descriptions, commits, tickets, and comments. Lessons, plan history, and conversation are working notes. Chat replies follow `.prism/rules/response-shape.md`. `.prism/rules/writing-voice-summary.md` is the always-on short form.

---

## Onboarding voice, not mandate voice

Mandate voice (`NON-NEGOTIABLE`, all-caps `MUST`, `FAILURE STATE`) reads as a contract for someone who needs controlling. Onboarding voice reads as guidance from a colleague who trusts you once you understand.

**Why:** absolute mandates trigger a reflex that can invert or ignore the instruction, and people read well-framed prose more carefully.

**How to apply:** frame prohibitions as consequences ("fabricating a search erodes trust faster than admitting uncertainty") and use the plain imperative with no mandate prefix. Lowercase "must" inside a sentence is fine.

---

## Explain the why

Every rule, ADR, and architect-doc constraint cites its reason.

**Why:** the reason is what survives a situation the author didn't foresee. A reader who knows that Y caused Z can judge whether Z is still a risk; a bare "do X" gets skipped in the edge case it existed for.

**How to apply:** a rule leads with the rule, then `**Why:**` and `**How to apply:**` lines, as this file does; an ADR uses its `## Context`. Skip the reason only when it is obvious, and a directive whose reason you can't state may not earn its place.

---

## Keep it short enough to be read

A short rule that gets read beats a long rule that gets skimmed.

**Why:** spec files load into agent context and get read in PR review, and both readers pay for every word.

**How to apply:** lead with the point and cut meta like "It is important to note that". Use lists for parallel cases and prose for connected reasoning, and one concrete example over three abstract ones.

---

## An overflowing container is the signal to cut

A table cell wrapping to four lines or a bullet that ran to a paragraph is visible evidence of length, where the writer's own sense is not.

**How to apply**, stopping at the first step that works: cut words, drop a column, switch to bullets or prose, and move a value repeated in every row above the table. Counts buried in a paragraph read better as a table.

---

## Plain language over jargon

**Write for a tenth grader who has taken an intro computer-science class.** One idea per sentence, two clauses at most.

**Keep a word that names a real thing. Cut a word that dresses up an idea.** Names from our stack (`useEffect`, `block.json`) and terms the reader met in class (`primitive`, `recursion`, `closure`) stay. Metaphor goes: "load-bearing," "seam," "canonical," "surface area."

**Why:** deleting a precise term makes the reader rebuild it from a longer paraphrase, while metaphor costs the reader and gives nothing back.

**How to apply:**

- The test: would plain English cost precision, or only characters? Gloss a precise term on first use: "returns a primitive — a string, number, or boolean."
- Where a short plain twin exists, use it: `idempotent` → safe to run twice, `memoize` → cache the result, `dedupe` → remove duplicates. Say what breaks instead of "load-bearing."

---

## Answer first, one offer at a time

Lead with the answer, or with the result when the reader asked for work.

**Why:** every sentence before the answer is load the reader carries while waiting to learn whether the rest matters, and a menu or a buried ask hands back a decision the writer was better placed to make.

**How to apply:**

- Point, don't menu: "do X, because Y." Keep option lists for calls that are genuinely the reader's.
- Make an ask impossible to miss. Use `AskUserQuestion` (or the host's structured-question tool) for a real decision the user owns, and otherwise a single marked block at the end of the message.
- Qualify once. Name a tangent instead of following it.
- Close with one next step. A designed decision gate, such as an approve/adjust/cancel prompt, stays a menu. What gets built is still decided by `followup-scope.md` and `code-standards.md` § Refactor scope.

---

## Count rules, not numbers

For a collection that grows, state the rule that defines membership ("one per block") rather than today's count ("14 files").

**Why:** counts go stale silently, and a reader who sees `15 files` beside a directory of 16 stops trusting the document.

**How to apply:** a count earns its place for a closed set, an order of magnitude with a `+`, or a historical snapshot in a changelog or plan History. A compound count ("5 of 12 personas") drifts twice as fast; name the criterion instead.

---

## Anti-pattern: Session-context leakage

A durable artifact describes its subject, never the session that wrote it. Comparisons across the run ("largest so far"), progress markers ("in this batch"), and anything that needs the run's order to make sense leak the moment of writing into content read cold months later. This holds for docs, ADRs, plans, PR bodies, source comments, and test descriptions.

**How to apply:** before saving, reread it as someone landing from search six months on, and delete any sentence that only makes sense given the session. A test name states the contract under test, not the change that produced it.

---

## Anti-pattern: Reassurance that introduces a new claim

After a passage admits a gap, check the next sentence. A line meant to make the reader feel better about the unknown is the likeliest place to assert something nobody verified.

**How to apply:** for each admission, name the property the following sentence asserts and ask where it was proven. "It follows from the design" is a guess. Cutting is usually the stronger edit, because an admission that ends on the admission is more trustworthy than one that ends on a hedge.
