/**
 * Pins the ratchet check's place in the spawned commit gate: it runs on a
 * branch with no plan, after the config check, never while a merge concludes,
 * and leaves a repo with no registry the gate it had.
 */
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { after } from "node:test";
import { fileURLToPath } from "node:url";

const HOOK = fileURLToPath(new URL("./hooks/commit-gate.mjs", import.meta.url));
const KILL_SWITCHES = ["PRISM_HOOK_DISABLE", "PRISM_HOOK_DENY_DISABLE"];
const REGISTRY = ".prism/patterns.json";
const CALL = "legacyFetch();\n";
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

// --- Fixtures ---

function git(cwd: string, ...args: string[]): string {
	return execFileSync("git", args, {
		cwd,
		env: GIT_ENV,
		encoding: "utf8",
	}).trim();
}

function write(repo: string, file: string, text: string): void {
	mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
	writeFileSync(path.join(repo, file), text);
}

/**
 * A PRISM repo on a branch that names no ticket, so it has no plan, whose base
 * commit holds one `legacyFetch(` call in `src/a.ts`, and with `registry`, an
 * entry counting that call.
 */
function createRepo({ registry = true } = {}): string {
	const repo = mkdtempSync(path.join(os.tmpdir(), "commit-gate-ratchet-cli-"));
	TEMP_DIRS.push(repo);
	git(repo, "init", "-q");
	write(repo, ".prism/architect/manifest.json", '{ "code": {}, "authoring": {} }\n');
	write(repo, ".ai-skills/config.json", '{ "ticketPrefix": "PRISM" }\n');
	write(repo, "src/good.ts", "apiClient.get();\n");
	write(repo, "src/a.ts", CALL);
	if (registry) {
		const entry = {
			id: "no-legacy-fetch",
			regex: "legacyFetch\\(",
			globs: ["src/*.ts"],
			replacement: "Call apiClient.get instead.",
			exemplar: "src/good.ts",
			reason: "legacyFetch skips the token refresh.",
		};
		write(repo, REGISTRY, `${JSON.stringify({ schemaVersion: 1, entries: [entry] }, null, "\t")}\n`);
	}
	git(repo, "add", ".");
	git(repo, "commit", "-q", "-m", "Base");
	git(repo, "checkout", "-q", "-b", "u/no-ticket");

	return repo;
}

/** Runs the spawned hook on a Claude Bash call and returns its deny reason, or null on a pass. */
function runHook(repo: string, command: string): string | null {
	const env: NodeJS.ProcessEnv = { ...GIT_ENV };
	for (const name of KILL_SWITCHES) delete env[name];

	const child = spawnSync(process.execPath, [HOOK, "--tool=claude", "--event=PreToolUse"], {
		cwd: repo,
		env,
		input: JSON.stringify({
			session_id: "s1",
			hook_event_name: "PreToolUse",
			tool_name: "Bash",
			tool_input: { command },
			cwd: repo,
		}),
		encoding: "utf8",
	});
	assert.equal(child.status, 0, child.stderr);
	if (!child.stdout.trim()) return null;

	const output = JSON.parse(child.stdout).hookSpecificOutput;
	if (output?.permissionDecision !== "deny") return null;

	return output.permissionDecisionReason;
}

const COMMIT_A = 'git commit -q -m "Add a call" -- src/a.ts';

// --- Cases ---

test("a rise on a branch with no plan is denied through the deny envelope, naming the entry", () => {
	const repo = createRepo();
	write(repo, "src/a.ts", CALL.repeat(2));

	const reason = runHook(repo, COMMIT_A);

	assert.ok(reason, "expected a deny");
	assert.ok(reason.startsWith("Commit gate (ratchet): "), reason);
	assert.ok(reason.includes("src/a.ts: no-legacy-fetch 1 -> 2"), reason);
});

test("a malformed config beside a rise is denied with the config reason, since the ratchet runs last", () => {
	const repo = createRepo();
	write(repo, "src/a.ts", CALL.repeat(2));
	write(repo, ".ai-skills/config.json", "{ not json");

	const reason = runHook(repo, COMMIT_A);

	assert.ok(reason, "expected a deny");
	assert.ok(reason.startsWith("Commit gate (config): "), reason);
});

test("a rise committed while a merge is in progress passes", () => {
	const repo = createRepo();
	git(repo, "checkout", "-q", "-b", "side");
	write(repo, "src/a.ts", CALL.repeat(2));
	git(repo, "commit", "-q", "-am", "Side");
	git(repo, "checkout", "-q", "u/no-ticket");
	write(repo, "src/good.ts", "apiClient.get(1);\n");
	git(repo, "commit", "-q", "-am", "Ours");
	git(repo, "merge", "-q", "--no-commit", "--no-ff", "side");
	assert.ok(git(repo, "rev-parse", "-q", "--verify", "MERGE_HEAD"));

	assert.equal(runHook(repo, COMMIT_A), null);
});

test("a repo with no registry passes the same rise", () => {
	const repo = createRepo({ registry: false });
	write(repo, "src/a.ts", CALL.repeat(2));

	assert.equal(runHook(repo, COMMIT_A), null);
});
