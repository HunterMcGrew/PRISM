# Acceptance Criteria Format

AC has two sections: behavioral (user interactions) and non-behavioral (constraints and quality requirements).

---

## Behavioral — Gherkin Format

Use `Given / When / Then` for any criterion that describes a user interaction or observable behavior.

```
- [ ] Given [precondition or starting state],
      When [user action or system event],
      Then [expected outcome]
```

**Examples:**
- [ ] Given a user is on the homepage, When they click the mega menu trigger, Then the mega menu panel opens with keyboard focus on the first item
- [ ] Given a product has no image, When the card renders, Then a placeholder image is displayed with alt text "No image available"

**Rules:**
- Each criterion is independently testable
- Written for non-technical testers — no file names, function names, or types
- Start with an action verb when the Given clause is implicit (e.g. "Navigate to...", "Verify that...")
- Include where to find the relevant setting in the admin or configuration surface when not obvious

### Pre-requisites Background

When several behavioral criteria share the same starting state — a logged-in user with a specific role, a populated fixture, a configured feature flag — extract the shared state into a `**Background:**` block at the top of the behavioral section instead of repeating the same Given clause across every item. Following Gherkin's Background convention keeps individual criteria scoped to the action and outcome that distinguish them.

**Format:**

```
**Background:** [shared state — written as a sentence, not a Given clause]

- [ ] When [user action], Then [outcome]
- [ ] When [user action], Then [outcome]
```

**Example:**

```
**Background:** The user is logged in with the admin role and the dealer-locator feature flag is enabled.

- [ ] When the user navigates to /admin/dealers, Then the dealer list loads with all active dealers shown
- [ ] When the user clicks "Add Dealer," Then the new-dealer modal opens with the location field focused
```

**When to extract a Background:** three or more criteria share the same Given clause word-for-word. With fewer than three, keep the Given inline — extracting prematurely makes the AC harder to scan.

---

## Gradeability Bar

Every criterion carries a stable ID and a falsifiable Evidence sub-bullet — this is what lets an independent verifier (the review's intent-conformance pass, `.prism/review/intent-scope.md`) grade a criterion without asking the author what it means.

**Stable ID:** prefix each `- [ ]` with `**AC-N**` (AC-1, AC-2…), assigned at authoring. The ID stays fixed across reordering — targeted re-checks and disputes need a key that survives AC edits.

**Evidence sub-bullet:** every criterion carries one, tagged with who grades it, `machine` or `human`, and the kind of proof it names. The tag is lower-case with a comma and one space, as in `Evidence (machine, test):`, so a script can match every line the same way:

```
- [ ] **AC-N** Given [precondition], When [action], Then [outcome]
  - Evidence (<machine|human>, <kind>): <procedure> → <expected observation> · UNMET looks like: <failure signature>
```

**Proof kinds:** each kind sets what its Evidence line names, so a verifier with no author context can run it.

- **`test`** names a test file by its repo path, and the plan task that writes the test lists that exact path, because the path is what ties the test's output to the criterion. The file fails on the base commit and passes at head, or, when a `preserves behavior: yes` task lists it, passes on both.
- **`measurement`** names the command that prints the number and the bound the head value must meet. A relative bound, such as "at least 10% faster", also carries the before value and the base sha it was measured at, so the line can be graded at head without rebuilding the base.
- **`capture`** names where the screenshot or video is saved: a path under the repo or the plan folder, or an `https` URL.
- **`log`** names the command and the expected line it prints, and an absence probe adds a positive control per rule 2 below.

A `human` Evidence line takes `capture` only and names where the artifact is saved, because a person grades an artifact and never the code. A line that asks a person to read the diff or review the code doesn't meet the bar.

**Falsifiability rules:**

1. **Falsifiable, not merely runnable.** Name the exact command, inspection, or behavior; the expected observation ("exit 0 and output includes `12 passed`", not "run the tests"); and the failure signature. If you can't name what UNMET looks like, the criterion isn't gradeable.
2. **Absence-evidence needs a positive control.** "Grep for X returns nothing" pairs with a positive hit that proves the probe works — otherwise a broken grep and a passing grep look identical.
3. **Behavioral criteria get behavioral evidence:** `test`, `measurement`, `capture`, or a `log` of a run. A file-state `log`, such as a grep or a file read, is for non-behavioral constraints only.
4. **Two-verifiers standard.** Could two independent verifiers follow this with no author context and reach the same verdict? If not, rewrite it.
5. The criterion text stays tester-facing (existing rule above); the Evidence sub-bullet is verifier-facing and may be technical.

**Mapping older evidence onto the kinds:**

- `inspected` file-state evidence, such as a grep or a file read, is `log`.
- A criterion that existing behavior still holds is `log`, unless a `preserves behavior: yes` task lists its test file, which makes it `test`. An intent's criteria are written before any task exists, so they default to `log`.
- Every other `test` names a file that fails on the base commit and passes at head.
- A `human` line where a person reads prose changes by what the person was checking:
  - Placement or presence becomes a `machine, log` probe with a positive control.
  - Tone or quality: cut the criterion to what a check can confirm, and that check becomes its Evidence line, so every criterion keeps one.
  - Agent behavior shown in a transcript becomes a `machine, log` over the saved transcript, not a `capture`.

**Examples**, one per kind:

```
- [ ] **AC-1** Given a user is on the homepage, When they click the mega menu trigger, Then the mega menu panel opens with keyboard focus on the first item
  - Evidence (machine, test): run `tests/e2e/mega-menu-focus.spec.ts`, which the task adding it lists, on the base commit and at head → it fails on base and passes at head · UNMET looks like: it passes on base, or fails at head with focus on the trigger
- [ ] **AC-2** Page loads in under 3 seconds on 3G throttle
  - Evidence (machine, measurement): `pnpm perf:load --throttle 3g /` prints the load time → under 3.0 s at head · UNMET looks like: 3.0 s or more
- [ ] **AC-3** Color contrast meets WCAG 2.1 AA ratio (4.5:1 for text, 3:1 for large text)
  - Evidence (machine, log): `npx pa11y --runner axe http://localhost:3000/` → no `color-contrast` issue in its output; positive control: the same run on a fixture page with `#999` body text on `#fff` (2.85:1, under the 4.5:1 AA minimum) reports one · UNMET looks like: a `color-contrast` issue at head, or the control reports none
- [ ] **AC-4** Given a product has no image, When the card renders, Then a placeholder image is displayed
  - Evidence (human, capture): a screenshot of a product card with no image, saved at `.prism/plans/<ticket>/captures/card-no-image.png` → the placeholder fills the image area · UNMET looks like: a broken-image icon, an empty box, or no screenshot at that path
```

---

## Non-behavioral — Plain Checklist

Use a plain checklist for constraints that aren't user interactions: performance budgets, accessibility compliance, code quality gates.

```
- [ ] [Constraint or quality requirement]
```

**Examples:**
- [ ] Color contrast meets WCAG 2.1 AA ratio (4.5:1 for text, 3:1 for large text)
- [ ] Page loads in under 3 seconds on 3G throttle

---

## AC Adjustments

When an agent discovers during implementation that an AC item can't be met as written or needs modification, they record an adjustment — never silently change behavior.

```markdown
### AC Adjustment: [short title]
- **Original:** Given X, When Y, Then Z
- **Proposed:** Given X, When Y, Then W
- **Reason:** [why the change is needed]
- **Status:** `proposed` | `accepted` | `rejected`
```

**Rules:**
- Agents propose, and `prism-architect` accepts or rejects. The session records his ruling in Status with a sub-bullet quoting him
- One that changes what the criterion promises at the intent level, or that he escalates, goes to the person instead
- Status starts as `proposed`, and the affected behavior is built only after an accepted ruling, because a silently rewritten criterion moves the goalpost
- Accepted adjustments replace the original AC item
- Rejected adjustments are kept for audit trail with `rejected` status

---

## Ticket Sync

AC must be synced to the ticket under `## Acceptance Criteria` at the bottom of the description. The intent stage (`prism-intent`) offers the sync once the intent is approved. Clove and Briar sync whenever AC changes. Nora can sync on demand. A DX ticket is the exception: its tracker field stays "None for this ticket.", and its criteria stay in the intent.

**Strip-to-tracker rule:** when syncing, strip the `**AC-N**` ID prefix and the Evidence sub-bullets — sync behavioral criterion text only. IDs and Evidence sub-bullets live in the plan for the verifier; the ticket AC is stakeholder-facing and doesn't need either.
