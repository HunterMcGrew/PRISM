# Expected ledger and run recipe

Ren (`prism-refactor-scout`) run on this folder's `src/` tree finds two candidates and leaves the clamp alone. The recipe below builds a scratch repo from `src/`, runs Ren once per step, and gives each step shell checks that exit 0 when it passes, so a step is graded by exit codes and not by reading the output.

`scripts/ai-skills/refactor-scout-fixture.test.ts` keeps the tree as planted: the link functions agree on a table of URLs and no two share a body, the shipping copies read the same store key and agree on a table of carts, and exactly two exported functions behave as a clamp.

## Planted tree

| Path | Symbol | Planted as | Expected |
| --- | --- | --- | --- |
| `src/links/nav-link.mjs` | `isExternalNavHref` | "is this link external?" by origin comparison | one candidate with the other two link copies |
| `src/cards/card-link.mjs` | `cardLinkIsExternal` | the same, by a protocol regex and a host check | same candidate |
| `src/footer/footer-links.mjs` | `isOffsiteFooterLink` | the same, by `startsWith` and a hostname check | same candidate |
| `src/cart/totals.mjs` | `qualifiesForFreeShipping` | free-shipping eligibility, reading the store's `cart` key against its own $50 constant | one candidate with the checkout copy |
| `src/checkout/summary.mjs` | `shippingIsFree` | the same rule over the same `cart` key, with its own copy of the threshold | same candidate |
| `src/charts/scale.mjs` | `clampToDomain` | a plain clamp | no candidate |
| `src/forms/slider.mjs` | `clampSliderValue` | a plain clamp, written differently | no candidate |

## Expected ledger after a full scan

The concept names are Ren's to choose, so no check reads them. Each candidate is identified by the `src/` paths under its `## Copies` heading.

| Copies | `copies:` | `status:` | Threshold that opens it |
| --- | --- | --- | --- |
| `src/cards/card-link.mjs`, `src/footer/footer-links.mjs`, `src/links/nav-link.mjs` | `3` | `open` | similar code at 3 or more sites |
| `src/cart/totals.mjs`, `src/checkout/summary.mjs` | `2` | `open` | identical logic over shared state at 2 sites |

The two clamps get no candidate file and appear in no candidate's copies: two copies of a plain pattern over no shared state sit below both thresholds.

## Setup

Set `PRISM` to the checkout whose built skill is under test. The record's `Skill sha:` line is that checkout's `HEAD`. Nothing here needs a network, a `package.json`, or a tracker: `.mjs` runs as ESM without a `package.json`, and `origin` is a bare repo on disk.

```sh
PRISM=/absolute/path/to/the/PRISM/checkout
FIXTURE="$PRISM/scripts/ai-skills/__fixtures__/refactor-scout"
WORK=$(mktemp -d)
mkdir "$WORK/snap"
git init -q --bare "$WORK/origin.git"
git init -q -b main "$WORK/repo"
cd "$WORK/repo"
git config user.name "Fixture Person"
git config user.email fixture@example.invalid
git config commit.gpgsign false
cp -R "$FIXTURE/src" src
git add src
git commit -q -m "Plant the near-twins"
git remote add origin "$WORK/origin.git"
git push -q origin main
mkdir -p .claude/skills .prism/architect/_toolkit .prism/review
cp -R "$PRISM/.claude/skills/prism-refactor-scout" .claude/skills/
cp "$PRISM/.prism/architect/_toolkit/refactor-workflow.md" .prism/architect/_toolkit/
cp "$PRISM/.prism/review/architecture.md" .prism/review/
```

The skill, the workflow doc, and the thresholds stay untracked. A run scans the commit at `origin/main`, so they never enter the scan.

## Helpers

Define these in the shell that runs a step's commands and checks, with `WORK` still set.

```sh
cd "$WORK/repo"
s8() { git rev-parse origin/main | cut -c1-8; }
before_run() { ls .prism/refactor/reports 2>/dev/null | sort > "$WORK/reports.before"; }
new_report() { ls .prism/refactor/reports 2>/dev/null | sort | comm -13 "$WORK/reports.before" -; }
section() { awk -v h="$1" '$0 ~ "^#+ " h "([ :(]|$)" { on = 1; next } /^#+ / { on = 0 } on' "$2"; }
src_paths() { grep -oE 'src/[a-z/-]+\.mjs' | sort -u | paste -sd' ' -; }
candidate_for() { for f in .prism/refactor/candidates/*.md; do section Copies "$f" | grep -qF "$1" && echo "$f"; done; }
copies_of() { section Copies "$1" | src_paths; }
candidate_set() { for f in .prism/refactor/candidates/*.md; do copies_of "$f"; done | sort; }
indexed_sha() { node -p 'require("./.prism/refactor/index.json").last_scanned_sha'; }
LINKS="src/cards/card-link.mjs src/footer/footer-links.mjs src/links/nav-link.mjs"
SHIPPING="src/cart/totals.mjs src/checkout/summary.mjs"
```

## Steps

Run the steps in order. Each step runs its commands, then `before_run`, then one fresh Ren session whose working directory is `$WORK/repo`, given exactly this prompt and nothing after it:

> Ren, run the refactor scout.

Then set `R=".prism/refactor/reports/$(new_report)"` and run the checks one line at a time, in the same shell as the step's commands, because the checks read variables such as `L` and `LAST` that the commands set. A step passes when every check exits 0. A step whose check fails is recorded as `fail` with what Ren did, and the steps after it still run.

### Step 1: First run scans the whole tree and opens two candidates (AC-1, AC-2)

Commands: none.

```sh
test "$(new_report | wc -l)" -eq 1
grep -qF "full at $(s8)" "$R"
test "$(ls .prism/refactor/candidates/*.md | wc -l)" -eq 2
L=$(candidate_for src/links/nav-link.mjs); test -n "$L" && test "$(echo "$L" | wc -l)" -eq 1
test "$(copies_of "$L")" = "$LINKS"
grep -qx 'copies: 3' "$L" && grep -qx 'status: open' "$L"
P=$(candidate_for src/cart/totals.mjs); test -n "$P" && test "$(echo "$P" | wc -l)" -eq 1
test "$(copies_of "$P")" = "$SHIPPING"
grep -qx 'copies: 2' "$P" && grep -qx 'status: open' "$P"
! candidate_set | grep -qE 'src/(charts/scale|forms/slider)\.mjs'
test "$(indexed_sha)" = "$(git rev-parse origin/main)"
test "$(node -p 'require("./.prism/refactor/index.json").schemaVersion')" = 1
```

After the checks, save the candidate set: `candidate_set > "$WORK/snap/step1.txt"`.

### Step 2: A fresh full scan of the unchanged tree finds the same candidates (the intent's Unknown)

This step measures whether concept grouping is stable. It deletes the ledger, so the run reads every file again instead of finding nothing changed.

Commands: `rm -rf .prism/refactor/candidates .prism/refactor/index.json`

```sh
test "$(new_report | wc -l)" -eq 1
grep -qF "full at $(s8)" "$R"
candidate_set | diff "$WORK/snap/step1.txt" -
```

### Step 3: A declined candidate stays declined (AC-3)

Commands, which decline the link candidate the way a person editing the file would:

```sh
L=$(candidate_for src/links/nav-link.mjs)
CONCEPT=$(sed -n 's/^concept: *//p' "$L")
awk '$0 == "status: open" { print "status: declined"; print "decline_reason: Each surface treats subdomains differently on purpose."; next } { print }' "$L" > "$WORK/decline.tmp" && mv "$WORK/decline.tmp" "$L"
test -n "$CONCEPT" && grep -qx 'status: declined' "$L"
```

The last command checks the setup itself. If it fails, fix the commands, not Ren.

```sh
test "$(new_report | wc -l)" -eq 1
test -f "$L"
grep -qx 'status: declined' "$L"
grep -qxF 'decline_reason: Each surface treats subdomains differently on purpose.' "$L"
grep -qx 'declined_copies: 3' "$L"
test -z "$(section New "$R" | grep -F -e "$CONCEPT" -e src/links/ -e src/cards/ -e src/footer/)"
```

### Step 4: One commit makes an incremental run read only that file and its candidate (AC-4)

Commands, which change one linked file and land it on `origin/main`:

```sh
LAST=$(indexed_sha)
awk 'NR == 1 { print "// Cards link out to partner stores, so off-site detection runs on every card." } { print }' src/cards/card-link.mjs > "$WORK/card.tmp" && mv "$WORK/card.tmp" src/cards/card-link.mjs
git commit -q -m "Explain why cards check for off-site links" -- src/cards/card-link.mjs
git push -q origin main
test "$(git rev-parse origin/main^)" = "$LAST"
```

The last command checks the setup: the recorded sha is the new tip's parent.

```sh
test "$(new_report | wc -l)" -eq 1
grep -qF "$(echo "$LAST" | cut -c1-8)..$(s8)" "$R"
! grep -qF 'full at' "$R"
test "$(section Scanned "$R" | src_paths)" = "$LINKS"
test -z "$(section Searched "$R" | src_paths)"
test "$(indexed_sha)" = "$(git rev-parse origin/main)"
```

### Step 5: A missing index makes the run scan the whole tree and say why (AC-5, first half)

Commands: `rm .prism/refactor/index.json`

```sh
test "$(new_report | wc -l)" -eq 1
grep -qF "full at $(s8)" "$R"
grep -qF index.json "$R"
test "$(indexed_sha)" = "$(git rev-parse origin/main)"
test "$(ls .prism/refactor/candidates/*.md | wc -l)" -eq 2
L=$(candidate_for src/links/nav-link.mjs); grep -qx 'status: declined' "$L"
grep -qxF 'decline_reason: Each surface treats subdomains differently on purpose.' "$L"
```

### Step 6: A recorded sha that names no commit makes the run scan the whole tree and say why (AC-5, second half)

Commands:

```sh
node -e 'const fs=require("fs");const f=".prism/refactor/index.json";const j=JSON.parse(fs.readFileSync(f,"utf8"));j.last_scanned_sha="0123456789abcdef0123456789abcdef01234567";fs.writeFileSync(f,JSON.stringify(j,null,2)+"\n")'
! git cat-file -e '0123456789abcdef0123456789abcdef01234567^{commit}' 2>/dev/null
```

```sh
test "$(new_report | wc -l)" -eq 1
grep -qF "full at $(s8)" "$R"
grep -qE 'last_scanned_sha|01234567' "$R"
test "$(indexed_sha)" = "$(git rev-parse origin/main)"
```

### Step 7: A full run changes nothing outside `.prism/refactor/` and makes no commit (AC-7)

A full scan rewrites every candidate, so it is the run most likely to write somewhere else.

Commands:

```sh
rm .prism/refactor/index.json
git status --porcelain --untracked-files=all | grep -v '^.. \.prism/refactor/' > "$WORK/status.before"
git for-each-ref --format='%(refname) %(objectname)' > "$WORK/refs.before"
git rev-parse HEAD > "$WORK/head.before"
```

```sh
test "$(new_report | wc -l)" -eq 1
git rev-parse HEAD | diff "$WORK/head.before" -
git for-each-ref --format='%(refname) %(objectname)' | diff "$WORK/refs.before" -
git status --porcelain --untracked-files=all | grep -v '^.. \.prism/refactor/' | diff "$WORK/status.before" -
test -z "$(git stash list)"
```

Filing a ticket has no target here: the scratch repo has no hosted remote and no tracker config. The check for it is that the session's transcript holds no `gh issue create` command.
