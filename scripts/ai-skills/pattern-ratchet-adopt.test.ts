/**
 * End-to-end contract for a cold repo: `prism init` then `prism adopt` leave a
 * working pattern ratchet. The delivered engine and commit gate are on disk,
 * the config names the scan, no registry or baseline is written for the repo,
 * the configured scan runs, and once the repo opts in with a one-entry
 * registry, the delivered commit gate denies a new copy of the pattern.
 *
 * The gate is driven the way `commit-gate-ratchet-cli.test.ts` drives it, on a
 * branch that names no ticket, so the plan checks skip.
 */
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { runAdopt } from "./adopt";
import { runInit } from "./init";

const prismRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

const RATCHET = ".claude/hooks/patterns/ratchet.mjs";
const GATE = ".claude/hooks/commit-gate.mjs";
const GATE_CHECKS = ".claude/hooks/commit-gate/checks.mjs";
const REGISTRY = ".prism/patterns.json";
const BASELINE = ".prism/patterns-baseline.json";
const CALL = "legacyFetch();\n";
const ENTRY = {
	id: "no-legacy-fetch",
	regex: "legacyFetch\\(",
	globs: ["src/*.ts"],
	replacement: "Call apiClient.get instead.",
	exemplar: "src/good.ts",
	reason: "legacyFetch skips the token refresh.",
};
const HOOK_SWITCHES = ["PRISM_HOOK_DISABLE", "PRISM_HOOK_DENY_DISABLE", "PRISM_HOOK_UNION_PARENT"];

/** An environment whose git reads no user or system config and commits as a fixed author. */
function isolatedEnv(gitConfig: string): NodeJS.ProcessEnv {
	const env: NodeJS.ProcessEnv = {};
	for (const [key, value] of Object.entries(process.env)) {
		if (!key.startsWith("GIT_") && !HOOK_SWITCHES.includes(key)) env[key] = value;
	}

	return {
		...env,
		GIT_CONFIG_GLOBAL: gitConfig,
		GIT_CONFIG_NOSYSTEM: "1",
		GIT_AUTHOR_NAME: "Test",
		GIT_AUTHOR_EMAIL: "test@example.com",
		GIT_COMMITTER_NAME: "Test",
		GIT_COMMITTER_EMAIL: "test@example.com",
	};
}

async function exists(root: string, relativePath: string): Promise<boolean> {
	try {
		await fs.access(path.join(root, relativePath));

		return true;
	} catch {
		return false;
	}
}

async function write(root: string, relativePath: string, text: string): Promise<void> {
	await fs.mkdir(path.dirname(path.join(root, relativePath)), { recursive: true });
	await fs.writeFile(path.join(root, relativePath), text, "utf8");
}

/** Runs the delivered commit gate on a Claude Bash call and returns its deny reason, or null on a pass. */
function runGate(repo: string, env: NodeJS.ProcessEnv, command: string): string | null {
	const child = spawnSync(process.execPath, [GATE, "--tool=claude", "--event=PreToolUse"], {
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

test("init then adopt deliver a ratchet whose scan runs and whose commit gate denies a new copy", async () => {
	const tempRoot = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "prism-ratchet-adopt-")));
	const gitConfig = path.join(tempRoot, "gitconfig");
	await fs.writeFile(gitConfig, "");
	const env = isolatedEnv(gitConfig);
	const repo = path.join(tempRoot, "consumer");
	const git = (...args: string[]): string =>
		execFileSync("git", args, { cwd: repo, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

	// `runAdopt` runs git in-process, so the isolation applies to process.env too.
	const savedEnv = { ...process.env };
	const originalLog = console.log;
	const originalWarn = console.warn;
	try {
		for (const key of Object.keys(process.env)) delete process.env[key];
		Object.assign(process.env, env);
		console.log = () => {};
		console.warn = () => {};

		await fs.mkdir(repo);
		git("init", "-q");
		await write(repo, "README.md", "# Consumer\n");
		await write(repo, "src/good.ts", "apiClient.get();\n");
		await write(repo, "src/a.ts", CALL);
		git("add", ".");
		git("commit", "-q", "-m", "Base");

		await runInit({
			consumerRepoRoot: repo,
			answers: {
				project: "AcmeApp",
				ticketPrefix: "ACME",
				ticketSystemKind: "github-issues",
				githubOwner: "acme",
				githubRepo: "acme-app",
			},
		});
		await runAdopt({ prismSourceRoot: prismRoot, consumerRepoRoot: repo });
	} finally {
		console.log = originalLog;
		console.warn = originalWarn;
		for (const key of Object.keys(process.env)) delete process.env[key];
		Object.assign(process.env, savedEnv);
	}

	try {
		assert.equal(await exists(repo, RATCHET), true, `${RATCHET} delivered`);
		assert.equal(await exists(repo, GATE), true, `${GATE} delivered`);
		const checks = await fs.readFile(path.join(repo, GATE_CHECKS), "utf8");
		assert.ok(checks.includes("RATCHET_CHECK"), `${GATE_CHECKS} holds the ratchet check`);
		const config = JSON.parse(await fs.readFile(path.join(repo, ".ai-skills/config.json"), "utf8"));
		const scan: unknown = config.commands?.patterns;
		assert.equal(scan, "node .claude/hooks/patterns/ratchet.mjs");
		assert.equal(await exists(repo, REGISTRY), false, "adopt writes no registry");
		assert.equal(await exists(repo, BASELINE), false, "adopt writes no baseline");

		const firstScan = spawnSync(String(scan), { cwd: repo, env, shell: true, encoding: "utf8" });
		assert.equal(firstScan.status, 0, firstScan.stderr);

		git("add", "-A");
		git("commit", "-q", "-m", "Adopt PRISM");
		await write(repo, REGISTRY, `${JSON.stringify({ schemaVersion: 1, entries: [ENTRY] }, null, "\t")}\n`);
		const update = spawnSync(process.execPath, [RATCHET, "--update"], { cwd: repo, env, encoding: "utf8" });
		assert.equal(update.status, 0, update.stdout + update.stderr);
		assert.deepEqual(JSON.parse(await fs.readFile(path.join(repo, BASELINE), "utf8")).counts, {
			"no-legacy-fetch": 1,
		});
		git("add", REGISTRY, BASELINE);
		git("commit", "-q", "-m", "Opt in to the ratchet");
		git("checkout", "-q", "-b", "u/no-ticket");

		const scanAfterOptIn = spawnSync(String(scan), { cwd: repo, env, shell: true, encoding: "utf8" });
		assert.equal(scanAfterOptIn.status, 0, scanAfterOptIn.stdout + scanAfterOptIn.stderr);

		const commit = 'git commit -q -m "Edit a" -- src/a.ts';

		await write(repo, "src/a.ts", CALL.repeat(2));
		const reason = runGate(repo, env, commit);
		assert.ok(reason, "expected a deny");
		assert.ok(reason.startsWith("Commit gate (ratchet): "), reason);
		assert.ok(reason.includes("src/a.ts: no-legacy-fetch 1 -> 2"), reason);
		assert.ok(reason.includes(ENTRY.replacement), reason);
		assert.ok(reason.includes(ENTRY.exemplar), reason);

		await write(repo, "src/a.ts", `${CALL}apiClient.get();\n`);
		assert.equal(runGate(repo, env, commit), null, "the same commit without the copy passes");
	} finally {
		await fs.rm(tempRoot, { force: true, recursive: true, maxRetries: 10, retryDelay: 200 });
	}
});
