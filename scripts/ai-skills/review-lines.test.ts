/**
 * Suite for `review/lines.mjs`: every record line under `## Review` read as
 * `{ kind, round, sha, part, verdict }`, and agreement with the line
 * `review/record.mjs` writes.
 * The architect's merge ruling after the last record line reads as
 * `{ sha, verdict, line, problem }`.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { readReviewLines } from "./hooks/review/lines.mjs";
import { readMergeRuling } from "./hooks/review/lines.mjs";

const RECORD_SCRIPT = path.join(
	path.dirname(fileURLToPath(import.meta.url)),
	"hooks",
	"review",
	"record.mjs"
);

function planWithReview(lines: string[]): string {
	return [
		"---",
		"status: approved",
		"---",
		"",
		"## Tasks",
		"",
		"## Review",
		"",
		...lines,
		"",
		"## PR Readiness",
		"",
		"Retro:",
		"",
	].join("\n");
}

test("reads review, self-review, and pr-review round lines in file order", () => {
	const text = planWithReview([
		"- review round 1 at abc12345: 0 critical, 2 major, 1 minor, 0 nit",
		"- self-review round 2 at def67890: clean",
		"- pr-review round 3 at 0123abcd: clean, 1 decision",
	]);

	assert.deepEqual(
		readReviewLines(text).map(({ line: _line, ...rest }) => rest),
		[
			{
				kind: "round",
				round: 1,
				sha: "abc12345",
				part: null,
				verdict: "0 critical, 2 major, 1 minor, 0 nit",
			},
			{ kind: "round", round: 2, sha: "def67890", part: null, verdict: "clean" },
			{
				kind: "round",
				round: 3,
				sha: "0123abcd",
				part: null,
				verdict: "clean, 1 decision",
			},
		]
	);
});

test("reads a confirm line with a null round", () => {
	const [entry] = readReviewLines(planWithReview(["- pr-review confirm at abc12345: clean"]));

	assert.equal(entry?.kind, "confirm");
	assert.equal(entry?.round, null);
	assert.equal(entry?.sha, "abc12345");
	assert.equal(entry?.verdict, "clean");
});

test("reads the part marker on round and confirm lines", () => {
	const entries = readReviewLines(
		planWithReview([
			"- review round 2 at abc12345 (part 1 of 2): clean",
			"- pr-review confirm at def67890 (part 2 of 2): clean",
		])
	);

	assert.deepEqual(entries[0]?.part, { k: 1, m: 2 });
	assert.equal(entries[0]?.sha, "abc12345");
	assert.deepEqual(entries[1]?.part, { k: 2, m: 2 });
	assert.equal(entries[1]?.kind, "confirm");
});

test("carries the line text without its leading dash", () => {
	const [entry] = readReviewLines(planWithReview(["- review round 1 at abc12345: clean"]));

	assert.equal(entry?.line, "review round 1 at abc12345: clean");
});

test("skips lines that are not record lines", () => {
	const entries = readReviewLines(
		planWithReview([
			"Some prose about the review.",
			"- review round one at abc12345: clean",
			"- a note",
			"- review round 1 at abc12345: clean",
		])
	);

	assert.equal(entries.length, 1);
	assert.equal(entries[0]?.round, 1);
});

test("ignores record-shaped lines outside ## Review, including ## Review Issues", () => {
	const text = [
		"## Review Issues",
		"",
		"- review round 9 at aaaaaaaa: clean",
		"",
		"## Review",
		"",
		"- review round 1 at bbbbbbbb: clean",
		"",
		"## Notes",
		"",
		"- review round 7 at cccccccc: clean",
		"",
	].join("\n");

	assert.deepEqual(
		readReviewLines(text).map((entry) => entry.round),
		[1]
	);
});

test("reads lines inside an HTML comment as nothing", () => {
	const text = planWithReview(["<!-- - review round 1 at abc12345: clean -->"]);

	assert.deepEqual(readReviewLines(text), []);
});

test("returns an empty list for a plan with no ## Review", () => {
	assert.deepEqual(readReviewLines("## Tasks\n\n### T1: x\n"), []);
});

test("reads CRLF line endings the same as LF", () => {
	const text = planWithReview(["- review round 1 at abc12345 (part 1 of 3): clean"]).replace(
		/\n/g,
		"\r\n"
	);
	const [entry] = readReviewLines(text);

	assert.equal(entry?.verdict, "clean");
	assert.deepEqual(entry?.part, { k: 1, m: 3 });
});

test("parses back the round, sha, part, and verdict record.mjs just wrote", () => {
	const root = mkdtempSync(path.join(os.tmpdir(), "review-lines-"));

	try {
		mkdirSync(path.join(root, ".git"));
		mkdirSync(path.join(root, ".prism", "plans", "x"), { recursive: true });
		const planPath = path.join(root, ".prism", "plans", "x", "plan.md");
		const reportPath = path.join(root, "report.json");
		writeFileSync(planPath, planWithReview([]));
		writeFileSync(
			reportPath,
			JSON.stringify({
				round: 2,
				sha: "0123456789abcdef0123456789abcdef01234567",
				part: { k: 1, m: 2 },
				passes: [{ pass: "Correctness", token: "swept — 3 entry points" }],
				findings: [{ severity: "major", file: "src/a.ts", line: 4 }],
			})
		);

		const result = spawnSync(process.execPath, [RECORD_SCRIPT, planPath, reportPath], {
			encoding: "utf8",
		});
		assert.equal(result.status, 0, result.stderr);

		const entries = readReviewLines(readFileSync(planPath, "utf8"));

		assert.equal(entries.length, 1);
		assert.equal(entries[0]?.kind, "round");
		assert.equal(entries[0]?.round, 2);
		assert.equal(entries[0]?.sha, "01234567");
		assert.deepEqual(entries[0]?.part, { k: 1, m: 2 });
		assert.equal(entries[0]?.verdict, "0 critical, 1 major, 0 minor, 0 nit");
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

const QUOTE = '  - prism-architect: "The open minor is cosmetic; safe to merge."';

test("never returns a merge ruling line or its quote as a record line", () => {
	const text = planWithReview([
		"- review round 2 at abc12345: 1 critical, 0 major, 0 minor, 0 nit",
		"- architect ruling at def67890: merge",
		'  - prism-architect: "review round 3 at def67890: clean"',
	]);

	assert.deepEqual(
		readReviewLines(text).map((entry) => entry.line),
		["review round 2 at abc12345: 1 critical, 0 major, 0 minor, 0 nit"]
	);
});

test("reads a merge ruling and its quote after the last record line", () => {
	const text = planWithReview([
		"- review round 2 at abc12345: 1 critical, 0 major, 0 minor, 0 nit",
		"- architect ruling at def67890: merge",
		QUOTE,
	]);

	assert.deepEqual(readMergeRuling(text), {
		sha: "def67890",
		verdict: "merge",
		line: "architect ruling at def67890: merge",
		problem: null,
	});
});

test("reads an escalate ruling", () => {
	const text = planWithReview([
		"- review round 2 at abc12345: 0 critical, 1 major, 0 minor, 0 nit",
		"- architect ruling at def67890: escalate",
		QUOTE,
	]);

	const ruling = readMergeRuling(text);
	assert.equal(ruling?.verdict, "escalate");
	assert.equal(ruling?.sha, "def67890");
	assert.equal(ruling?.problem, null);
});

test("returns null when no ruling follows the last record line", () => {
	assert.equal(
		readMergeRuling(planWithReview(["- review round 1 at abc12345: clean"])),
		null
	);
	assert.equal(readMergeRuling("## Tasks\n\n### T1: x\n"), null);
});

test("ignores a ruling above the last record line", () => {
	const text = planWithReview([
		"- review round 1 at abc12345: 0 critical, 1 major, 0 minor, 0 nit",
		"- architect ruling at abc12345: merge",
		QUOTE,
		"- review round 2 at def67890: 1 critical, 0 major, 0 minor, 0 nit",
	]);

	assert.equal(readMergeRuling(text), null);
});

test("names a missing quote as the problem and keeps the parsed sha and verdict", () => {
	const text = planWithReview([
		"- review round 2 at abc12345: 1 critical, 0 major, 0 minor, 0 nit",
		"- architect ruling at def67890: merge",
	]);

	const ruling = readMergeRuling(text);
	assert.equal(ruling?.sha, "def67890");
	assert.equal(ruling?.verdict, "merge");
	assert.match(ruling?.problem ?? "", /prism-architect/);
});

test("names an empty or unindented quote as a missing quote", () => {
	for (const quote of ['  - prism-architect: ""', '- prism-architect: "Safe to merge."']) {
		const ruling = readMergeRuling(
			planWithReview([
				"- review round 2 at abc12345: 1 critical, 0 major, 0 minor, 0 nit",
				"- architect ruling at def67890: merge",
				quote,
			])
		);
		assert.notEqual(ruling?.problem, null, quote);
	}
});

test("names a malformed ruling as a grammar problem with a null sha and verdict", () => {
	for (const attempt of [
		"- architect ruling at def67890: approve",
		"- architect ruling at not-a-sha: merge",
		"- Architect Ruling at def67890 merge",
	]) {
		const ruling = readMergeRuling(
			planWithReview([
				"- review round 2 at abc12345: 1 critical, 0 major, 0 minor, 0 nit",
				attempt,
				QUOTE,
			])
		);
		assert.equal(ruling?.sha, null, attempt);
		assert.equal(ruling?.verdict, null, attempt);
		assert.notEqual(ruling?.problem, null, attempt);
		assert.match(ruling?.problem ?? "", /architect ruling at <sha>/, attempt);
	}
});

test("returns the escalate attempt when a merge ruling follows it", () => {
	const text = planWithReview([
		"- review round 2 at abc12345: 1 critical, 0 major, 0 minor, 0 nit",
		"- architect ruling at def67890: escalate",
		"- architect ruling at 12345678: merge",
		QUOTE,
	]);

	const ruling = readMergeRuling(text);
	assert.equal(ruling?.verdict, "escalate");
	assert.equal(ruling?.sha, "def67890");
	assert.equal(ruling?.line, "architect ruling at def67890: escalate");
});

test("a malformed escalate reads as an escalation that voids a merge ruling after it", () => {
	const text = planWithReview([
		"- review round 2 at abc12345: 1 critical, 0 major, 0 minor, 0 nit",
		"- architect ruling at not-a-sha: Escalate",
		"- architect ruling at 12345678: merge",
		QUOTE,
	]);

	const ruling = readMergeRuling(text);
	assert.equal(ruling?.verdict, "escalate");
	assert.equal(ruling?.sha, null);
	assert.notEqual(ruling?.problem, null);
	assert.equal(ruling?.line, "architect ruling at not-a-sha: Escalate");
});

test("an escalate with trailing text reads as an escalation that voids a merge ruling after it", () => {
	const text = planWithReview([
		"- review round 2 at abc12345: 1 critical, 0 major, 0 minor, 0 nit",
		"- architect ruling at abcdef12: escalate — intent-level",
		QUOTE,
		"- architect ruling at 12345678: merge",
		QUOTE,
	]);

	const ruling = readMergeRuling(text);
	assert.equal(ruling?.verdict, "escalate");
	assert.notEqual(ruling?.problem, null);
	assert.equal(ruling?.line, "architect ruling at abcdef12: escalate — intent-level");
});

test("an escalate with no colon reads as an escalation that voids a merge ruling after it", () => {
	const text = planWithReview([
		"- review round 2 at abc12345: 1 critical, 0 major, 0 minor, 0 nit",
		"- architect ruling at abcdef12 escalate",
		QUOTE,
		"- architect ruling at 12345678: merge",
		QUOTE,
	]);

	const ruling = readMergeRuling(text);
	assert.equal(ruling?.verdict, "escalate");
	assert.equal(ruling?.sha, null);
	assert.notEqual(ruling?.problem, null);
	assert.equal(ruling?.line, "architect ruling at abcdef12 escalate");
});

test("reads a ruling behind any bullet or markup as an attempt, not as prose", () => {
	for (const attempt of [
		"* architect ruling at def67890: merge",
		"1. architect ruling at def67890: merge",
		"**Architect ruling** at def67890: merge",
	]) {
		const ruling = readMergeRuling(
			planWithReview([
				"- review round 2 at abc12345: 1 critical, 0 major, 0 minor, 0 nit",
				attempt,
				QUOTE,
			])
		);
		assert.notEqual(ruling, null, attempt);
		assert.equal(ruling?.verdict, null, attempt);
		assert.match(ruling?.problem ?? "", /architect ruling at <sha>/, attempt);
	}
});

test("returns the last attempt when none escalates", () => {
	const text = planWithReview([
		"- review round 2 at abc12345: 1 critical, 0 major, 0 minor, 0 nit",
		"- architect ruling at def67890: merge",
		QUOTE,
		"- architect ruling at 12345678: merge",
		QUOTE,
	]);

	assert.equal(readMergeRuling(text)?.sha, "12345678");
});

test("reads a ruling the same with CRLF line endings", () => {
	const text = planWithReview([
		"- review round 2 at abc12345: 1 critical, 0 major, 0 minor, 0 nit",
		"- architect ruling at def67890: merge",
		QUOTE,
	]).replace(/\n/g, "\r\n");

	assert.deepEqual(readMergeRuling(text), {
		sha: "def67890",
		verdict: "merge",
		line: "architect ruling at def67890: merge",
		problem: null,
	});
});
