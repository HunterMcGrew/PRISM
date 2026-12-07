/**
 * Suite for the catching-test check: each test file's outcome on the base
 * commit and at head, the enforcement marks, the control run, the exit codes,
 * and the base worktree's isolation and cleanup.
 *
 * Every fixture is written into a scratch repo in the system temp directory
 * at runtime. Their test files are zero-dependency `.test.mjs` files run with
 * `node --test`, because a scratch repo outside PRISM can't load `tsx`. Only
 * the PRISM-repo case adds a worktree to the real repo, and it removes it in a
 * `finally`.
 */
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import {
	chmodSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	realpathSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

import { runCatching, withBaseWorktree } from "./hooks/verify/catching.mjs";
import { readMarkers } from "./hooks/verify/catching.mjs";

const SCRIPT = fileURLToPath(new URL("./hooks/verify/catching.mjs", import.meta.url));
const PRISM_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const COMMAND = "node --test";
const GLOBAL_CONFIG_DIR = mkdtempSync(path.join(os.tmpdir(), "verify-catching-gitcfg-"));
const EMPTY_GLOBAL_CONFIG = path.join(GLOBAL_CONFIG_DIR, "gitconfig");
writeFileSync(EMPTY_GLOBAL_CONFIG, "");

/**
 * The environment for every git call and child process the suite starts.
 * `NODE_TEST_CONTEXT` is dropped because a nested `node --test` that inherits
 * it exits 0 on a failing file.
 */
const CHILD_ENV: NodeJS.ProcessEnv = {
	...process.env,
	GIT_CONFIG_GLOBAL: EMPTY_GLOBAL_CONFIG,
	GIT_CONFIG_NOSYSTEM: "1",
	GIT_AUTHOR_NAME: "Test",
	GIT_AUTHOR_EMAIL: "test@example.com",
	GIT_COMMITTER_NAME: "Test",
	GIT_COMMITTER_EMAIL: "test@example.com",
};
delete CHILD_ENV["NODE_TEST_CONTEXT"];

const tempDirs: string[] = [GLOBAL_CONFIG_DIR];

after(() => {
	for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

const PASS = 'import test from "node:test";\ntest("passes", () => {});\n';
const FAIL =
	'import test from "node:test";\nimport assert from "node:assert";\ntest("fails", () => { assert.fail("no"); });\n';
const VALUE_TEST =
	'import test from "node:test";\nimport assert from "node:assert";\nimport { value } from "../src/value.mjs";\ntest("value is 2", () => { assert.equal(value, 2); });\n';
const HELPER_TEST =
	'import test from "node:test";\nimport { helper } from "../src/helper.mjs";\ntest("helper runs", () => { helper(); });\n';
const SLOW_TEST =
	'import test from "node:test";\nimport assert from "node:assert";\nimport { value } from "../src/value.mjs";\ntest("value is 2", async () => { await new Promise((r) => setTimeout(r, 400)); assert.equal(value, 2); });\n';
// Exits on its own a few seconds past the short timeout, because the timeout
// kill reaches only the process the shell runs, and the per-file test process
// that `node --test` starts would otherwise never end.
const HANG_TEST =
	'import test from "node:test";\ntest("hangs", () => new Promise((r) => setTimeout(r, 4000)));\n';

const CONTROL = { "tests/a-control.test.mjs": PASS };
const BASE_SOURCE = { "src/value.mjs": "export const value = 1;\n" };
const HEAD_SOURCE = { "src/value.mjs": "export const value = 2;\n" };

function git(cwd: string, ...args: string[]): string {
	return execFileSync("git", args, { cwd, env: CHILD_ENV, encoding: "utf8" });
}

function write(repo: string, file: string, content: string): void {
	const target = path.join(repo, file);
	mkdirSync(path.dirname(target), { recursive: true });
	writeFileSync(target, content);
}

/**
 * A repo whose `main` holds `baseFiles` and the config, with `feature` checked
 * out one commit later holding `headFiles` on top. A null head entry deletes
 * the file.
 */
function createRepo(
	baseFiles: Record<string, string>,
	headFiles: Record<string, string | null>,
	config: object = {}
): string {
	const repo = mkdtempSync(path.join(os.tmpdir(), "verify-catching-"));
	tempDirs.push(repo);
	git(repo, "init", "-q", "-b", "main");
	write(repo, ".ai-skills/config.json", `${JSON.stringify(config)}\n`);
	write(repo, "README.md", "base\n");
	for (const [file, content] of Object.entries(baseFiles)) write(repo, file, content);
	git(repo, "add", "-A");
	git(repo, "commit", "-q", "-m", "Base");
	git(repo, "checkout", "-q", "-b", "feature");
	for (const [file, content] of Object.entries(headFiles)) {
		if (content === null) rmSync(path.join(repo, file));
		else write(repo, file, content);
	}
	write(repo, "README.md", "head\n");
	git(repo, "add", "-A");
	git(repo, "commit", "-q", "-m", "Head");

	return repo;
}

function writePlan(repo: string, text: string): string {
	const plan = path.join(repo, ".prism", "plans", "t", "plan.md");
	mkdirSync(path.dirname(plan), { recursive: true });
	writeFileSync(plan, text);

	return plan;
}

type Mark = "proof fails on main: yes" | "preserves behavior: yes";

function taskPlan(tasks: { files: string[]; mark?: Mark; amended?: string[] }[]): string {
	const sections = tasks.map((task, index) =>
		[
			`### T${index + 1}: Task ${index + 1}`,
			"",
			`- files: ${task.files.join(", ")}`,
			"- proof: node --test",
			...(task.mark ? [`- ${task.mark}`] : []),
			"- depends on: none",
			...(task.amended ?? []).map((file) => `- amended: ${file}: added in review`),
			"",
		].join("\n")
	);

	return ["# Plan", "", "## Tasks", "", ...sections].join("\n");
}

function check(plan: string, options: { command?: string; timeoutMs?: number } = {}) {
	const result = runCatching(plan, { base: "main", command: COMMAND, ...options });
	if ("message" in result) assert.fail(`expected a report, got: ${result.message}`);

	return result;
}

function outcomes(files: { file: string; outcome: string | null }[]): Record<string, string | null> {
	return Object.fromEntries(files.map((entry) => [entry.file, entry.outcome]));
}

/** The registered worktrees under `<toplevel>/.prism-catching/`, where every run's base worktree sits. */
function catchingEntries(repo: string): string[] {
	const toplevel = git(repo, "rev-parse", "--show-toplevel").trim();
	const prefix = path.join(toplevel, ".prism-catching") + path.sep;

	return git(repo, "worktree", "list", "--porcelain")
		.split("\n")
		.filter((line) => line.startsWith("worktree "))
		.map((line) => line.slice("worktree ".length))
		.filter((dir) => path.resolve(dir).startsWith(prefix));
}

describe("outcomes", () => {
	test("a new test that fails on base and passes at head catches, one passing on both passes on base, and one failing at head fails at head", () => {
		const repo = createRepo(
			{ ...CONTROL, ...BASE_SOURCE },
			{
				...HEAD_SOURCE,
				"tests/catch.test.mjs": VALUE_TEST,
				"tests/pass.test.mjs": PASS,
				"tests/broken.test.mjs": FAIL,
			}
		);
		const { code, output } = check(writePlan(repo, "# Plan\n"));

		assert.equal(code, 0);
		assert.equal(output.result, "pass");
		assert.equal(output.control, "tests/a-control.test.mjs");
		assert.equal(output.base, git(repo, "rev-parse", "main").trim());
		assert.equal(output.head, git(repo, "rev-parse", "HEAD").trim());
		assert.deepEqual(outcomes(output.files), {
			"tests/broken.test.mjs": "fails-at-head",
			"tests/catch.test.mjs": "catches",
			"tests/pass.test.mjs": "passes-on-base",
		});
		assert.ok(output.files.every((entry) => entry.enforce === null));
	});

	test("a failing file reads as failing when the caller runs under a test runner", () => {
		const repo = createRepo(CONTROL, { "tests/broken.test.mjs": FAIL });
		const previous = process.env["NODE_TEST_CONTEXT"];
		process.env["NODE_TEST_CONTEXT"] = "child-v8";

		try {
			const { output } = check(writePlan(repo, "# Plan\n"));

			assert.deepEqual(outcomes(output.files), { "tests/broken.test.mjs": "fails-at-head" });
		} finally {
			if (previous === undefined) delete process.env["NODE_TEST_CONTEXT"];
			else process.env["NODE_TEST_CONTEXT"] = previous;
		}
	});

	test("a test whose import the base commit lacks catches", () => {
		const repo = createRepo(CONTROL, {
			"src/helper.mjs": "export function helper() {}\n",
			"tests/helper.test.mjs": HELPER_TEST,
		});

		assert.deepEqual(outcomes(check(writePlan(repo, "# Plan\n")).output.files), {
			"tests/helper.test.mjs": "catches",
		});
	});

	test("a deleted test file is skipped and a renamed one counts under its new path", () => {
		const repo = createRepo(
			{ ...CONTROL, "tests/gone.test.mjs": PASS, "tests/old.test.mjs": FAIL + "// old\n" },
			{ "tests/gone.test.mjs": null, "tests/old.test.mjs": null, "tests/new.test.mjs": FAIL + "// old\n" }
		);

		assert.deepEqual(outcomes(check(writePlan(repo, "# Plan\n")).output.files), {
			"tests/new.test.mjs": "fails-at-head",
		});
	});

	test("only .test and .spec files are listed or picked as the control, so a helper under __tests__/ is neither", () => {
		const repo = createRepo(
			{ ...CONTROL, "__tests__/fixtures.mjs": "export const fixture = 1;\n" },
			{ "__tests__/helper.mjs": "export function helper() {}\n", "tests/pass.test.mjs": PASS }
		);
		const { output } = check(writePlan(repo, "# Plan\n"));

		assert.equal(output.control, "tests/a-control.test.mjs");
		assert.deepEqual(outcomes(output.files), { "tests/pass.test.mjs": "passes-on-base" });
	});

	test("a new or changed helper the testGlobs match reaches base at its head version without being listed", () => {
		const repo = createRepo(
			{ ...CONTROL, "test/helpers/changed.mjs": "export const n = 1;\n" },
			{
				"test/helpers/changed.mjs": "export const n = 2;\n",
				"test/helpers/new.mjs": "export const m = 2;\n",
				"test/uses-helpers.test.mjs":
					'import test from "node:test";\nimport assert from "node:assert";\nimport { n } from "./helpers/changed.mjs";\nimport { m } from "./helpers/new.mjs";\ntest("helpers", () => { assert.equal(n + m, 4); });\n',
			}
		);

		assert.deepEqual(outcomes(check(writePlan(repo, "# Plan\n")).output.files), {
			"test/uses-helpers.test.mjs": "passes-on-base",
		});
	});

	// Windows has no executable bit for git to keep.
	test(
		"an executable fixture the testGlobs match reaches base still executable",
		{ skip: process.platform === "win32" },
		() => {
			const repo = createRepo(CONTROL, {
				"test/uses-fixture.test.mjs":
					'import test from "node:test";\nimport { execFileSync } from "node:child_process";\nimport { fileURLToPath } from "node:url";\ntest("fixture runs", () => { execFileSync(fileURLToPath(new URL("./fixtures/run.sh", import.meta.url))); });\n',
			});
			write(repo, "test/fixtures/run.sh", "#!/bin/sh\nexit 0\n");
			chmodSync(path.join(repo, "test", "fixtures", "run.sh"), 0o755);
			git(repo, "add", "-A");
			git(repo, "commit", "-q", "-m", "Fixture");

			assert.deepEqual(outcomes(check(writePlan(repo, "# Plan\n")).output.files), {
				"test/uses-fixture.test.mjs": "passes-on-base",
			});
		}
	);

	test("a submodule entry under a test folder doesn't stop the base side", () => {
		const repo = createRepo(CONTROL, { "tests/pass.test.mjs": PASS });
		// A submodule's commit lives in another repo, so this one doesn't hold it.
		const missing = "1".repeat(40);
		git(repo, "update-index", "--add", "--cacheinfo", `160000,${missing},test/vendor`);
		git(repo, "commit", "-q", "-m", "Submodule entry");
		const plan = writePlan(
			repo,
			taskPlan([{ files: ["tests/pass.test.mjs"], mark: "preserves behavior: yes" }])
		);
		const { code, output } = check(plan);

		assert.equal(code, 0, output.why ?? "");
		assert.equal(output.result, "pass");
		assert.deepEqual(outcomes(output.files), { "tests/pass.test.mjs": "passes-on-base" });
	});

	test("every listed file is on base before any runs there, so one importing another listed file finds it", () => {
		const repo = createRepo(CONTROL, {
			"tests/a-user.test.mjs":
				'import test from "node:test";\nimport assert from "node:assert";\nimport { shared } from "./b-shared.test.mjs";\ntest("user", () => { assert.equal(shared, 2); });\n',
			"tests/b-shared.test.mjs":
				'import test from "node:test";\nexport const shared = 2;\ntest("shared", () => {});\n',
		});

		assert.deepEqual(outcomes(check(writePlan(repo, "# Plan\n")).output.files), {
			"tests/a-user.test.mjs": "passes-on-base",
			"tests/b-shared.test.mjs": "passes-on-base",
		});
	});

	test("a test file that hangs only on base is blocked and names the file", () => {
		const repo = createRepo(
			{ ...CONTROL, ...BASE_SOURCE },
			{
				...HEAD_SOURCE,
				"tests/base-hang.test.mjs":
					'import test from "node:test";\nimport { value } from "../src/value.mjs";\ntest("waits on base", () => (value === 1 ? new Promise((r) => setTimeout(r, 4000)) : undefined));\n',
			}
		);
		const plan = writePlan(
			repo,
			taskPlan([{ files: ["tests/base-hang.test.mjs"], mark: "preserves behavior: yes" }])
		);
		const { code, output } = check(plan, { timeoutMs: 1000 });

		assert.equal(code, 2);
		assert.equal(output.result, "blocked");
		assert.match(output.why ?? "", /tests\/base-hang\.test\.mjs ran past the 1000 ms timeout/);
		assert.deepEqual(outcomes(output.files), { "tests/base-hang.test.mjs": "blocked" });
		assert.deepEqual(catchingEntries(repo), []);
	});

	test("a renamed test file's old path is never the control", () => {
		const repo = createRepo(
			{ "tests/a-old.test.mjs": FAIL, "tests/b-control.test.mjs": PASS },
			{ "tests/a-old.test.mjs": null, "tests/z-new.test.mjs": FAIL }
		);
		const { output } = check(writePlan(repo, "# Plan\n"));

		assert.equal(output.control, "tests/b-control.test.mjs");
		assert.equal(output.why, null);
		assert.deepEqual(outcomes(output.files), { "tests/z-new.test.mjs": "fails-at-head" });
	});

	test("the default base is origin/<defaultBranch>, or origin/main when the config sets none", () => {
		const named = createRepo(CONTROL, { "tests/pass.test.mjs": PASS }, { defaultBranch: "trunk" });
		git(named, "update-ref", "refs/remotes/origin/trunk", "main");
		const fallback = createRepo(CONTROL, { "tests/pass.test.mjs": PASS });
		git(fallback, "update-ref", "refs/remotes/origin/main", "main");

		for (const repo of [named, fallback]) {
			const result = runCatching(writePlan(repo, "# Plan\n"), { command: COMMAND });

			assert.ok(!("message" in result), "message" in result ? result.message : "");
			assert.equal(result.output.base, git(repo, "rev-parse", "main").trim());
			assert.deepEqual(outcomes(result.output.files), { "tests/pass.test.mjs": "passes-on-base" });
		}
	});

	test("no new or changed test file runs nothing", () => {
		const repo = createRepo(CONTROL, { "src/other.mjs": "export {};\n" });
		const { code, output } = check(writePlan(repo, "# Plan\n"));

		assert.equal(code, 0);
		assert.equal(output.result, "n/a: no new or changed test files");
		assert.deepEqual(output.files, []);
	});
});

describe("enforcement", () => {
	function enforcedRepo(): string {
		return createRepo(
			{ ...CONTROL, ...BASE_SOURCE },
			{
				...HEAD_SOURCE,
				"tests/catch.test.mjs": VALUE_TEST,
				"tests/pass.test.mjs": PASS,
				"tests/broken.test.mjs": FAIL,
			}
		);
	}

	test("a catch file that catches exits 0", () => {
		const repo = enforcedRepo();
		const plan = writePlan(
			repo,
			taskPlan([{ files: ["src/value.mjs", "tests/catch.test.mjs"], mark: "proof fails on main: yes" }])
		);
		const { code, output } = check(plan);

		assert.equal(code, 0);
		assert.equal(output.result, "pass");
		assert.equal(output.files.find((entry) => entry.file === "tests/catch.test.mjs")?.enforce, "catch");
	});

	test("a catch file that passes on base fails with exit 1", () => {
		const repo = enforcedRepo();
		const plan = writePlan(
			repo,
			taskPlan([{ files: ["tests/pass.test.mjs"], mark: "proof fails on main: yes" }])
		);
		const { code, output } = check(plan);

		assert.equal(code, 1);
		assert.equal(output.result, "fail");
		assert.match(output.why ?? "", /tests\/pass\.test\.mjs/);
	});

	test("a preserve file that passes on base exits 0", () => {
		const repo = enforcedRepo();
		const plan = writePlan(
			repo,
			taskPlan([{ files: ["tests/pass.test.mjs"], mark: "preserves behavior: yes" }])
		);
		const { code, output } = check(plan);

		assert.equal(code, 0);
		assert.equal(output.files.find((entry) => entry.file === "tests/pass.test.mjs")?.enforce, "preserve");
	});

	test("a preserve file that catches fails with exit 1", () => {
		const repo = enforcedRepo();
		const plan = writePlan(
			repo,
			taskPlan([{ files: ["tests/catch.test.mjs"], mark: "preserves behavior: yes" }])
		);

		assert.equal(check(plan).code, 1);
	});

	test("a task's amended paths are enforced like its files", () => {
		const repo = enforcedRepo();
		const plan = writePlan(
			repo,
			taskPlan([
				{ files: ["src/value.mjs"], amended: ["tests/pass.test.mjs"], mark: "proof fails on main: yes" },
			])
		);
		const { code, output } = check(plan);

		assert.equal(code, 1);
		assert.equal(output.files.find((entry) => entry.file === "tests/pass.test.mjs")?.enforce, "catch");
		assert.match(output.why ?? "", /tests\/pass\.test\.mjs is passes-on-base, not catches/);
	});

	test("a missed mode outranks an enforced file that is blocked", () => {
		const repo = createRepo(CONTROL, {
			"tests/hang.test.mjs": HANG_TEST,
			"tests/pass.test.mjs": PASS,
		});
		const plan = writePlan(
			repo,
			taskPlan([
				{ files: ["tests/hang.test.mjs"], mark: "preserves behavior: yes" },
				{ files: ["tests/pass.test.mjs"], mark: "proof fails on main: yes" },
			])
		);
		const { code, output } = check(plan, { timeoutMs: 1000 });

		assert.equal(code, 1);
		assert.equal(output.result, "fail");
		assert.deepEqual(outcomes(output.files), {
			"tests/hang.test.mjs": "blocked",
			"tests/pass.test.mjs": "passes-on-base",
		});
	});

	test("an unenforced file that is blocked reads pass with exit 0 and names the file", () => {
		const repo = createRepo(CONTROL, { "tests/hang.test.mjs": HANG_TEST });
		const { code, output } = check(writePlan(repo, "# Plan\n"), { timeoutMs: 1000 });

		assert.equal(code, 0);
		assert.equal(output.result, "pass");
		assert.match(output.why ?? "", /tests\/hang\.test\.mjs/);
		assert.deepEqual(outcomes(output.files), { "tests/hang.test.mjs": "blocked" });
	});

	test("an unenforced file never changes the exit code", () => {
		const repo = enforcedRepo();
		const plan = writePlan(repo, taskPlan([{ files: ["tests/broken.test.mjs"] }]));
		const { code, output } = check(plan);

		assert.equal(code, 0);
		assert.equal(output.result, "pass");
		assert.equal(output.files.find((entry) => entry.file === "tests/broken.test.mjs")?.outcome, "fails-at-head");
	});

	test("on a plan with no tasks, a proof-fails-on-main line enforces every listed file", () => {
		const repo = enforcedRepo();
		const { code, output } = check(writePlan(repo, "# Plan\n\nproof fails on main: yes\n"));

		assert.equal(code, 1);
		assert.ok(output.files.every((entry) => entry.enforce === "catch"));
	});

	test("on a plan with no tasks, a preserves-behavior line enforces every listed file", () => {
		const repo = createRepo(CONTROL, { "tests/pass.test.mjs": PASS });
		const { code, output } = check(writePlan(repo, "# Plan\n\n- preserves behavior: yes\n"));

		assert.equal(code, 0);
		assert.deepEqual(output.files.map((entry) => entry.enforce), ["preserve"]);
	});

	test("a small-plan line inside a comment or with more than yes enforces nothing", () => {
		const repo = enforcedRepo();
		const text = "# Plan\n\n<!--\nproof fails on main: yes\n-->\npreserves behavior: yes, mostly\n";
		const { code, output } = check(writePlan(repo, text));

		assert.equal(code, 0);
		assert.ok(output.files.every((entry) => entry.enforce === null));
	});

	test("a file both modes reach is a usage error with no report", () => {
		const repo = enforcedRepo();
		const plan = writePlan(
			repo,
			taskPlan([
				{ files: ["tests/pass.test.mjs"], mark: "proof fails on main: yes" },
				{ files: ["tests/pass.test.mjs"], mark: "preserves behavior: yes" },
			])
		);
		const result = runCatching(plan, { base: "main", command: COMMAND });

		assert.equal(result.code, 2);
		assert.ok("message" in result && /tests\/pass\.test\.mjs/.test(result.message));
	});

	test("both small-plan lines are a usage error", () => {
		const repo = enforcedRepo();
		const plan = writePlan(repo, "# Plan\n\nproof fails on main: yes\npreserves behavior: yes\n");

		assert.equal(runCatching(plan, { base: "main", command: COMMAND }).code, 2);
	});

	test("a file marked both ways that the diff doesn't touch is not a usage error", () => {
		const repo = createRepo(CONTROL, { "tests/pass.test.mjs": PASS });
		const plan = writePlan(
			repo,
			taskPlan([
				{ files: ["tests/untouched.test.mjs"], mark: "proof fails on main: yes" },
				{ files: ["tests/untouched.test.mjs"], mark: "preserves behavior: yes" },
			])
		);
		const { code, output } = check(plan);

		assert.equal(code, 0);
		assert.deepEqual(output.files, [{ file: "tests/pass.test.mjs", enforce: null, outcome: "passes-on-base" }]);
	});
});

describe("readMarkers", () => {
	test("lists each marked task's files and amended paths as sorted catch and preserve entries, unmarked tasks adding none", () => {
		const text = taskPlan([
			{ files: ["tests/b.test.mjs", "src/value.mjs"], mark: "proof fails on main: yes", amended: ["tests/a.test.mjs"] },
			{ files: ["tests/c.test.mjs"], mark: "preserves behavior: yes" },
			{ files: ["tests/d.test.mjs"] },
		]);

		assert.deepEqual(readMarkers(text), [
			"catch src/value.mjs",
			"catch tests/a.test.mjs",
			"catch tests/b.test.mjs",
			"preserve tests/c.test.mjs",
		]);
	});

	test("a plan with no tasks lists catch * and preserve * for its marker lines outside HTML comments", () => {
		assert.deepEqual(readMarkers("# Plan\n\n- proof fails on main: yes\n"), ["catch *"]);
		assert.deepEqual(readMarkers("# Plan\n\npreserves behavior: yes\n"), ["preserve *"]);
		assert.deepEqual(readMarkers("# Plan\n\nproof fails on main: yes\npreserves behavior: yes\n"), [
			"catch *",
			"preserve *",
		]);
		assert.deepEqual(readMarkers("# Plan\n\n<!--\nproof fails on main: yes\n-->\npreserves behavior: yes, mostly\n"), []);
	});

	test("a plan with tasks ignores the small-plan marker lines", () => {
		const text = `${taskPlan([{ files: ["tests/a.test.mjs"] }])}\nproof fails on main: yes\n`;

		assert.deepEqual(readMarkers(text), []);
	});

	test("a plan whose tasks don't parse throws", () => {
		const text = taskPlan([{ files: ["tests/a.test.mjs"], mark: "proof fails on main: yes" }]).replace(
			"- depends on: none",
			"- preserves behavior: yes\n- depends on: none"
		);

		assert.throws(() => readMarkers(text));
	});
});

describe("risk paths", () => {
	const UTILS_BASE = { ...CONTROL, "src/utils/a.mjs": "export const a = 1;\n" };
	const UTILS_HEAD = { "src/utils/a.mjs": "export const a = 2;\n", "tests/a.test.mjs": PASS };

	test("an unmarked task listing a risk-path file enforces its new test to catch, so one passing on base fails", () => {
		const repo = createRepo(UTILS_BASE, UTILS_HEAD);
		const plan = writePlan(repo, taskPlan([{ files: ["src/utils/a.mjs", "tests/a.test.mjs"] }]));
		const { code, output } = check(plan);

		assert.equal(code, 1);
		assert.equal(output.result, "fail");
		assert.deepEqual(output.files, [{ file: "tests/a.test.mjs", enforce: "catch", outcome: "passes-on-base" }]);
		assert.deepEqual(output.risk, ["src/utils/a.mjs"]);
	});

	test("an unmarked task's amended risk-path file enforces its listed tests too", () => {
		const repo = createRepo(UTILS_BASE, UTILS_HEAD);
		const plan = writePlan(
			repo,
			taskPlan([{ files: ["tests/a.test.mjs"], amended: ["src/utils/a.mjs"] }])
		);

		assert.deepEqual(check(plan).output.files.map((entry) => entry.enforce), ["catch"]);
	});

	test("a task listing only a test file under a risk path enforces nothing, because a test file is never a risk-path file", () => {
		const repo = createRepo(CONTROL, { "src/utils/a.test.mjs": PASS });
		const plan = writePlan(repo, taskPlan([{ files: ["src/utils/a.test.mjs"] }]));
		const { code, output } = check(plan);

		assert.equal(code, 0);
		assert.deepEqual(output.files, [{ file: "src/utils/a.test.mjs", enforce: null, outcome: "passes-on-base" }]);
		assert.deepEqual(output.risk, []);
	});

	test("a task marked preserves behavior keeps preserve on a risk path", () => {
		const repo = createRepo(UTILS_BASE, UTILS_HEAD);
		const plan = writePlan(
			repo,
			taskPlan([{ files: ["src/utils/a.mjs", "tests/a.test.mjs"], mark: "preserves behavior: yes" }])
		);
		const { code, output } = check(plan);

		assert.equal(code, 0);
		assert.deepEqual(output.files.map((entry) => entry.enforce), ["preserve"]);
	});

	test("a preserve task and an unmarked risk task listing one test file is the both-modes usage error", () => {
		const repo = createRepo(UTILS_BASE, UTILS_HEAD);
		const plan = writePlan(
			repo,
			taskPlan([
				{ files: ["tests/a.test.mjs"], mark: "preserves behavior: yes" },
				{ files: ["src/utils/a.mjs", "tests/a.test.mjs"] },
			])
		);
		const result = runCatching(plan, { base: "main", command: COMMAND });

		assert.equal(result.code, 2);
		assert.ok("message" in result && /tests\/a\.test\.mjs/.test(result.message));
	});

	test("on a plan with no tasks, a changed risk-path file enforces every listed file to catch", () => {
		const repo = createRepo({ ...CONTROL, "hooks/x.mjs": "export {};\n" }, {
			"hooks/x.mjs": "export const x = 1;\n",
			"tests/a.test.mjs": PASS,
		});
		const { code, output } = check(writePlan(repo, "# Plan\n"));

		assert.equal(code, 1);
		assert.deepEqual(output.files.map((entry) => entry.enforce), ["catch"]);
		assert.deepEqual(output.risk, ["hooks/x.mjs"]);
	});

	test("on a plan with no tasks, the preserves-behavior line keeps preserve over a risk-path change", () => {
		const repo = createRepo({ ...CONTROL, "hooks/x.mjs": "export {};\n" }, {
			"hooks/x.mjs": "export const x = 1;\n",
			"tests/a.test.mjs": PASS,
		});
		const { code, output } = check(writePlan(repo, "# Plan\n\npreserves behavior: yes\n"));

		assert.equal(code, 0);
		assert.deepEqual(output.files.map((entry) => entry.enforce), ["preserve"]);
	});

	test("risk lists the added, changed, renamed, and deleted risk-path files, sorted, and leaves out test files", () => {
		const repo = createRepo(
			{
				...CONTROL,
				"lib/shared/x.mjs": "export {};\n",
				"utils/old.mjs": "export const old = 1;\n",
				"src/common/c.mjs": "export {};\n",
			},
			{
				"lib/shared/x.mjs": null,
				"utils/old.mjs": null,
				"src/moved.mjs": "export const old = 1;\n",
				"src/common/c.mjs": "export const c = 1;\n",
				"src/Hooks/useThing.mjs": "export {};\n",
				"src/utils/u.test.mjs": PASS,
				"src/app.mjs": "export {};\n",
			}
		);
		const { output } = check(writePlan(repo, "# Plan\n"));

		assert.deepEqual(output.risk, [
			"lib/shared/x.mjs",
			"src/Hooks/useThing.mjs",
			"src/common/c.mjs",
			"utils/old.mjs",
		]);
	});

	test("a risk-path change with no new test reads no files, exits 0, and still reports risk", () => {
		const repo = createRepo({ ...CONTROL, "lib/shared/x.mjs": "export {};\n" }, { "lib/shared/x.mjs": null });
		const { code, output } = check(writePlan(repo, "# Plan\n"));

		assert.equal(code, 0);
		assert.equal(output.result, "n/a: no new or changed test files");
		assert.deepEqual(output.risk, ["lib/shared/x.mjs"]);
	});

	test("risk is on a pass, fail, blocked, and not-configured result", () => {
		const head = { ...UTILS_HEAD, "tests/b.test.mjs": PASS };
		const pass = check(writePlan(createRepo(UTILS_BASE, head), "# Plan\n\npreserves behavior: yes\n"));
		const fail = check(writePlan(createRepo(UTILS_BASE, head), "# Plan\n"));
		const blocked = runCatching(writePlan(createRepo(UTILS_BASE, head), "# Plan\n"), { base: "main" });
		const notConfigured = runCatching(
			writePlan(createRepo(UTILS_BASE, head, { riskPaths: [] }), "# Plan\n"),
			{ base: "main" }
		);

		assert.equal(pass.output.result, "pass");
		assert.deepEqual(pass.output.risk, ["src/utils/a.mjs"]);
		assert.equal(fail.output.result, "fail");
		assert.deepEqual(fail.output.risk, ["src/utils/a.mjs"]);
		assert.ok(!("message" in blocked));
		assert.equal(blocked.output.result, "blocked");
		assert.deepEqual(blocked.output.risk, ["src/utils/a.mjs"]);
		assert.ok(!("message" in notConfigured));
		assert.equal(notConfigured.output.result, "n/a: not configured");
		assert.deepEqual(notConfigured.output.risk, []);
	});

	test("a set riskPaths replaces the default, and stopPaths.contract joins it", () => {
		const repo = createRepo(
			{ ...UTILS_BASE, "api/schema.mjs": "export {};\n", "engine/core.mjs": "export {};\n" },
			{
				...UTILS_HEAD,
				"api/schema.mjs": "export const v = 2;\n",
				"engine/core.mjs": "export const v = 2;\n",
			},
			{ riskPaths: ["engine/**"], stopPaths: { contract: ["api/**"] } }
		);

		assert.deepEqual(check(writePlan(repo, "# Plan\n")).output.risk, ["api/schema.mjs", "engine/core.mjs"]);
	});

	test("a malformed riskPaths is a usage error naming the key", () => {
		for (const riskPaths of ["hooks/**", [1], ["{a,b}/**"]]) {
			const repo = createRepo(CONTROL, { "tests/a.test.mjs": PASS }, { riskPaths });
			const result = runCatching(writePlan(repo, "# Plan\n"), { base: "main", command: COMMAND });

			assert.equal(result.code, 2, JSON.stringify(riskPaths));
			assert.ok("message" in result && /riskPaths/.test(result.message));
		}
	});

	test("an unmarked plan whose diff touches no risk path enforces nothing and reports an empty risk", () => {
		const repo = createRepo(CONTROL, { "src/app.mjs": "export {};\n", "tests/a.test.mjs": PASS });
		const plan = writePlan(repo, taskPlan([{ files: ["src/app.mjs", "tests/a.test.mjs"] }]));
		const { code, output } = check(plan);

		assert.equal(code, 0);
		assert.equal(output.result, "pass");
		assert.deepEqual(output.files, [{ file: "tests/a.test.mjs", enforce: null, outcome: "passes-on-base" }]);
		assert.deepEqual(output.risk, []);
	});
});

describe("readMarkers with a risk set", () => {
	const RISK_SET = ["utils/**", "**/utils/**", "hooks/**"];

	test("adds catch entries for every file and amended path of an unmarked task that lists a risk-path file", () => {
		const text = taskPlan([
			{ files: ["src/utils/a.mjs", "tests/a.test.mjs"], amended: ["tests/b.test.mjs"] },
			{ files: ["src/app.mjs", "tests/c.test.mjs"] },
		]);

		assert.deepEqual(readMarkers(text, RISK_SET), [
			"catch src/utils/a.mjs",
			"catch tests/a.test.mjs",
			"catch tests/b.test.mjs",
		]);
	});

	test("an amended risk-path file makes an unmarked task a risk task", () => {
		const text = taskPlan([{ files: ["tests/a.test.mjs"], amended: ["hooks/x.mjs"] }]);

		assert.deepEqual(readMarkers(text, RISK_SET), ["catch hooks/x.mjs", "catch tests/a.test.mjs"]);
	});

	test("a test file under a risk path doesn't make a task a risk task", () => {
		const text = taskPlan([{ files: ["src/utils/a.test.mjs"] }]);

		assert.deepEqual(readMarkers(text, RISK_SET), []);
	});

	test("a marked task keeps only its own mode on a risk path", () => {
		const text = taskPlan([{ files: ["src/utils/a.mjs", "tests/a.test.mjs"], mark: "preserves behavior: yes" }]);

		assert.deepEqual(readMarkers(text, RISK_SET), ["preserve src/utils/a.mjs", "preserve tests/a.test.mjs"]);
	});

	test("with no risk set an unmarked task adds nothing", () => {
		const text = taskPlan([{ files: ["src/utils/a.mjs", "tests/a.test.mjs"] }]);

		assert.deepEqual(readMarkers(text), []);
		assert.deepEqual(readMarkers(text, []), []);
	});
});

describe("the control", () => {
	test("a failing control blocks a run with an enforced file and runs no file", () => {
		const repo = createRepo({ "tests/a-control.test.mjs": FAIL }, { "tests/pass.test.mjs": PASS });
		const plan = writePlan(
			repo,
			taskPlan([{ files: ["tests/pass.test.mjs"], mark: "preserves behavior: yes" }])
		);
		const { code, output } = check(plan);

		assert.equal(code, 2);
		assert.equal(output.result, "blocked");
		assert.equal(output.control, "tests/a-control.test.mjs");
		assert.match(output.why ?? "", /control tests\/a-control\.test\.mjs/);
		assert.deepEqual(outcomes(output.files), { "tests/pass.test.mjs": null });
	});

	test("a failing control with nothing enforced passes and names the control", () => {
		const repo = createRepo({ "tests/a-control.test.mjs": FAIL }, { "tests/pass.test.mjs": PASS });
		const { code, output } = check(writePlan(repo, "# Plan\n"));

		assert.equal(code, 0);
		assert.equal(output.result, "pass");
		assert.match(output.why ?? "", /control tests\/a-control\.test\.mjs/);
	});

	test("no control file blocks a run with an enforced file", () => {
		const repo = createRepo({}, { "tests/pass.test.mjs": PASS });
		const plan = writePlan(
			repo,
			taskPlan([{ files: ["tests/pass.test.mjs"], mark: "preserves behavior: yes" }])
		);
		const { code, output } = check(plan);

		assert.equal(code, 2);
		assert.equal(output.result, "blocked");
		assert.equal(output.control, null);
		assert.match(output.why ?? "", /control/);
	});

	test("no control file with nothing enforced passes and says so", () => {
		const repo = createRepo({}, { "tests/pass.test.mjs": PASS });
		const { code, output } = check(writePlan(repo, "# Plan\n"));

		assert.equal(code, 0);
		assert.equal(output.result, "pass");
		assert.match(output.why ?? "", /control/);
	});
});

describe("an unset testFileCommand", () => {
	test("with an enforced file the run is blocked and names the key and the config file", () => {
		const repo = createRepo(CONTROL, { "tests/pass.test.mjs": PASS });
		const plan = writePlan(
			repo,
			taskPlan([{ files: ["tests/pass.test.mjs"], mark: "preserves behavior: yes" }])
		);
		const result = runCatching(plan, { base: "main" });

		assert.ok(!("message" in result));
		assert.equal(result.code, 2);
		assert.equal(result.output.result, "blocked");
		assert.match(result.output.why ?? "", /testFileCommand/);
		assert.match(result.output.why ?? "", /\.ai-skills\/config\.json/);
	});

	test("with no new or changed test file the result is no files, even with a file marked", () => {
		const repo = createRepo(CONTROL, { "src/other.mjs": "export {};\n" });
		const plan = writePlan(repo, "# Plan\n\nproof fails on main: yes\n");
		const result = runCatching(plan, { base: "main" });

		assert.ok(!("message" in result));
		assert.equal(result.code, 0);
		assert.equal(result.output.result, "n/a: no new or changed test files");
	});

	test("with nothing enforced the result is not configured", () => {
		const repo = createRepo(CONTROL, { "tests/pass.test.mjs": PASS });
		const result = runCatching(writePlan(repo, "# Plan\n"), { base: "main" });

		assert.ok(!("message" in result));
		assert.equal(result.code, 0);
		assert.equal(result.output.result, "n/a: not configured");
	});
});

describe("the base worktree", () => {
	test("a file that never exits is killed, reads blocked naming the file, and its worktree is removed", () => {
		const repo = createRepo(CONTROL, { "tests/hang.test.mjs": HANG_TEST });
		const plan = writePlan(
			repo,
			taskPlan([{ files: ["tests/hang.test.mjs"], mark: "preserves behavior: yes" }])
		);
		const { code, output } = check(plan, { timeoutMs: 1000 });

		assert.equal(code, 2);
		assert.equal(output.result, "blocked");
		assert.match(output.why ?? "", /tests\/hang\.test\.mjs/);
		assert.deepEqual(outcomes(output.files), { "tests/hang.test.mjs": "blocked" });
		assert.deepEqual(catchingEntries(repo), []);
	});

	test("the worktree sits under the top level's .prism-catching/, which info/exclude alone keeps out of git status", () => {
		const repo = createRepo(CONTROL, { "tests/pass.test.mjs": PASS });
		rmSync(path.join(repo, ".git", "info"), { recursive: true, force: true });
		// The native realpath expands a Windows 8.3 name such as RUNNER~1, which the
		// temp-dir repo path carries and git's toplevel does not.
		const toplevel = realpathSync.native(git(repo, "rev-parse", "--show-toplevel").trim());
		const statuses: string[] = [];

		for (let run = 0; run < 2; run++) {
			withBaseWorktree(repo, "HEAD", (treeDir) => {
				assert.ok(
					realpathSync.native(treeDir).startsWith(path.join(toplevel, ".prism-catching", "run-")),
					treeDir
				);
				assert.ok(existsSync(path.join(treeDir, "tests", "pass.test.mjs")));
				statuses.push(git(repo, "status", "--porcelain"));
			});
		}

		assert.deepEqual(statuses, ["", ""]);
		const exclude = readFileSync(path.join(repo, ".git", "info", "exclude"), "utf8");
		assert.equal(exclude.split("\n").filter((line) => line === "/.prism-catching/").length, 1);
		assert.equal(existsSync(path.join(repo, ".gitignore")), false);
		assert.deepEqual(catchingEntries(repo), []);
	});

	test("an info/exclude without a trailing newline keeps its last line whole", () => {
		const repo = createRepo(CONTROL, { "tests/pass.test.mjs": PASS });
		writeFileSync(path.join(repo, ".git", "info", "exclude"), "*.log");

		withBaseWorktree(repo, "HEAD", () => {});

		assert.equal(
			readFileSync(path.join(repo, ".git", "info", "exclude"), "utf8"),
			"*.log\n/.prism-catching/\n"
		);
	});

	test("a run leaves a staged and an unstaged change as it found them", () => {
		const repo = createRepo(
			{ ...CONTROL, ...BASE_SOURCE, "notes.txt": "one\n" },
			{ ...HEAD_SOURCE, "tests/catch.test.mjs": VALUE_TEST }
		);
		write(repo, "notes.txt", "staged\n");
		git(repo, "add", "notes.txt");
		write(repo, "notes.txt", "unstaged\n");
		const plan = writePlan(repo, "# Plan\n");
		const statusBefore = git(repo, "status", "--porcelain");
		const indexBefore = git(repo, "write-tree");

		const { output } = check(plan);

		assert.deepEqual(outcomes(output.files), { "tests/catch.test.mjs": "catches" });
		assert.equal(git(repo, "status", "--porcelain"), statusBefore);
		assert.equal(git(repo, "write-tree"), indexBefore);
		assert.deepEqual(catchingEntries(repo), []);
	});

	test("hooks are off for the base worktree, while a plain add runs them", () => {
		const repo = createRepo(CONTROL, { "tests/pass.test.mjs": PASS });
		const hooks = mkdtempSync(path.join(os.tmpdir(), "verify-catching-hooks-"));
		tempDirs.push(hooks);
		const marker = path.join(hooks, "fired");
		const hook = path.join(hooks, "post-checkout");
		writeFileSync(hook, `#!/bin/sh\necho fired > '${marker}'\n`);
		chmodSync(hook, 0o755);
		git(repo, "config", "core.hooksPath", hooks);

		const plain = path.join(mkdtempSync(path.join(os.tmpdir(), "verify-catching-plain-")), "tree");
		tempDirs.push(path.dirname(plain));
		git(repo, "worktree", "add", "-q", "--detach", plain, "HEAD");
		git(repo, "worktree", "remove", "--force", plain);
		assert.ok(existsSync(marker), "the plain add should run the post-checkout hook");
		rmSync(marker);

		withBaseWorktree(repo, "HEAD", (treeDir) => {
			assert.ok(existsSync(path.join(treeDir, "tests", "pass.test.mjs")));
		});

		assert.equal(existsSync(marker), false);
		assert.deepEqual(catchingEntries(repo), []);

		check(writePlan(repo, "# Plan\n"));

		assert.equal(existsSync(marker), false, "the head checkout into the base worktree ran a hook");
	});

	// A permission bit can't stop root or a Windows user from deleting the run directory.
	test(
		"a run directory it can't delete is named on stderr with the cleanup steps, and the result stands",
		{ skip: process.platform === "win32" || process.getuid?.() === 0 },
		() => {
			const repo = createRepo(CONTROL, { "tests/pass.test.mjs": PASS });
			const runsDir = path.join(repo, ".prism-catching");
			const written: string[] = [];
			const originalWrite = process.stderr.write;
			let runDir = "";
			process.stderr.write = (chunk: string) => {
				written.push(String(chunk));

				return true;
			};

			try {
				const result = withBaseWorktree(repo, "HEAD", (treeDir) => {
					runDir = path.dirname(treeDir);
					chmodSync(runsDir, 0o555);

					return "done";
				});

				assert.equal(result, "done");
			} finally {
				process.stderr.write = originalWrite;
				chmodSync(runsDir, 0o755);
			}

			const hint = written.join("");
			assert.match(hint, /^catching: could not clean up /);
			assert.ok(hint.includes(runDir), hint);
			assert.ok(hint.includes(`git worktree remove --force ${path.join(runDir, "tree")}`), hint);
			assert.match(hint, /git worktree prune only if the remove failed/);
		}
	);

	test("two runs started at once both finish without removing each other's directory", async () => {
		const repo = createRepo(
			{ ...CONTROL, ...BASE_SOURCE },
			{ ...HEAD_SOURCE, "tests/slow.test.mjs": SLOW_TEST },
			{ testFileCommand: COMMAND }
		);
		const plan = writePlan(
			repo,
			taskPlan([{ files: ["tests/slow.test.mjs"], mark: "proof fails on main: yes" }])
		);
		const runOnce = () =>
			new Promise<{ code: number | null; stdout: string }>((resolve) => {
				const child = spawn(process.execPath, [SCRIPT, plan, "--base", "main"], {
					cwd: repo,
					env: CHILD_ENV,
				});
				let stdout = "";
				child.stdout.on("data", (chunk) => {
					stdout += chunk;
				});
				child.on("close", (code) => resolve({ code, stdout }));
			});

		const runs = await Promise.all([runOnce(), runOnce()]);

		for (const run of runs) {
			assert.equal(run.code, 0, run.stdout);
			assert.deepEqual(outcomes(JSON.parse(run.stdout).files), {
				"tests/slow.test.mjs": "catches",
			});
		}
		assert.deepEqual(catchingEntries(repo), []);
	});

	test("on PRISM's own repo, a worktree at HEAD runs a TypeScript test through tsx and leaves nothing behind", () => {
		const statusBefore = git(PRISM_ROOT, "status", "--porcelain");
		let tree: string | null = null;

		try {
			const result = withBaseWorktree(PRISM_ROOT, "HEAD", (treeDir) => {
				tree = treeDir;

				return spawnSync(
					"node --import tsx --test scripts/ai-skills/verify-check-report.test.ts",
					{ cwd: treeDir, env: CHILD_ENV, shell: true, stdio: "ignore" }
				);
			});

			assert.equal(result.status, 0);
			assert.deepEqual(catchingEntries(PRISM_ROOT), []);
			assert.equal(git(PRISM_ROOT, "status", "--porcelain"), statusBefore);
		} finally {
			if (tree !== null && existsSync(tree)) {
				spawnSync("git", ["worktree", "remove", "--force", tree], { cwd: PRISM_ROOT });
			}
		}
	});
});

describe("the CLI", () => {
	test("prints one JSON object and exits with the run's code", () => {
		const repo = createRepo(
			{ ...CONTROL, ...BASE_SOURCE },
			{ ...HEAD_SOURCE, "tests/catch.test.mjs": VALUE_TEST },
			{ testFileCommand: COMMAND }
		);
		const plan = writePlan(
			repo,
			taskPlan([{ files: ["tests/catch.test.mjs"], mark: "proof fails on main: yes" }])
		);
		const result = spawnSync(process.execPath, [SCRIPT, plan, "--base", "main"], {
			cwd: repo,
			env: CHILD_ENV,
			encoding: "utf8",
		});

		assert.equal(result.status, 0, result.stderr);
		assert.equal(JSON.parse(result.stdout).result, "pass");
	});

	test("a usage error prints no JSON and exits 2", () => {
		const repo = createRepo(CONTROL, { "tests/pass.test.mjs": PASS });
		const plan = writePlan(repo, "# Plan\n");

		for (const args of [[], [plan, "--base"], [plan, "--bogus"], [plan, "--base", "no-such-ref"]]) {
			const result = spawnSync(process.execPath, [SCRIPT, ...args], {
				cwd: repo,
				env: CHILD_ENV,
				encoding: "utf8",
			});

			assert.equal(result.status, 2, args.join(" "));
			assert.equal(result.stdout, "");
			assert.notEqual(result.stderr, "");
		}
	});

	test("a git failure reading the diff prints no JSON and exits 2", () => {
		const repo = createRepo(CONTROL, { "tests/pass.test.mjs": PASS });
		const tree = git(repo, "rev-parse", "HEAD^{tree}").trim();
		const object = path.join(repo, ".git", "objects", tree.slice(0, 2), tree.slice(2));
		chmodSync(object, 0o644);
		rmSync(object);
		const result = spawnSync(process.execPath, [SCRIPT, writePlan(repo, "# Plan\n"), "--base", "main"], {
			cwd: repo,
			env: CHILD_ENV,
			encoding: "utf8",
		});

		assert.equal(result.status, 2, result.stderr);
		assert.equal(result.stdout, "");
		assert.match(result.stderr, /^catching: git failed reading the diff: /);
	});

	test("a testFileCommand that is not a string is a config error", () => {
		const repo = createRepo(CONTROL, { "tests/pass.test.mjs": PASS }, { testFileCommand: 1 });
		const result = runCatching(writePlan(repo, "# Plan\n"), { base: "main" });

		assert.equal(result.code, 2);
		assert.ok("message" in result && /testFileCommand/.test(result.message));
	});
});
