/**
 * Suite for `verify/record.mjs`: the `## Verification` section and the
 * `evidence.md` it writes from a verify run's report, the `catching` row it
 * derives, the records it carries, the bytes it leaves alone, and the exits
 * that write nothing.
 */
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
	chmodSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	realpathSync,
	writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { parseEvidence } from "./hooks/verify/evidence.mjs";

const HOOK_DIR = path.join(
	path.dirname(fileURLToPath(import.meta.url)),
	"hooks",
	"verify"
);

const SCRIPT = path.join(HOOK_DIR, "record.mjs");

const CHECK_REPORT = path.join(HOOK_DIR, "check-report.mjs");

const CATCHING_SCRIPT = path.join(HOOK_DIR, "catching.mjs");

const BEFORE_SECTION = "---\nstatus: approved\n---\n\n## Tasks\n\n";

const AFTER_SECTION = "## Review\n\n- review round 1 at abc12345: clean\n";

const PLAN_WITH_SECTION = `${BEFORE_SECTION}## Verification\n\nold line\n\n${AFTER_SECTION}`;

const PLAN_WITHOUT_SECTION = `${BEFORE_SECTION}${AFTER_SECTION}`;

const FULL_HEAD = "1a2b3c4d5e6f708192a3b4c5d6e7f80912a3b4c5";

const DONE_REPORT = {
	verdict: "done",
	base: "8c53b07a",
	head: "1a2b3c4d",
	blocked: [],
	rows: [
		{ check: "typecheck", result: "fail", evidence: "/tmp/verify/typecheck.log" },
		{ check: "lint", result: "pass", evidence: "/tmp/verify/lint.log" },
	],
	failures: [{ check: "typecheck", file: "scripts/lib/parse.ts", line: 42 }],
	records: [],
};

const CATCHING_PASS = {
	base: "8c53b07a",
	head: FULL_HEAD,
	result: "pass",
	why: null,
	control: null,
	files: [],
};

function doneSection(catchingPath: string) {
	return [
		"",
		"verdict: done",
		"base: 8c53b07a",
		"head: 1a2b3c4d",
		"",
		"| check | result | evidence |",
		"| --- | --- | --- |",
		"| typecheck | fail | /tmp/verify/typecheck.log |",
		"| lint | pass | /tmp/verify/lint.log |",
		`| catching | pass | ${catchingPath} |`,
		"",
		"### Failures",
		"",
		"- typecheck: scripts/lib/parse.ts:42",
	].join("\n");
}

/**
 * A scratch folder outside any repo holding the plan, the report, and a
 * catching file. An object report that names no `catching` and holds no
 * `catching` row gets the catching file's path.
 */
function makeScratch(plan: string, report: unknown, catching: unknown = CATCHING_PASS) {
	const dir = mkdtempSync(path.join(os.tmpdir(), "verify-record-"));
	const planPath = path.join(dir, "plan.md");
	const reportPath = path.join(dir, "report.json");
	const catchingPath = path.join(dir, "catching.json");

	writeFileSync(planPath, plan);
	writeFileSync(catchingPath, JSON.stringify(catching));

	const named =
		typeof report === "object" &&
		report !== null &&
		!("catching" in report) &&
		!(report as { rows?: { check?: string }[] }).rows?.some?.((row) => row.check === "catching")
			? { ...report, catching: catchingPath }
			: report;

	writeFileSync(reportPath, typeof named === "string" ? named : JSON.stringify(named));

	return { dir, planPath, reportPath, catchingPath, evidencePath: path.join(dir, "evidence.md") };
}

function run(script: string, args: string[]) {
	return spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });
}

function writeJson(value: unknown) {
	const file = path.join(mkdtempSync(path.join(os.tmpdir(), "verify-record-json-")), "data.json");

	writeFileSync(file, JSON.stringify(value));

	return file;
}

const CRITERIA_PLAN = (notes = "", criteria = TWO_CRITERIA) =>
	`---\nstatus: approved\n---\n\n## Acceptance Criteria\n\n${criteria}\n## Notes\n\n${notes}\n\n## Verification\n\n## Review\n`;

const TWO_CRITERIA = [
	"- [ ] **AC-1** Given a test, Then it runs",
	"  - Evidence (machine, test): the suite passes",
	"- [ ] **AC-2** Given a log, Then it shows",
	"  - Evidence (machine, log): grep finds it",
	"- [ ] **AC-3** Given a screen, Then it renders",
	"  - Evidence (human, capture): a screenshot",
	"",
].join("\n");

/** A git repo holding `.prism/plans/x/plan.md`, `src/a.ts`, `a.test.ts`, and `extraFiles`, committed once. */
function makeRepo(planText: string, extraFiles: string[] = []) {
	const root = realpathSync(mkdtempSync(path.join(os.tmpdir(), "verify-record-repo-")));
	const folder = path.join(root, ".prism", "plans", "x");
	const planPath = path.join(folder, "plan.md");
	const git = (...args: string[]) =>
		execFileSync(
			"git",
			["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...args],
			{ cwd: root, encoding: "utf8" }
		).trim();

	git("init", "-q", "-b", "main");
	mkdirSync(folder, { recursive: true });
	mkdirSync(path.join(root, "src"));
	writeFileSync(planPath, planText);
	writeFileSync(path.join(root, "src", "a.ts"), "export const a = 1;\n");
	for (const file of ["a.test.ts", ...extraFiles]) writeFileSync(path.join(root, file), "// test\n");

	const commit = (message: string) => {
		git("add", "--all");
		git("commit", "-q", "-m", message);

		return git("rev-parse", "HEAD");
	};

	const first = commit("initial");

	return { root, folder, planPath, evidencePath: path.join(folder, "evidence.md"), git, commit, first };
}

function repoReport(head: string, extra: object = {}) {
	return {
		verdict: "done",
		base: head,
		head,
		blocked: [],
		rows: [{ check: "lint", result: "pass", evidence: "/tmp/verify/lint.log" }],
		failures: [],
		records: [],
		...extra,
	};
}

const CARRIED_CATCHING_ROW = { check: "catching", result: "pass", evidence: "/tmp/verify/catching.json" };

function withCarriedCatching(head: string, extra: object = {}) {
	return repoReport(head, {
		rows: [{ check: "lint", result: "pass", evidence: "/tmp/verify/lint.log" }, CARRIED_CATCHING_ROW],
		...extra,
	});
}

function catchingAt(head: string, extra: object = {}) {
	return writeJson({ ...CATCHING_PASS, base: head, head, ...extra });
}

function readRows(evidencePath: string) {
	return Object.fromEntries(parseEvidence(readFileSync(evidencePath, "utf8")).rows.map((row) => [row.criterion, row]));
}

// --- The section ---

test("writes a done report that check-report passes", () => {
	const { planPath, reportPath, catchingPath } = makeScratch(PLAN_WITH_SECTION, DONE_REPORT);

	const result = run(SCRIPT, [planPath, reportPath]);

	assert.equal(result.status, 0, result.stderr);
	assert.equal(
		readFileSync(planPath, "utf8"),
		`${BEFORE_SECTION}## Verification\n${doneSection(catchingPath)}\n\n${AFTER_SECTION}`
	);
	assert.equal(run(CHECK_REPORT, [planPath]).status, 0);
});

test("writes a blocked report that check-report fails only on its blocked lines", () => {
	const { planPath, reportPath } = makeScratch(PLAN_WITH_SECTION, {
		verdict: "blocked",
		base: "8c53b07a",
		head: "1a2b3c4d",
		blocked: [{ check: "lint", why: "the linter needs network access" }],
		rows: [
			{ check: "typecheck", result: "pass", evidence: "/tmp/verify/typecheck.log" },
			{ check: "lint", result: "n/a: blocked", evidence: "/tmp/verify/lint.log" },
		],
		failures: [],
		records: [],
	});

	const result = run(SCRIPT, [planPath, reportPath]);

	assert.equal(result.status, 0, result.stderr);
	assert.match(
		readFileSync(planPath, "utf8"),
		/\nblocked: lint: the linter needs network access\n/
	);

	const check = run(CHECK_REPORT, [planPath]);
	const lines = check.stdout.split("\n").filter((line) => line !== "");

	assert.equal(check.status, 1);
	assert.ok(lines.length > 0);
	for (const line of lines) {
		assert.ok(line.startsWith("verdict is blocked: "), line);
	}
});

test("adds the heading at the end of a plan with none", () => {
	const { planPath, reportPath, catchingPath } = makeScratch(PLAN_WITHOUT_SECTION, DONE_REPORT);

	const result = run(SCRIPT, [planPath, reportPath]);

	assert.equal(result.status, 0, result.stderr);
	assert.equal(
		readFileSync(planPath, "utf8"),
		`${PLAN_WITHOUT_SECTION.trimEnd()}\n\n## Verification\n${doneSection(catchingPath)}\n`
	);
});

test("writes - none when there are no failures, and trims base and head", () => {
	const { planPath, reportPath } = makeScratch(PLAN_WITH_SECTION, {
		...DONE_REPORT,
		base: " 8c53b07a ",
		head: "1a2b3c4d\n",
		rows: [{ check: "lint", result: "pass", evidence: "/tmp/verify/lint.log" }],
		failures: [],
	});

	const result = run(SCRIPT, [planPath, reportPath]);
	const text = readFileSync(planPath, "utf8");

	assert.equal(result.status, 0, result.stderr);
	assert.match(text, /\nbase: 8c53b07a\nhead: 1a2b3c4d\n/);
	assert.match(text, /### Failures\n\n- none\n\n## Review/);
	assert.equal(run(CHECK_REPORT, [planPath]).status, 0);
});

test("rejects a malformed report with exit 2 and writes nothing", () => {
	const row = (overrides: object) => ({
		...DONE_REPORT,
		rows: [{ check: "lint", result: "pass", evidence: "/tmp/l.log", ...overrides }],
		failures: [],
	});
	const failure = (overrides: object) => ({
		...DONE_REPORT,
		failures: [{ check: "typecheck", file: "a.ts", ...overrides }],
	});
	const { base: _base, ...withoutBase } = DONE_REPORT;
	const { records: _records, ...withoutRecords } = DONE_REPORT;

	const cases: [string, unknown][] = [
		["invalid JSON", "{ not json"],
		["base missing", withoutBase],
		["base not hex", { ...DONE_REPORT, base: "xyz" }],
		["rows empty", { ...DONE_REPORT, rows: [], failures: [] }],
		["rows not an array", { ...DONE_REPORT, rows: "typecheck" }],
		["result passed", row({ result: "passed" })],
		["cell holding a pipe", row({ evidence: "a | b" })],
		["cell holding a newline", row({ evidence: "a\nb" })],
		["whitespace-only check", row({ check: "   " })],
		["check named like the header", row({ check: "Check" })],
		["check named like a separator", row({ check: "---" })],
		["check named like an aligned separator", row({ check: ":-:" })],
		["failure file holding a space", failure({ file: "a b.ts" })],
		["line 0", failure({ line: 0 })],
		["line 1.5", failure({ line: 1.5 })],
		["failure with no fail row", failure({ check: "lint" })],
		["blocked verdict with no blocked entries", { ...DONE_REPORT, verdict: "blocked" }],
		[
			"done verdict with a blocked entry",
			{ ...DONE_REPORT, blocked: [{ check: "lint", why: "offline" }] },
		],
		["unknown verdict", { ...DONE_REPORT, verdict: "maybe" }],
		["records missing", withoutRecords],
		["records not an array", { ...DONE_REPORT, records: "AC-1" }],
		["a record that is not an object", { ...DONE_REPORT, records: ["AC-1"] }],
		["catching not a string", { ...DONE_REPORT, catching: 7 }],
		[
			"a catching file and a catching row",
			{ ...DONE_REPORT, catching: "/tmp/c.json", rows: [...DONE_REPORT.rows, CARRIED_CATCHING_ROW] },
		],
		["neither a catching file nor a catching row", { ...DONE_REPORT, catching: undefined }],
		["a carried catching row outside any repo", { ...DONE_REPORT, rows: [...DONE_REPORT.rows, CARRIED_CATCHING_ROW] }],
	];

	for (const [name, report] of cases) {
		const { planPath, reportPath, evidencePath } = makeScratch(PLAN_WITH_SECTION, report);

		const result = run(SCRIPT, [planPath, reportPath]);

		assert.equal(result.status, 2, `${name}: ${result.stderr}`);
		assert.match(result.stderr, /record:/, name);
		assert.equal(readFileSync(planPath, "utf8"), PLAN_WITH_SECTION, name);
		assert.equal(existsSync(evidencePath), false, name);
	}
});

test("a missing argument, an unreadable plan, and an unreadable report exit 2", () => {
	const { dir, planPath, reportPath } = makeScratch(PLAN_WITH_SECTION, DONE_REPORT);
	const missing = path.join(dir, "missing");

	assert.equal(run(SCRIPT, []).status, 2);
	assert.equal(run(SCRIPT, [planPath]).status, 2);
	assert.equal(run(SCRIPT, [missing, reportPath]).status, 2);
	assert.equal(run(SCRIPT, [planPath, missing]).status, 2);
	assert.equal(readFileSync(planPath, "utf8"), PLAN_WITH_SECTION);
});

test("an unwritable plan exits 2 naming the plan, and evidence.md stays written", { skip: process.getuid?.() === 0 }, () => {
	const { planPath, reportPath, evidencePath } = makeScratch(PLAN_WITH_SECTION, DONE_REPORT);

	chmodSync(planPath, 0o444);

	const result = run(SCRIPT, [planPath, reportPath]);

	chmodSync(planPath, 0o644);
	assert.equal(result.status, 2, result.stderr);
	assert.ok(result.stderr.includes(planPath), result.stderr);
	assert.equal(readFileSync(planPath, "utf8"), PLAN_WITH_SECTION);
	assert.equal(existsSync(evidencePath), true);
});

test("a second run on a plan ending in its Verification section writes the same bytes", () => {
	const { planPath, reportPath, catchingPath } = makeScratch(
		`${BEFORE_SECTION}## Verification\n\nold line\n`,
		DONE_REPORT
	);

	assert.equal(run(SCRIPT, [planPath, reportPath]).status, 0);
	const first = readFileSync(planPath, "utf8");

	assert.equal(run(SCRIPT, [planPath, reportPath]).status, 0);
	const second = readFileSync(planPath, "utf8");

	assert.equal(second, first);
	assert.equal(second, `${BEFORE_SECTION}## Verification\n${doneSection(catchingPath)}\n`);
	assert.equal(second.match(/^## Verification$/gm)?.length, 1);
	assert.equal(run(CHECK_REPORT, [planPath]).status, 0);
});

test("writes a failure with no line as check and file alone", () => {
	const { planPath, reportPath } = makeScratch(PLAN_WITH_SECTION, {
		...DONE_REPORT,
		failures: [{ check: "typecheck", file: "a.ts" }],
	});

	assert.equal(run(SCRIPT, [planPath, reportPath]).status, 0);
	assert.ok(readFileSync(planPath, "utf8").includes("\n- typecheck: a.ts\n"));
	assert.equal(run(CHECK_REPORT, [planPath]).status, 0);
});

// --- The catching row ---

test("an enforced file that misses its mode makes the catching row fail with one Failures line per miss", () => {
	const { planPath, reportPath, catchingPath } = makeScratch(
		PLAN_WITH_SECTION,
		{ ...DONE_REPORT, rows: [{ check: "lint", result: "pass", evidence: "/tmp/l.log" }], failures: [] },
		{
			...CATCHING_PASS,
			result: "fail",
			why: "a.test.ts passes on base; c.test.ts catches",
			files: [
				{ file: "a.test.ts", enforce: "catch", outcome: "passes-on-base" },
				{ file: "b.test.ts", enforce: "preserve", outcome: "passes-on-base" },
				{ file: "c.test.ts", enforce: "preserve", outcome: "catches" },
				{ file: "d.test.ts", enforce: null, outcome: "fails-at-head" },
			],
		}
	);

	const result = run(SCRIPT, [planPath, reportPath]);
	const text = readFileSync(planPath, "utf8");

	assert.equal(result.status, 0, result.stderr);
	assert.ok(text.includes(`\n| catching | fail | ${catchingPath} |\n`), text);
	assert.match(text, /### Failures\n\n- catching: a\.test\.ts\n- catching: c\.test\.ts\n\n## Review/);
	assert.equal(run(CHECK_REPORT, [planPath]).status, 0);
});

test("on a fail run, an enforced file that is blocked or never ran gets no Failures line", () => {
	const { planPath, reportPath } = makeScratch(
		PLAN_WITH_SECTION,
		{ ...DONE_REPORT, rows: [{ check: "lint", result: "pass", evidence: "/tmp/l.log" }], failures: [] },
		{
			...CATCHING_PASS,
			result: "fail",
			why: "a.test.ts passes on base",
			files: [
				{ file: "a.test.ts", enforce: "catch", outcome: "passes-on-base" },
				{ file: "tests/slow.test.mjs", enforce: "catch", outcome: "blocked" },
				{ file: "tests/kept.test.mjs", enforce: "preserve", outcome: "blocked" },
				{ file: "tests/unrun.test.mjs", enforce: "catch", outcome: null },
			],
		}
	);

	const result = run(SCRIPT, [planPath, reportPath]);
	const text = readFileSync(planPath, "utf8");

	assert.equal(result.status, 0, result.stderr);
	assert.match(text, /### Failures\n\n- catching: a\.test\.ts\n\n## Review/);
	assert.ok(!text.includes("- catching: tests/"), text);
	assert.equal(run(CHECK_REPORT, [planPath]).status, 0);
});

test("a blocked catching file, or one holding an exit-2 error, makes the row n/a: blocked with a blocked line", () => {
	const cases: [string, object, string][] = [
		["blocked", { ...CATCHING_PASS, result: "blocked", why: "the control a.test.ts fails on base" }, "the control a.test.ts fails on base"],
		["exit 2", { head: FULL_HEAD, error: "catching: a config that doesn't parse" }, "catching: a config that doesn't parse"],
	];

	for (const [name, catching, why] of cases) {
		const { planPath, reportPath, catchingPath } = makeScratch(
			PLAN_WITH_SECTION,
			{ ...DONE_REPORT, verdict: "blocked" },
			catching
		);

		const result = run(SCRIPT, [planPath, reportPath]);
		const text = readFileSync(planPath, "utf8");

		assert.equal(result.status, 0, `${name}: ${result.stderr}`);
		assert.ok(text.includes(`\n| catching | n/a: blocked | ${catchingPath} |\n`), name);
		assert.ok(text.includes(`\nblocked: catching: ${why}\n`), name);
	}
});

test("a blocked catching file under a done verdict is refused", () => {
	const { planPath, reportPath } = makeScratch(PLAN_WITH_SECTION, DONE_REPORT, {
		...CATCHING_PASS,
		result: "blocked",
		why: "testFileCommand is unset",
	});

	const result = run(SCRIPT, [planPath, reportPath]);

	assert.equal(result.status, 2, result.stderr);
	assert.equal(readFileSync(planPath, "utf8"), PLAN_WITH_SECTION);
});

test("a | in the catching why becomes / in the blocked line and in a blocked test record's note", () => {
	const repo = makeRepo(CRITERIA_PLAN());
	const report = writeJson(
		repoReport(repo.first, {
			verdict: "blocked",
			catching: catchingAt(repo.first, {
				result: "blocked",
				why: "a.test.ts timed out | killed",
				files: [{ file: "a.test.ts", enforce: "catch", outcome: "blocked" }],
			}),
			records: [{ criterion: "AC-1", artifact: "a.test.ts" }],
		})
	);

	const result = run(SCRIPT, [repo.planPath, report]);

	assert.equal(result.status, 0, result.stderr);
	assert.ok(readFileSync(repo.planPath, "utf8").includes("\nblocked: catching: a.test.ts timed out / killed\n"));
	assert.equal(readRows(repo.evidencePath)["AC-1"]?.note, "a.test.ts timed out / killed");
});

test("a missed file whose path holds whitespace is refused naming catching.mjs, and the plan is unchanged", () => {
	const { planPath, reportPath } = makeScratch(
		PLAN_WITH_SECTION,
		{ ...DONE_REPORT, rows: [{ check: "lint", result: "pass", evidence: "/tmp/l.log" }], failures: [] },
		{
			...CATCHING_PASS,
			result: "fail",
			why: "my tests/a.test.ts passes on base",
			files: [{ file: "my tests/a.test.ts", enforce: "catch", outcome: "passes-on-base" }],
		}
	);

	const result = run(SCRIPT, [planPath, reportPath]);

	assert.equal(result.status, 2, result.stderr);
	assert.match(result.stderr, /catching\.mjs/);
	assert.match(result.stderr, /my tests\/a\.test\.ts/);
	assert.equal(readFileSync(planPath, "utf8"), PLAN_WITH_SECTION);
});

test("an n/a catching result is recorded as given", () => {
	const { planPath, reportPath, catchingPath } = makeScratch(PLAN_WITH_SECTION, DONE_REPORT, {
		...CATCHING_PASS,
		result: "n/a: no new or changed test files",
	});

	assert.equal(run(SCRIPT, [planPath, reportPath]).status, 0);
	assert.ok(
		readFileSync(planPath, "utf8").includes(`\n| catching | n/a: no new or changed test files | ${catchingPath} |\n`)
	);
});

test("a catching file whose head differs from the report's is refused, and neither file changes", () => {
	const { planPath, reportPath, evidencePath } = makeScratch(PLAN_WITH_SECTION, DONE_REPORT, {
		...CATCHING_PASS,
		head: "ffffffffffffffffffffffffffffffffffffffff",
	});

	writeFileSync(evidencePath, "old evidence\n");

	const result = run(SCRIPT, [planPath, reportPath]);

	assert.equal(result.status, 2, result.stderr);
	assert.match(result.stderr, /ffffffff/);
	assert.match(result.stderr, /1a2b3c4d/);
	assert.equal(readFileSync(planPath, "utf8"), PLAN_WITH_SECTION);
	assert.equal(readFileSync(evidencePath, "utf8"), "old evidence\n");
});

// --- evidence.md ---

test("one run writes the section and evidence.md, with every filled row at the report's head", () => {
	const repo = makeRepo(CRITERIA_PLAN());
	const report = writeJson(
		repoReport(repo.first, {
			catching: catchingAt(repo.first),
			records: [
				{ criterion: "AC-1", artifact: "a.test.ts", result: "weak" },
				{ criterion: "AC-2", artifact: "src/a.ts", result: "pass", note: "matched" },
			],
		})
	);

	const first = run(SCRIPT, [repo.planPath, report]);

	assert.equal(first.status, 0, first.stderr);
	const evidence = parseEvidence(readFileSync(repo.evidencePath, "utf8"));

	assert.equal(evidence.head, repo.first);
	assert.deepEqual(
		evidence.rows.map((row) => [row.criterion, row.kind, row.artifact, row.head, row.result]),
		[
			["AC-1", "test", "a.test.ts", repo.first, "weak"],
			["AC-2", "log", "src/a.ts", repo.first, "pass"],
		]
	);
	assert.match(readFileSync(repo.planPath, "utf8"), new RegExp(`\nhead: ${repo.first}\n`));

	const second = run(SCRIPT, [repo.planPath, report]);

	assert.equal(second.status, 0, second.stderr);
	assert.deepEqual(
		parseEvidence(readFileSync(repo.evidencePath, "utf8")).rows.map((row) => row.criterion),
		["AC-1", "AC-2"]
	);
});

test("a record evidence.md refuses writes neither file", () => {
	const repo = makeRepo(CRITERIA_PLAN());
	const planBefore = readFileSync(repo.planPath, "utf8");

	writeFileSync(repo.evidencePath, "old evidence\n");

	for (const records of [
		[{ criterion: "AC-9", artifact: "a.test.ts", result: "weak" }],
		[{ criterion: "AC-2", artifact: "missing.ts", result: "pass" }],
		[{ criterion: "AC-2", artifact: "/etc/hosts", result: "pass" }],
	]) {
		const report = writeJson(repoReport(repo.first, { catching: catchingAt(repo.first), records }));

		const result = run(SCRIPT, [repo.planPath, report]);

		assert.equal(result.status, 2, result.stderr);
		assert.equal(readFileSync(repo.planPath, "utf8"), planBefore);
		assert.equal(readFileSync(repo.evidencePath, "utf8"), "old evidence\n");
	}
});

test("a folder with a Verification section and no evidence.md gets one, and a legacy kind-none record reads pass", () => {
	const legacy = [
		"- [ ] **AC-1** Given a log, Then it shows",
		"  - Evidence (machine): grep finds it",
		"",
	].join("\n");
	const repo = makeRepo(CRITERIA_PLAN("", legacy).replace("## Verification\n", "## Verification\n\nverdict: done\n"));
	const report = writeJson(
		repoReport(repo.first, {
			catching: catchingAt(repo.first),
			records: [{ criterion: "AC-1", artifact: "src/a.ts", result: "pass" }],
		})
	);

	const result = run(SCRIPT, [repo.planPath, report]);

	assert.equal(result.status, 0, result.stderr);
	const row = readRows(repo.evidencePath)["AC-1"];

	assert.equal(row?.kind, "none");
	assert.equal(row?.result, "pass");
});

// --- Test records ---

test("a test record listed with an outcome takes its result from the Test records table", () => {
	const ids = [1, 2, 3, 4, 5, 6, 7];
	const criteria = ids
		.map((n) => `- [ ] **AC-${n}** Given test ${n}, Then it runs\n  - Evidence (machine, test): t${n} passes\n`)
		.join("");
	const repo = makeRepo(CRITERIA_PLAN("", criteria), ids.map((n) => `t${n}.test.ts`));
	const files = [
		{ file: "t1.test.ts", enforce: "preserve", outcome: "catches" },
		{ file: "t2.test.ts", enforce: "catch", outcome: "catches" },
		{ file: "t3.test.ts", enforce: "preserve", outcome: "passes-on-base" },
		{ file: "t4.test.ts", enforce: null, outcome: "passes-on-base" },
		{ file: "t5.test.ts", enforce: "preserve", outcome: "fails-at-head" },
		{ file: "t6.test.ts", enforce: null, outcome: "fails-at-head" },
		{ file: "t7.test.ts", enforce: "catch", outcome: "blocked" },
	];
	const report = writeJson(
		repoReport(repo.first, {
			verdict: "blocked",
			catching: catchingAt(repo.first, { result: "blocked", why: "t7.test.ts timed out", files }),
			records: ids.map((n) => ({ criterion: `AC-${n}`, artifact: `t${n}.test.ts` })),
		})
	);

	const result = run(SCRIPT, [repo.planPath, report]);

	assert.equal(result.status, 0, result.stderr);
	const rows = readRows(repo.evidencePath);

	assert.deepEqual(
		ids.map((n) => [rows[`AC-${n}`]?.result, rows[`AC-${n}`]?.artifact, rows[`AC-${n}`]?.note]),
		[
			["fail", "t1.test.ts", "catches"],
			["pass", "t2.test.ts", "catches"],
			["pass", "t3.test.ts", "passes-on-base"],
			["weak", "t4.test.ts", "passes-on-base"],
			["fail", "t5.test.ts", "fails-at-head"],
			["fail", "t6.test.ts", "fails-at-head"],
			["missing", "none", "t7.test.ts timed out"],
		]
	);
});

test("a result given for a listed test record, and pass on a test record with no outcome, are refused", () => {
	const repo = makeRepo(CRITERIA_PLAN());
	const listed = catchingAt(repo.first, {
		files: [{ file: "a.test.ts", enforce: null, outcome: "passes-on-base" }],
	});

	for (const [catching, record] of [
		[listed, { criterion: "AC-1", artifact: "a.test.ts", result: "weak" }],
		[catchingAt(repo.first), { criterion: "AC-1", artifact: "a.test.ts", result: "pass" }],
	] as const) {
		const result = run(SCRIPT, [repo.planPath, writeJson(repoReport(repo.first, { catching, records: [record] }))]);

		assert.equal(result.status, 2, result.stderr);
		assert.match(result.stderr, /AC-1/);
		assert.equal(existsSync(repo.evidencePath), false);
	}

	const weak = run(SCRIPT, [
		repo.planPath,
		writeJson(
			repoReport(repo.first, {
				catching: catchingAt(repo.first),
				records: [{ criterion: "AC-1", artifact: "a.test.ts", result: "weak" }],
			})
		),
	]);

	assert.equal(weak.status, 0, weak.stderr);
	assert.equal(readRows(repo.evidencePath)["AC-1"]?.result, "weak");
});

// --- Carry ---

/** A repo verified once at its first commit, with that run committed the way verify commits it. */
function verifiedRepo(notes = "") {
	const repo = makeRepo(CRITERIA_PLAN(notes));
	const report = writeJson(
		repoReport(repo.first, {
			catching: catchingAt(repo.first),
			records: [
				{ criterion: "AC-1", artifact: "a.test.ts", result: "weak" },
				{ criterion: "AC-2", artifact: "src/a.ts", result: "pass", note: "matched" },
			],
		})
	);
	const result = run(SCRIPT, [repo.planPath, report]);

	assert.equal(result.status, 0, result.stderr);

	return { ...repo, verified: repo.commit("plan: record verification") };
}

test("after a plan-only commit outside the markers, every row carries with its own head", () => {
	const repo = verifiedRepo();

	writeFileSync(repo.planPath, readFileSync(repo.planPath, "utf8").replace("## Notes\n", "## Notes\n\nA note.\n"));
	const head = repo.commit("plan: add a note");

	const result = run(SCRIPT, [repo.planPath, writeJson(withCarriedCatching(head))]);

	assert.equal(result.status, 0, result.stderr);
	const evidence = parseEvidence(readFileSync(repo.evidencePath, "utf8"));

	assert.equal(evidence.head, head);
	assert.deepEqual(
		evidence.rows.map((row) => [row.criterion, row.head, row.result, row.note]),
		[
			["AC-1", repo.first, "weak", "carried"],
			["AC-2", repo.first, "pass", "carried"],
		]
	);
});

test("after a change outside the plan folder nothing carries, and a carried catching row is refused", () => {
	const repo = verifiedRepo();

	writeFileSync(path.join(repo.root, "src", "a.ts"), "export const a = 2;\n");
	const head = repo.commit("T1: change the source");
	const planBefore = readFileSync(repo.planPath, "utf8");
	const evidenceBefore = readFileSync(repo.evidencePath, "utf8");

	const refused = run(SCRIPT, [repo.planPath, writeJson(withCarriedCatching(head))]);

	assert.equal(refused.status, 2, refused.stderr);
	assert.match(refused.stderr, /src\/a\.ts/);
	assert.equal(readFileSync(repo.planPath, "utf8"), planBefore);
	assert.equal(readFileSync(repo.evidencePath, "utf8"), evidenceBefore);

	const fresh = run(SCRIPT, [repo.planPath, writeJson(repoReport(head, { catching: catchingAt(head) }))]);

	assert.equal(fresh.status, 0, fresh.stderr);
	const rows = readRows(repo.evidencePath);

	assert.equal(rows["AC-1"]?.result, "missing");
	assert.equal(rows["AC-2"]?.result, "missing");
});

test("a source file moved into the plan folder counts as a change outside it, so nothing carries", () => {
	const repo = verifiedRepo();

	repo.git("mv", "src/a.ts", ".prism/plans/x/a.ts");
	const head = repo.commit("T1: move the source into the plan folder");

	const refused = run(SCRIPT, [repo.planPath, writeJson(withCarriedCatching(head))]);

	assert.equal(refused.status, 2, refused.stderr);
	assert.match(refused.stderr, /src\/a\.ts/);
});

test("a carried catching row must match the row the plan holds, so a pass over an earlier fail is refused", () => {
	const repo = makeRepo(CRITERIA_PLAN());
	const failure = { check: "catching", file: "a.test.ts" };
	const first = run(SCRIPT, [
		repo.planPath,
		writeJson(
			repoReport(repo.first, {
				catching: catchingAt(repo.first, {
					result: "fail",
					why: "a.test.ts passes on base",
					files: [{ file: "a.test.ts", enforce: "catch", outcome: "passes-on-base" }],
				}),
			})
		),
	]);

	assert.equal(first.status, 0, first.stderr);
	repo.commit("plan: record verification");
	writeFileSync(repo.planPath, readFileSync(repo.planPath, "utf8").replace("## Notes\n", "## Notes\n\nA note.\n"));
	const head = repo.commit("plan: add a note");
	const planBefore = readFileSync(repo.planPath, "utf8");

	const refused = run(SCRIPT, [repo.planPath, writeJson(withCarriedCatching(head))]);

	assert.equal(refused.status, 2, refused.stderr);
	assert.match(refused.stderr, /catching row/);
	assert.equal(readFileSync(repo.planPath, "utf8"), planBefore);

	const carried = run(SCRIPT, [
		repo.planPath,
		writeJson(
			withCarriedCatching(head, {
				rows: [
					{ check: "lint", result: "pass", evidence: "/tmp/verify/lint.log" },
					{ ...CARRIED_CATCHING_ROW, result: "fail" },
				],
				failures: [failure],
			})
		),
	]);

	assert.equal(carried.status, 0, carried.stderr);
	assert.match(readFileSync(repo.planPath, "utf8"), /\| catching \| fail \|/);
});

test("a row whose criterion changed kind does not carry", () => {
	const repo = verifiedRepo();

	writeFileSync(
		repo.planPath,
		readFileSync(repo.planPath, "utf8").replace("Evidence (machine, log)", "Evidence (machine, measurement)")
	);
	const head = repo.commit("plan: measure AC-2");

	const result = run(SCRIPT, [repo.planPath, writeJson(withCarriedCatching(head))]);

	assert.equal(result.status, 0, result.stderr);
	const rows = readRows(repo.evidencePath);

	assert.equal(rows["AC-1"]?.note, "carried");
	assert.deepEqual([rows["AC-2"]?.kind, rows["AC-2"]?.result], ["measurement", "missing"]);
});

test("after a marker change a report without a catching file is refused, and a fresh run carries no test row", () => {
	const repo = verifiedRepo();

	writeFileSync(
		repo.planPath,
		readFileSync(repo.planPath, "utf8").replace("## Notes\n", "## Notes\n\nproof fails on main: yes\n")
	);
	const head = repo.commit("plan: enforce catch");
	const planBefore = readFileSync(repo.planPath, "utf8");
	const evidenceBefore = readFileSync(repo.evidencePath, "utf8");

	const refused = run(SCRIPT, [repo.planPath, writeJson(withCarriedCatching(head))]);

	assert.equal(refused.status, 2, refused.stderr);
	assert.match(refused.stderr, /marker/);
	assert.equal(readFileSync(repo.planPath, "utf8"), planBefore);
	assert.equal(readFileSync(repo.evidencePath, "utf8"), evidenceBefore);

	const fresh = run(SCRIPT, [repo.planPath, writeJson(repoReport(head, { catching: catchingAt(head) }))]);

	assert.equal(fresh.status, 0, fresh.stderr);
	const rows = readRows(repo.evidencePath);

	assert.equal(rows["AC-1"]?.result, "missing");
	assert.equal(rows["AC-2"]?.note, "carried");
});

test("a report naming a catching file never carries a test row, and its short head matches the catching head by prefix", () => {
	const repo = verifiedRepo();

	writeFileSync(repo.planPath, readFileSync(repo.planPath, "utf8").replace("## Notes\n", "## Notes\n\nA note.\n"));
	const head = repo.commit("plan: add a note");

	const result = run(SCRIPT, [repo.planPath, writeJson(repoReport(head.slice(0, 8), { catching: catchingAt(head) }))]);

	assert.equal(result.status, 0, result.stderr);
	const rows = readRows(repo.evidencePath);

	assert.equal(rows["AC-1"]?.result, "missing");
	assert.deepEqual([rows["AC-2"]?.note, rows["AC-2"]?.head], ["carried", repo.first]);
});

/** Notes text that opens a `## Tasks` section holding one unmarked task listing `files`. */
function unmarkedTask(files: string) {
	return `## Tasks\n\n### T1: Task 1\n\n- files: ${files}\n- proof: node --test\n- depends on: none`;
}

test("a plan-only commit that moves a risk-path file into or out of an unmarked task carries no test row", () => {
	const moves: [string, string][] = [
		["a.test.ts", "utils/x.mjs, a.test.ts"],
		["utils/x.mjs, a.test.ts", "a.test.ts"],
	];

	for (const [before, after] of moves) {
		const repo = verifiedRepo(unmarkedTask(before));

		writeFileSync(
			repo.planPath,
			readFileSync(repo.planPath, "utf8").replace(`- files: ${before}\n`, `- files: ${after}\n`)
		);
		const head = repo.commit("plan: move the risk-path file");

		const refused = run(SCRIPT, [repo.planPath, writeJson(withCarriedCatching(head))]);

		assert.equal(refused.status, 2, `${before} -> ${after}: ${refused.stderr}`);
		assert.match(refused.stderr, /marker/);

		const fresh = run(SCRIPT, [repo.planPath, writeJson(repoReport(head, { catching: catchingAt(head) }))]);

		assert.equal(fresh.status, 0, fresh.stderr);
		const rows = readRows(repo.evidencePath);

		assert.equal(rows["AC-1"]?.result, "missing", `${before} -> ${after}`);
		assert.equal(rows["AC-2"]?.note, "carried");
	}
});

test("a plan-only commit that takes the plan from no tasks to tasks, or back, carries no test row", () => {
	const task = unmarkedTask("a.test.ts");
	const edits: [string, (text: string) => string][] = [
		["", (text) => text.replace("## Notes\n\n", `## Notes\n\n${task}`)],
		[task, (text) => text.replace(task, "")],
	];

	for (const [notes, edit] of edits) {
		const repo = verifiedRepo(notes);

		writeFileSync(repo.planPath, edit(readFileSync(repo.planPath, "utf8")));
		const head = repo.commit("plan: change whether the plan has tasks");

		const refused = run(SCRIPT, [repo.planPath, writeJson(withCarriedCatching(head))]);

		assert.equal(refused.status, 2, `${notes === "" ? "add" : "remove"} tasks: ${refused.stderr}`);
		assert.match(refused.stderr, /marker/);

		const fresh = run(SCRIPT, [repo.planPath, writeJson(repoReport(head, { catching: catchingAt(head) }))]);

		assert.equal(fresh.status, 0, fresh.stderr);
		const rows = readRows(repo.evidencePath);

		assert.equal(rows["AC-1"]?.result, "missing");
		assert.equal(rows["AC-2"]?.note, "carried");
	}
});

test("the carry reads the repo's testGlobs, so a file they match is never a risk-path file", () => {
	const repo = makeRepo(CRITERIA_PLAN(unmarkedTask("a.test.ts")));

	mkdirSync(path.join(repo.root, ".ai-skills"));
	writeFileSync(
		path.join(repo.root, ".ai-skills", "config.json"),
		JSON.stringify({ testGlobs: ["**/*.test.ts", "utils/**"] })
	);
	const configured = repo.commit("chore: set testGlobs");
	const first = run(SCRIPT, [
		repo.planPath,
		writeJson(
			repoReport(configured, {
				catching: catchingAt(configured),
				records: [{ criterion: "AC-1", artifact: "a.test.ts", result: "weak" }],
			})
		),
	]);

	assert.equal(first.status, 0, first.stderr);
	repo.commit("plan: record verification");
	writeFileSync(
		repo.planPath,
		readFileSync(repo.planPath, "utf8").replace("- files: a.test.ts\n", "- files: utils/x.mjs, a.test.ts\n")
	);
	const head = repo.commit("plan: list a file the testGlobs match");

	const result = run(SCRIPT, [repo.planPath, writeJson(withCarriedCatching(head))]);

	assert.equal(result.status, 0, result.stderr);
	assert.equal(readRows(repo.evidencePath)["AC-1"]?.note, "carried");
});

// --- The test row beside a risk list ---

test("a catching file with a risk list refuses a report with no test row or an unconfigured one, and writes neither file", () => {
	const repo = verifiedRepo();

	writeFileSync(path.join(repo.root, "src", "a.ts"), "export const a = 2;\n");
	const head = repo.commit("T1: change the source");
	const planBefore = readFileSync(repo.planPath, "utf8");
	const evidenceBefore = readFileSync(repo.evidencePath, "utf8");
	const catching = catchingAt(head, { risk: ["lib/x.mjs"] });
	const lint = { check: "lint", result: "pass", evidence: "/tmp/verify/lint.log" };

	for (const rows of [[lint], [lint, { check: "test", result: "n/a: not configured", evidence: "config" }]]) {
		const refused = run(SCRIPT, [repo.planPath, writeJson(repoReport(head, { catching, rows }))]);

		assert.equal(refused.status, 2, refused.stderr);
		assert.match(refused.stderr, /n\/a: blocked/);
		assert.match(refused.stderr, /blocked: test:/);
		assert.match(refused.stderr, /commands\.test/);
		assert.equal(readFileSync(repo.planPath, "utf8"), planBefore);
		assert.equal(readFileSync(repo.evidencePath, "utf8"), evidenceBefore);
	}

	const blocked = run(SCRIPT, [
		repo.planPath,
		writeJson(
			repoReport(head, {
				verdict: "blocked",
				catching,
				blocked: [{ check: "test", why: "commands.test is not configured" }],
				rows: [lint, { check: "test", result: "n/a: blocked", evidence: "config" }],
			})
		),
	]);

	assert.equal(blocked.status, 0, blocked.stderr);
	assert.match(readFileSync(repo.planPath, "utf8"), /^blocked: test: commands\.test is not configured$/m);

	const ran = run(SCRIPT, [
		repo.planPath,
		writeJson(repoReport(head, { catching, rows: [lint, { check: "test", result: "pass", evidence: "/tmp/t.log" }] })),
	]);

	assert.equal(ran.status, 0, ran.stderr);
});

test("a catching file with a risk list accepts a test row of pass, fail, or n/a: blocked, and refuses any other n/a", () => {
	const repo = makeRepo(CRITERIA_PLAN());
	const catching = catchingAt(repo.first, { risk: ["lib/x.mjs"] });
	const lint = { check: "lint", result: "pass", evidence: "/tmp/verify/lint.log" };
	const planBefore = readFileSync(repo.planPath, "utf8");

	for (const result of ["n/a: skipped", "n/a: no tests"]) {
		const refused = run(SCRIPT, [
			repo.planPath,
			writeJson(repoReport(repo.first, { catching, rows: [lint, { check: "test", result, evidence: "config" }] })),
		]);

		assert.equal(refused.status, 2, `${result}: ${refused.stderr}`);
		assert.match(refused.stderr, new RegExp(`reads the test row ${result}`));
		assert.match(refused.stderr, /blocked: test:/);
		assert.equal(readFileSync(repo.planPath, "utf8"), planBefore);
		assert.equal(existsSync(repo.evidencePath), false);
	}

	const failed = run(SCRIPT, [
		repo.planPath,
		writeJson(
			repoReport(repo.first, {
				catching,
				rows: [lint, { check: "test", result: "fail", evidence: "/tmp/t.log" }],
				failures: [{ check: "test", file: "a.test.ts" }],
			})
		),
	]);

	assert.equal(failed.status, 0, failed.stderr);
});

test("an empty risk list, or a catching file with none, needs no test row", () => {
	const repo = makeRepo(CRITERIA_PLAN());

	for (const catching of [catchingAt(repo.first, { risk: [] }), catchingAt(repo.first)]) {
		const result = run(SCRIPT, [repo.planPath, writeJson(repoReport(repo.first, { catching }))]);

		assert.equal(result.status, 0, result.stderr);
	}
});

// --- An unmarked plan ---

test("on an unmarked plan whose diff changes only src/app.mjs, catching.mjs enforces nothing and record.mjs writes a section check-report passes", () => {
	const repo = makeRepo(CRITERIA_PLAN());

	writeFileSync(path.join(repo.root, "src", "app.mjs"), "export const app = 1;\n");
	const head = repo.commit("T1: add the app");

	const catching = spawnSync(process.execPath, [CATCHING_SCRIPT, repo.planPath, "--base", repo.first], {
		cwd: repo.root,
		encoding: "utf8",
	});

	assert.equal(catching.status, 0, catching.stderr);
	const output = JSON.parse(catching.stdout);

	assert.deepEqual([output.files, output.risk], [[], []]);

	const result = run(SCRIPT, [repo.planPath, writeJson(repoReport(head, { catching: writeJson(output) }))]);

	assert.equal(result.status, 0, result.stderr);
	assert.match(readFileSync(repo.planPath, "utf8"), /^verdict: done$/m);
	assert.equal(run(CHECK_REPORT, [repo.planPath]).status, 0);
});

test("on a plan with no markers, catching.mjs exits 0 and record.mjs writes a done section check-report passes", () => {
	const repo = makeRepo(CRITERIA_PLAN());

	writeFileSync(path.join(repo.root, "b.test.ts"), "// a new test\n");
	const head = repo.commit("T1: add a test");

	const catching = spawnSync(process.execPath, [CATCHING_SCRIPT, repo.planPath, "--base", repo.first], {
		cwd: repo.root,
		encoding: "utf8",
	});

	assert.equal(catching.status, 0, catching.stderr);
	const catchingPath = writeJson(JSON.parse(catching.stdout));

	const result = run(SCRIPT, [repo.planPath, writeJson(repoReport(head, { catching: catchingPath }))]);

	assert.equal(result.status, 0, result.stderr);
	assert.match(readFileSync(repo.planPath, "utf8"), /^verdict: done$/m);
	const check = run(CHECK_REPORT, [repo.planPath]);

	assert.equal(check.status, 0, check.stdout);
});
