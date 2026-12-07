/**
 * Pins `runGit`'s stdin, per-call timeout, and encoding options, which the
 * ratchet check uses to read many blobs through one `git cat-file --batch`
 * call under its own time budget.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { after } from "node:test";

import { runGit } from "./hooks/commit-gate/tree.mjs";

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

after(() => {
	for (const dir of TEMP_DIRS) rmSync(dir, { recursive: true, force: true });
});

function git(cwd: string, ...args: string[]): string {
	return execFileSync("git", args, {
		cwd,
		env: GIT_ENV,
		encoding: "utf8",
	}).trim();
}

function createRepo(text: string): string {
	const repo = mkdtempSync(path.join(os.tmpdir(), "commit-gate-run-git-"));
	TEMP_DIRS.push(repo);
	git(repo, "init", "-q");
	writeFileSync(path.join(repo, "a.txt"), text);
	git(repo, "add", ".");
	git(repo, "commit", "-q", "-m", "PRISM-1: Base");

	return repo;
}

test("runGit feeds input on stdin, so cat-file --batch returns each blob and a missing line", () => {
	const repo = createRepo("café\n");

	const out = runGit(repo, ["cat-file", "--batch"], {
		input: "HEAD:a.txt\nHEAD:absent.txt\n",
		encoding: "latin1",
		trim: false,
	});

	const lines = out.split("\n");
	const [, type, size] = lines[0].split(" ");
	assert.equal(type, "blob");
	// "café\n" is 6 bytes in UTF-8, and latin1 keeps one character per byte.
	assert.equal(size, "6");
	const headerEnd = out.indexOf("\n") + 1;
	const blob = out.slice(headerEnd, headerEnd + Number(size));
	assert.equal(Buffer.from(blob, "latin1").toString("utf8"), "café\n");
	assert.ok(out.endsWith("HEAD:absent.txt missing\n"), out);
});

test("runGit without input or encoding keeps reading utf8 and trimming", () => {
	const repo = createRepo("café\n");

	assert.equal(runGit(repo, ["show", "HEAD:a.txt"]), "café");
});

test("runGit kills a call that runs past its timeoutMs", { skip: process.platform === "win32" }, () => {
	const repo = createRepo("a\n");
	const started = performance.now();

	assert.throws(() =>
		runGit(repo, ["-c", "alias.wait=!sleep 3", "wait"], { timeoutMs: 300 })
	);
	assert.ok(performance.now() - started < 2_500);
});

test("runGit returns the fallback when a call runs past its timeoutMs", { skip: process.platform === "win32" }, () => {
	const repo = createRepo("a\n");

	assert.equal(
		runGit(repo, ["-c", "alias.wait=!sleep 3", "wait"], {
			timeoutMs: 300,
			fallback: null,
		}),
		null
	);
});
