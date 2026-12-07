/**
 * Suite for plan auto-approval: the conditions that approve a plan without a
 * person, the ones that hold it, and the stop paths the repo config sets.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
	cpSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

import { autoApprove } from "./hooks/plan/auto-approve.mjs";
import { approvalLines } from "./hooks/plan/frontmatter.mjs";

const SCRIPT = fileURLToPath(
	new URL("./hooks/plan/auto-approve.mjs", import.meta.url)
);
const FIXTURES = fileURLToPath(
	new URL("./__fixtures__/auto-approve", import.meta.url)
);
const TODAY = "2026-11-01";
const CONTRACT_STOP_PATHS = { dependency: [], contract: ["src/contracts/**"] };
const PASSING_FIT_REVIEW = "\n## Fit review\n\nround 1: proceed\n";
const ALL_FILES_SPEC = `## Affected systems\n\n\`\`\`text\n**\n\`\`\`\n${PASSING_FIT_REVIEW}`;
const tempRoots: string[] = [];

after(() => {
	for (const root of tempRoots) rmSync(root, { recursive: true, force: true });
});

const APPROVED_INTENT = "---\nstage: intent\nstatus: approved\n---\n";
const DRAFT_INTENT = "---\nstage: intent\nstatus: draft\n---\n";
const APPROVED_EPIC = "---\nstage: intent\nstatus: approved\nsize: epic\n---\n";
const DRAFT_EPIC = "---\nstage: intent\nstatus: draft\nsize: epic\n---\n";
const EPIC_SPEC =
	"---\nstage: spec\n---\n\n## Children\n\n| # | Name | What lands | Proves |\n| --- | --- | --- | --- |\n| `C1` | One | x | y |\n";

/**
 * Copies a fixture into a temp repo with a fake `.git`, so nothing writes into
 * this one, and gives it an approved `intent.md` so only the condition a test
 * is about can fail.
 */
function copyFixture(name: string): string {
	const root = mkdtempSync(path.join(os.tmpdir(), "auto-approve-"));
	tempRoots.push(root);
	const folder = path.join(root, name);
	mkdirSync(path.join(root, ".git"));
	cpSync(path.join(FIXTURES, name), folder, { recursive: true });
	writeFileSync(path.join(folder, "intent.md"), APPROVED_INTENT);

	return folder;
}

/**
 * Turns a copied fixture into an epic child: its intent is removed, its spec
 * gains `epic:` and `child:` lines, and, when `epicIntent` is given, a sibling
 * `epic-folder/intent.md` holds that text and `epic-folder/spec.md` holds
 * `epicSpec`, unless it is null.
 */
function makeChild(
	folder: string,
	epic: string,
	epicIntent: string | null,
	epicSpec: string | null = EPIC_SPEC
): void {
	rmSync(path.join(folder, "intent.md"));
	const specPath = path.join(folder, "spec.md");
	writeFileSync(
		specPath,
		readFileSync(specPath, "utf8").replace(
			"stage: spec\n",
			`stage: spec\nepic: ${epic}\nchild: C1\n`
		)
	);

	if (epicIntent !== null) {
		const epicFolder = path.join(path.dirname(folder), "epic-folder");
		mkdirSync(epicFolder);
		writeFileSync(path.join(epicFolder, "intent.md"), epicIntent);
		if (epicSpec !== null) {
			writeFileSync(path.join(epicFolder, "spec.md"), epicSpec);
		}
	}
}

function repoRootOf(folder: string): string {
	return path.dirname(folder);
}

function readPlan(folder: string): string {
	return readFileSync(path.join(folder, "plan.md"), "utf8");
}

function editPlan(folder: string, edit: (text: string) => string): void {
	writeFileSync(path.join(folder, "plan.md"), edit(readPlan(folder)));
}

function editedPlan(folder: string, edit: (text: string) => string): string {
	editPlan(folder, edit);

	return readPlan(folder);
}

function run(...args: string[]) {
	return spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8" });
}

describe("passing plans", () => {
	test("a clean plan gets the three approval lines and nothing else changes", () => {
		const folder = copyFixture("clean");
		const before = readPlan(folder);

		const result = autoApprove({ folder, today: TODAY });

		assert.equal(result.code, 0);
		assert.equal(
			readPlan(folder),
			before.replace(
				"status: draft\n",
				`status: approved\napproved_by: auto\napproved_at: ${TODAY}\n`
			)
		);
	});

	test("the CLI approves a clean plan with today's date and exits 0", () => {
		const folder = copyFixture("clean");

		const child = run(folder);

		assert.equal(child.status, 0, child.stderr);
		const lines = approvalLines(readPlan(folder));
		assert.equal(lines.status, "approved");
		assert.equal(lines.approved_by, "auto");
		assert.match(lines.approved_at ?? "", /^\d{4}-\d{2}-\d{2}$/);
	});

	test("--check exits 0 and writes nothing", () => {
		const folder = copyFixture("clean");
		const before = readPlan(folder);

		const child = run(folder, "--check");

		assert.equal(child.status, 0, child.stderr);
		assert.equal(readPlan(folder), before);
	});

	test("a round-1 blocking line that round 2 resolves still approves", () => {
		const folder = copyFixture("blocking-then-resolved");

		assert.equal(autoApprove({ folder, today: TODAY }).code, 0);
		assert.equal(approvalLines(readPlan(folder)).approved_by, "auto");
	});

	test("a plan is approved whatever its task count", () => {
		const folder = copyFixture("thirteen-tasks");

		assert.equal(autoApprove({ folder, today: TODAY }).code, 0);
		assert.equal(approvalLines(readPlan(folder)).approved_by, "auto");
	});

	test("a confirm round that resolves a blocking round 3 approves", () => {
		const folder = copyFixture("clean");
		editPlan(folder, (text) =>
			text.replace(
				"round 2: clean\n",
				"round 2: blocking 1\nround 3: blocking 2\nround 4: resolved 2\n"
			)
		);

		assert.equal(autoApprove({ folder, today: TODAY }).code, 0);
		assert.equal(approvalLines(readPlan(folder)).approved_by, "auto");
	});

	test("a confirm round that carries its leftover findings approves", () => {
		const folder = copyFixture("clean");
		editPlan(folder, (text) =>
			text.replace(
				"round 2: clean\n",
				"round 2: blocking 1\nround 3: blocking 2\nround 4: carried 2\n"
			)
		);

		assert.equal(autoApprove({ folder, today: TODAY }).code, 0);
		assert.equal(approvalLines(readPlan(folder)).approved_by, "auto");
	});

	test("a round before the confirm round can't carry findings", () => {
		const folder = copyFixture("clean");
		const before = editedPlan(folder, (text) =>
			text.replace("round 2: clean\n", "round 2: carried 1\n")
		);

		const result = autoApprove({ folder, today: TODAY });

		assert.equal(result.code, 1);
		assert.equal(
			result.message,
			'auto-approve: challenge failed: "round 2: carried 1" carries findings before round 4, and only a confirm round may'
		);
		assert.equal(readPlan(folder), before);
	});

	test("round lines written as list items approve", () => {
		const folder = copyFixture("clean");
		editPlan(folder, (text) =>
			text.replace(
				"round 1: clean\nround 2: clean\n",
				"- round 1: clean\n- round 2: clean\n"
			)
		);

		assert.equal(autoApprove({ folder, today: TODAY }).code, 0);
		assert.equal(approvalLines(readPlan(folder)).approved_by, "auto");
	});

	test("a list-item round 1 that carries findings is refused with the line after its dash", () => {
		const folder = copyFixture("clean");
		const before = editedPlan(folder, (text) =>
			text.replace(
				"round 1: clean\nround 2: clean\n",
				"- round 1: carried 1\n- round 2: clean\n"
			)
		);

		const result = autoApprove({ folder, today: TODAY });

		assert.equal(result.code, 1);
		assert.equal(
			result.message,
			'auto-approve: challenge failed: "round 1: carried 1" carries findings before round 4, and only a confirm round may'
		);
		assert.equal(readPlan(folder), before);
	});

	test("an already approved plan passes without being rewritten", () => {
		const folder = copyFixture("clean");
		editPlan(folder, (text) =>
			text.replace(
				"status: draft\n",
				"status: approved\napproved_by: Ada\napproved_at: 2026-10-01\n"
			)
		);
		const before = readPlan(folder);

		const result = autoApprove({ folder, today: TODAY });

		assert.equal(result.code, 0);
		assert.match(result.message, /already approved by Ada/);
		assert.equal(readPlan(folder), before);
	});

	test("--check on an approved plan exits 0 and writes nothing", () => {
		const folder = copyFixture("clean");
		editPlan(folder, (text) =>
			text.replace(
				"status: draft\n",
				"status: approved\napproved_by: Ada\napproved_at: 2026-10-01\n"
			)
		);
		const before = readFileSync(path.join(folder, "plan.md"));

		const child = run(folder, "--check");

		assert.equal(child.status, 0, child.stderr);
		assert.deepEqual(readFileSync(path.join(folder, "plan.md")), before);
	});

	test("a worktree's .git file counts as the repo root", () => {
		const folder = copyFixture("clean");
		const dotGit = path.join(repoRootOf(folder), ".git");
		rmSync(dotGit, { recursive: true });
		writeFileSync(dotGit, "gitdir: /elsewhere/.git/worktrees/w\n");

		assert.equal(autoApprove({ folder, today: TODAY }).code, 0);
	});
});

describe("an exact Affected systems line clears a stop path", () => {
	function writeFence(folder: string, lines: string[]): void {
		writeFileSync(
			path.join(folder, "spec.md"),
			`## Affected systems\n\n\`\`\`text\n${lines.join("\n")}\n\`\`\`\n${PASSING_FIT_REVIEW}`
		);
	}

	const EXACT_CASES = [
		["dependency-file", "package.json", undefined],
		["contract-path", "src/contracts/shape.ts", CONTRACT_STOP_PATHS],
	] as const;

	for (const [name, file, stopPaths] of EXACT_CASES) {
		test(`a stop-path file the fence names exactly approves (${name})`, () => {
			const folder = copyFixture(name);
			writeFence(folder, ["src/blocks/foo/**", file]);

			const result = autoApprove({ folder, today: TODAY, stopPaths });

			assert.equal(result.code, 0, result.message);
			assert.equal(approvalLines(readPlan(folder)).status, "approved");
		});
	}

	test("a stop-path file the fence covers only by a glob still fails", () => {
		const folder = copyFixture("dependency-file");
		writeFence(folder, ["src/blocks/foo/**", "package.*"]);
		const before = readPlan(folder);

		const child = run(folder);

		assert.equal(child.status, 1);
		assert.equal(
			child.stderr,
			"auto-approve: stop paths failed: T3 lists package.json, a dependency path (package.json)\n"
		);
		assert.equal(readPlan(folder), before);
	});

	test("a fence line that differs from the stop-path file only in case still fails", () => {
		const folder = copyFixture("dependency-file");
		writeFence(folder, ["src/blocks/foo/**", "Package.json", "*.json"]);
		const before = readPlan(folder);

		const child = run(folder);

		assert.equal(child.status, 1);
		assert.equal(
			child.stderr,
			"auto-approve: stop paths failed: T3 lists package.json, a dependency path (package.json)\n"
		);
		assert.equal(readPlan(folder), before);
	});
});

describe("failing conditions print one line, exit 1, and write nothing", () => {
	const FAILING = [
		[
			"outside-affected-systems",
			"affected systems failed: T3 lists src/components/bar/Bar.tsx, which no Affected systems glob matches",
		],
		[
			"one-round",
			"challenge failed: ## Challenge holds rounds 1, and rounds 1 and 2 are needed",
		],
		[
			"round-2-blocking",
			'challenge failed: the last round line reads "round 2: blocking 1"',
		],
		[
			"dependency-file",
			"stop paths failed: T3 lists package.json, a dependency path (package.json)",
		],
	] as const;

	for (const [name, expected] of FAILING) {
		test(`${name} fails with one condition line and writes nothing`, () => {
			const folder = copyFixture(name);
			const before = readPlan(folder);

			const child = run(folder);

			assert.equal(child.status, 1);
			assert.equal(child.stderr, `auto-approve: ${expected}\n`);
			assert.equal(readPlan(folder), before);
		});
	}

	test("contract-path fails on a configured contract stop path and writes nothing", () => {
		const folder = copyFixture("contract-path");
		const before = readPlan(folder);

		const result = autoApprove({
			folder,
			today: TODAY,
			stopPaths: CONTRACT_STOP_PATHS,
		});

		assert.equal(result.code, 1);
		assert.equal(
			result.message,
			"auto-approve: stop paths failed: T3 lists src/contracts/shape.ts, a contract path (src/contracts/**)"
		);
		assert.equal(readPlan(folder), before);
	});

	test("contract-path approves when the repo config sets no contract paths", () => {
		const folder = copyFixture("contract-path");

		assert.equal(
			autoApprove({ folder, today: TODAY, check: true }).code,
			0
		);
	});

	test("the CLI reads the contract stop paths from the repo's config", () => {
		const folder = copyFixture("contract-path");
		const configDir = path.join(repoRootOf(folder), ".ai-skills");
		mkdirSync(configDir);
		writeFileSync(
			path.join(configDir, "config.json"),
			JSON.stringify({ stopPaths: { contract: ["src/contracts/**"] } })
		);
		const before = readPlan(folder);

		const child = run(folder);

		assert.equal(child.status, 1);
		assert.equal(
			child.stderr,
			"auto-approve: stop paths failed: T3 lists src/contracts/shape.ts, a contract path (src/contracts/**)\n"
		);
		assert.equal(readPlan(folder), before);
	});

	test("the CLI reports a misspelled stopPaths key as a config error, not a stack trace", () => {
		const folder = copyFixture("clean");
		const configDir = path.join(repoRootOf(folder), ".ai-skills");
		mkdirSync(configDir);
		writeFileSync(
			path.join(configDir, "config.json"),
			JSON.stringify({ stopPaths: { contracts: ["src/contracts/**"] } })
		);
		const before = readPlan(folder);

		const child = run(folder);

		assert.equal(child.status, 2);
		assert.equal(
			child.stderr,
			'auto-approve: stopPaths has an unknown key "contracts"; the keys are "dependency" and "contract".\n'
		);
		assert.equal(readPlan(folder), before);
	});

	test("the CLI exits 2 on a stop-path list that is a string instead of an array", () => {
		const folder = copyFixture("contract-path");
		const configDir = path.join(repoRootOf(folder), ".ai-skills");
		mkdirSync(configDir);
		writeFileSync(
			path.join(configDir, "config.json"),
			JSON.stringify({ stopPaths: { contract: "src/contracts/**" } })
		);
		const before = readPlan(folder);

		const child = run(folder, "--check");

		assert.equal(child.status, 2);
		assert.equal(
			child.stderr,
			'auto-approve: stopPaths.contract is "src/contracts/**", which is not an array of patterns.\n'
		);
		assert.equal(readPlan(folder), before);
	});

	test("the CLI exits 2 on a config that does not parse instead of using the default stop paths", () => {
		const folder = copyFixture("contract-path");
		const configDir = path.join(repoRootOf(folder), ".ai-skills");
		mkdirSync(configDir);
		writeFileSync(
			path.join(configDir, "config.json"),
			'{ "stopPaths": { "contract": ["src/contracts/**"] }, }'
		);
		const before = readPlan(folder);

		const child = run(folder, "--check");

		assert.equal(child.status, 2);
		assert.match(
			child.stderr,
			/^auto-approve: \.ai-skills\/config\.json exists but is not a readable JSON object\.\n$/
		);
		assert.equal(readPlan(folder), before);
	});

	test("a config that sets dependency paths replaces the default list", () => {
		const folder = copyFixture("dependency-file");
		const configDir = path.join(repoRootOf(folder), ".ai-skills");
		mkdirSync(configDir);
		writeFileSync(
			path.join(configDir, "config.json"),
			JSON.stringify({ stopPaths: { dependency: ["Makefile"] } })
		);

		const child = run(folder, "--check");

		assert.equal(child.status, 0, child.stderr);
	});

	test("every failing condition is reported, not just the first", () => {
		const folder = copyFixture("contract-path");
		writeFileSync(
			path.join(folder, "spec.md"),
			`## Affected systems\n\n\`\`\`text\nsrc/blocks/foo/**\n\`\`\`\n${PASSING_FIT_REVIEW}`
		);

		const result = autoApprove({
			folder,
			today: TODAY,
			stopPaths: CONTRACT_STOP_PATHS,
		});

		assert.equal(result.code, 1);
		assert.deepEqual(
			result.message.split("\n").map((line) => line.split(" failed:")[0]),
			["auto-approve: affected systems", "auto-approve: stop paths"]
		);
	});

	test("a plan with no tasks fails the task count", () => {
		const folder = copyFixture("clean");
		editPlan(folder, (text) =>
			text.replace(/## Tasks[\s\S]*?## Challenge/, "## Tasks\n\n## Challenge")
		);

		const result = autoApprove({ folder, today: TODAY });

		assert.equal(result.code, 1);
		assert.equal(
			result.message,
			"auto-approve: task count failed: plan.md has no tasks"
		);
	});

	test("a duplicate task ID fails instead of throwing", () => {
		const folder = copyFixture("clean");
		editPlan(folder, (text) => text.replace("### T2:", "### T1:"));

		const result = autoApprove({ folder, today: TODAY });

		assert.equal(result.code, 1);
		assert.equal(
			result.message,
			"auto-approve: tasks failed: Duplicate task ID T1"
		);
	});

	test("a missing spec.md fails the fit review and Affected systems conditions", () => {
		const folder = copyFixture("clean");
		rmSync(path.join(folder, "spec.md"));

		const result = autoApprove({ folder, today: TODAY });

		assert.equal(result.code, 1);
		assert.deepEqual(result.message.split("\n"), [
			"auto-approve: fit review failed: spec.md has no round line under ## Fit review",
			"auto-approve: affected systems failed: spec.md has no fenced glob block under ## Affected systems",
		]);
	});

	test("an Affected systems glob with brackets matches the catch-all route literally", () => {
		const folder = copyFixture("clean");
		writeFileSync(
			path.join(folder, "spec.md"),
			`## Affected systems\n\n\`\`\`text\nsrc/app/[...slug]/**\n\`\`\`\n${PASSING_FIT_REVIEW}`
		);
		editPlan(folder, (text) =>
			text
				.replace(
					"src/blocks/foo/view.tsx, src/blocks/foo/view.test.tsx",
					"src/app/[...slug]/page.tsx"
				)
				.replace("src/blocks/foo/schema.ts", "src/app/s/page.tsx")
		);

		const result = autoApprove({ folder, today: TODAY, check: true });

		assert.deepEqual(result.message.split("\n"), [
			"auto-approve: affected systems failed: T2 lists src/app/s/page.tsx, which no Affected systems glob matches",
		]);
	});

	test("a spec whose Affected systems fence is empty fails", () => {
		const folder = copyFixture("clean");
		writeFileSync(
			path.join(folder, "spec.md"),
			`## Affected systems\n\n\`\`\`text\n\n\`\`\`\n${PASSING_FIT_REVIEW}`
		);

		assert.equal(
			autoApprove({ folder, today: TODAY }).message,
			"auto-approve: affected systems failed: spec.md has no fenced glob block under ## Affected systems"
		);
	});

	test("round lines inside an HTML comment don't count", () => {
		const folder = copyFixture("clean");
		editPlan(folder, (text) =>
			text.replace(
				"round 1: clean\nround 2: clean",
				"<!--\nround 1: clean\nround 2: clean\n-->"
			)
		);

		assert.match(
			autoApprove({ folder, today: TODAY }).message,
			/holds rounds none/
		);
	});

	test("a plan with no status line fails the frontmatter check", () => {
		const folder = copyFixture("clean");
		editPlan(folder, (text) => text.replace("status: draft\n", ""));

		const result = autoApprove({ folder, check: true, today: TODAY });

		assert.equal(result.code, 1);
		assert.equal(
			result.message,
			"auto-approve: frontmatter failed: plan.md has no status line"
		);
	});

	test("a status other than draft or approved is not overwritten", () => {
		const folder = copyFixture("clean");
		editPlan(folder, (text) => text.replace("status: draft", "status: review"));
		const before = readPlan(folder);

		const result = autoApprove({ folder, today: TODAY });

		assert.equal(result.code, 1);
		assert.match(result.message, /^auto-approve: frontmatter failed/);
		assert.equal(readPlan(folder), before);
	});

	test("a capitalized Status: draft line fails instead of reporting an approval it never wrote", () => {
		const folder = copyFixture("clean");
		editPlan(folder, (text) => text.replace("status: draft", "Status: draft"));
		const before = readPlan(folder);

		const child = run(folder);

		assert.equal(child.status, 1);
		assert.match(child.stderr, /status line is not a plain "status: draft"/);
		assert.equal(readPlan(folder), before);
	});

	test("a plan folder with no git checkout above it fails the files check", () => {
		const folder = copyFixture("clean");
		rmSync(path.join(folder, "..", ".git"), { recursive: true });

		assert.match(
			autoApprove({ folder, check: true, today: TODAY }).message,
			/files failed: no git checkout above the plan folder/
		);
	});
});

describe("the intent behind the plan", () => {
	test("a folder whose own intent is approved passes", () => {
		assert.equal(
			autoApprove({ folder: copyFixture("clean"), check: true, today: TODAY })
				.code,
			0
		);
	});

	test("a folder whose own intent is a draft fails and writes nothing", () => {
		const folder = copyFixture("clean");
		writeFileSync(path.join(folder, "intent.md"), DRAFT_INTENT);
		const before = readPlan(folder);

		const result = autoApprove({ folder, today: TODAY });

		assert.equal(result.code, 1);
		assert.equal(
			result.message,
			`auto-approve: intent failed: ${path.join(folder, "intent.md")} reads status: draft, not status: approved`
		);
		assert.equal(readPlan(folder), before);
	});

	test("an epic child under an approved epic intent approves", () => {
		const folder = copyFixture("clean");
		makeChild(folder, "epic-folder", APPROVED_EPIC);

		assert.equal(autoApprove({ folder, today: TODAY }).code, 0);
		assert.equal(approvalLines(readPlan(folder)).approved_by, "auto");
	});

	test("an epic child naming an approved intent that isn't an epic fails", () => {
		const folder = copyFixture("clean");
		makeChild(folder, "epic-folder", APPROVED_INTENT);

		assert.match(
			autoApprove({ folder, check: true, today: TODAY }).message,
			/^auto-approve: intent failed: \S+spec\.md names epic "epic-folder", but \S+intent\.md reads no size, not size: epic$/
		);
	});

	test("an epic child under a draft epic intent fails", () => {
		const folder = copyFixture("clean");
		makeChild(folder, "epic-folder", DRAFT_EPIC);
		const epicIntent = path.join(
			path.dirname(folder),
			"epic-folder",
			"intent.md"
		);

		assert.equal(
			autoApprove({ folder, check: true, today: TODAY }).message,
			`auto-approve: intent failed: ${epicIntent} reads status: draft, not status: approved`
		);
	});

	test("an epic child naming a missing epic folder fails", () => {
		const folder = copyFixture("clean");
		makeChild(folder, "epic-folder", null);

		assert.match(
			autoApprove({ folder, check: true, today: TODAY }).message,
			/^auto-approve: intent failed: \S+spec\.md names epic "epic-folder", and \S+intent\.md does not exist$/
		);
	});

	test("an epic child the epic's ## Children table doesn't list fails", () => {
		const folder = copyFixture("clean");
		makeChild(
			folder,
			"epic-folder",
			APPROVED_EPIC,
			EPIC_SPEC.replace("`C1`", "C2")
		);

		assert.match(
			autoApprove({ folder, check: true, today: TODAY }).message,
			/^auto-approve: intent failed: \S+spec\.md names child "C1", which no row of ## Children in \S+spec\.md names in its first column$/
		);
	});

	test("an epic child whose epic has no spec.md fails", () => {
		const folder = copyFixture("clean");
		makeChild(folder, "epic-folder", APPROVED_EPIC, null);

		assert.equal(autoApprove({ folder, check: true, today: TODAY }).code, 1);
	});

	for (const value of ["../epic-folder", "plans/epic-folder", "a\\b", ".."]) {
		test(`an epic: value ${JSON.stringify(value)} that isn't a folder name fails`, () => {
			const folder = copyFixture("clean");
			makeChild(folder, value, null);
			mkdirSync(path.join(path.dirname(folder), "epic-folder"));
			writeFileSync(
				path.join(path.dirname(folder), "epic-folder", "intent.md"),
				APPROVED_INTENT
			);

			const result = autoApprove({ folder, check: true, today: TODAY });

			assert.equal(result.code, 1);
			assert.match(result.message, /which is not a plan folder name$/);
		});
	}

	test("a folder with no intent and no epic: line fails", () => {
		const folder = copyFixture("clean");
		rmSync(path.join(folder, "intent.md"));

		assert.equal(
			autoApprove({ folder, check: true, today: TODAY }).message,
			`auto-approve: intent failed: ${folder} holds no intent.md, and ${path.join(folder, "spec.md")} has no epic: line`
		);
	});
});

describe("task files and challenge rounds that can't slip past the checks", () => {
	const FILES_FAILURES: [string, (text: string) => string, RegExp][] = [
		[
			"a task with no files line",
			(text) =>
				text.replace(
					"- files: src/blocks/foo/schema.ts\n",
					"- proof fails on main: yes\n"
				),
			/files failed: T2 lists no files/,
		],
		[
			"a miscased Files key",
			(text) =>
				text.replace(
					"- files: src/blocks/foo/schema.ts",
					"- Files: package.json"
				),
			/tasks failed: T2: unknown field "Files"/,
		],
		[
			"a glob in files",
			(text) => text.replace("src/blocks/foo/schema.ts", "src/blocks/foo/**"),
			/tasks failed: T2: files entry "src\/blocks\/foo\/\*\*"/,
		],
		[
			"a case variant of a dependency file",
			(text) =>
				text.replace("src/blocks/foo/schema.ts", "src/blocks/foo/Package.json"),
			/stop paths failed: T2 lists src\/blocks\/foo\/Package\.json, a dependency path/,
		],
		[
			"a path climbing out of the repo",
			(text) => text.replace("src/blocks/foo/schema.ts", "../outside.ts"),
			/files failed: T2 lists \.\.\/outside\.ts, which is outside the repo/,
		],
		[
			"a depends on ID that names no task",
			(text) => text.replace("- depends on: none", "- depends on: T99"),
			/tasks failed: T1: depends on T99, which names no task/,
		],
	];

	for (const [label, edit, pattern] of FILES_FAILURES) {
		test(`${label} fails auto-approval`, () => {
			const folder = copyFixture("clean");
			writeFileSync(path.join(folder, "spec.md"), ALL_FILES_SPEC);
			editPlan(folder, edit);

			const result = autoApprove({ folder, check: true, today: TODAY });

			assert.equal(result.code, 1, result.message);
			assert.match(result.message, pattern);
		});
	}

	test("a backticked contract file that climbs out of its folder fails the stop paths", () => {
		const folder = copyFixture("clean");
		writeFileSync(path.join(folder, "spec.md"), ALL_FILES_SPEC);
		editPlan(folder, (text) =>
			text.replace(
				"src/blocks/foo/schema.ts",
				"`src/blocks/foo/../../contracts/shape.ts`"
			)
		);

		const result = autoApprove({
			folder,
			check: true,
			today: TODAY,
			stopPaths: CONTRACT_STOP_PATHS,
		});

		assert.equal(result.code, 1, result.message);
		assert.match(
			result.message,
			/stop paths failed: T2 lists src\/blocks\/foo\/\.\.\/\.\.\/contracts\/shape\.ts, a contract path/
		);
	});

	test("a bare directory holding a contract tree fails the stop paths", () => {
		const folder = copyFixture("clean");
		writeFileSync(path.join(folder, "spec.md"), ALL_FILES_SPEC);
		editPlan(folder, (text) =>
			text.replace("src/blocks/foo/schema.ts", "src/contracts")
		);

		assert.match(
			autoApprove({
				folder,
				check: true,
				today: TODAY,
				stopPaths: CONTRACT_STOP_PATHS,
			}).message,
			/T2 lists src\/contracts, a contract path \(src\/contracts\/\*\*\)/
		);
	});

	const DIRECTORY_ENTRIES: [string, RegExp][] = [
		["admin", /files failed: T2 lists admin, which is a directory, not a file/],
		[
			"admin/",
			/tasks failed: T2: files entry "admin\/" names a directory; list the files, not the directory/,
		],
		[".", /tasks failed: T2: files entry "\." names the repo root, not a file/],
		["nowhere/..", /files failed: T2 lists nowhere\/\.\., which is a directory/],
	];

	for (const [entry, pattern] of DIRECTORY_ENTRIES) {
		test(`a files entry "${entry}" naming a directory fails auto-approval`, () => {
			const folder = copyFixture("clean");
			mkdirSync(path.join(folder, "..", "admin"));
			writeFileSync(path.join(folder, "spec.md"), ALL_FILES_SPEC);
			editPlan(folder, (text) =>
				text.replace("src/blocks/foo/schema.ts", entry)
			);

			const result = autoApprove({ folder, check: true, today: TODAY });

			assert.equal(result.code, 1, result.message);
			assert.match(result.message, pattern);
		});
	}

	const CHALLENGE_FAILURES: [string, RegExp][] = [
		[
			"round 2: blocking 1\nround 1: clean\nround 1: clean",
			/repeats a round number/,
		],
		["round 1: clean\nround 3: clean", /holds rounds 1, 3, and rounds 1 and 2/],
		[
			"round 2: blocking 1\nround 1: clean",
			/the last round line reads "round 2: blocking 1"/,
		],
		[
			"round 1: clean\nround 2: clean\nround 3: carried 1",
			/"round 3: carried 1" carries findings before round 4/,
		],
		[
			"round 1: clean\nround 2: clean\nround 4: blocking 1",
			/the last round line reads "round 4: blocking 1"/,
		],
	];

	for (const [rounds, pattern] of CHALLENGE_FAILURES) {
		test(`challenge rounds ${JSON.stringify(rounds)} fail`, () => {
			const folder = copyFixture("clean");
			editPlan(folder, (text) =>
				text.replace("round 1: clean\nround 2: clean", rounds)
			);

			assert.match(
				autoApprove({ folder, check: true, today: TODAY }).message,
				pattern
			);
		});
	}

	test("challenge rounds are judged by the highest number, not file order", () => {
		const folder = copyFixture("clean");
		editPlan(folder, (text) =>
			text.replace(
				"round 1: clean\nround 2: clean",
				"round 2: clean\nround 1: blocking 1"
			)
		);

		assert.equal(autoApprove({ folder, check: true, today: TODAY }).code, 0);
	});
});

describe("the spec's fit review", () => {
	/**
	 * Replaces the `## Fit review` section at the end of `spec.md` with `lines`,
	 * or removes it when `lines` is null.
	 */
	function writeFitReview(folder: string, lines: string | null): void {
		const specPath = path.join(folder, "spec.md");
		const spec = readFileSync(specPath, "utf8");
		const start = spec.indexOf("\n## Fit review");
		const rest = start === -1 ? spec : `${spec.slice(0, start)}\n`;
		writeFileSync(
			specPath,
			lines === null ? rest : `${rest}\n## Fit review\n\n${lines}\n`
		);
	}

	test("a spec with no fit review line fails on that condition alone and writes nothing", () => {
		const folder = copyFixture("clean");
		writeFitReview(folder, null);
		const before = readPlan(folder);

		const child = run(folder);

		assert.equal(child.status, 1);
		assert.equal(
			child.stderr,
			"auto-approve: fit review failed: spec.md has no round line under ## Fit review\n"
		);
		assert.equal(readPlan(folder), before);
	});

	test("the same spec with a passing fit review line approves", () => {
		const folder = copyFixture("clean");
		writeFitReview(folder, null);
		assert.equal(autoApprove({ folder, check: true, today: TODAY }).code, 1);
		writeFitReview(folder, "round 1: proceed");

		const result = autoApprove({ folder, today: TODAY });

		assert.equal(result.code, 0, result.message);
		assert.equal(approvalLines(readPlan(folder)).approved_by, "auto");
	});

	for (const verdict of ["proceed with changes", "don't proceed"]) {
		test(`a passing round 1 under a round 2 reading "${verdict}" fails`, () => {
			const folder = copyFixture("clean");
			writeFitReview(folder, `round 1: proceed\nround 2: ${verdict}`);
			const before = readPlan(folder);

			const result = autoApprove({ folder, today: TODAY });

			assert.equal(result.code, 1);
			assert.equal(
				result.message,
				`auto-approve: fit review failed: the last round line reads "round 2: ${verdict}"`
			);
			assert.equal(readPlan(folder), before);
		});
	}

	test("an epic child is judged by its own spec's fit review, not the epic's", () => {
		const folder = copyFixture("clean");
		makeChild(
			folder,
			"epic-folder",
			APPROVED_EPIC,
			`${EPIC_SPEC}\n## Fit review\n\nround 1: proceed\n`
		);
		writeFitReview(folder, null);

		assert.equal(
			autoApprove({ folder, check: true, today: TODAY }).message,
			"auto-approve: fit review failed: spec.md has no round line under ## Fit review"
		);

		writeFitReview(folder, "round 1: proceed");

		assert.equal(autoApprove({ folder, today: TODAY }).code, 0);
		assert.equal(approvalLines(readPlan(folder)).approved_by, "auto");
	});

	test("a spec edited only in its Affected systems block keeps its passing line", () => {
		const folder = copyFixture("dependency-file");
		const specPath = path.join(folder, "spec.md");
		writeFileSync(
			specPath,
			readFileSync(specPath, "utf8").replace(
				"src/blocks/foo/**\n",
				"src/blocks/foo/**\npackage.json\n"
			)
		);

		const result = autoApprove({ folder, today: TODAY });

		assert.equal(result.code, 0, result.message);
		assert.equal(approvalLines(readPlan(folder)).status, "approved");
	});

	const PASSING_HISTORIES: [string, string][] = [
		["a dashed round line", "- round 1: proceed"],
		[
			"a round 3 proceed after two rounds of changes",
			"round 1: proceed with changes\n  - Q3: weigh the existing helper\nround 2: don't proceed\nround 3: proceed",
		],
		[
			"proceed by person at round 4",
			"round 1: proceed with changes\nround 2: proceed with changes\nround 3: don't proceed\nround 4: proceed by person\n  - Hunter: \"go ahead with it\"",
		],
		[
			"proceed by architect at round 4, over three failing rounds",
			"round 1: proceed with changes\nround 2: proceed with changes\nround 3: don't proceed\nround 4: proceed by architect\n  - prism-architect: \"the revised spec settles round 3's findings\"",
		],
		[
			"proceed by person below round 3, over an intent-level verdict",
			"round 1: don't proceed\n  - intent-level\nround 2: proceed by person\n  - Hunter: \"the spec's approach stands\"",
		],
		[
			"lines judged by the highest number, not file order",
			"round 2: proceed\nround 1: proceed with changes",
		],
		[
			"an indented round line, read as a sub-bullet",
			"round 1: proceed\n  round 2: don't proceed",
		],
		[
			"a failing line inside an HTML comment",
			"round 1: proceed\n<!--\nround 2: don't proceed\n-->",
		],
		[
			"prose that opens with round and no number",
			"round 1: proceed\nRound trip notes: nothing to add.",
		],
	];

	for (const [label, lines] of PASSING_HISTORIES) {
		test(`${label} passes`, () => {
			const folder = copyFixture("clean");
			writeFitReview(folder, lines);

			const result = autoApprove({ folder, check: true, today: TODAY });

			assert.equal(result.code, 0, result.message);
		});
	}

	const FAILING_HISTORIES: [string, string, string][] = [
		[
			"a repeated round number",
			"round 1: proceed with changes\nround 1: proceed",
			"## Fit review repeats a round number",
		],
		[
			"a round line with an unknown verdict",
			"round 1: proceed\nround 2: procede",
			'"round 2: procede" under ## Fit review doesn\'t read as round <n>: <verdict>',
		],
		[
			"a round line with text after the verdict",
			"round 1: proceed — looks fine",
			'"round 1: proceed — looks fine" under ## Fit review doesn\'t read as round <n>: <verdict>',
		],
		[
			"a round line with a curly apostrophe",
			"round 1: proceed\n- round 2: don’t proceed",
			'"round 2: don’t proceed" under ## Fit review doesn\'t read as round <n>: <verdict>',
		],
		[
			"a capitalized round line",
			"round 1: proceed\nRound 2: don't proceed",
			'"Round 2: don\'t proceed" under ## Fit review doesn\'t read as round <n>: <verdict>',
		],
		[
			"a round line with no space before its number",
			"round 1: proceed\nround2: don't proceed",
			'"round2: don\'t proceed" under ## Fit review doesn\'t read as round <n>: <verdict>',
		],
		[
			"a round line with a tab before its number",
			"round 1: proceed\nround\t2: don't proceed",
			'"round\t2: don\'t proceed" under ## Fit review doesn\'t read as round <n>: <verdict>',
		],
		[
			"a round line behind a star bullet",
			"round 1: proceed\n* round 2: don't proceed",
			'"* round 2: don\'t proceed" under ## Fit review doesn\'t read as round <n>: <verdict>',
		],
		[
			"a round line behind a numbered bullet",
			"round 1: proceed\n1. round 2: don't proceed",
			'"1. round 2: don\'t proceed" under ## Fit review doesn\'t read as round <n>: <verdict>',
		],
		[
			"a bold round line",
			"round 1: proceed\n**round 2**: don't proceed",
			'"**round 2**: don\'t proceed" under ## Fit review doesn\'t read as round <n>: <verdict>',
		],
		[
			"a bold round line behind a dash",
			"round 1: proceed\n- **round 2**: don't proceed",
			'"**round 2**: don\'t proceed" under ## Fit review doesn\'t read as round <n>: <verdict>',
		],
		[
			"a round line behind a plus bullet",
			"round 1: proceed\n+ round 2: don't proceed",
			'"+ round 2: don\'t proceed" under ## Fit review doesn\'t read as round <n>: <verdict>',
		],
		[
			"a round line in a blockquote",
			"round 1: proceed\n> round 2: don't proceed",
			'"> round 2: don\'t proceed" under ## Fit review doesn\'t read as round <n>: <verdict>',
		],
		[
			"a round line with two spaces after its dash",
			"round 1: proceed\n-  round 2: don't proceed",
			'" round 2: don\'t proceed" under ## Fit review doesn\'t read as round <n>: <verdict>',
		],
		[
			"a bare proceed at round 4",
			"round 1: proceed with changes\nround 2: proceed with changes\nround 3: don't proceed\nround 4: proceed",
			'the last round line reads "round 4: proceed", and after round 3 only "proceed by architect" or "proceed by person" passes',
		],
		[
			"prose with no round line",
			"Winston found nothing to change.",
			"spec.md has no round line under ## Fit review",
		],
	];

	for (const [label, lines, detail] of FAILING_HISTORIES) {
		test(`${label} fails the fit review`, () => {
			const folder = copyFixture("clean");
			writeFitReview(folder, lines);

			const result = autoApprove({ folder, check: true, today: TODAY });

			assert.equal(result.code, 1);
			assert.equal(result.message, `auto-approve: fit review failed: ${detail}`);
		});
	}
});

describe("usage errors exit 2", () => {
	test("no arguments is a usage error", () => {
		const child = run();

		assert.equal(child.status, 2);
		assert.equal(
			child.stderr,
			"Usage: auto-approve.mjs <plan-folder> [--check]\n"
		);
	});

	test("an unknown flag is a usage error", () => {
		assert.equal(run(copyFixture("clean"), "--force").status, 2);
	});

	test("two folders is a usage error", () => {
		assert.equal(run(copyFixture("clean"), copyFixture("clean")).status, 2);
	});

	test("a folder with no plan.md is a usage error", () => {
		const folder = copyFixture("clean");
		rmSync(path.join(folder, "plan.md"));

		const child = run(folder);

		assert.equal(child.status, 2);
		assert.match(child.stderr, /holds no plan\.md/);
	});
});
