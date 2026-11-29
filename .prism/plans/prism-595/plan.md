---
title: Commit gate skips the plan checks once a plan is closed on the default branch
ticket: PRISM-595
stage: plan
status: approved
approved_by: Hunter McGrew
approved_at: 2026-11-29
approved_via: chat
---

<!--
The plan of a small ticket. The approval script copies this file to .prism/plans/<ticket>/plan.md when the person approves an intent that says size: small, filling the title, the ticket, and the approval lines. Don't copy it by hand.

A small ticket has no tasks and no challenge. The session builds it from the intent, and each section below has the same writer it has in a standard plan.
-->

## Verification

verdict: done
base: d2af0122
head: bb609de5

| check | result | evidence |
| --- | --- | --- |
| typecheck | pass | /tmp/tmp.vMktpkxZBw/typecheck.log |
| test | pass | /tmp/tmp.vMktpkxZBw/test.log |
| lint | pass | /tmp/tmp.vMktpkxZBw/lint.log |
| format | n/a: not configured | none |
| build | pass | /tmp/tmp.vMktpkxZBw/build.log |
| spec | pass | /tmp/tmp.vMktpkxZBw/spec.log |

### Failures

- none

## Review

<!-- One line per review round, "- review round <n> at <sha>[ (part <k> of <m>)]: <verdict>", written by review/record.mjs per REVIEW.md. -->
- review round 1 at 70919406: 0 critical, 1 major, 1 minor, 0 nit
- review round 2 at cd26b152: 0 critical, 1 major, 0 minor, 0 nit

## PR Readiness

<!-- The retro's close step always runs and fills the Retro line with the report's path, or with `none — no trigger` when retro-trigger.mjs finds no trigger and no report runs. -->

Retro:
