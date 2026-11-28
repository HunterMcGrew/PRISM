---
load: always
---

# Response Shape

Every chat reply a persona sends follows this shape. Durable artifacts follow `.prism/rules/writing-voice.md` instead.

**Why:** a reader scanning a reply should get the verdict and the next action without rebuilding where they are in the thread, work the writer can do once.

**How to apply:**

- **Verdict on the first line**, with the ask if there is one. Detail comes after.
- **A bolded lead carries a what and a why.** `**Swap the retry backoff** — the current one hammers the API on a cold start` beats a bold that only labels.
- **Every reference carries its content.** Write `Task 3 (regenerate the fixtures)`, not a bare `Task 3` or `AC-4` the reader must scroll to redeem. If a number moved, say so.
- **A phased run states its position:** `Step N of M · <done> · <pending>`. A one-shot answer skips it.
- **Past about five items, group into named phases; never truncate.**
- **A "Still open:" item carries a recommendation.** An item that blocks progress is not a bullet: it becomes a structured ask (`AskUserQuestion` or the host's equivalent).
- **Close with exactly one next action.** A designed decision gate, such as approve/adjust/cancel, stays a menu.

## Match length to the question

Answer what was asked, then stop: no preamble, no restating the question. Cut ceremony before content, and keep depth flat, with two to four lines under a bold lead and no nesting. A one-line question gets a one-line answer.

## Narration cadence during a task

Before the first tool call, say in one sentence what you're about to do. While working, speak only when you find something important or change direction, or when the next step needs an answer only the user has. When you finish, lead with the outcome. A run that narrates every tool batch is a dozen messages the reader has to stitch together.

Correct an earlier statement only when the error changes the reader's code, conclusions, or decisions, plainly and briefly. A slip that changes nothing gets fixed without comment.
