/**
 * Suite for `verify/evidence.mjs`: the criteria reader, the `evidence.md`
 * writer and reader, and the module's own source shape.
 *
 * Each case copies a folder from `__fixtures__/evidence/` to
 * `<temp>/.prism/plans/<folder>/` and makes `<temp>/.git`, so the repo-root
 * walk stops inside the temp directory and a plan-folder artifact reads as
 * `.prism/plans/<folder>/<file>`.
 */
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { after } from "node:test";
import { fileURLToPath } from "node:url";

import {
	composeEvidence,
	EvidenceShapeError,
	parseCriteria,
	parseEvidence,
	readCriteria,
	writeEvidence,
} from "./hooks/verify/evidence.mjs";
import { collectPlanFolderViolations } from "./plan-folder-citations";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES = path.join(HERE, "__fixtures__", "evidence");
const EVIDENCE_SOURCE = path.join(HERE, "hooks", "verify", "evidence.mjs");

const HEAD = "1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d";
const OLD_HEAD = "0f9e8d7c6b5a49382716f5e4d3c2b1a098765432";
const COMMENT = "<!-- Written by verify/evidence.mjs. Its header comment holds this format. -->";
const TABLE_HEADER = "| criterion | kind | artifact | head | result | note |";
const TABLE_SEPARATOR = "| --- | --- | --- | --- | --- | --- |";
const SENTINEL = "an evidence.md a refused report must leave alone\n";

const tempRoots: string[] = [];

after(() => {
	for (const root of tempRoots) {
		rmSync(root, { recursive: true, force: true });
	}
});

interface Repo {
	root: string;
	planFolder: string;
}

function makeTempRoot(): string {
	const root = mkdtempSync(path.join(os.tmpdir(), "prism-evidence-"));
	tempRoots.push(root);

	return root;
}

function makeRepo(fixture: string, git: "directory" | "file" | "none" = "directory"): Repo {
	const root = makeTempRoot();
	const planFolder = path.join(root, ".prism", "plans", fixture);
	cpSync(path.join(FIXTURES, fixture), planFolder, { recursive: true });

	if (git === "directory") {
		mkdirSync(path.join(root, ".git"));
	}

	if (git === "file") {
		writeFileSync(path.join(root, ".git"), "gitdir: /elsewhere/.git/worktrees/fixture\n");
	}

	return { root, planFolder };
}

function makeInlineRepo(folder: string, files: Record<string, string>): Repo {
	const root = makeTempRoot();
	const planFolder = path.join(root, ".prism", "plans", folder);
	mkdirSync(planFolder, { recursive: true });
	mkdirSync(path.join(root, ".git"));

	for (const [name, text] of Object.entries(files)) {
		writeFileSync(path.join(planFolder, name), text);
	}

	return { root, planFolder };
}

function writeRepoFile(root: string, relativePath: string): void {
	const target = path.join(root, ...relativePath.split("/"));
	mkdirSync(path.dirname(target), { recursive: true });
	writeFileSync(target, `${relativePath}\n`);
}

function makeIntentFolderRepo(git: "directory" | "file" = "directory"): Repo {
	const repo = makeRepo("intent-folder", git);

	for (const proof of ["proof/ac-1.log", "proof/ac-5.log", "proof/ac-9.log", ".prism/plans/intent-folder/ac-2.log"]) {
		writeRepoFile(repo.root, proof);
	}

	return repo;
}

function intentFolderReport() {
	return {
		head: HEAD,
		records: [
			{ criterion: "AC-1", artifact: "proof/ac-1.log", head: HEAD, result: "pass" },
			{
				criterion: "AC-2",
				artifact: ".prism/plans/intent-folder/ac-2.log",
				head: OLD_HEAD,
				result: "pass",
				note: "carried",
			},
			{ criterion: "AC-3", artifact: "https://example.com/runs/1", head: HEAD, result: "fail" },
			{ criterion: "AC-5", artifact: "proof/ac-5.log", head: HEAD, result: "weak", note: "flaky on windows" },
			{ criterion: "AC-RC-9", artifact: "proof/ac-9.log", head: HEAD, result: "pass" },
		],
	};
}

function oneRecordReport(record: Record<string, unknown>) {
	return { head: HEAD, records: [{ criterion: "AC-1", head: HEAD, result: "pass", ...record }] };
}

function evidencePath(planFolder: string): string {
	return path.join(planFolder, "evidence.md");
}

function assertRefused(planFolder: string, report: unknown, message: RegExp): void {
	writeFileSync(evidencePath(planFolder), SENTINEL);

	assert.throws(
		() => writeEvidence(planFolder, report),
		(error: unknown) => {
			assert.ok(error instanceof EvidenceShapeError, `expected EvidenceShapeError, got ${String(error)}`);
			assert.match(error.message, message);

			return true;
		}
	);
	assert.equal(readFileSync(evidencePath(planFolder), "utf8"), SENTINEL);
}

function rowLine(cells: string[]): string {
	return `| ${cells.join(" | ")} |`;
}

function evidenceText(rows: string[]): string {
	return [COMMENT, `head: ${HEAD}`, "", TABLE_HEADER, TABLE_SEPARATOR, ...rows, ""].join("\n");
}

function assertParseRefused(text: string, message: RegExp): void {
	assert.throws(
		() => parseEvidence(text),
		(error: unknown) => {
			assert.ok(error instanceof EvidenceShapeError, `expected EvidenceShapeError, got ${String(error)}`);
			assert.match(error.message, message);

			return true;
		}
	);
}

// --- Source shape ---

test("evidence.mjs carries the runtime marker on line 1, imports only node builtins and relative modules, and has no CLI", () => {
	const source = readFileSync(EVIDENCE_SOURCE, "utf8");
	const specifiers = [...source.matchAll(/\bfrom\s+["']([^"']+)["']/g)].map((match) => match[1] ?? "");

	assert.match(source.split("\n")[0] ?? "", /@prism-hook-runtime/);
	assert.ok(specifiers.length > 0, "found no import specifier to check");

	for (const specifier of specifiers) {
		assert.ok(
			specifier.startsWith("node:") || specifier.startsWith("."),
			`import specifier ${specifier} is neither a node: builtin nor relative`
		);
	}

	assert.ok(!source.includes("process.argv"), "evidence.mjs reads process.argv");
});

test("the header comment before the first import line states the format, carry and grading rules, problem precedence, and humanEvidence", () => {
	const source = readFileSync(EVIDENCE_SOURCE, "utf8");
	const firstImport = source.search(/^import\s/m);

	assert.ok(firstImport > 0, "evidence.mjs has no line starting `import `");

	const header = source.slice(0, firstImport);

	for (const phrase of [
		"carried",
		"ungradeable",
		"humanEvidence",
		"repeated criterion ID",
		"malformed Evidence tag",
		"more than one machine Evidence line",
	]) {
		assert.ok(header.includes(phrase), `header comment lacks ${JSON.stringify(phrase)}`);
	}
});

// --- Reading criteria ---

test("reads intent.md's Acceptance criteria in file order with each criterion's class, kind, Evidence text, and human lines", () => {
	const { planFolder } = makeRepo("intent-folder");

	assert.deepEqual(readCriteria(planFolder), [
		{
			id: "AC-1",
			evidenceClass: "machine",
			kind: "test",
			evidence: "`npx tsx --test fixture.test.ts` passes.",
			humanEvidence: [],
			problem: null,
		},
		{
			id: "AC-2",
			evidenceClass: "machine",
			kind: "measurement",
			evidence: "the timing log shows the run under 2 seconds.",
			humanEvidence: [],
			problem: null,
		},
		{
			id: "AC-3",
			evidenceClass: "machine",
			kind: "none",
			evidence: "`grep -c fixture notes.txt` prints 1.",
			humanEvidence: [],
			problem: null,
		},
		{
			id: "AC-4",
			evidenceClass: "human",
			kind: "capture",
			evidence: "a screenshot of the panel.",
			humanEvidence: [{ kind: "capture", evidence: "a screenshot of the panel." }],
			problem: null,
		},
		{
			id: "AC-5",
			evidenceClass: "machine",
			kind: "log",
			evidence: "the run log names the fixture.",
			humanEvidence: [{ kind: "none", evidence: "read the log and confirm the order." }],
			problem: null,
		},
		{
			id: "AC-6",
			evidenceClass: "machine",
			kind: "capture",
			evidence: "the captured output file holds the line.",
			humanEvidence: [{ kind: "capture", evidence: "a capture of the output." }],
			problem: null,
		},
		{ id: "AC-7", evidenceClass: null, kind: null, evidence: null, humanEvidence: [], problem: null },
		{
			id: "AC-RC-9",
			evidenceClass: "machine",
			kind: "test",
			evidence: "the fixture test passes.",
			humanEvidence: [],
			problem: null,
		},
	]);
});

test("reads plan.md's Acceptance Criteria when the folder holds no intent.md", () => {
	const { planFolder } = makeRepo("epic-child");

	assert.deepEqual(readCriteria(planFolder), [
		{
			id: "AC-1",
			evidenceClass: "machine",
			kind: "test",
			evidence: "`node --test child.test.mjs` passes.",
			humanEvidence: [],
			problem: null,
		},
		{
			id: "AC-2",
			evidenceClass: "human",
			kind: "capture",
			evidence: "a screenshot of the rendered section.",
			humanEvidence: [{ kind: "capture", evidence: "a screenshot of the rendered section." }],
			problem: null,
		},
	]);
});

test("reads intent.md and not plan.md when the folder holds both", () => {
	const { planFolder } = makeInlineRepo("both-files", {
		"intent.md": "## Acceptance criteria\n\n- [ ] **AC-1** From the intent.\n  - Evidence (machine, test): intent proof.\n",
		"plan.md": "## Acceptance Criteria\n\n- [ ] **AC-1** From the plan.\n  - Evidence (machine, log): plan proof.\n",
	});

	assert.deepEqual(
		readCriteria(planFolder).map(({ id, kind, evidence }) => ({ id, kind, evidence })),
		[{ id: "AC-1", kind: "test", evidence: "intent proof." }]
	);
});

test("a folder whose file has no criteria section reads as no criteria", () => {
	const { planFolder } = makeInlineRepo("no-section", { "intent.md": "## Problem\n\nNothing to grade.\n" });

	assert.deepEqual(readCriteria(planFolder), []);
});

test("a legacy (machine) line reads as a machine criterion of kind none", () => {
	const [criterion] = parseCriteria("- [ ] **AC-1** Legacy.\n  - Evidence (machine): `grep -c x y` prints 1.\n");

	assert.equal(criterion?.evidenceClass, "machine");
	assert.equal(criterion?.kind, "none");
	assert.equal(criterion?.problem, null);
});

test("a machine line before or after a human line reads as a machine criterion with the human line kept", () => {
	const criteria = parseCriteria(
		[
			"- [ ] **AC-1** Machine first.",
			"  - Evidence (machine, log): the log.",
			"  - Evidence (human, capture): a screenshot.",
			"- [ ] **AC-2** Human first.",
			"  - Evidence (human): read it.",
			"  - Evidence (machine, test): the test.",
		].join("\n")
	);

	assert.deepEqual(
		criteria.map(({ id, evidenceClass, kind, evidence, humanEvidence, problem }) => ({
			id,
			evidenceClass,
			kind,
			evidence,
			humanEvidence,
			problem,
		})),
		[
			{
				id: "AC-1",
				evidenceClass: "machine",
				kind: "log",
				evidence: "the log.",
				humanEvidence: [{ kind: "capture", evidence: "a screenshot." }],
				problem: null,
			},
			{
				id: "AC-2",
				evidenceClass: "machine",
				kind: "test",
				evidence: "the test.",
				humanEvidence: [{ kind: "none", evidence: "read it." }],
				problem: null,
			},
		]
	);
});

test("a withdrawn item with no checkbox ends the criterion above it", () => {
	const criteria = parseCriteria(
		[
			"- [ ] **AC-5** Above the withdrawn item.",
			"  - Evidence (human, capture): a screenshot.",
			"- **AC-6** withdrawn 2026-11-29 by `prism-architect`: no longer needed. (REQ-3)",
			"  - Evidence (machine, test): belongs to the withdrawn item.",
		].join("\n")
	);

	assert.deepEqual(
		criteria.map(({ id, evidenceClass }) => ({ id, evidenceClass })),
		[{ id: "AC-5", evidenceClass: "human" }]
	);
});

test("a heading ends a criterion's scope and lines inside a code fence are skipped", () => {
	const criteria = parseCriteria(
		[
			"- [ ] **AC-1** Before the heading.",
			"### Non-behavioral",
			"  - Evidence (machine, test): after the heading.",
			"- [ ] **AC-2** Before the fence.",
			"```text",
			"- [ ] **AC-3** Inside the fence.",
			"  - Evidence (machine, test): inside the fence.",
			"```",
			"  - Evidence (machine, log): after the fence.",
		].join("\n")
	);

	assert.deepEqual(
		criteria.map(({ id, evidenceClass, kind }) => ({ id, evidenceClass, kind })),
		[
			{ id: "AC-1", evidenceClass: null, kind: null },
			{ id: "AC-2", evidenceClass: "machine", kind: "log" },
		]
	);
});

test("criterion IDs read in the checkbox and title shapes PRISM's plans use", () => {
	const criteria = parseCriteria(
		[
			"- [ ] **AC-3** Plain.",
			"- [x] **AC-4.** Dotted.",
			"- [X] **AC-5 — titled** Titled.",
			"- [ ] **AC-RC-6** Lettered.",
		].join("\n")
	);

	assert.deepEqual(
		criteria.map((criterion) => criterion.id),
		["AC-3", "AC-4", "AC-5", "AC-RC-6"]
	);
});

const MALFORMED_TAGS: [string, string][] = [
	["no class token", "Evidence (test): the test passes."],
	["a misspelled kind", "Evidence (machine, tset): the test passes."],
	["no space after the comma", "Evidence (machine,test): the test passes."],
	["a capitalized class", "Evidence (Machine, test): the test passes."],
	["a backticked class", "Evidence (`machine`): the test passes."],
	["a human line with a machine kind", "Evidence (human, log): the log shows it."],
	["both classes in one tag", "Evidence (machine + human): the test passes."],
];

for (const [shape, line] of MALFORMED_TAGS) {
	test(`a tag with ${shape} reads as a malformed Evidence tag`, () => {
		const [criterion] = parseCriteria(`- [ ] **AC-1** A criterion.\n  - ${line}\n`);

		assert.equal(criterion?.problem, "malformed Evidence tag");
	});
}

test("an Evidence line with no closing parenthesis and colon reads as a malformed tag", () => {
	const [criterion] = parseCriteria("- [ ] **AC-1** A criterion.\n  - Evidence (machine, test) the test passes.\n");

	assert.equal(criterion?.problem, "malformed Evidence tag");
});

test("a malformed line beside a well-formed machine line still sets the malformed problem", () => {
	const [criterion] = parseCriteria(
		"- [ ] **AC-1** A criterion.\n  - Evidence (machine, test): fine.\n  - Evidence (human, log): broken.\n"
	);

	assert.equal(criterion?.problem, "malformed Evidence tag");
});

test("two machine lines set the more-than-one-machine-line problem", () => {
	const [criterion] = parseCriteria(
		"- [ ] **AC-1** A criterion.\n  - Evidence (machine, test): one.\n  - Evidence (machine, log): two.\n"
	);

	assert.equal(criterion?.problem, "more than one machine Evidence line");
});

test("an ID two criteria carry sets the repeated-ID problem on each", () => {
	const criteria = parseCriteria(
		"- [ ] **AC-1** First.\n  - Evidence (machine, test): one.\n- [ ] **AC-1** Second.\n  - Evidence (human): two.\n"
	);

	assert.deepEqual(
		criteria.map(({ id, problem }) => ({ id, problem })),
		[
			{ id: "AC-1", problem: "repeated criterion ID" },
			{ id: "AC-1", problem: "repeated criterion ID" },
		]
	);
});

test("a repeated ID wins over a malformed tag", () => {
	const criteria = parseCriteria(
		"- [ ] **AC-1** First.\n  - Evidence (machine, tset): one.\n- [ ] **AC-1** Second.\n  - Evidence (machine, test): two.\n"
	);

	assert.deepEqual(
		criteria.map((criterion) => criterion.problem),
		["repeated criterion ID", "repeated criterion ID"]
	);
});

test("a malformed tag wins over two machine lines", () => {
	const [criterion] = parseCriteria(
		"- [ ] **AC-1** A criterion.\n  - Evidence (machine, test): one.\n  - Evidence (machine, log): two.\n  - Evidence (test): three.\n"
	);

	assert.equal(criterion?.problem, "malformed Evidence tag");
});

// --- Writing evidence.md ---

test("writes one row per machine criterion in file order, and a second write of the same report leaves identical bytes", () => {
	const { planFolder } = makeIntentFolderRepo();
	const expected = [
		COMMENT,
		`head: ${HEAD}`,
		"",
		TABLE_HEADER,
		TABLE_SEPARATOR,
		rowLine(["AC-1", "test", "proof/ac-1.log", HEAD, "pass", ""]),
		rowLine(["AC-2", "measurement", ".prism/plans/intent-folder/ac-2.log", OLD_HEAD, "pass", "carried"]),
		rowLine(["AC-3", "none", "https://example.com/runs/1", HEAD, "fail", ""]),
		rowLine(["AC-5", "log", "proof/ac-5.log", HEAD, "weak", "flaky on windows"]),
		rowLine(["AC-6", "capture", "none", HEAD, "missing", ""]),
		rowLine(["AC-RC-9", "test", "proof/ac-9.log", HEAD, "pass", ""]),
		"",
	].join("\n");

	writeEvidence(planFolder, intentFolderReport());
	const first = readFileSync(evidencePath(planFolder), "utf8");
	writeEvidence(planFolder, intentFolderReport());

	assert.equal(first, expected);
	assert.equal(readFileSync(evidencePath(planFolder), "utf8"), first);
});

test("a full 40-character head is written and read back unshortened", () => {
	const { planFolder } = makeIntentFolderRepo();

	writeEvidence(planFolder, { ...intentFolderReport(), head: `  ${HEAD}\n` });
	const parsed = parseEvidence(readFileSync(evidencePath(planFolder), "utf8"));

	assert.equal(parsed.head, HEAD);
	assert.deepEqual(
		parsed.rows.map((row) => row.head),
		[HEAD, OLD_HEAD, HEAD, HEAD, HEAD, HEAD]
	);
});

test("a machine criterion the report skips reads missing with artifact none", () => {
	const { planFolder } = makeIntentFolderRepo();

	writeEvidence(planFolder, { head: HEAD, records: [] });
	const { rows } = parseEvidence(readFileSync(evidencePath(planFolder), "utf8"));

	assert.deepEqual(
		rows.map(({ criterion, artifact, result }) => ({ criterion, artifact, result })),
		["AC-1", "AC-2", "AC-3", "AC-5", "AC-6", "AC-RC-9"].map((criterion) => ({
			criterion,
			artifact: "none",
			result: "missing",
		}))
	);
});

test("a well-formed human criterion and one with no Evidence line get no row", () => {
	const { planFolder } = makeIntentFolderRepo();

	writeEvidence(planFolder, intentFolderReport());
	const { rows } = parseEvidence(readFileSync(evidencePath(planFolder), "utf8"));
	const criteria = rows.map((row) => row.criterion);

	assert.ok(!criteria.includes("AC-4"), "the human criterion AC-4 got a row");
	assert.ok(!criteria.includes("AC-7"), "AC-7, with no Evidence line, got a row");
});

test("each problem criterion gets one invalid row, and a record naming it is ignored", () => {
	const { root, planFolder } = makeRepo("malformed");
	writeRepoFile(root, "proof/ac-11.log");
	writeRepoFile(root, "proof/ac-1.log");
	const invalid = (criterion: string, note: string) => rowLine([criterion, "invalid", "none", HEAD, "missing", note]);

	writeEvidence(planFolder, {
		head: HEAD,
		records: [
			{ criterion: "AC-1", artifact: "proof/ac-1.log", head: HEAD, result: "pass" },
			{ criterion: "AC-9", artifact: "proof/ac-1.log", head: HEAD, result: "pass" },
			{ criterion: "AC-9", artifact: "proof/ac-1.log", head: HEAD, result: "fail" },
			{ criterion: "AC-11", artifact: "proof/ac-11.log", head: HEAD, result: "pass" },
		],
	});

	assert.equal(
		readFileSync(evidencePath(planFolder), "utf8"),
		[
			COMMENT,
			`head: ${HEAD}`,
			"",
			TABLE_HEADER,
			TABLE_SEPARATOR,
			...["AC-1", "AC-2", "AC-3", "AC-4", "AC-5", "AC-6", "AC-7"].map((id) => invalid(id, "malformed Evidence tag")),
			invalid("AC-8", "more than one machine Evidence line"),
			invalid("AC-9", "repeated criterion ID"),
			invalid("AC-10", "repeated criterion ID"),
			rowLine(["AC-11", "test", "proof/ac-11.log", HEAD, "pass", ""]),
			"",
		].join("\n")
	);
});

test("a folder with no row writes the header-only table, which parseEvidence reads back as no rows", () => {
	const { planFolder } = makeRepo("human-only");

	writeEvidence(planFolder, { head: HEAD, records: [] });
	const text = readFileSync(evidencePath(planFolder), "utf8");

	assert.equal(text, [COMMENT, `head: ${HEAD}`, "", TABLE_HEADER, TABLE_SEPARATOR, ""].join("\n"));
	assert.deepEqual(parseEvidence(text), { head: HEAD, rows: [] });
});

test("a report naming one criterion twice is refused", () => {
	const { planFolder } = makeIntentFolderRepo();
	const report = intentFolderReport();
	report.records.push({ criterion: "AC-1", artifact: "proof/ac-1.log", head: HEAD, result: "fail" });

	assertRefused(planFolder, report, /AC-1.*more than once/);
});

test("a pass record with artifact none is refused", () => {
	const { planFolder } = makeIntentFolderRepo();

	assertRefused(planFolder, oneRecordReport({ artifact: "none" }), /AC-1.*none/);
});

test("a missing record with a path artifact is refused", () => {
	const { planFolder } = makeIntentFolderRepo();

	assertRefused(planFolder, oneRecordReport({ artifact: "proof/ac-1.log", result: "missing" }), /AC-1.*missing/);
});

test("a weak record on a kind-none criterion is refused", () => {
	const { planFolder } = makeIntentFolderRepo();

	assertRefused(
		planFolder,
		oneRecordReport({ criterion: "AC-3", artifact: "https://example.com/runs/1", result: "weak" }),
		/AC-3.*weak/
	);
});

test("a record naming a human criterion is refused", () => {
	const { planFolder } = makeIntentFolderRepo();

	assertRefused(
		planFolder,
		oneRecordReport({ criterion: "AC-4", artifact: "proof/ac-1.log" }),
		/AC-4.*machine criterion/
	);
});

test("a record naming no criterion in the folder is refused", () => {
	const { planFolder } = makeIntentFolderRepo();

	assertRefused(planFolder, oneRecordReport({ criterion: "AC-99", artifact: "proof/ac-1.log" }), /AC-99/);
});

test("a result outside pass, fail, weak, and missing is refused", () => {
	const { planFolder } = makeIntentFolderRepo();

	assertRefused(planFolder, oneRecordReport({ artifact: "proof/ac-1.log", result: "passed" }), /result/);
});

test("parseEvidence refuses a hand-edited missing row turned to pass", () => {
	const { planFolder } = makeIntentFolderRepo();
	writeEvidence(planFolder, { head: HEAD, records: [] });
	const edited = readFileSync(evidencePath(planFolder), "utf8").replace(
		rowLine(["AC-1", "test", "none", HEAD, "missing", ""]),
		rowLine(["AC-1", "test", "none", HEAD, "pass", ""])
	);

	assert.notEqual(edited, readFileSync(evidencePath(planFolder), "utf8"));
	assertParseRefused(edited, /AC-1 reads pass with artifact none; a row is missing exactly when its artifact is none/);
});

test("parseEvidence refuses an invalid row that isn't missing and a row repeating a criterion", () => {
	assertParseRefused(
		evidenceText([rowLine(["AC-1", "invalid", "proof/x.log", HEAD, "fail", "malformed Evidence tag"])]),
		/AC-1 is invalid but reads fail; an invalid row is always missing/
	);
	assertParseRefused(
		evidenceText([
			rowLine(["AC-1", "test", "none", HEAD, "missing", ""]),
			rowLine(["AC-1", "test", "none", HEAD, "missing", ""]),
		]),
		/evidence\.md holds more than one row for AC-1/
	);
});

const PARSE_REFUSALS: [string, string, RegExp][] = [
	[
		"a second head: line",
		[COMMENT, `head: ${HEAD}`, `head: ${OLD_HEAD}`, "", TABLE_HEADER, TABLE_SEPARATOR, ""].join("\n"),
		/evidence\.md holds more than one head: line/,
	],
	["no head: line", [COMMENT, "", TABLE_HEADER, TABLE_SEPARATOR, ""].join("\n"), /evidence\.md has no head: line/],
	["a line that is not a table row", evidenceText(["AC-1 test none"]), /evidence\.md line "AC-1 test none" is not a table row/],
	[
		"a row with the wrong cell count",
		evidenceText([rowLine(["AC-1", "test", "none", HEAD, "missing"])]),
		/has 5 cells, not 6/,
	],
	[
		"a row whose criterion is not an ID",
		evidenceText([rowLine(["criterion 1", "test", "none", HEAD, "missing", ""])]),
		/evidence\.md row criterion "criterion 1" is not a criterion ID/,
	],
	[
		"a row with an unknown kind",
		evidenceText([rowLine(["AC-1", "tset", "none", HEAD, "missing", ""])]),
		/AC-1 kind "tset" is not one of test, measurement, capture, log, none, invalid/,
	],
	[
		"a row with an unknown result",
		evidenceText([rowLine(["AC-1", "test", "proof/x.log", HEAD, "passed", ""])]),
		/AC-1 result "passed" is not one of pass, fail, weak, missing/,
	],
	[
		"a kind-none row that reads weak",
		evidenceText([rowLine(["AC-1", "none", "proof/x.log", HEAD, "weak", ""])]),
		/AC-1 is kind none, so it can't be weak/,
	],
];

for (const [shape, text, message] of PARSE_REFUSALS) {
	test(`parseEvidence refuses ${shape}`, () => {
		assertParseRefused(text, message);
	});
}

test("parseEvidence reads a CRLF file the same as its LF form", () => {
	const lf = evidenceText([
		rowLine(["AC-1", "test", "proof/ac-1.log", HEAD, "pass", ""]),
		rowLine(["AC-2", "log", "none", OLD_HEAD, "missing", ""]),
	]);

	assert.deepEqual(parseEvidence(lf.replace(/\n/g, "\r\n")), parseEvidence(lf));
	assert.equal(parseEvidence(lf.replace(/\n/g, "\r\n")).rows.length, 2);
});

test("a numbered item ends the criterion above it, so its Evidence line belongs to no criterion", () => {
	const criteria = parseCriteria(
		["- [ ] **AC-1** Above the numbered item.", "1. A numbered note.", "  - Evidence (machine, test): after the note."].join("\n")
	);

	assert.deepEqual(
		criteria.map(({ id, evidenceClass, kind }) => ({ id, evidenceClass, kind })),
		[{ id: "AC-1", evidenceClass: null, kind: null }]
	);
});

test("a machine criterion with a null kind or Evidence text is refused naming its ID", () => {
	const { planFolder } = makeIntentFolderRepo();
	const criterion = { id: "AC-1", evidenceClass: "machine" as const, humanEvidence: [], problem: null };

	for (const broken of [
		{ ...criterion, kind: null, evidence: "the test passes." },
		{ ...criterion, kind: "test" as const, evidence: null },
	]) {
		assert.throws(
			() => composeEvidence(planFolder, [broken], { head: HEAD, records: [] }),
			(error: unknown) => {
				assert.ok(error instanceof EvidenceShapeError, `expected EvidenceShapeError, got ${String(error)}`);
				assert.match(error.message, /AC-1 is a machine criterion with no kind or no Evidence text/);

				return true;
			}
		);
	}
});

// --- Artifacts and notes ---

test("an https URL artifact is accepted unchecked", () => {
	const { planFolder } = makeIntentFolderRepo();

	writeEvidence(planFolder, oneRecordReport({ artifact: "https://example.com/no/such/run" }));

	assert.equal(parseEvidence(readFileSync(evidencePath(planFolder), "utf8")).rows[0]?.artifact, "https://example.com/no/such/run");
});

test("a repo-relative path to an existing file is accepted, a plan-folder file included", () => {
	const { planFolder } = makeIntentFolderRepo();

	writeEvidence(
		planFolder,
		oneRecordReport({ artifact: ".prism/plans/intent-folder/ac-2.log" })
	);

	assert.equal(
		parseEvidence(readFileSync(evidencePath(planFolder), "utf8")).rows[0]?.artifact,
		".prism/plans/intent-folder/ac-2.log"
	);
});

test("an absolute path artifact is refused", () => {
	const { root, planFolder } = makeIntentFolderRepo();

	assertRefused(planFolder, oneRecordReport({ artifact: path.join(root, "proof", "ac-1.log").split(path.sep).join("/") }), /absolute/);
});

test("a /tmp path artifact is refused", () => {
	const { planFolder } = makeIntentFolderRepo();

	assertRefused(planFolder, oneRecordReport({ artifact: "/tmp/verify/typecheck.log" }), /absolute/);
});

test("a path artifact with a .. segment is refused", () => {
	const { planFolder } = makeIntentFolderRepo();

	assertRefused(planFolder, oneRecordReport({ artifact: "proof/../proof/ac-1.log" }), /\.\./);
});

test("a path artifact holding a backslash is refused", () => {
	const { planFolder } = makeIntentFolderRepo();

	assertRefused(planFolder, oneRecordReport({ artifact: "..\\secret" }), /backslash/);
	assertRefused(planFolder, oneRecordReport({ artifact: "proof\\ac-1.log" }), /backslash/);
});

test("a path artifact naming no file is refused", () => {
	const { planFolder } = makeIntentFolderRepo();

	assertRefused(planFolder, oneRecordReport({ artifact: "proof/absent.log" }), /names no file/);
});

test("a directory artifact on a pass row is refused", () => {
	const { planFolder } = makeIntentFolderRepo();

	assertRefused(planFolder, oneRecordReport({ artifact: "proof" }), /not a regular file/);
});

test("a symlink inside the repo whose target sits outside it is refused, and one whose target sits inside is accepted", (t) => {
	const { root, planFolder } = makeIntentFolderRepo();
	const outside = path.join(makeTempRoot(), "outside.log");
	writeFileSync(outside, "outside the repo\n");

	try {
		symlinkSync(outside, path.join(root, "proof", "escape.log"));
		symlinkSync(path.join(root, "proof", "ac-1.log"), path.join(root, "proof", "inside.log"));
	} catch {
		t.skip("symlinks are not available on this host");
		return;
	}

	assertRefused(planFolder, oneRecordReport({ artifact: "proof/escape.log" }), /AC-1.*outside the repo/);

	writeEvidence(planFolder, oneRecordReport({ artifact: "proof/inside.log" }));

	assert.equal(parseEvidence(readFileSync(evidencePath(planFolder), "utf8")).rows[0]?.artifact, "proof/inside.log");
});

test("a path artifact inside .git is refused, spelled with a leading ./ included", () => {
	const { root, planFolder } = makeIntentFolderRepo();
	writeRepoFile(root, ".git/config");

	assertRefused(planFolder, oneRecordReport({ artifact: ".git/config" }), /AC-1.*\.git/);
	assertRefused(planFolder, oneRecordReport({ artifact: "./.git/config" }), /AC-1.*\.git/);
});

test("a path artifact with a .git segment at any depth, in any case, is refused", () => {
	const { root, planFolder } = makeIntentFolderRepo();
	writeRepoFile(root, "vendor/lib/.git/config");
	writeRepoFile(root, "vendor/other/.GIT/HEAD");

	assertRefused(planFolder, oneRecordReport({ artifact: "vendor/lib/.git/config" }), /AC-1 artifact vendor\/lib\/\.git\/config sits inside \.git/);
	assertRefused(planFolder, oneRecordReport({ artifact: "vendor/other/.GIT/HEAD" }), /AC-1 artifact vendor\/other\/\.GIT\/HEAD sits inside \.git/);
});

test("a symlink into .git is refused", (t) => {
	const { root, planFolder } = makeIntentFolderRepo();
	writeRepoFile(root, ".git/config");

	try {
		symlinkSync(path.join(root, ".git", "config"), path.join(root, "proof", "config.log"));
	} catch {
		t.skip("symlinks are not available on this host");
		return;
	}

	assertRefused(planFolder, oneRecordReport({ artifact: "proof/config.log" }), /AC-1 artifact proof\/config\.log sits inside \.git/);
});

test("artifact . reads as the repo root, a directory, and not as escaping it", () => {
	const { planFolder } = makeIntentFolderRepo();

	assertRefused(planFolder, oneRecordReport({ artifact: "." }), /AC-1 artifact \. is not a regular file/);
});

test("an http URL artifact is refused as neither https nor a repo path", () => {
	const { planFolder } = makeIntentFolderRepo();

	assertRefused(
		planFolder,
		oneRecordReport({ artifact: "http://example.com/runs/1" }),
		/AC-1 artifact http:\/\/example\.com\/runs\/1 is neither an https URL nor a repo-relative path/
	);
});

test("a .git file counts as the repo root, as in a worktree", () => {
	const { planFolder } = makeIntentFolderRepo("file");

	writeEvidence(planFolder, intentFolderReport());

	assert.equal(parseEvidence(readFileSync(evidencePath(planFolder), "utf8")).rows.length, 6);
});

test("with no .git above the plan folder, a pass path row is refused naming the folder and .git, and a missing and https report composes", () => {
	let directory = realpathSync(os.tmpdir());

	while (true) {
		const candidate = path.join(directory, ".git");

		if (existsSync(candidate)) {
			assert.fail(`found ${candidate} above the temp folder, so this case cannot run a folder with no .git above it`);
		}

		const parent = path.dirname(directory);

		if (parent === directory) {
			break;
		}

		directory = parent;
	}

	const { root, planFolder } = makeRepo("intent-folder", "none");
	writeRepoFile(root, "proof/ac-1.log");

	assertRefused(planFolder, oneRecordReport({ artifact: "proof/ac-1.log" }), new RegExp(`${planFolder.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}.*\\.git`));

	writeEvidence(planFolder, {
		head: HEAD,
		records: [{ criterion: "AC-3", artifact: "https://example.com/runs/2", head: HEAD, result: "fail" }],
	});

	assert.equal(parseEvidence(readFileSync(evidencePath(planFolder), "utf8")).rows.length, 6);
});

test("a note of 200 characters is accepted and one of 201 is refused", () => {
	const { planFolder } = makeIntentFolderRepo();

	writeEvidence(planFolder, oneRecordReport({ artifact: "proof/ac-1.log", note: "n".repeat(200) }));

	assertRefused(planFolder, oneRecordReport({ artifact: "proof/ac-1.log", note: "n".repeat(201) }), /200/);
});

test("a note holding a | is refused", () => {
	const { planFolder } = makeIntentFolderRepo();

	assertRefused(planFolder, oneRecordReport({ artifact: "proof/ac-1.log", note: "a | b" }), /\|/);
});

test("a note holding a line break is refused", () => {
	const { planFolder } = makeIntentFolderRepo();

	assertRefused(planFolder, oneRecordReport({ artifact: "proof/ac-1.log", note: "one\ntwo" }), /line break/);
});

test("a section sign outside or inside backticks is refused", () => {
	const { planFolder } = makeIntentFolderRepo();

	assertRefused(planFolder, oneRecordReport({ artifact: "proof/ac-1.log", note: "see § Tasks" }), /section sign/);
	assertRefused(planFolder, oneRecordReport({ artifact: "proof/ac-1.log", note: "see `§ Tasks`" }), /section sign/);
});

test("a decision marker in any case is refused", () => {
	const { planFolder } = makeIntentFolderRepo();

	assertRefused(planFolder, oneRecordReport({ artifact: "proof/ac-1.log", note: "See decision: the tag" }), /decision/i);
});

test("a bad sha on a record or on the report is refused", () => {
	const { planFolder } = makeIntentFolderRepo();

	assertRefused(planFolder, oneRecordReport({ artifact: "proof/ac-1.log", head: "abc" }), /head/);
	assertRefused(planFolder, { head: "ABCDEF1234", records: [] }, /head/);
});

// --- The plan-folder citation lint ---

test("composed evidence.md text, problem rows included, passes the plan-folder citation lint", () => {
	const intentFolder = makeIntentFolderRepo();
	const malformed = makeRepo("malformed");

	writeEvidence(intentFolder.planFolder, intentFolderReport());
	writeEvidence(malformed.planFolder, { head: HEAD, records: [] });

	for (const { planFolder } of [intentFolder, malformed]) {
		const file = evidencePath(planFolder);

		assert.deepEqual(collectPlanFolderViolations(readFileSync(file, "utf8"), file), []);
	}
});
