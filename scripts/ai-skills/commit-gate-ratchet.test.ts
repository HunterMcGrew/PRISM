/**
 * Pins the commit gate's ratchet check up to counting: the registry and
 * baseline reads, the validation of a changed registry or baseline, the
 * HEAD-registry rule, the loosening and baseline guards, and its fail-open
 * line. Each case builds a throwaway repo and runs `RATCHET_CHECK` on the
 * context the gate would build for one commit.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
	chmodSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { after } from "node:test";

import {
	loadContext,
	RATCHET_BUDGET_MS,
	RATCHET_CHECK,
	RATCHET_MIN_SHARE_MS,
} from "./hooks/commit-gate/checks.mjs";
import type { CheckResult, Context } from "./hooks/commit-gate/checks.mjs";
import { readCommit, repoRelativePaths } from "./hooks/commit-gate/parse.mjs";
import { buildWouldBeIndex } from "./hooks/commit-gate/tree.mjs";

const REGISTRY = ".prism/patterns.json";
const BASELINE = ".prism/patterns-baseline.json";
const PLAN_DIR = ".prism/plans/prism-9";
const APPROVAL = "status: approved\napproved_by: Test\napproved_at: 2026-11-02";
const TASKS = `### T1: Build a
- files: src/a.ts
- depends on: none

### T2: Retire a pattern
- files: .prism/patterns.json, .prism/patterns-baseline.json, src/a.ts
- depends on: none
`;
const GIT_ENV = {
	...process.env,
	GIT_CONFIG_GLOBAL: "/dev/null",
	GIT_CONFIG_NOSYSTEM: "1",
	GIT_AUTHOR_NAME: "Test",
	GIT_AUTHOR_EMAIL: "test@example.com",
	GIT_COMMITTER_NAME: "Test",
	GIT_COMMITTER_EMAIL: "test@example.com",
};
const TEMP_DIRS: string[] = [];
const SKIP_SHIM = process.platform === "win32";

after(() => {
	for (const dir of TEMP_DIRS) rmSync(dir, { recursive: true, force: true });
});

// --- Fixtures ---

interface Entry {
	id: string;
	regex: string;
	flags?: string;
	globs: string[];
	replacement: string;
	exemplar: string;
	reason: string;
}

function entry(id: string, extra: Partial<Entry> = {}): Entry {
	return {
		id,
		regex: "legacyFetch\\(",
		globs: ["src/*.ts"],
		replacement: "Call apiClient.get instead.",
		exemplar: "src/good.ts",
		reason: "legacyFetch skips the token refresh.",
		...extra,
	};
}

function registryText(...entries: Entry[]): string {
	return `${JSON.stringify({ schemaVersion: 1, entries }, null, "\t")}\n`;
}

function baselineText(counts: Record<string, number>): string {
	return `${JSON.stringify({ schemaVersion: 1, counts }, null, "\t")}\n`;
}

function git(cwd: string, ...args: string[]): string {
	return execFileSync("git", args, {
		cwd,
		env: GIT_ENV,
		encoding: "utf8",
	}).trim();
}

function tempDir(prefix: string): string {
	const dir = mkdtempSync(path.join(os.tmpdir(), prefix));
	TEMP_DIRS.push(dir);

	return dir;
}

function write(repo: string, file: string, text: string): void {
	mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
	writeFileSync(path.join(repo, file), text);
}

/**
 * A repo whose base commit holds `files`, a config naming the `PRISM` ticket
 * prefix, and with `plan`, a PRISM-9 plan folder with tasks. The branch
 * checked out names PRISM-9 with a plan and no ticket without one.
 */
function createRepo(
	files: Record<string, string>,
	{ plan = false } = {}
): string {
	const repo = tempDir("commit-gate-ratchet-");
	git(repo, "init", "-q");
	write(repo, ".ai-skills/config.json", `${JSON.stringify({ ticketPrefix: "PRISM" })}\n`);
	write(repo, "src/good.ts", "apiClient.get();\n");
	for (const [file, text] of Object.entries(files)) write(repo, file, text);
	if (plan) {
		write(
			repo,
			`${PLAN_DIR}/plan.md`,
			`---\ntitle: Test\nticket: PRISM-9\nstage: plan\n${APPROVAL}\n---\n\n## Tasks\n\n${TASKS}\n## Review\n`
		);
	}
	git(repo, "add", ".");
	git(repo, "commit", "-q", "-m", "PRISM-9: Base");
	git(repo, "checkout", "-q", "-b", plan ? "u/prism-9-x" : "u/no-ticket");

	return repo;
}

/** The ratchet check's verdict and stderr lines for `git commit -m <subject> -- <files>`. */
function judge(
	repo: string,
	subject: string,
	files: string[],
	{ shimLog }: { shimLog?: string } = {}
): { result: CheckResult | null; stderr: string[]; calls: string[] } {
	const command = `git commit -q -m "${subject}" -- ${files.join(" ")}`;
	const commit = readCommit(command, repo);
	assert.ok(commit, `no commit read from ${command}`);

	const index = buildWouldBeIndex(repo, repoRelativePaths(commit, repo));
	try {
		const ctx = loadContext({ repoRoot: repo, commit, index });
		const restorePath = shimLog ? installShim(shimLog) : () => {};
		try {
			const { result, stderr } = captureStderr(() => RATCHET_CHECK.run(ctx));
			const calls = shimLog ? readFileSync(shimLog, "utf8").split("\n").filter(Boolean) : [];

			return { result, stderr, calls };
		} finally {
			restorePath();
		}
	} finally {
		index.cleanup();
	}
}

function captureStderr<T>(fn: () => T): { result: T; stderr: string[] } {
	const original = process.stderr.write;
	const chunks: string[] = [];
	process.stderr.write = ((chunk: string | Uint8Array) => {
		chunks.push(String(chunk));

		return true;
	}) as typeof process.stderr.write;
	try {
		const result = fn();

		return { result, stderr: chunks.join("").split("\n").filter(Boolean) };
	} finally {
		process.stderr.write = original;
	}
}

/**
 * Puts a `git` first on PATH that logs each call's arguments to `log` and
 * runs the real git by absolute path, and returns the function that restores
 * PATH.
 */
function installShim(log: string): () => void {
	const realGit = execFileSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).trim();
	const dir = tempDir("commit-gate-ratchet-shim-");
	const shim = path.join(dir, "git");
	writeFileSync(shim, `#!/bin/sh\necho "$*" >> '${log}'\nexec '${realGit}' "$@"\n`);
	chmodSync(shim, 0o755);
	writeFileSync(log, "");
	const original = process.env.PATH;
	process.env.PATH = `${dir}${path.delimiter}${original ?? ""}`;

	return () => {
		process.env.PATH = original;
	};
}

// --- Fail-open and the budget constants ---

test("the ratchet budget is 5 s with a 200 ms floor per count call", () => {
	assert.equal(RATCHET_BUDGET_MS, 5000);
	assert.equal(RATCHET_MIN_SHARE_MS, 200);
});

test("an error inside the check passes with one commit gate: ratchet stderr line", () => {
	const missing = path.join(tempDir("commit-gate-ratchet-gone-"), "gone");
	const ctx = {
		repoRoot: missing,
		index: { indexFile: path.join(missing, "index"), treeHash: "0".repeat(40), cleanup: () => {} },
		paths: [REGISTRY],
		tasks: null,
		namedTasks: [],
		noTaskNamed: false,
		planFolder: null,
	} as unknown as Context;

	const { result, stderr } = captureStderr(() => RATCHET_CHECK.run(ctx));

	assert.equal(result, null);
	assert.equal(stderr.length, 1, stderr.join("\n"));
	assert.match(stderr[0], /^commit gate: ratchet/);
});

// --- No registry ---

test("a repo with no registry passes after at most two git reads and no diff", { skip: SKIP_SHIM }, () => {
	const repo = createRepo({ "src/a.ts": "legacyFetch();\n" });
	write(repo, "src/a.ts", "legacyFetch();\nlegacyFetch();\n");
	const log = path.join(tempDir("commit-gate-ratchet-log-"), "calls.log");

	const { result, stderr, calls } = judge(repo, "Add a call", ["src/a.ts"], { shimLog: log });

	assert.equal(result, null);
	assert.deepEqual(stderr, []);
	assert.ok(calls.length >= 1, "the shim recorded no git call");
	assert.ok(calls.length <= 2, calls.join("\n"));
	assert.ok(!calls.some((call) => call.startsWith("diff")), calls.join("\n"));
});

test("a repo with no registry passes a commit that writes no registry", () => {
	const repo = createRepo({ "src/a.ts": "legacyFetch();\n" });
	write(repo, "src/a.ts", "legacyFetch();\nlegacyFetch();\n");

	const { result, stderr } = judge(repo, "Add a call", ["src/a.ts"]);

	assert.equal(result, null);
	assert.deepEqual(stderr, []);
});

// --- Validation of a changed registry or baseline ---

test("a commit that writes a malformed registry is denied, quoting the entry and field", () => {
	const repo = createRepo({ [REGISTRY]: registryText(entry("no-legacy-fetch")) });
	const bad = { ...entry("no-legacy-fetch"), regex: "(" };
	write(repo, REGISTRY, registryText(bad as Entry));

	const { result } = judge(repo, "Break the registry", [REGISTRY]);

	assert.ok(result);
	assert.match(result.reason, /no-legacy-fetch regex: /);
	assert.ok(!result.reason.includes("no-legacy-fetch regex: no-legacy-fetch:"), result.reason);
});

test("a registry that is not JSON is denied with the message alone", () => {
	const repo = createRepo({ [REGISTRY]: registryText(entry("no-legacy-fetch")) });
	write(repo, REGISTRY, "{ not json");

	const { result } = judge(repo, "Break the registry", [REGISTRY]);

	assert.ok(result);
	assert.match(result.reason, /the registry is not valid JSON/);
	assert.ok(!result.reason.includes("null"), result.reason);
});

test("a commit that writes a malformed baseline is denied, quoting the entry and field", () => {
	const repo = createRepo({
		[REGISTRY]: registryText(entry("no-legacy-fetch")),
		[BASELINE]: baselineText({ "no-legacy-fetch": 1 }),
	});
	write(repo, BASELINE, baselineText({ "no-legacy-fetch": -1 }));

	const { result } = judge(repo, "Break the baseline", [BASELINE]);

	assert.ok(result);
	assert.match(result.reason, /no-legacy-fetch counts: /);
});

test("a malformed HEAD registry the commit leaves alone is never denied for it", () => {
	const repo = createRepo({
		[REGISTRY]: "{ not json",
		"src/a.ts": "legacyFetch();\n",
	});
	write(repo, "src/a.ts", "legacyFetch();\nlegacyFetch();\n");

	const { result, stderr } = judge(repo, "Add a call", ["src/a.ts"]);

	assert.equal(result, null);
	assert.equal(stderr.length, 1, stderr.join("\n"));
	assert.match(stderr[0], /^commit gate: ratchet/);
});

test("a malformed HEAD baseline the commit leaves alone is never denied for it", () => {
	const repo = createRepo({
		[REGISTRY]: registryText(entry("no-legacy-fetch")),
		[BASELINE]: "{ not json",
		"src/a.ts": "a\n",
	});
	write(repo, "src/a.ts", "b\n");

	assert.equal(judge(repo, "Edit a", ["src/a.ts"]).result, null);
});

// --- HEAD's registry ---

test("a commit that adds an entry and copies of its pattern passes", () => {
	const repo = createRepo({
		[REGISTRY]: registryText(entry("no-legacy-fetch")),
		"src/a.ts": "a\n",
	});
	write(repo, REGISTRY, registryText(entry("no-legacy-fetch"), entry("no-old-call", { regex: "oldCall\\(" })));
	write(repo, "src/a.ts", "oldCall();\noldCall();\n");

	const { result, stderr } = judge(repo, "Add an entry", [REGISTRY, "src/a.ts"]);

	assert.equal(result, null);
	assert.deepEqual(stderr, []);
});

// --- Loosening guard ---

const LOOSENINGS: Array<[string, (repo: string) => void]> = [
	["removes an entry", (repo) => write(repo, REGISTRY, registryText(entry("keep")))],
	["changes an entry's regex", (repo) => write(repo, REGISTRY, registryText(entry("keep"), entry("no-legacy-fetch", { regex: "legacyFetch\\(\\)" })))],
	["changes an entry's flags", (repo) => write(repo, REGISTRY, registryText(entry("keep"), entry("no-legacy-fetch", { flags: "i" })))],
	["changes an entry's globs", (repo) => write(repo, REGISTRY, registryText(entry("keep"), entry("no-legacy-fetch", { globs: ["lib/*.ts"] })))],
	["deletes the registry", (repo) => rmSync(path.join(repo, REGISTRY))],
];

for (const [kind, loosen] of LOOSENINGS) {
	test(`a commit that ${kind} with no named task listing the registry is denied on a task branch`, () => {
		const repo = createRepo(
			{ [REGISTRY]: registryText(entry("keep"), entry("no-legacy-fetch")), "src/a.ts": "a\n" },
			{ plan: true }
		);
		loosen(repo);

		const { result } = judge(repo, "T1: Loosen", [REGISTRY]);

		assert.ok(result);
		assert.match(result.reason, /no-legacy-fetch/);
		assert.match(result.remedy, /task/);
		assert.doesNotMatch(result.remedy, /only \.prism\/patterns\.json/);
	});

	test(`a commit that ${kind} beside another path is denied on a branch with no plan`, () => {
		const repo = createRepo({ [REGISTRY]: registryText(entry("keep"), entry("no-legacy-fetch")), "src/a.ts": "a\n" });
		loosen(repo);
		write(repo, "src/a.ts", "b\n");

		const { result } = judge(repo, "Loosen", [REGISTRY, "src/a.ts"]);

		assert.ok(result);
		assert.match(result.reason, /no-legacy-fetch/);
		assert.match(result.remedy, /\.prism\/patterns\.json and \.prism\/patterns-baseline\.json/);
		assert.doesNotMatch(result.remedy, /T<n>|named task/);
	});
}

test("a loosening under a named task that lists the registry passes", () => {
	const repo = createRepo(
		{ [REGISTRY]: registryText(entry("keep"), entry("no-legacy-fetch")), "src/a.ts": "a\n" },
		{ plan: true }
	);
	write(repo, REGISTRY, registryText(entry("keep")));
	write(repo, "src/a.ts", "b\n");

	assert.equal(judge(repo, "T2: Retire a pattern", [REGISTRY, "src/a.ts"]).result, null);
});

test("a loosening under a task subject that names no task the plan holds is denied with the no-task wording", () => {
	const repo = createRepo(
		{ [REGISTRY]: registryText(entry("keep"), entry("no-legacy-fetch")) },
		{ plan: true }
	);
	write(repo, REGISTRY, registryText(entry("keep")));

	const { result } = judge(repo, "Retire a pattern", [REGISTRY]);

	assert.ok(result);
	assert.match(result.reason, /names no task the plan holds/);
});

test("a registry-and-baseline-only loosening passes on a branch with no plan", () => {
	const repo = createRepo({
		[REGISTRY]: registryText(entry("keep"), entry("no-legacy-fetch")),
		[BASELINE]: baselineText({ keep: 0, "no-legacy-fetch": 2 }),
	});
	write(repo, REGISTRY, registryText(entry("keep")));
	write(repo, BASELINE, baselineText({ keep: 0 }));

	assert.equal(judge(repo, "Retire a pattern", [REGISTRY, BASELINE]).result, null);
});

test("reordered globs and an absent flags read as \"\" are not a loosening", () => {
	const repo = createRepo({
		[REGISTRY]: registryText(entry("no-legacy-fetch", { globs: ["src/*.ts", "lib/*.ts"] })),
		"src/a.ts": "a\n",
	});
	write(repo, REGISTRY, registryText(entry("no-legacy-fetch", { globs: ["lib/*.ts", "src/*.ts"], flags: "" })));
	write(repo, "src/a.ts", "b\n");

	assert.equal(judge(repo, "Reorder globs", [REGISTRY, "src/a.ts"]).result, null);
});

test("a commit that adds an entry is not a loosening", () => {
	const repo = createRepo({ [REGISTRY]: registryText(entry("keep")), "src/a.ts": "a\n" });
	write(repo, REGISTRY, registryText(entry("keep"), entry("no-legacy-fetch")));
	write(repo, "src/a.ts", "b\n");

	assert.equal(judge(repo, "Add an entry", [REGISTRY, "src/a.ts"]).result, null);
});

// --- Baseline guard ---

test("a hand raise of an existing baseline count is denied, naming the id and both counts", () => {
	const repo = createRepo({
		[REGISTRY]: registryText(entry("no-legacy-fetch")),
		[BASELINE]: baselineText({ "no-legacy-fetch": 2 }),
	});
	write(repo, BASELINE, baselineText({ "no-legacy-fetch": 5 }));

	const { result } = judge(repo, "Raise", [BASELINE]);

	assert.ok(result);
	assert.match(result.reason, /no-legacy-fetch/);
	assert.match(result.reason, /\b2\b/);
	assert.match(result.reason, /\b5\b/);
});

test("a baseline raise beside a regex change to that entry passes", () => {
	const repo = createRepo({
		[REGISTRY]: registryText(entry("no-legacy-fetch")),
		[BASELINE]: baselineText({ "no-legacy-fetch": 2 }),
	});
	write(repo, REGISTRY, registryText(entry("no-legacy-fetch", { regex: "legacyFetch" })));
	write(repo, BASELINE, baselineText({ "no-legacy-fetch": 5 }));

	assert.equal(judge(repo, "Widen the detector", [REGISTRY, BASELINE]).result, null);
});

test("a baseline count absent at HEAD is not a raise", () => {
	const repo = createRepo({
		[REGISTRY]: registryText(entry("no-legacy-fetch")),
		[BASELINE]: baselineText({}),
	});
	write(repo, REGISTRY, registryText(entry("no-legacy-fetch"), entry("no-old-call", { regex: "oldCall\\(" })));
	write(repo, BASELINE, baselineText({ "no-old-call": 7 }));

	assert.equal(judge(repo, "Add an entry", [REGISTRY, BASELINE]).result, null);
});

test("a lowered baseline count passes", () => {
	const repo = createRepo({
		[REGISTRY]: registryText(entry("no-legacy-fetch")),
		[BASELINE]: baselineText({ "no-legacy-fetch": 5 }),
	});
	write(repo, BASELINE, baselineText({ "no-legacy-fetch": 2 }));

	assert.equal(judge(repo, "Lower", [BASELINE]).result, null);
});
