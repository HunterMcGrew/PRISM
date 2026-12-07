/**
 * Pins the ratchet's time budget: a catastrophic-backtracking regex is cut off
 * near its budget in both the full scan and `countFiles`, a healthy entry
 * still counts, and a budget that is not a positive integer is rejected.
 *
 * A plain in-process `RegExp` never returns on `^(a+)+$` over forty `a`s and a
 * `!`, so a pass here proves the budget and not a fast regex.
 */
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { after, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

import { countFiles } from "./hooks/patterns/ratchet.mjs";

const RATCHET = fileURLToPath(new URL("./hooks/patterns/ratchet.mjs", import.meta.url));
const TEMP_DIRS: string[] = [];
const GLOBAL_CONFIG_DIR = mkdtempSync(path.join(os.tmpdir(), "pattern-ratchet-budget-gitcfg-"));
TEMP_DIRS.push(GLOBAL_CONFIG_DIR);
const EMPTY_GLOBAL_CONFIG = path.join(GLOBAL_CONFIG_DIR, "gitconfig");
writeFileSync(EMPTY_GLOBAL_CONFIG, "");
const GIT_ENV: NodeJS.ProcessEnv = Object.fromEntries(
	Object.entries({
		...process.env,
		GIT_CONFIG_GLOBAL: EMPTY_GLOBAL_CONFIG,
		GIT_CONFIG_NOSYSTEM: "1",
		GIT_AUTHOR_NAME: "Test",
		GIT_AUTHOR_EMAIL: "test@example.com",
		GIT_COMMITTER_NAME: "Test",
		GIT_COMMITTER_EMAIL: "test@example.com",
	}).filter(
		([key]) => !["GIT_DIR", "GIT_INDEX_FILE", "GIT_WORK_TREE", "GIT_COMMON_DIR"].includes(key)
	)
);
const CATASTROPHIC_TEXT = `${"a".repeat(40)}!`;
const SLOW = {
	id: "slow",
	regex: "^(a+)+$",
	globs: ["*.txt"],
	replacement: "Use a linear pattern.",
	exemplar: "good.txt",
	reason: "Nested quantifiers backtrack.",
};
const HEALTHY = { ...SLOW, id: "healthy", regex: "a{10}" };

after(() => {
	for (const dir of TEMP_DIRS) rmSync(dir, { recursive: true, force: true });
});

/** A committed repo holding `slow.txt` and `good.txt`, with an untracked registry of `entries`. */
function createRepo(entries: object[]): string {
	const repo = mkdtempSync(path.join(os.tmpdir(), "pattern-ratchet-budget-"));
	TEMP_DIRS.push(repo);
	const git = (...args: string[]) => execFileSync("git", args, { cwd: repo, env: GIT_ENV });
	git("init", "-q");
	writeFileSync(path.join(repo, "slow.txt"), CATASTROPHIC_TEXT);
	writeFileSync(path.join(repo, "good.txt"), "b\n");
	git("add", "-A");
	git("commit", "-q", "-m", "ACME-1: Base");
	mkdirSync(path.join(repo, ".prism"));
	writeFileSync(
		path.join(repo, ".prism", "patterns.json"),
		`${JSON.stringify({ schemaVersion: 1, entries })}\n`
	);

	return repo;
}

function runRatchet(cwd: string, args: string[]) {
	const start = performance.now();
	const result = spawnSync(process.execPath, [RATCHET, ...args], {
		cwd,
		env: GIT_ENV,
		encoding: "utf8",
	});

	return { ...result, elapsed: performance.now() - start };
}

describe("ratchet.mjs time budget", () => {
	test("the full scan reports a catastrophic entry as timed out, exits 1, and returns near its budget", () => {
		const repo = createRepo([SLOW]);

		const result = runRatchet(repo, ["--timeout-ms", "500"]);

		assert.equal(result.status, 1, result.stderr);
		assert.match(result.stdout, /slow: timed out after 500 ms/);
		assert.ok(result.elapsed < 5000, `took ${result.elapsed} ms`);
	});

	test("the full scan counts a healthy entry under a 2-second budget", () => {
		const repo = createRepo([HEALTHY]);

		const result = runRatchet(repo, ["--report", "--json", "--timeout-ms", "2000"]);

		assert.equal(result.status, 0, result.stderr);
		assert.deepEqual(JSON.parse(result.stdout).entries, [
			{ id: "healthy", count: 4, baseline: null, exemplar: "ok", timedOut: false },
		]);
	});

	test("the full scan rejects a budget of 0, a negative, or a fraction with exit 2", () => {
		const repo = createRepo([HEALTHY]);

		for (const budget of ["0", "-1", "1.5"]) {
			assert.equal(runRatchet(repo, ["--timeout-ms", budget]).status, 2, budget);
		}
	});
});

describe("countFiles time budget", () => {
	const files = [{ path: "slow.txt", text: CATASTROPHIC_TEXT }];

	test("reports a catastrophic entry as timed out within 5 seconds at a 500 ms budget", () => {
		const start = performance.now();

		const result = countFiles([SLOW], files, { root: os.tmpdir(), timeoutMs: 500 });

		const elapsed = performance.now() - start;
		assert.deepEqual(result, { counts: {}, timedOut: ["slow"] });
		assert.ok(elapsed < 5000, `took ${elapsed} ms`);
	});

	test("still counts a healthy entry beside a timed-out one under a 2-second budget", () => {
		const start = performance.now();

		const result = countFiles([SLOW, HEALTHY], files, { root: os.tmpdir(), timeoutMs: 2000 });

		const elapsed = performance.now() - start;
		assert.deepEqual(result, { counts: { healthy: { "slow.txt": 4 } }, timedOut: ["slow"] });
		assert.ok(elapsed < 5000, `took ${elapsed} ms`);
	});

	test("throws on a budget of 0, a negative, or a fraction", () => {
		for (const timeoutMs of [0, -1, 1.5]) {
			assert.throws(
				() => countFiles([HEALTHY], files, { root: os.tmpdir(), timeoutMs }),
				RangeError,
				String(timeoutMs)
			);
		}
	});
});
