/**
 * Pins the ratchet check's per-file counting: each changed file a HEAD entry
 * covers is counted at HEAD and in the would-be tree, a rise denies, a
 * rename compares with its source, and the whole check stays inside
 * `RATCHET_BUDGET_MS`. Each case builds a throwaway repo and runs
 * `RATCHET_CHECK` on the context the gate would build for one commit.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
	chmodSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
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
} from "./hooks/commit-gate/checks.mjs";
import type { CheckResult } from "./hooks/commit-gate/checks.mjs";
import { readCommit, repoRelativePaths } from "./hooks/commit-gate/parse.mjs";
import type { WouldBeIndex } from "./hooks/commit-gate/tree.mjs";
import { buildWouldBeIndex } from "./hooks/commit-gate/tree.mjs";

const REGISTRY = ".prism/patterns.json";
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
const CALL = "legacyFetch();\n";
const REPLACEMENT = "Call apiClient.get instead.";
const EXEMPLAR = "src/good.ts";
const REASON = "legacyFetch skips the token refresh.";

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
		replacement: REPLACEMENT,
		exemplar: EXEMPLAR,
		reason: REASON,
		...extra,
	};
}

function registryText(...entries: Entry[]): string {
	return `${JSON.stringify({ schemaVersion: 1, entries }, null, "\t")}\n`;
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

/** A repo on a branch with no plan whose base commit holds the registry and `files`. */
function createRepo(entries: Entry[], files: Record<string, string>): string {
	const repo = tempDir("commit-gate-ratchet-count-");
	git(repo, "init", "-q");
	write(repo, ".ai-skills/config.json", `${JSON.stringify({ ticketPrefix: "PRISM" })}\n`);
	write(repo, EXEMPLAR, "apiClient.get();\n");
	write(repo, REGISTRY, registryText(...entries));
	for (const [file, text] of Object.entries(files)) write(repo, file, text);
	git(repo, "add", ".");
	git(repo, "commit", "-q", "-m", "PRISM-9: Base");
	git(repo, "checkout", "-q", "-b", "u/no-ticket");

	return repo;
}

interface Verdict {
	result: CheckResult | null;
	stderr: string[];
}

/**
 * The ratchet check's verdict and stderr lines for `git commit -- <files>`,
 * judged on `index` when given and on the gate's own would-be index otherwise.
 * `beforeRun` runs after the context is built, so a PATH shim it installs
 * sees only the check's own git calls; the function it returns undoes it.
 */
function judge(
	repo: string,
	files: string[],
	{ index, beforeRun }: { index?: WouldBeIndex; beforeRun?: () => () => void } = {}
): Verdict {
	const command = `git commit -q -m "Edit" -- ${files.join(" ")}`;
	const commit = readCommit(command, repo);
	assert.ok(commit, `no commit read from ${command}`);

	const wouldBe = index ?? buildWouldBeIndex(repo, repoRelativePaths(commit, repo));
	try {
		const ctx = loadContext({ repoRoot: repo, commit, index: wouldBe });
		const undo = beforeRun ? beforeRun() : () => {};
		try {
			return captureStderr(() => RATCHET_CHECK.run(ctx));
		} finally {
			undo();
		}
	} finally {
		wouldBe.cleanup();
	}
}

function captureStderr(fn: () => CheckResult | null): Verdict {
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
 * Puts a `git` first on PATH that runs `body` and returns the function that
 * restores PATH. `$REAL_GIT` in `body` is the real git's absolute path.
 */
function installShim(body: string): () => void {
	const realGit = execFileSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).trim();
	const dir = tempDir("commit-gate-ratchet-shim-");
	const shim = path.join(dir, "git");
	writeFileSync(shim, `#!/bin/sh\nREAL_GIT='${realGit}'\n${body}\n`);
	chmodSync(shim, 0o755);
	const original = process.env.PATH;
	process.env.PATH = `${dir}${path.delimiter}${original ?? ""}`;

	return () => {
		process.env.PATH = original;
	};
}

function assertRiseDenied(verdict: Verdict, line: string): CheckResult {
	assert.ok(verdict.result, "expected a deny");
	assert.ok(verdict.result.reason.includes(line), verdict.result.reason);

	return verdict.result;
}

// --- Shapes of a changed file ---

test("a rise in a modified covered file is denied with its reason line and the entry's remedy", () => {
	const repo = createRepo([entry("no-legacy-fetch")], { "src/a.ts": CALL });
	write(repo, "src/a.ts", CALL.repeat(2));

	const deny = assertRiseDenied(judge(repo, ["src/a.ts"]), "src/a.ts: no-legacy-fetch 1 -> 2");

	assert.ok(deny.remedy.includes(REPLACEMENT), deny.remedy);
	assert.ok(deny.remedy.includes(EXEMPLAR), deny.remedy);
	assert.ok(deny.remedy.includes(REASON), deny.remedy);
	assert.doesNotMatch(deny.remedy, /pure rename/);
});

test("the remedy names each entry once, however many files rise", () => {
	const repo = createRepo([entry("no-legacy-fetch")], { "src/a.ts": CALL, "src/b.ts": CALL });
	write(repo, "src/a.ts", CALL.repeat(2));
	write(repo, "src/b.ts", CALL.repeat(3));

	const deny = assertRiseDenied(judge(repo, ["src/a.ts", "src/b.ts"]), "src/b.ts: no-legacy-fetch 1 -> 3");

	assert.ok(deny.reason.includes("src/a.ts: no-legacy-fetch 1 -> 2"), deny.reason);
	assert.equal(deny.remedy.split(REPLACEMENT).length - 1, 1, deny.remedy);
});

test("an added file starts at 0, and its deny adds the pure-rename remedy", () => {
	const repo = createRepo([entry("no-legacy-fetch")], {});
	write(repo, "src/new.ts", CALL);

	const deny = assertRiseDenied(judge(repo, ["src/new.ts"]), "src/new.ts: no-legacy-fetch 0 -> 1");

	assert.match(deny.remedy, /pure rename/);
});

test("a pure rename of a file with copies passes", () => {
	const repo = createRepo([entry("no-legacy-fetch")], { "src/a.ts": CALL.repeat(3) });
	git(repo, "mv", "src/a.ts", "src/b.ts");

	const verdict = judge(repo, ["src/a.ts", "src/b.ts"]);

	assert.equal(verdict.result, null);
	assert.deepEqual(verdict.stderr, []);
});

test("a rename that adds a copy is denied against its source's count", () => {
	const repo = createRepo([entry("no-legacy-fetch")], { "src/a.ts": `${"x\n".repeat(20)}${CALL.repeat(3)}` });
	git(repo, "mv", "src/a.ts", "src/b.ts");
	write(repo, "src/b.ts", `${"x\n".repeat(20)}${CALL.repeat(4)}`);

	assertRiseDenied(judge(repo, ["src/a.ts", "src/b.ts"]), "src/b.ts: no-legacy-fetch 3 -> 4");
});

test("a deleted file counts 0 and passes", () => {
	const repo = createRepo([entry("no-legacy-fetch")], { "src/a.ts": CALL });
	rmSync(path.join(repo, "src/a.ts"));

	assert.equal(judge(repo, ["src/a.ts"]).result, null);
});

test("a would-be symlink counts 0 and passes", () => {
	const repo = createRepo([entry("no-legacy-fetch")], { "src/a.ts": CALL });
	const indexFile = path.join(tempDir("commit-gate-ratchet-index-"), "index");
	const env = { ...GIT_ENV, GIT_INDEX_FILE: indexFile };
	const run = (...args: string[]) =>
		execFileSync("git", args, { cwd: repo, env, encoding: "utf8" }).trim();
	run("read-tree", "HEAD");
	const sha = execFileSync("git", ["hash-object", "-w", "--stdin"], {
		cwd: repo,
		env: GIT_ENV,
		input: CALL.repeat(5),
		encoding: "utf8",
	}).trim();
	run("update-index", "--cacheinfo", `120000,${sha},src/a.ts`);
	const index = { indexFile, treeHash: run("write-tree"), cleanup: () => {} };

	assert.equal(judge(repo, ["src/a.ts"], { index }).result, null);
});

test("an uncovered changed file is never counted", () => {
	const repo = createRepo([entry("no-legacy-fetch")], { "lib/a.ts": CALL });
	write(repo, "lib/a.ts", CALL.repeat(4));

	assert.equal(judge(repo, ["lib/a.ts"]).result, null);
});

test("a commit that adds an entry and copies of its pattern passes, since counting uses HEAD's registry", () => {
	const repo = createRepo([entry("no-legacy-fetch")], { "src/a.ts": "a\n" });
	write(repo, REGISTRY, registryText(entry("no-legacy-fetch"), entry("no-old-call", { regex: "oldCall\\(" })));
	write(repo, "src/a.ts", "oldCall();\noldCall();\n");

	assert.equal(judge(repo, [REGISTRY, "src/a.ts"]).result, null);
});

test("a multibyte character and a trailing newline in a blob read back intact", () => {
	const repo = createRepo([entry("no-legacy-fetch", { regex: "é\\n" })], { "src/a.ts": "café\n" });
	write(repo, "src/a.ts", "café\ncafé\n");

	assertRiseDenied(judge(repo, ["src/a.ts"]), "src/a.ts: no-legacy-fetch 1 -> 2");
});

// --- A fall ---

test("a lowered count passes with no stderr and writes no file", () => {
	const repo = createRepo([entry("no-legacy-fetch")], { "src/a.ts": CALL.repeat(3) });
	write(repo, "src/a.ts", CALL);
	const before = git(repo, "status", "--porcelain");

	const verdict = judge(repo, ["src/a.ts"]);

	assert.equal(verdict.result, null);
	assert.deepEqual(verdict.stderr, []);
	assert.equal(git(repo, "status", "--porcelain"), before);
});

// --- Budget ---

test("a catastrophically backtracking entry passes inside the budget with a line naming it", () => {
	const evil = `${"a".repeat(40)}!\n`;
	const repo = createRepo([entry("backtracks", { regex: "^(a+)+$" })], { "src/a.ts": evil });
	write(repo, "src/a.ts", `${evil}${evil}`);
	const started = performance.now();

	const verdict = judge(repo, ["src/a.ts"]);

	assert.ok(performance.now() - started < RATCHET_BUDGET_MS + 2_000);
	assert.equal(verdict.result, null);
	assert.equal(verdict.stderr.length, 1, verdict.stderr.join("\n"));
	assert.match(verdict.stderr[0], /^commit gate: ratchet .*backtracks.*so that entry is not judged\.$/);
	assert.doesNotMatch(verdict.stderr[0], /passes unchecked/);
});

test("thirteen healthy entries over one modified file still count the last entry's rise", { skip: SKIP_SHIM }, () => {
	const entries = Array.from({ length: 13 }, (_, i) => entry(`pattern-${i}`, { regex: `pattern${i}\\(` }));
	const repo = createRepo(entries, { "src/a.ts": "start\n" });
	write(repo, "src/a.ts", "start\npattern12();\n");

	assertRiseDenied(judge(repo, ["src/a.ts"]), "src/a.ts: pattern-12 0 -> 1");
});

test("a git that outlasts the budget passes with one ratchet line before any counting", { skip: SKIP_SHIM }, () => {
	const repo = createRepo([entry("no-legacy-fetch")], { "src/a.ts": CALL });
	write(repo, "src/a.ts", CALL.repeat(2));
	const started = performance.now();

	const verdict = judge(repo, ["src/a.ts"], {
		beforeRun: () => installShim(`exec sleep ${Math.ceil(RATCHET_BUDGET_MS / 1000) + 3}`),
	});

	assert.ok(performance.now() - started < RATCHET_BUDGET_MS + 2_000);
	assert.equal(verdict.result, null);
	assert.equal(verdict.stderr.length, 1, verdict.stderr.join("\n"));
	assert.match(verdict.stderr[0], /^commit gate: ratchet/);
});

// --- Blob reads ---

test("every blob comes from one cat-file --batch call, and an uncovered file's blob is never read", { skip: SKIP_SHIM }, () => {
	const covered = ["src/a.ts", "src/b.ts", "src/c.ts", "src/d.ts", "src/e.ts"];
	const files = Object.fromEntries([...covered, "lib/u.ts"].map((file) => [file, CALL]));
	const repo = createRepo([entry("no-legacy-fetch")], files);
	for (const file of [...covered, "lib/u.ts"]) write(repo, file, `${CALL}// edited ${file}\n`);
	const uncoveredSha = execFileSync("git", ["hash-object", "lib/u.ts"], { cwd: repo, env: GIT_ENV, encoding: "utf8" }).trim();
	const logDir = tempDir("commit-gate-ratchet-log-");

	const verdict = judge(repo, [...covered, "lib/u.ts"], {
		beforeRun: () =>
			installShim(
				[
					`id="${logDir}/$$"`,
					`printf '%s\\n' "$*" > "$id.args"`,
					`cat > "$id.stdin"`,
					`exec "$REAL_GIT" "$@" < "$id.stdin"`,
				].join("\n")
			),
	});

	assert.equal(verdict.result, null, verdict.result?.reason);
	const calls = readdirSync(logDir).filter((file) => file.endsWith(".args"));
	const batches = calls.filter((file) => readFileSync(path.join(logDir, file), "utf8").startsWith("cat-file --batch"));
	assert.equal(batches.length, 2, calls.map((file) => readFileSync(path.join(logDir, file), "utf8")).join(""));
	assert.equal(uncoveredSha.length, 40);
	for (const file of readdirSync(logDir).filter((name) => name.endsWith(".stdin"))) {
		assert.ok(!readFileSync(path.join(logDir, file), "utf8").includes(uncoveredSha), file);
	}
	const blobBatch = batches
		.map((file) => readFileSync(path.join(logDir, file.replace(/\.args$/, ".stdin")), "utf8"))
		.find((stdin) => !stdin.includes(":"));
	assert.ok(blobBatch, "no blob batch recorded");
	assert.ok(blobBatch.trim().split("\n").every((name) => /^[0-9a-f]{40}$/.test(name)), blobBatch);
});
