/**
 * Regression suite for the multi-host hook entry point. Covers the
 * `PostToolUse` announce arm's contract — announce-once emission, the
 * `PRISM_HOOK_DISABLE` kill switch, the foreign-payload guard, the early
 * exits on a missing file path or session id, and how each harness
 * classifies a tool name.
 *
 * The cold-start leg proves the zero-dependency delivery claim against
 * packaged `npm pack` output rather than the source tree: a leg run under
 * `tsx` with `node_modules` present could not tell the two apart. It carries
 * its own negative control, which breaks real delivered state and asserts
 * the leg's own checks reject it.
 */
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { cpSync, existsSync, mkdirSync, readFileSync, realpathSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile, spawnSync } from "node:child_process";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import test from "node:test";
import assert from "node:assert/strict";

import {
	loadRouteState,
	matchDocsForPath,
	saveRouteState,
} from "./hooks/architect-route.mjs";
import type { RouteCredit } from "./hooks/architect-route.mjs";
import {
	DENY_CREDIT_NOTE,
	GIT_INSPECTION_SUBCOMMANDS,
	GIT_TREE_SAFE_SUBCOMMANDS,
	parseShellReadTargets,
	parseUnprovenShellPaths,
	POWERSHELL_DENY_CREDIT_NOTE,
	SHELL_INSPECTION_COMMANDS,
	resolveArgumentsAfterCd,
	resolveHarnessFromArgv,
	runPostCompactArm,
	runPostToolUseArm,
	runPreToolUseArm,
} from "./hooks/hook.mjs";
import {
	HARNESSES,
	resolveListedToolKind,
	resolveToolKind,
} from "./hooks/harnesses.mjs";
import { listManifestRoutes } from "./hooks/lib/match.mjs";

const execFileAsync = promisify(execFile);
const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDirectory, "..", "..");

async function withTempRepo<T>(
	build: (repoRoot: string) => Promise<T>
): Promise<T> {
	const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "prism-hook-gate-"));
	try {
		return await build(tempRoot);
	} finally {
		await fs.rm(tempRoot, { force: true, recursive: true });
	}
}

async function seedManifestAndDoc(
	repoRoot: string,
	manifest: Record<string, string | string[]>,
	docRelativePath: string,
	docBody: string
): Promise<void> {
	const architectDir = path.join(repoRoot, ".prism", "architect");
	await fs.mkdir(architectDir, { recursive: true });
	await fs.writeFile(
		path.join(architectDir, "manifest.json"),
		JSON.stringify(manifest, null, "\t"),
		"utf8"
	);
	const docPath = path.join(architectDir, docRelativePath);
	await fs.mkdir(path.dirname(docPath), { recursive: true });
	await fs.writeFile(docPath, docBody, "utf8");
}

/**
 * The credit a full read of `doc` under `repoRoot` records: the root's
 * realpath and the sha256 of that root's copy of the doc.
 *
 * A seeded credit with any other root or hash clears nothing, and on macOS
 * the temp dir sits behind a symlink, so the root has to be the realpath the
 * hook itself records.
 */
async function buildCredit(repoRoot: string, doc: string): Promise<RouteCredit> {
	const root = await fs.realpath(repoRoot);
	const bytes = await fs.readFile(path.join(root, ".prism", "architect", doc));
	return { doc, root, hash: createHash("sha256").update(bytes).digest("hex") };
}

/** The doc each credit names, in order, which is what these cases assert on. */
function listCreditedDocs(credits: RouteCredit[]): string[] {
	return credits.map((credit) => credit.doc);
}

/**
 * A path spelled the way a shell command spells one: `/` separators on every
 * platform.
 *
 * `path.join` yields `\` on Windows, and `parseShellReadTargets` withholds
 * credit from any command its separator rewrite changed. A fixture that
 * interpolates a `path.join` path into a command therefore asserts one
 * behavior on a POSIX host and the opposite on Windows, and the row that
 * looks platform-independent is the one that is not. Forward slashes are also
 * the spelling the gate itself prescribes — `formatDenyMessage` renders its
 * `cat` remedy `/`-joined everywhere — so pinning the separator makes the
 * fixture match the command a reader of the deny message would actually run.
 */
function toShellPath(filePath: string): string {
	return filePath.split(path.sep).join("/");
}

/** The architect directory of `repoRoot` as the deny message's `cat` spells it: absolute, ending in `/`. */
function architectPrefix(repoRoot: string): string {
	return `${toShellPath(path.join(repoRoot, ".prism", "architect"))}/`;
}

/** The part of the deny reason every overflow shares, whether moves or directory values passed the limit. */
const OVERFLOW_DENY_TEXT = "too many directory changes in one command to place its paths";

// --- Adapter-level payload handling ---

test("runPostToolUseArm: PRISM_HOOK_DISABLE=1 returns null even with a matching doc", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedManifestAndDoc(
			repoRoot,
			{ "scripts/ai-skills/**": "_toolkit/spec-editing.md" },
			"_toolkit/spec-editing.md",
			"Spec editing constraints go here."
		);
		const stdin = JSON.stringify({
			session_id: "session-1",
			cwd: repoRoot,
			tool_name: "Read",
			tool_input: { file_path: path.join(repoRoot, "scripts", "ai-skills", "build.ts") },
		});

		process.env.PRISM_HOOK_DISABLE = "1";
		try {
			const result = await runPostToolUseArm("claude", HARNESSES.claude, stdin);
			assert.equal(result, null);
		} finally {
			delete process.env.PRISM_HOOK_DISABLE;
		}
	});
});

test("runPostToolUseArm: a matching doc produces Claude Code's hookSpecificOutput shape", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedManifestAndDoc(
			repoRoot,
			{ "scripts/ai-skills/**": "_toolkit/spec-editing.md" },
			"_toolkit/spec-editing.md",
			"Spec editing constraints go here."
		);
		const stdin = JSON.stringify({
			session_id: "session-1",
			cwd: repoRoot,
			tool_name: "Read",
			tool_input: { file_path: path.join(repoRoot, "scripts", "ai-skills", "build.ts") },
		});

		const result = await runPostToolUseArm("claude", HARNESSES.claude, stdin);
		assert.ok(result, "expected a non-null result for a matching doc");
		const parsed = JSON.parse(result as string);

		assert.equal(parsed.hookSpecificOutput.hookEventName, "PostToolUse");
		assert.match(
			parsed.hookSpecificOutput.additionalContext,
			/_toolkit\/spec-editing\.md/
		);
		assert.doesNotMatch(
			parsed.hookSpecificOutput.additionalContext,
			/Spec editing constraints go here\./,
			"the arm forwards an announcement naming the doc's path, never its body"
		);
	});
});

test("runPostToolUseArm: no manifest match returns null", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedManifestAndDoc(
			repoRoot,
			{ "scripts/ai-skills/**": "_toolkit/spec-editing.md" },
			"_toolkit/spec-editing.md",
			"Spec editing constraints go here."
		);
		const stdin = JSON.stringify({
			session_id: "session-1",
			cwd: repoRoot,
			tool_name: "Read",
			tool_input: { file_path: path.join(repoRoot, "README.md") },
		});

		const result = await runPostToolUseArm("claude", HARNESSES.claude, stdin);
		assert.equal(result, null);
	});
});

test("runPostToolUseArm: a payload with no session id announces nothing", async () => {
	// Against a repo whose manifest does route the named path — pointed at a
	// root with no manifest, the load failure returns null on its own and the
	// session-id guard is never what the assertion rests on.
	await withTempRepo(async (repoRoot) => {
		await seedCreditRepo(repoRoot);
		const routedPath = path.join(repoRoot, "scripts", "ai-skills", "build.ts");

		assert.ok(
			await runPostToolUseArm(
				"claude",
				HARNESSES.claude,
				JSON.stringify({
					session_id: "session-1",
					cwd: repoRoot,
					tool_name: "Read",
					tool_input: { file_path: routedPath },
				})
			),
			"the same payload with a session id does announce"
		);

		assert.equal(
			await runPostToolUseArm(
				"claude",
				HARNESSES.claude,
				JSON.stringify({
					cwd: repoRoot,
					tool_name: "Read",
					tool_input: { file_path: routedPath },
				})
			),
			null,
			"with no scope to record against, there is nothing to announce once"
		);

		// Claude's own "nothing to report" is `null`, which is also what the
		// outer catch returns — so on Claude alone the guard cannot be told
		// apart from the TypeError a null scope id would throw downstream.
		// Cursor's empty envelope is a distinct value, and only the guard
		// produces it.
		assert.equal(
			await runPostToolUseArm(
				"cursor",
				HARNESSES.cursor,
				JSON.stringify({
					cwd: repoRoot,
					tool_name: "Read",
					tool_input: { file_path: routedPath },
				})
			),
			"{}",
			"the missing scope id returns the harness's own no-op, not a caught failure"
		);
	});
});

test("runPostToolUseArm: malformed stdin JSON is caught and returns null rather than throwing", async () => {
	const result = await runPostToolUseArm("claude", HARNESSES.claude, "{not valid json");
	assert.equal(result, null);
});

// --- Announce-once ---

test("runPostToolUseArm: a doc is announced once per session, then stays silent on repeat reads of the matched path", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedManifestAndDoc(
			repoRoot,
			{ "scripts/ai-skills/**": "_toolkit/spec-editing.md" },
			"_toolkit/spec-editing.md",
			"Spec editing constraints go here."
		);
		const stdin = JSON.stringify({
			session_id: "session-1",
			cwd: repoRoot,
			tool_name: "Read",
			tool_input: { file_path: path.join(repoRoot, "scripts", "ai-skills", "build.ts") },
		});

		const first = await runPostToolUseArm("claude", HARNESSES.claude, stdin);
		const second = await runPostToolUseArm("claude", HARNESSES.claude, stdin);

		assert.ok(first, "first read announces");
		assert.equal(second, null, "the doc was already announced this session — no repeat");
	});
});

test("runPostToolUseArm: a subagent's read announces on its own budget, not the parent's", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedManifestAndDoc(
			repoRoot,
			{ "scripts/ai-skills/**": "_toolkit/spec-editing.md" },
			"_toolkit/spec-editing.md",
			"Spec editing constraints go here."
		);
		const filePath = path.join(repoRoot, "scripts", "ai-skills", "build.ts");
		const parentStdin = JSON.stringify({
			session_id: "session-1",
			cwd: repoRoot,
			tool_name: "Read",
			tool_input: { file_path: filePath },
		});
		const childStdin = JSON.stringify({
			session_id: "session-1",
			agent_id: "agent-1",
			cwd: repoRoot,
			tool_name: "Read",
			tool_input: { file_path: filePath },
		});

		const parent = await runPostToolUseArm("claude", HARNESSES.claude, parentStdin);
		const child = await runPostToolUseArm("claude", HARNESSES.claude, childStdin);

		assert.ok(parent, "the parent's read announces");
		assert.ok(
			child,
			"a subagent shares the parent's session_id but never sees the parent's nag, so it is announced to on its own"
		);
	});
});

test("runPostToolUseArm: a subagent's read of an architect doc does not credit the parent's gate", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedManifestAndDoc(
			repoRoot,
			{ "scripts/ai-skills/**": "_toolkit/spec-editing.md" },
			"_toolkit/spec-editing.md",
			"Spec editing constraints go here."
		);
		const childReadsDoc = JSON.stringify({
			session_id: "session-1",
			agent_id: "agent-1",
			cwd: repoRoot,
			tool_name: "Read",
			tool_input: {
				file_path: path.join(repoRoot, ".prism", "architect", "_toolkit", "spec-editing.md"),
			},
		});
		await runPostToolUseArm("claude", HARNESSES.claude, childReadsDoc);

		const parentState = await loadRouteState(repoRoot, "session-1");
		assert.deepEqual(
			parentState.read,
			[],
			"the parent never read the doc, so its gate stays unanswered"
		);

		const childState = await loadRouteState(repoRoot, "session-1.agent-1");
		assert.deepEqual(
			listCreditedDocs(childState.read),
			["_toolkit/spec-editing.md"],
			"the child's own read is credited"
		);
	});
});

// --- Foreign-payload guard ---

test("runPostToolUseArm: a claude-registered payload carrying a Cursor event name is dropped as foreign", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedManifestAndDoc(
			repoRoot,
			{ "scripts/ai-skills/**": "_toolkit/spec-editing.md" },
			"_toolkit/spec-editing.md",
			"Spec editing constraints go here."
		);
		const stdin = JSON.stringify({
			session_id: "session-1",
			cwd: repoRoot,
			hook_event_name: "postToolUse",
			tool_name: "Read",
			tool_input: { file_path: path.join(repoRoot, "scripts", "ai-skills", "build.ts") },
		});

		const result = await runPostToolUseArm("claude", HARNESSES.claude, stdin);
		assert.equal(
			result,
			null,
			"a camelCase Cursor event name arriving on the claude row is Cursor's third-party-config re-run — dropped rather than double-counted"
		);
	});
});

test("runPostToolUseArm: the same camelCase event name on the cursor row is not foreign", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedManifestAndDoc(
			repoRoot,
			{ "scripts/ai-skills/**": "_toolkit/spec-editing.md" },
			"_toolkit/spec-editing.md",
			"Spec editing constraints go here."
		);
		const stdin = JSON.stringify({
			conversation_id: "session-1",
			cwd: repoRoot,
			hook_event_name: "postToolUse",
			tool_name: "Read",
			tool_input: { file_path: path.join(repoRoot, "scripts", "ai-skills", "build.ts") },
		});

		const result = await runPostToolUseArm("cursor", HARNESSES.cursor, stdin);
		assert.ok(result, "cursor's own registration is never foreign to itself");
	});
});

// --- PostCompact reset ---

test("runPostCompactArm: with a session id, deletes that session's state file so docs re-announce", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedManifestAndDoc(
			repoRoot,
			{ "scripts/ai-skills/**": "_toolkit/spec-editing.md" },
			"_toolkit/spec-editing.md",
			"Spec editing constraints go here."
		);
		const readStdin = JSON.stringify({
			session_id: "session-1",
			cwd: repoRoot,
			tool_name: "Read",
			tool_input: { file_path: path.join(repoRoot, "scripts", "ai-skills", "build.ts") },
		});
		await runPostToolUseArm("claude", HARNESSES.claude, readStdin);

		const statePath = path.join(repoRoot, ".prism", "architect-route-state.session-1.json");
		await assert.doesNotReject(fs.access(statePath), "state file exists after the first announce");

		await runPostCompactArm(JSON.stringify({ session_id: "session-1", cwd: repoRoot }));
		await assert.rejects(fs.access(statePath), "PostCompact deletes the session's state file");

		const second = await runPostToolUseArm("claude", HARNESSES.claude, readStdin);
		assert.ok(second, "the doc re-announces after the compaction reset");
	});
});

test("runPostCompactArm: deletes the subagent state files a session spawned, not only its own", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedManifestAndDoc(
			repoRoot,
			{ "scripts/ai-skills/**": "_toolkit/spec-editing.md" },
			"_toolkit/spec-editing.md",
			"Spec editing constraints go here."
		);
		const childStdin = JSON.stringify({
			session_id: "session-1",
			agent_id: "agent-1",
			cwd: repoRoot,
			tool_name: "Read",
			tool_input: { file_path: path.join(repoRoot, "scripts", "ai-skills", "build.ts") },
		});
		await runPostToolUseArm("claude", HARNESSES.claude, childStdin);

		const childStatePath = path.join(
			repoRoot,
			".prism",
			"architect-route-state.session-1.agent-1.json"
		);
		await assert.doesNotReject(fs.access(childStatePath), "the subagent has its own state file");

		await runPostCompactArm(JSON.stringify({ session_id: "session-1", cwd: repoRoot }));
		await assert.rejects(
			fs.access(childStatePath),
			"a child file left behind would keep suppressing announcements past the reset"
		);
	});
});

test("runPostCompactArm: leaves a sibling session whose id merely starts with the compacted one", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedManifestAndDoc(
			repoRoot,
			{ "scripts/ai-skills/**": "_toolkit/spec-editing.md" },
			"_toolkit/spec-editing.md",
			"Spec editing constraints go here."
		);
		const siblingStdin = JSON.stringify({
			session_id: "session-12",
			cwd: repoRoot,
			tool_name: "Read",
			tool_input: { file_path: path.join(repoRoot, "scripts", "ai-skills", "build.ts") },
		});
		await runPostToolUseArm("claude", HARNESSES.claude, siblingStdin);

		await runPostCompactArm(JSON.stringify({ session_id: "session-1", cwd: repoRoot }));

		const second = await runPostToolUseArm("claude", HARNESSES.claude, siblingStdin);
		assert.equal(
			second,
			null,
			"session-12 never compacted, so its already-delivered announcement stays suppressed"
		);
	});
});

test("runPostCompactArm: with no session id, leaves existing state files in place", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedManifestAndDoc(
			repoRoot,
			{ "scripts/ai-skills/**": "_toolkit/spec-editing.md" },
			"_toolkit/spec-editing.md",
			"Spec editing constraints go here."
		);
		const readStdin = JSON.stringify({
			session_id: "session-1",
			cwd: repoRoot,
			tool_name: "Read",
			tool_input: { file_path: path.join(repoRoot, "scripts", "ai-skills", "build.ts") },
		});
		await runPostToolUseArm("claude", HARNESSES.claude, readStdin);

		const statePath = path.join(repoRoot, ".prism", "architect-route-state.session-1.json");
		await assert.doesNotReject(fs.access(statePath), "state file exists after the first announce");

		await assert.doesNotReject(runPostCompactArm(JSON.stringify({ cwd: repoRoot })));

		await assert.doesNotReject(
			fs.access(statePath),
			"a compaction naming no session identifies nothing to reset, so it clears nothing"
		);
		const second = await runPostToolUseArm("claude", HARNESSES.claude, readStdin);
		assert.equal(
			second,
			null,
			"the surviving state keeps the already-delivered announcement suppressed"
		);
	});
});

// --- Harness resolution ---

test("resolveHarnessFromArgv: a well-formed --tool= flag resolves to its harness", () => {
	const resolved = resolveHarnessFromArgv(["--tool=claude"]);
	assert.equal(resolved?.tool, "claude");
	assert.equal(resolved?.spec, HARNESSES.claude);
});

test("resolveHarnessFromArgv: an unknown or absent tool returns null", () => {
	assert.equal(
		resolveHarnessFromArgv(["--tool=notreal"]),
		null,
		"a --tool= value with no matching HARNESSES row resolves to null"
	);
	assert.equal(
		resolveHarnessFromArgv([]),
		null,
		"no --tool= flag at all resolves to null"
	);
});

// --- Cold-start integration leg ---

/**
 * Every property an adopted consumer must hold for hook delivery to work:
 * the `.prism/` content landed, the runtime is present and executable, both
 * registrations reached the consumer's settings, both state-file globs reached
 * its `.gitignore`, and the delivered entry point runs under plain `node`.
 *
 * A named function rather than a block of inline assertions so the leg's
 * negative control can break real delivered state and re-run these exact
 * checks. A control that re-implements the assertions proves only that its
 * copy fails.
 */
async function assertAdoptedConsumerState(consumerRoot: string): Promise<void> {
	await fs.access(path.join(consumerRoot, ".prism", "architect", "manifest.json"));
	await fs.access(path.join(consumerRoot, ".prism", "SPEC.md"));

	const hookPath = path.join(consumerRoot, ".claude", "hooks", "hook.mjs");
	await fs.access(hookPath);
	const hookStat = await fs.stat(hookPath);
	assert.equal(
		hookStat.mode & 0o111,
		0o111,
		"the delivered hook entry point is executable"
	);

	const settings = JSON.parse(
		await fs.readFile(path.join(consumerRoot, ".claude", "settings.json"), "utf8")
	);
	assert.ok(settings.hooks.PostToolUse, "PostToolUse registration delivered");
	assert.ok(settings.hooks.PostCompact, "PostCompact registration delivered");
	assert.ok(settings.hooks.PreCompact, "PreCompact registration delivered");
	assert.equal(
		settings.hooks.SessionStart?.[0]?.matcher,
		"startup|resume|compact",
		"SessionStart registration delivered, scoped to the starts the compaction note and the git hooks install arm each filter on"
	);
	await fs.access(path.join(consumerRoot, ".claude", "hooks", "compact-handoff.mjs"));

	// The gate reaches a real host only through this registration, so its
	// matcher is asserted rather than just its presence: an entry that fires
	// on the wrong tool names delivers a hook that never sees a write.
	const preToolUse = settings.hooks.PreToolUse?.[0];
	assert.ok(preToolUse, "PreToolUse registration delivered");
	for (const toolName of ["Write", "Edit", "NotebookEdit", "Bash", "PowerShell"]) {
		assert.match(
			toolName,
			new RegExp(`^(?:${preToolUse.matcher})$`),
			`the PreToolUse matcher selects ${toolName}`
		);
	}
	assert.ok(
		preToolUse.hooks[0].command.includes("--event=PreToolUse"),
		"the PreToolUse registration dispatches the deny arm, not the announce arm"
	);

	// The git gates are a second entry point on the same event, in their own
	// matcher group so they never spawn on a `Write` or `Edit`.
	const gitGatesPath = path.join(consumerRoot, ".claude", "hooks", "git-gates.mjs");
	await fs.access(gitGatesPath);
	assert.equal(
		(await fs.stat(gitGatesPath)).mode & 0o111,
		0o111,
		"the delivered git-gates entry point is executable"
	);
	const gitGates = settings.hooks.PreToolUse.find((entry: { hooks: Array<{ command: string }> }) =>
		entry.hooks[0].command.includes("git-gates.mjs")
	);
	assert.ok(gitGates, "git-gates PreToolUse registration delivered");
	assert.equal(gitGates.matcher, "Bash|PowerShell");

	// The approval guard is a third entry point: its own PreToolUse group for
	// the shell and file-edit tools, and a UserPromptSubmit entry that records
	// a chat approval.
	const approveGuardPath = path.join(consumerRoot, ".claude", "hooks", "approve-guard.mjs");
	await fs.access(approveGuardPath);
	assert.equal(
		(await fs.stat(approveGuardPath)).mode & 0o111,
		0o111,
		"the delivered approve-guard entry point is executable"
	);
	const approveGuard = settings.hooks.PreToolUse.find((entry: { hooks: Array<{ command: string }> }) =>
		entry.hooks[0].command.includes("approve-guard.mjs")
	);
	assert.ok(approveGuard, "approve-guard PreToolUse registration delivered in its own group");
	for (const toolName of ["Bash", "PowerShell", "Edit", "Write", "MultiEdit"]) {
		assert.match(
			toolName,
			new RegExp(`^(?:${approveGuard.matcher})$`),
			`the approve-guard matcher selects ${toolName}`
		);
	}
	assert.ok(
		approveGuard.hooks[0].command.includes("--event=PreToolUse"),
		"the approve-guard registration dispatches its PreToolUse arms"
	);
	assert.ok(
		settings.hooks.UserPromptSubmit?.[0]?.hooks[0].command.includes(
			"approve-guard.mjs\" --tool=claude --event=UserPromptSubmit"
		),
		"the approve-guard prompt arm is registered on UserPromptSubmit"
	);

	// The adopt config carries no `hosts` key, so `resolveHosts` returns
	// every host and `mergeHookCodexRegistration` writes this file in the
	// same run — Codex's own registration is asserted with the same rigor
	// as Claude's above, not just checked for existence.
	const codexHooks = JSON.parse(
		await fs.readFile(path.join(consumerRoot, ".codex", "hooks.json"), "utf8")
	);
	assert.ok(codexHooks.hooks.PreToolUse, "Codex PreToolUse registration delivered");
	assert.ok(codexHooks.hooks.PostToolUse, "Codex PostToolUse registration delivered");
	assert.ok(codexHooks.hooks.PostCompact, "Codex PostCompact registration delivered");

	const codexPreToolUse = codexHooks.hooks.PreToolUse.find((entry: { hooks: Array<{ command: string }> }) =>
		entry.hooks[0].command.includes("hook.mjs")
	);
	assert.ok(codexPreToolUse, "Codex's write-tool PreToolUse entry delivered");
	for (const toolName of ["apply_patch", "Edit", "Write", "Bash"]) {
		assert.match(
			toolName,
			new RegExp(codexPreToolUse.matcher),
			`the Codex PreToolUse matcher selects ${toolName}`
		);
	}
	assert.ok(
		codexPreToolUse.hooks[0].command.includes("--event=PreToolUse"),
		"the Codex PreToolUse registration dispatches the deny arm, not the announce arm"
	);

	const codexGitGates = codexHooks.hooks.PreToolUse.find((entry: { hooks: Array<{ command: string }> }) =>
		entry.hooks[0].command.includes("git-gates.mjs")
	);
	assert.ok(codexGitGates, "Codex git-gates PreToolUse registration delivered in its own group");
	assert.equal(codexGitGates.matcher, "^Bash$");
	assert.notEqual(
		codexGitGates,
		codexPreToolUse,
		"the git-gates entry is a separate matcher group from the write-tool entry"
	);

	const codexApproveGuard = codexHooks.hooks.PreToolUse.find((entry: { hooks: Array<{ command: string }> }) =>
		entry.hooks[0].command.includes("approve-guard.mjs")
	);
	assert.ok(codexApproveGuard, "Codex approve-guard PreToolUse registration delivered in its own group");
	for (const toolName of ["Bash", "apply_patch", "Edit", "Write"]) {
		assert.match(
			toolName,
			new RegExp(codexApproveGuard.matcher),
			`the Codex approve-guard matcher selects ${toolName}`
		);
	}
	assert.ok(
		codexHooks.hooks.UserPromptSubmit?.[0]?.hooks[0].command.includes(
			"approve-guard.mjs\" --tool=codex --event=UserPromptSubmit"
		),
		"the Codex approve-guard prompt arm is registered on UserPromptSubmit"
	);

	// Every glob asserted as a whole line. A `match` on a bare pattern also
	// matches its `.tmp` sibling as a substring, so neither line would be
	// distinctly proven.
	const gitignoreLines = (
		await fs.readFile(path.join(consumerRoot, ".gitignore"), "utf8")
	)
		.split("\n")
		.map((line) => line.trim());
	for (const expected of [
		".prism/architect-route-state.*.json",
		".prism/architect-route-state.*.json.tmp",
		".prism/git-gates-state.*.json",
		".prism/git-gates-state.*.json.tmp",
	]) {
		assert.equal(
			gitignoreLines.filter((line) => line === expected).length,
			1,
			`${expected} is present exactly once in the consumer's .gitignore`
		);
	}

	const hookInvocation = spawnSync("node", [hookPath, "--tool=claude"], {
		input: JSON.stringify({
			session_id: "cold-start-session",
			cwd: consumerRoot,
			tool_name: "Read",
			tool_input: { file_path: path.join(consumerRoot, "README.md") },
		}),
		encoding: "utf8",
	});
	assert.equal(
		hookInvocation.status,
		0,
		`the delivered hook exited non-zero under plain node: ${hookInvocation.stderr}`
	);
}

// The claim this leg proves is POSIX-shaped and cannot hold on Windows:
// `fs.chmod` there toggles only the read-only attribute, so a delivered
// `hook.mjs` reports mode `0o100666` and the executable-bit assertion below
// can never pass. The leg also shells out to `tar` and spends most of a 120s
// budget inside `npm pack` (which runs `prepack: prism:bundle`), which is not
// a budget a Windows runner reliably meets. Both other CI legs run it.
const skipColdStartOnWindows = process.platform === "win32";

test(
	"cold-start: a packaged tarball delivers a working hook into a fresh consumer with no node_modules",
	{ timeout: 120_000, skip: skipColdStartOnWindows },
	async () => {
		const packOutput = await execFileAsync("npm", ["pack", "--json"], {
			cwd: repoRoot,
			shell: process.platform === "win32",
		});
		// npm 10 prints an array of pack results; npm 12 prints an object keyed
		// by package name. Lifecycle-script lines can precede either.
		const jsonStart = packOutput.stdout.search(/^[[{]/m);
		const parsed = JSON.parse(packOutput.stdout.slice(jsonStart)) as
			| { filename: string }[]
			| Record<string, { filename: string }>;
		const packed = Array.isArray(parsed) ? parsed : Object.values(parsed);
		const tarballName = packed[0].filename;
		const tarballPath = path.join(repoRoot, tarballName);

		// The cleanup wraps both `withTempRepo` calls, not the inner body: a
		// failure inside either `mkdtemp` would otherwise leave the packed
		// tarball sitting in the repo root.
		try {
			await withTempRepo(async (extractRoot) => {
				await withTempRepo(async (consumerRoot) => {
					await execFileAsync("tar", ["-xzf", tarballPath, "-C", extractRoot]);
					const packageRoot = path.join(extractRoot, "package");

					await execFileAsync("git", ["init", "-q"], { cwd: consumerRoot });
					await fs.mkdir(path.join(consumerRoot, ".ai-skills"), { recursive: true });
					await fs.writeFile(
						path.join(consumerRoot, ".ai-skills", "config.json"),
						JSON.stringify(
							{
								org: "test-org",
								project: "test-project",
								ticketPrefix: "TEST",
								ticketSystem: { kind: "github-issues" },
								github: { owner: "test-owner", repo: "test-repo" },
								defaultBranch: "main",
							},
							null,
							"\t"
						),
						"utf8"
					);

					// Invokes the packaged CLI as a real consumer would — `node
					// dist/cli.js adopt` from the extracted tarball, no node_modules,
					// no tsx. This is the assertion that actually proves the
					// zero-dependency claim, not just that the files exist.
					await execFileAsync(
						"node",
						[
							path.join(packageRoot, "dist", "cli.js"),
							"adopt",
							"--consumer",
							consumerRoot,
							"--prism-source",
							packageRoot,
						],
						{ cwd: consumerRoot }
					);

					await assertAdoptedConsumerState(consumerRoot);

					// The negative control A7 asks for. It breaks real delivered
					// state and confirms the very same checks that just passed
					// now fail — so a future regression that stopped delivering
					// the gitignore lines or the registrations could not slip
					// past this leg. Asserting that `assert.equal(1, 2)` throws
					// would only establish that `node:assert` works, and would
					// still pass with this whole leg deleted.
					const gitignorePath = path.join(consumerRoot, ".gitignore");
					const deliveredGitignore = await fs.readFile(gitignorePath, "utf8");
					await fs.writeFile(
						gitignorePath,
						deliveredGitignore
							.split("\n")
							.filter((line) => !line.includes("architect-route-state"))
							.join("\n"),
						"utf8"
					);
					await assert.rejects(
						assertAdoptedConsumerState(consumerRoot),
						"removing the delivered gitignore lines must fail this leg"
					);
					await fs.writeFile(gitignorePath, deliveredGitignore, "utf8");

					const settingsPath = path.join(consumerRoot, ".claude", "settings.json");
					const deliveredSettings = await fs.readFile(settingsPath, "utf8");
					await fs.writeFile(settingsPath, JSON.stringify({ hooks: {} }), "utf8");
					await assert.rejects(
						assertAdoptedConsumerState(consumerRoot),
						"dropping the delivered registrations must fail this leg"
					);
					await fs.writeFile(settingsPath, deliveredSettings, "utf8");

					const codexHooksPath = path.join(consumerRoot, ".codex", "hooks.json");
					const deliveredCodexHooks = await fs.readFile(codexHooksPath, "utf8");
					await fs.writeFile(codexHooksPath, JSON.stringify({ hooks: {} }), "utf8");
					await assert.rejects(
						assertAdoptedConsumerState(consumerRoot),
						"dropping the delivered Codex registrations must fail this leg"
					);
					await fs.writeFile(codexHooksPath, deliveredCodexHooks, "utf8");

					await assertAdoptedConsumerState(consumerRoot);
				});
			});
		} finally {
			await fs.rm(tarballPath, { force: true });
		}
	}
);

// --- Tool-kind classification ---

test("resolveToolKind: a listed tool name resolves to the kind its harness maps it to", () => {
	assert.equal(resolveToolKind(HARNESSES.claude, "Read"), "read");
	assert.equal(resolveToolKind(HARNESSES.claude, "Bash"), "shell");
	assert.equal(resolveToolKind(HARNESSES.claude, "Grep"), "search");
	assert.equal(resolveToolKind(HARNESSES.codex, "apply_patch"), "write");
});

test("resolveToolKind: an unlisted or absent tool name falls back to write", () => {
	// The fallback is the behavior a write-time deny gate narrows against —
	// it denies only on a `write` resolved from an explicitly listed name, so
	// what this default returns decides which tools such a gate must ignore.
	assert.equal(resolveToolKind(HARNESSES.cursor, "StrReplace"), "write");
	assert.equal(resolveToolKind(HARNESSES.claude, "SomeToolNobodyMapped"), "write");
	assert.equal(resolveToolKind(HARNESSES.claude, undefined), "write");
});

test("resolveListedToolKind: Codex's apply_patch, Edit, and Write all resolve to write", () => {
	assert.equal(resolveListedToolKind(HARNESSES.codex, "apply_patch"), "write");
	assert.equal(resolveListedToolKind(HARNESSES.codex, "Edit"), "write");
	assert.equal(resolveListedToolKind(HARNESSES.codex, "Write"), "write");
});

test("resolveListedToolKind: an unlisted Codex tool name resolves to null, not to the write default", () => {
	// The deny arm keys on `resolveListedToolKind`, never on the
	// `resolveToolKind` fallback — an unmapped Codex tool must reach `write`
	// only through the fallback used for announce, not through the table the
	// deny arm consults.
	assert.equal(resolveListedToolKind(HARNESSES.codex, "SomeToolCodexNeverShipped"), null);
	assert.equal(resolveToolKind(HARNESSES.codex, "SomeToolCodexNeverShipped"), "write");
});

test("HARNESSES.codex.emitDeny returns the envelope OpenAI documents for PreToolUse", () => {
	assert.deepEqual(HARNESSES.codex.emitDeny("Read the doc first."), {
		hookSpecificOutput: {
			hookEventName: "PreToolUse",
			permissionDecision: "deny",
			permissionDecisionReason: "Read the doc first.",
		},
	});
});

test("HARNESSES.claude.emitAllow returns the documented allow envelope", () => {
	assert.deepEqual(HARNESSES.claude.emitAllow("Lint timed out; allowing the push."), {
		hookSpecificOutput: {
			hookEventName: "PreToolUse",
			permissionDecision: "allow",
			permissionDecisionReason: "Lint timed out; allowing the push.",
		},
	});
});

test("HARNESSES.codex.emitAllow returns the same documented allow envelope", () => {
	assert.deepEqual(HARNESSES.codex.emitAllow("Lint timed out; allowing the push."), {
		hookSpecificOutput: {
			hookEventName: "PreToolUse",
			permissionDecision: "allow",
			permissionDecisionReason: "Lint timed out; allowing the push.",
		},
	});
});

// --- Standalone process spawn (runs on every platform, including Windows) ---

/**
 * The cold-start leg above is the only place that spawns `hook.mjs` as its
 * own process, and it is skipped on `win32` (see `skipColdStartOnWindows`)
 * because packaging and the executable-bit assertion can't hold there. That
 * leaves "the delivered entry point runs under plain `node`" with zero
 * Windows coverage — everything else calls `runPostToolUseArm` in-process.
 * This spawns `hook.mjs` straight from the source tree, no `npm pack` or
 * `tar` involved, so it carries that one property on every platform.
 */
test("hook.mjs runs as its own process under plain node, from the source tree", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedManifestAndDoc(
			repoRoot,
			{ "scripts/ai-skills/**": "_toolkit/spec-editing.md" },
			"_toolkit/spec-editing.md",
			"Spec editing constraints go here."
		);
		const hookPath = path.join(scriptDirectory, "hooks", "hook.mjs");

		const result = spawnSync("node", [hookPath, "--tool=claude"], {
			input: JSON.stringify({
				session_id: "standalone-spawn-session",
				cwd: repoRoot,
				tool_name: "Read",
				tool_input: {
					file_path: path.join(repoRoot, "scripts", "ai-skills", "build.ts"),
				},
			}),
			encoding: "utf8",
		});

		assert.equal(
			result.status,
			0,
			`hook.mjs exited non-zero under plain node: ${result.stderr}`
		);
		// Every hook.mjs failure path writes nothing and exits 0, so exit 0
		// alone cannot tell a completed announce arm from a fail-open early
		// return. The announcement itself is what proves the arm ran.
		assert.match(
			result.stdout,
			/_toolkit\/spec-editing\.md/,
			`the spawned hook announced nothing: ${result.stdout || "(empty)"}`
		);
	});
});

// --- Install-seed route integrity ---

/**
 * Every route in every manifest the install seed carries names a doc that
 * either exists on the seed or is deliberately withheld from it, resolved the
 * way `filterDocsOnDisk` resolves it — `path.join` against `.prism/architect/`,
 * so a `../`-prefixed value is normalized rather than treated as a literal
 * segment, and a `_toolkit/`-prefixed value in the nested base manifest still
 * resolves from the architect root rather than from its own directory.
 *
 * The seed is what `runAdopt` copies into a consumer's `.prism/`, with the
 * stub renamed to `manifest.json` on the way. A route pointing at a path the
 * seed does not carry is silent rather than loud: the resolver logs to stderr
 * and drops the doc, so the route filters to nothing and no reader ever learns
 * the doc was supposed to load. That silence is what this asserts against.
 *
 * Absent-and-deliberate is a distinct outcome from absent-and-accidental, so
 * it is asserted rather than skipped. A doc `seed-curation.json` lists as
 * `excluded` is maintainer-facing content the seed is meant to withhold, and
 * `filterDocsOnDisk` dropping its route is the designed behavior. A doc that
 * is absent for any other reason is a dead route — a typo, a rename that
 * missed a manifest, or a file that never shipped.
 */
test("every install-seed route names a doc the seed carries or deliberately withholds", async () => {
	const seedArchitectDir = path.join(
		repoRoot,
		"templates",
		"install",
		".prism",
		"architect"
	);
	const curation = JSON.parse(
		await fs.readFile(
			path.join(
				repoRoot,
				".ai-skills",
				"definitions",
				"seed-curation.json"
			),
			"utf8"
		)
	) as { excluded?: string[] };
	const excluded = new Set(curation.excluded ?? []);

	const manifestPaths = ["manifest.stub.json", "_toolkit/manifest.base.json"];
	let routeCount = 0;

	for (const manifestPath of manifestPaths) {
		const manifest = JSON.parse(
			await fs.readFile(
				path.join(seedArchitectDir, ...manifestPath.split("/")),
				"utf8"
			)
		) as Record<string, string | string[]>;

		for (const [pattern, docOrDocs] of listManifestRoutes(manifest)) {
			for (const doc of Array.isArray(docOrDocs) ? docOrDocs : [docOrDocs]) {
				routeCount += 1;
				const onDisk = await fs
					.access(path.join(seedArchitectDir, doc))
					.then(() => true)
					.catch(() => false);
				if (onDisk) {
					continue;
				}

				assert.ok(
					excluded.has(path.posix.join("architect", doc)),
					`${manifestPath} route "${pattern}" names "${doc}", which the install seed does not carry and seed-curation.json does not list as excluded`
				);
			}
		}
	}

	assert.ok(routeCount > 0, "the install seed carries at least one route");
});

// --- Credit channel: shell read forms, Grep, and full-read-only credit ---

const CREDIT_DOC = "_toolkit/spec-editing.md";

/**
 * The session's `read` array — the only array a write-time deny gate clears
 * against, which is why these cases assert against it rather than against
 * whether an announcement was emitted.
 */
async function readCreditedDocs(
	repoRoot: string,
	scopeId: string
): Promise<string[]> {
	const state = await loadRouteState(repoRoot, scopeId);
	return listCreditedDocs(state.read);
}

/** Seeds one routed doc and returns its absolute path. */
async function seedCreditRepo(repoRoot: string): Promise<string> {
	await seedManifestAndDoc(
		repoRoot,
		{ "scripts/ai-skills/**": CREDIT_DOC },
		CREDIT_DOC,
		"Spec editing constraints go here."
	);
	return path.join(repoRoot, ".prism", "architect", CREDIT_DOC);
}

test("parseShellReadTargets: each shell read form yields its path, and only bare cat credits", () => {
	assert.deepEqual(parseShellReadTargets("cat docs/one.md"), [
		{ filePath: "docs/one.md", credit: true },
	]);
	// A count or script operand rides along as a target that no manifest
	// route can match, which is cheaper than teaching the parser each
	// command's operand grammar.
	assert.deepEqual(parseShellReadTargets("head -n 20 docs/one.md"), [
		{ filePath: "20", credit: false },
		{ filePath: "docs/one.md", credit: false },
	]);
	assert.deepEqual(parseShellReadTargets("tail -50 docs/one.md"), [
		{ filePath: "docs/one.md", credit: false },
	]);
	assert.deepEqual(parseShellReadTargets("sed -n '1,20p' docs/one.md"), [
		{ filePath: "1,20p", credit: false },
		{ filePath: "docs/one.md", credit: false },
	]);
	assert.deepEqual(parseShellReadTargets("less docs/one.md"), [
		{ filePath: "docs/one.md", credit: false },
	]);
	assert.deepEqual(parseShellReadTargets("more docs/one.md"), [
		{ filePath: "docs/one.md", credit: false },
	]);
});

test("parseShellReadTargets: a flagged cat announces but does not credit", () => {
	assert.deepEqual(parseShellReadTargets("cat -n docs/one.md"), [
		{ filePath: "docs/one.md", credit: false },
	]);
});

test("parseShellReadTargets: the documented gaps yield no targets rather than a guess", () => {
	assert.deepEqual(parseShellReadTargets("cat docs/one.md | grep alpha"), []);
	assert.deepEqual(parseShellReadTargets("cat $(ls docs)"), []);
	assert.deepEqual(parseShellReadTargets("cat docs/one.md > copy.md"), []);
	assert.deepEqual(parseShellReadTargets("git status"), []);
	assert.deepEqual(parseShellReadTargets(undefined), []);
});

test("parseShellReadTargets: a line break separates commands rather than voiding them", () => {
	const credited = [{ filePath: "docs/one.md", credit: true }];

	assert.deepEqual(
		parseShellReadTargets("cat docs/one.md\ngrep alpha docs/two.md"),
		credited,
		"the grep segment names no read command, and its presence does not cost the cat"
	);
	assert.deepEqual(
		parseShellReadTargets("cat docs/one.md\r\ngrep alpha docs/two.md"),
		credited
	);
	assert.deepEqual(parseShellReadTargets("cat docs/one.md # a note"), []);
});

test("parseShellReadTargets: the deny message's own multi-doc remedy credits every doc it names", () => {
	// The gate renders one `cat` per line. Pasted into a single call, every
	// line has to credit — otherwise the gate re-denies its own remedy.
	const docs = [
		".prism/architect/_toolkit/spec-editing.md",
		".prism/architect/guides/writing-an-adr.md",
	];

	assert.deepEqual(
		parseShellReadTargets(docs.map((doc) => `cat ${doc}`).join("\n")),
		docs.map((filePath) => ({ filePath, credit: true }))
	);
});

test("parseShellReadTargets: a pipe or a conditional refuses the whole command", () => {
	// A pipe sends the output somewhere other than the transcript, and a
	// conditional may never run its second command. The refusal covers the
	// whole command rather than the offending clause — `cat docs/one.md` before
	// an `&&` did run, and its credit is given up on purpose, because a
	// construct the safe-character class does not model can change what the
	// rest of the command means.
	for (const command of [
		"cat docs/one.md | head -5",
		"cat docs/one.md > /dev/null",
		"cat docs/one.md && cat docs/two.md",
		"cat docs/one.md || cat docs/two.md",
		"cat docs/one.md &",
		"cat docs/one.md&&cat docs/two.md",
	]) {
		assert.deepEqual(
			parseShellReadTargets(command),
			[],
			`${JSON.stringify(command)} does not deliver the whole document to the model`
		);
	}
});

test("parseShellReadTargets: a heredoc credits nothing, whatever its body says", () => {
	// The body is text being written, not documents being read. Judged as
	// commands, a PR body drafted through `tee` credits every doc its own prose
	// names and opens the write gate on documents nobody opened.
	for (const command of [
		"tee /tmp/pr-body.md <<'EOF'\ncat docs/one.md\nEOF",
		"cat > /tmp/pr-body.md <<-EOF\n\tcat docs/one.md\n\tEOF",
		"cat docs/one.md <<< inline",
	]) {
		assert.deepEqual(
			parseShellReadTargets(command),
			[],
			`${JSON.stringify(command)} carries a redirect, so no part of it credits`
		);
	}
});

test("parseShellReadTargets: every sequential spelling credits both documents", () => {
	const credited = [
		{ filePath: "docs/one.md", credit: true },
		{ filePath: "docs/two.md", credit: true },
	];

	for (const separator of [";", " ;", "; ", " ; ", "\n", " \n", "\r\n"]) {
		assert.deepEqual(
			parseShellReadTargets(`cat docs/one.md${separator}cat docs/two.md`),
			credited,
			`a ${JSON.stringify(separator)} separator runs both commands into the same transcript`
		);
	}

	assert.deepEqual(
		parseShellReadTargets("cat 'docs/one;two.md'"),
		[{ filePath: "docs/one;two.md", credit: true }],
		"a quoted separator is part of the path, not a cut"
	);
});

test("runPostToolUseArm: every shell read form announces the routed doc", async () => {
	for (const form of ["cat", "head -n 20", "tail -20", "sed -n '1,20p'", "less", "more"]) {
		await withTempRepo(async (repoRoot) => {
			await seedCreditRepo(repoRoot);
			const target = path.join(repoRoot, "scripts", "ai-skills", "build.ts");
			const stdin = JSON.stringify({
				session_id: "session-1",
				cwd: repoRoot,
				tool_name: "Bash",
				tool_input: { command: `${form} ${toShellPath(target)}` },
			});

			const result = await runPostToolUseArm("claude", HARNESSES.claude, stdin);
			assert.match(
				String(result),
				/spec-editing\.md/,
				`\`${form}\` on a routed path announces its doc`
			);
		});
	}
});

test("runPostToolUseArm: a Read with no range credits the doc it read", async () => {
	await withTempRepo(async (repoRoot) => {
		const docPath = await seedCreditRepo(repoRoot);
		const stdin = JSON.stringify({
			session_id: "session-1",
			cwd: repoRoot,
			tool_name: "Read",
			tool_input: { file_path: docPath },
		});

		await runPostToolUseArm("claude", HARNESSES.claude, stdin);
		assert.deepEqual(await readCreditedDocs(repoRoot, "session-1"), [CREDIT_DOC]);
	});
});

test("runPostToolUseArm: a Read carrying offset or limit credits nothing", async () => {
	for (const range of [{ limit: 1 }, { offset: 40 }, { offset: 40, limit: 20 }]) {
		await withTempRepo(async (repoRoot) => {
			const docPath = await seedCreditRepo(repoRoot);
			const stdin = JSON.stringify({
				session_id: "session-1",
				cwd: repoRoot,
				tool_name: "Read",
				tool_input: { file_path: docPath, ...range },
			});

			await runPostToolUseArm("claude", HARNESSES.claude, stdin);
			assert.deepEqual(
				await readCreditedDocs(repoRoot, "session-1"),
				[],
				`a Read of ${JSON.stringify(range)} delivered a slice, not the doc`
			);
		});
	}
});

test("runPostToolUseArm: cat credits the doc it read", async () => {
	await withTempRepo(async (repoRoot) => {
		const docPath = await seedCreditRepo(repoRoot);
		const stdin = JSON.stringify({
			session_id: "session-1",
			cwd: repoRoot,
			tool_name: "Bash",
			tool_input: { command: `cat ${toShellPath(docPath)}` },
		});

		await runPostToolUseArm("claude", HARNESSES.claude, stdin);
		assert.deepEqual(await readCreditedDocs(repoRoot, "session-1"), [CREDIT_DOC]);
	});
});

test("runPostToolUseArm: a cat inside a heredoc body credits nothing", async () => {
	// End to end, because the parser-level case cannot show the consequence:
	// crediting a body line marks the doc read, and the write gate then opens
	// on a document nobody opened.
	await withTempRepo(async (repoRoot) => {
		const docPath = await seedCreditRepo(repoRoot);
		const stdin = JSON.stringify({
			session_id: "session-1",
			cwd: repoRoot,
			tool_name: "Bash",
			tool_input: {
				command: `tee /tmp/pr-body.md <<'EOF'\ncat ${toShellPath(docPath)}\nEOF`,
			},
		});

		await runPostToolUseArm("claude", HARNESSES.claude, stdin);
		assert.deepEqual(await readCreditedDocs(repoRoot, "session-1"), []);
	});
});

test("runPostToolUseArm: a relative cat resolves against the payload cwd, not the repo root", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedCreditRepo(repoRoot);
		const relativeDoc = `.prism/architect/${CREDIT_DOC}`;

		const fromRoot = JSON.stringify({
			session_id: "session-root",
			cwd: repoRoot,
			tool_name: "Bash",
			tool_input: { command: `cat ${relativeDoc}` },
		});
		await runPostToolUseArm("claude", HARNESSES.claude, fromRoot);
		assert.deepEqual(await readCreditedDocs(repoRoot, "session-root"), [
			CREDIT_DOC,
		]);

		// The same command issued from a subdirectory fails in the shell, so
		// crediting it would hand the write gate a doc nobody read.
		const subdirectory = path.join(repoRoot, "scripts");
		await fs.mkdir(subdirectory, { recursive: true });
		const fromSubdirectory = JSON.stringify({
			session_id: "session-subdir",
			cwd: subdirectory,
			tool_name: "Bash",
			tool_input: { command: `cat ${relativeDoc}` },
		});
		await runPostToolUseArm("claude", HARNESSES.claude, fromSubdirectory);
		assert.deepEqual(await readCreditedDocs(repoRoot, "session-subdir"), []);
	});
});

test("runPostToolUseArm: a payload naming its path at tool_input.path announces without crediting", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedCreditRepo(repoRoot);
		const stdin = JSON.stringify({
			session_id: "session-1",
			cwd: repoRoot,
			tool_name: "Glob",
			tool_input: {
				pattern: "**/*.md",
				path: path.join(repoRoot, "scripts", "ai-skills", "build.ts"),
			},
		});

		// The announcement is what proves the `path` fallback resolved the
		// payload at all. Asserting only that nothing was credited passes just
		// as well when the path is never found.
		const result = await runPostToolUseArm("claude", HARNESSES.claude, stdin);
		assert.ok(result, "a tool naming its target at `path` still reaches routing");
		assert.match(
			JSON.parse(result).hookSpecificOutput.additionalContext,
			/_toolkit/,
			"the routed doc is named"
		);
		assert.deepEqual(
			await readCreditedDocs(repoRoot, "session-1"),
			[],
			"the write default announces a routed path without crediting it"
		);
	});
});

test("runPostToolUseArm: head over the doc credits nothing", async () => {
	await withTempRepo(async (repoRoot) => {
		const docPath = await seedCreditRepo(repoRoot);
		const stdin = JSON.stringify({
			session_id: "session-1",
			cwd: repoRoot,
			tool_name: "Bash",
			tool_input: { command: `head -20 ${toShellPath(docPath)}` },
		});

		await runPostToolUseArm("claude", HARNESSES.claude, stdin);
		assert.deepEqual(await readCreditedDocs(repoRoot, "session-1"), []);
	});
});

test("runPostToolUseArm: a Grep naming a routed doc credits nothing", async () => {
	await withTempRepo(async (repoRoot) => {
		const docPath = await seedCreditRepo(repoRoot);
		const stdin = JSON.stringify({
			session_id: "session-1",
			cwd: repoRoot,
			tool_name: "Grep",
			tool_input: { pattern: "constraints", path: docPath },
		});

		await runPostToolUseArm("claude", HARNESSES.claude, stdin);
		assert.deepEqual(
			await readCreditedDocs(repoRoot, "session-1"),
			[],
			"search results quote a doc without delivering it"
		);
	});
});

// --- The write gate: PreToolUse deny and remedy ---

const GATE_DOC = "_toolkit/spec-editing.md";

/** Seeds one routed doc and returns the routed write target plus the doc's own path. */
async function seedGateRepo(
	repoRoot: string
): Promise<{ target: string; docPath: string }> {
	await seedManifestAndDoc(
		repoRoot,
		{ "src/**": GATE_DOC },
		GATE_DOC,
		"Spec editing constraints go here."
	);
	return {
		target: path.join(repoRoot, "src", "index.ts"),
		docPath: path.join(repoRoot, ".prism", "architect", GATE_DOC),
	};
}

function writePayload(
	repoRoot: string,
	filePath: string,
	overrides: Record<string, unknown> = {}
): string {
	return JSON.stringify({
		session_id: "session-1",
		cwd: repoRoot,
		tool_name: "Write",
		tool_input: { file_path: filePath },
		...overrides,
	});
}

/**
 * Every tool name the claude harness classifies `write`, read off its own
 * table rather than restated here.
 *
 * Not the tautology the flag axis would be. The table states which names are
 * writes; `resolveListedToolKind` and the deny arm decide what happens to
 * one. Asserting the arm denies on every name the table lists is a claim
 * about the second half, checkable against the first — patching the arm so
 * `Edit` resolves to `read` breaks these rows while leaving the table intact.
 * Before this was derived, `Edit` appeared only in negative rows and that
 * patch left the suite green with half the gated edit surface dead.
 */
const WRITE_TOOL_NAMES = Object.entries(HARNESSES.claude.toolKinds)
	.filter(([, kind]) => kind === "write")
	.map(([name]) => name);

/** The deny envelope's reason text, or `null` when the call was allowed. */
function denyReason(result: string | null): string | null {
	if (result === null) {
		return null;
	}
	const parsed = JSON.parse(result);
	assert.equal(parsed.hookSpecificOutput.hookEventName, "PreToolUse");
	assert.equal(parsed.hookSpecificOutput.permissionDecision, "deny");
	return parsed.hookSpecificOutput.permissionDecisionReason;
}

// Leg 1 — the deny fires, and names both the doc and the command that clears it.
test("runPreToolUseArm: every write tool on a routed path with unread docs is denied, naming the doc and the cat remedy", async () => {
	assert.ok(
		WRITE_TOOL_NAMES.length > 1,
		"a single-entry table would make the loop below a one-verb test wearing a loop"
	);

	for (const toolName of WRITE_TOOL_NAMES) {
	await withTempRepo(async (repoRoot) => {
		const { target } = await seedGateRepo(repoRoot);

		const reason = denyReason(
			await runPreToolUseArm(
				"claude",
				HARNESSES.claude,
				writePayload(repoRoot, target, { tool_name: toolName })
			)
		);

		// The whole message, not a substring of it. The instruction between
		// the path and the remedy is what tells the model the read has to be
		// a full one and that the same call should be retried after — a
		// substring match leaves that sentence free to be rewritten away.
		assert.equal(
			reason,
			"You're working on `src/index.ts`. Read its governing docs in full first, then retry:\n" +
				`cat ${architectPrefix(repoRoot)}${GATE_DOC}` +
				`\n${DENY_CREDIT_NOTE}`,
			`${toolName} is a write in the harness table, so it earns the same deny`
		);
	});
	}
});

// Leg 2 — seeded state clears it.
test("runPreToolUseArm: the same write is allowed once the doc is in the read array", async () => {
	await withTempRepo(async (repoRoot) => {
		const { target } = await seedGateRepo(repoRoot);
		await saveRouteState(repoRoot, "session-1", {
			read: [await buildCredit(repoRoot, GATE_DOC)],
			announced: [],
		});

		const result = await runPreToolUseArm(
			"claude",
			HARNESSES.claude,
			writePayload(repoRoot, target)
		);
		assert.equal(result, null, "every matched doc is read, so nothing gates the write");
	});
});

/**
 * Leg 3 — a remedy performed through the shipped `PostToolUse` arm clears a
 * real deny. Seeding is leg 2's job: a suite that only seeds cannot detect a
 * remedy that does not work, which is how thrive shipped an unsatisfiable gate
 * that passed 70 of 70.
 *
 * A named function rather than inline assertions so the positive control below
 * can break the deny and re-run these exact checks. A control that
 * re-implements the assertions proves only that its copy fails.
 */
async function assertRemedyClearsTheGate(
	remedy: (docPath: string) => Record<string, unknown>
): Promise<void> {
	await withTempRepo(async (repoRoot) => {
		const { target, docPath } = await seedGateRepo(repoRoot);

		const denied = await runPreToolUseArm(
			"claude",
			HARNESSES.claude,
			writePayload(repoRoot, target)
		);
		assert.ok(denied, "the write is denied before the remedy");

		await runPostToolUseArm(
			"claude",
			HARNESSES.claude,
			JSON.stringify({
				session_id: "session-1",
				cwd: repoRoot,
				...remedy(docPath),
			})
		);

		const afterRemedy = await runPreToolUseArm(
			"claude",
			HARNESSES.claude,
			writePayload(repoRoot, target)
		);
		assert.equal(afterRemedy, null, "the performed remedy cleared the gate");
	});
}

test("runPreToolUseArm: a full Read of the named doc clears the deny end to end", async () => {
	await assertRemedyClearsTheGate((docPath) => ({
		tool_name: "Read",
		tool_input: { file_path: docPath },
	}));
});

test("runPreToolUseArm: a cat of the named doc clears the deny end to end", async () => {
	// This repo's own output style reads files with `cat`, so a gate only the
	// `Read` path can clear is a gate its own agents cannot satisfy. The
	// command is the exact line leg 1 asserts the deny prints, so what clears
	// the gate here is the remedy the message hands the model rather than a
	// differently-spelled command that happens to reach the same file.
	await assertRemedyClearsTheGate((docPath) => ({
		tool_name: "Bash",
		tool_input: { command: `cat ${toShellPath(docPath)}` },
	}));
});

test("runPreToolUseArm: positive control — with the deny broken, leg 3 fails", async () => {
	process.env.PRISM_HOOK_DENY_DISABLE = "1";
	try {
		// Pinned to the assertion the broken deny actually trips. A bare
		// string here is a message, not a matcher, so the control passed on
		// any rejection at all — a `mkdtemp` failure included, which would
		// have made it green while testing nothing.
		await assert.rejects(
			assertRemedyClearsTheGate((docPath) => ({
				tool_name: "Read",
				tool_input: { file_path: docPath },
			})),
			{
				name: "AssertionError",
				message: "the write is denied before the remedy",
			},
			"a leg that still passes with the deny disabled is not testing the deny"
		);
	} finally {
		delete process.env.PRISM_HOOK_DENY_DISABLE;
	}
});

// --- Nested worktrees ---

const NESTED_WORKTREE = ".claude/worktrees/w";
const NESTED_TARGET = `${NESTED_WORKTREE}/.prism/plans/x/plan.md`;

/** The worktree doc's remedy as the deny prints it for an outer checkout at `outerRoot`. */
function nestedDocRemedy(outerRoot: string): string {
	return `cat ${architectPrefix(path.join(outerRoot, NESTED_WORKTREE))}${GATE_DOC}`;
}

/**
 * Seeds an outer checkout whose manifest routes nothing under the nested
 * worktree, and a worktree under `.claude/worktrees/w` whose own manifest
 * routes its plan files. Returns the worktree root.
 */
async function seedNestedWorktree(outerRoot: string): Promise<string> {
	await seedGateRepo(outerRoot);
	const worktreeRoot = path.join(outerRoot, NESTED_WORKTREE);
	await seedManifestAndDoc(
		worktreeRoot,
		{ ".prism/plans/**": GATE_DOC },
		GATE_DOC,
		"Spec editing constraints go here."
	);
	return worktreeRoot;
}

test("runPreToolUseArm: a write into a nested worktree from the outer checkout is gated by the worktree's own manifest", async () => {
	await withTempRepo(async (outerRoot) => {
		await seedNestedWorktree(outerRoot);

		const reason = denyReason(
			await runPreToolUseArm(
				"claude",
				HARNESSES.claude,
				writePayload(outerRoot, path.join(outerRoot, NESTED_TARGET))
			)
		);
		assert.equal(
			reason,
			`You're working on \`${NESTED_TARGET}\`. Read its governing docs in full first, then retry:\n` +
				`${nestedDocRemedy(outerRoot)}\n${DENY_CREDIT_NOTE}`,
			"the remedy names the worktree's doc by its absolute path"
		);
	});
});

test("runPreToolUseArm: a shell write into a nested worktree from the outer checkout is gated", async () => {
	await withTempRepo(async (outerRoot) => {
		await seedNestedWorktree(outerRoot);

		const reason = denyReason(
			await runPreToolUseArm(
				"claude",
				HARNESSES.claude,
				JSON.stringify({
					session_id: "session-1",
					cwd: outerRoot,
					tool_name: "Bash",
					tool_input: { command: `rm ${NESTED_TARGET}` },
				})
			)
		);
		assert.ok(reason?.includes(nestedDocRemedy(outerRoot)), `expected a deny, got ${reason}`);
	});
});

test("runPreToolUseArm: a nested-worktree write clears on credit in the worktree's state, not the outer checkout's", async () => {
	await withTempRepo(async (outerRoot) => {
		const worktreeRoot = await seedNestedWorktree(outerRoot);
		// Differing text keeps the outer credit from clearing the worktree by
		// hash, so the deny holds whether the two roots share a state file or not.
		await fs.writeFile(
			path.join(worktreeRoot, ".prism", "architect", GATE_DOC),
			"Worktree-edited constraints."
		);
		const payload = writePayload(outerRoot, path.join(outerRoot, NESTED_TARGET));

		await saveRouteState(outerRoot, "session-1", {
			read: [await buildCredit(outerRoot, GATE_DOC)],
			announced: [],
		});
		assert.ok(
			await runPreToolUseArm("claude", HARNESSES.claude, payload),
			"reading the outer checkout's copy of the doc does not clear the worktree's gate"
		);

		await runPostToolUseArm(
			"claude",
			HARNESSES.claude,
			JSON.stringify({
				session_id: "session-1",
				cwd: outerRoot,
				tool_name: "Bash",
				tool_input: { command: nestedDocRemedy(outerRoot) },
			})
		);
		assert.deepEqual(
			listCreditedDocs((await loadRouteState(worktreeRoot, "session-1")).read),
			[GATE_DOC],
			"the printed remedy credits the worktree's state"
		);
		assert.equal(
			await runPreToolUseArm("claude", HARNESSES.claude, payload),
			null,
			"the printed remedy clears the gate"
		);
	});
});

test("runPostToolUseArm: a cd into a nested worktree before the cat credits the worktree's state", async () => {
	await withTempRepo(async (outerRoot) => {
		const worktreeRoot = await seedNestedWorktree(outerRoot);

		await runPostToolUseArm(
			"claude",
			HARNESSES.claude,
			JSON.stringify({
				session_id: "session-1",
				cwd: outerRoot,
				tool_name: "Bash",
				tool_input: {
					command: `cd ${NESTED_WORKTREE} && cat .prism/architect/${GATE_DOC}`,
				},
			})
		);

		assert.deepEqual(
			listCreditedDocs((await loadRouteState(worktreeRoot, "session-1")).read),
			[GATE_DOC]
		);
		assert.equal(
			await runPreToolUseArm(
				"claude",
				HARNESSES.claude,
				writePayload(outerRoot, path.join(outerRoot, NESTED_TARGET))
			),
			null
		);
	});
});

test("runPreToolUseArm: from a subdirectory cwd, the printed remedy is spelled so it clears from that cwd", async () => {
	await withTempRepo(async (repoRoot) => {
		const { target } = await seedGateRepo(repoRoot);
		const subdirectory = path.join(repoRoot, "src");
		await fs.mkdir(subdirectory, { recursive: true });
		const payload = writePayload(repoRoot, target, { cwd: subdirectory });

		const reason = denyReason(
			await runPreToolUseArm("claude", HARNESSES.claude, payload)
		);
		const remedy = reason?.split("\n")[1] ?? "";
		assert.equal(
			remedy,
			`cat ${toShellPath(path.join(repoRoot, ".prism", "architect"))}/${GATE_DOC}`
		);

		await runPostToolUseArm(
			"claude",
			HARNESSES.claude,
			JSON.stringify({
				session_id: "session-1",
				cwd: subdirectory,
				tool_name: "Bash",
				tool_input: { command: remedy },
			})
		);
		assert.equal(await runPreToolUseArm("claude", HARNESSES.claude, payload), null);
	});
});

test("runPreToolUseArm: a remedy path carrying a space is single-quoted and still clears the gate", async () => {
	await withTempRepo(async (tempRoot) => {
		const repoRoot = path.join(tempRoot, "with space");
		const { target } = await seedGateRepo(repoRoot);
		const subdirectory = path.join(repoRoot, "src");
		await fs.mkdir(subdirectory, { recursive: true });
		const payload = writePayload(repoRoot, target, { cwd: subdirectory });

		const remedy =
			denyReason(await runPreToolUseArm("claude", HARNESSES.claude, payload))?.split(
				"\n"
			)[1] ?? "";
		assert.equal(
			remedy,
			`cat '${toShellPath(path.join(repoRoot, ".prism", "architect"))}/${GATE_DOC}'`
		);

		await runPostToolUseArm(
			"claude",
			HARNESSES.claude,
			JSON.stringify({
				session_id: "session-1",
				cwd: subdirectory,
				tool_name: "Bash",
				tool_input: { command: remedy },
			})
		);
		assert.equal(await runPreToolUseArm("claude", HARNESSES.claude, payload), null);
	});
});

/**
 * Denies `target` from `cwd`, runs the printed remedy from the same `cwd`,
 * and asserts the remedy was spelled absolute and cleared the gate.
 */
async function assertAbsoluteRemedyClears(
	cwd: string,
	target: string,
	docRoot: string
): Promise<void> {
	const payload = writePayload(cwd, target);
	const remedy =
		denyReason(await runPreToolUseArm("claude", HARNESSES.claude, payload))?.split(
			"\n"
		)[1] ?? "";
	assert.equal(
		remedy,
		`cat ${toShellPath(path.join(docRoot, ".prism", "architect"))}/${GATE_DOC}`
	);

	await runPostToolUseArm(
		"claude",
		HARNESSES.claude,
		JSON.stringify({
			session_id: "session-1",
			cwd,
			tool_name: "Bash",
			tool_input: { command: remedy },
		})
	);
	assert.equal(await runPreToolUseArm("claude", HARNESSES.claude, payload), null);
}

test("runPreToolUseArm: from a cwd under no manifest, the path's own root gates it and the remedy is absolute", async () => {
	await withTempRepo(async (tempRoot) => {
		const repoRoot = path.join(tempRoot, "repo");
		const outsideCwd = path.join(tempRoot, "elsewhere");
		await fs.mkdir(outsideCwd, { recursive: true });
		const { target } = await seedGateRepo(repoRoot);

		await assertAbsoluteRemedyClears(outsideCwd, target, repoRoot);
	});
});

test("runPreToolUseArm: from inside a nested worktree, an outer-checkout path is gated with an absolute remedy", async () => {
	await withTempRepo(async (outerRoot) => {
		const worktreeRoot = await seedNestedWorktree(outerRoot);

		await assertAbsoluteRemedyClears(
			worktreeRoot,
			path.join(outerRoot, "src", "index.ts"),
			outerRoot
		);
	});
});

test("runPreToolUseArm: a nested worktree whose manifest will not parse does not cancel the outer checkout's deny", async () => {
	await withTempRepo(async (outerRoot) => {
		await seedGateRepo(outerRoot);
		const nestedArchitectDir = path.join(outerRoot, NESTED_WORKTREE, ".prism", "architect");
		await fs.mkdir(nestedArchitectDir, { recursive: true });
		await fs.writeFile(path.join(nestedArchitectDir, "manifest.json"), "{ not json", "utf8");

		const command = `rm ${toShellPath(path.join(outerRoot, NESTED_WORKTREE, "x"))} ${toShellPath(path.join(outerRoot, "src", "a.ts"))}`;
		const reason = denyReason(
			await runPreToolUseArm(
				"claude",
				HARNESSES.claude,
				JSON.stringify({
					session_id: "session-1",
					cwd: outerRoot,
					tool_name: "Bash",
					tool_input: { command },
				})
			)
		);
		assert.ok(
			reason?.startsWith("You're working on `src/a.ts`."),
			`expected the outer route's deny, got ${reason}`
		);
	});
});

test("runPreToolUseArm: a nested worktree's manifest never narrows what the outer checkout's manifest gates", async () => {
	await withTempRepo(async (outerRoot) => {
		await seedGateRepo(outerRoot);
		await seedManifestAndDoc(
			path.join(outerRoot, "src", "fixture"),
			{ "docs/**": GATE_DOC },
			GATE_DOC,
			"Fixture constraints go here."
		);

		assert.ok(
			await runPreToolUseArm(
				"claude",
				HARNESSES.claude,
				writePayload(outerRoot, path.join(outerRoot, "src", "fixture", "index.ts"))
			),
			"the outer `src/**` route still gates a path under a nested manifest"
		);
	});
});

test("runPreToolUseArm: a two-doc deny is cleared by its own remedy pasted as one call", async () => {
	// Twelve of this repo's own routes name two or more docs. The message
	// renders one `cat` per line, and a model that pastes those lines into a
	// single Bash call has to earn credit for all of them — otherwise the gate
	// re-denies the exact remedy it just printed.
	const secondDoc = "guides/writing-an-adr.md";

	await withTempRepo(async (repoRoot) => {
		const { target } = await seedGateRepo(repoRoot);
		await seedManifestAndDoc(
			repoRoot,
			{ "src/**": [GATE_DOC, secondDoc] },
			secondDoc,
			"ADR authoring constraints go here."
		);

		const reason = denyReason(
			await runPreToolUseArm("claude", HARNESSES.claude, writePayload(repoRoot, target))
		);
		assert.ok(reason, "the two-doc write is denied before the remedy");

		const remedyLines = reason.split("\n").slice(1, -1);
		assert.deepEqual(
			remedyLines,
			[`cat ${architectPrefix(repoRoot)}${GATE_DOC}`, `cat ${architectPrefix(repoRoot)}${secondDoc}`],
			"the message names one cat per unread doc"
		);

		await runPostToolUseArm(
			"claude",
			HARNESSES.claude,
			JSON.stringify({
				session_id: "session-1",
				cwd: repoRoot,
				tool_name: "Bash",
				tool_input: { command: remedyLines.join("\n") },
			})
		);

		assert.equal(
			await runPreToolUseArm("claude", HARNESSES.claude, writePayload(repoRoot, target)),
			null,
			"the rendered remedy, run the way it is written, clears the gate"
		);
	});
});

// --- A shell cd into a sibling worktree ---

/**
 * Seeds two sibling checkouts, `A` (the session's) and `B` (the one a shell
 * `cd` moves into), each routing `src/**` to its own copy of the gate doc.
 * The copies differ, so a read of one never clears the other by hash.
 */
async function seedSiblingCheckouts(
	temporaryRoot: string
): Promise<{ a: string; b: string }> {
	const a = path.join(temporaryRoot, "A");
	const b = path.join(temporaryRoot, "B");
	await seedGateRepo(a);
	await seedGateRepo(b);
	await fs.writeFile(path.join(b, ".prism", "architect", GATE_DOC), "B's constraints.");
	return { a, b };
}

function shellPayload(cwd: string, command: string): string {
	return JSON.stringify({
		session_id: "session-1",
		cwd,
		tool_name: "Bash",
		tool_input: { command },
	});
}

test("runPreToolUseArm: a write after a leading `cd <B> &&` names only B's doc copies, and B's reads clear it", async () => {
	await withTempRepo(async (temporaryRoot) => {
		const { a, b } = await seedSiblingCheckouts(temporaryRoot);
		const commands = [
			`cd ${toShellPath(b)} && tee src/index.ts`,
			`cd ${toShellPath(b)} && grep -n x src/index.ts | head -5`,
			`cd ${toShellPath(b)} && node -e 'require("fs").writeFileSync("src/index.ts", "x")'`,
			`cd ${toShellPath(b)} && node <<'EOF'\nwrite src/index.ts\nEOF`,
		];

		for (const command of commands) {
			const reason = denyReason(
				await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(a, command))
			);
			assert.ok(reason?.includes(architectPrefix(b)), `${command}: expected B's copy, got ${reason}`);
			assert.ok(!reason?.includes(architectPrefix(a)), `${command}: named A's copy: ${reason}`);
		}

		await runPostToolUseArm(
			"claude",
			HARNESSES.claude,
			shellPayload(a, `cat ${architectPrefix(b)}${GATE_DOC}`)
		);
		for (const command of commands) {
			assert.equal(
				await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(a, command)),
				null,
				`${command}: one read of B's copy clears it`
			);
		}
	});
});

test("runPreToolUseArm: a leading cd into a routed directory does not gate on the command's own words", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedGateRepo(repoRoot);
		await fs.mkdir(path.join(repoRoot, "src"), { recursive: true });

		assert.equal(
			await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(repoRoot, "cd src && make")),
			null,
			"`make` and `src` are not files under src/"
		);
	});
});

test("runPreToolUseArm: a write that can run without the leading cd still gates on the session checkout", async () => {
	await withTempRepo(async (temporaryRoot) => {
		const { a, b } = await seedSiblingCheckouts(temporaryRoot);
		const B = toShellPath(b);
		await runPostToolUseArm(
			"claude",
			HARNESSES.claude,
			shellPayload(a, `cat ${architectPrefix(b)}${GATE_DOC}`)
		);
		const commands = [
			`cd ${B}; tee src/index.ts`,
			`cd ${B} || tee src/index.ts`,
			`cd ${B}\ntee src/index.ts`,
			`cd ${B} && true & tee src/index.ts`,
			`(cd ${B}) && tee src/index.ts`,
			`cd ${B} > log && tee src/index.ts`,
			`cd ${B} && tee src/index.ts '`,
			`cd ${B} && cd - && tee src/index.ts`,
			`cd ${B} && popd && tee src/index.ts`,
			`cd ${B} && bash -c 'cd ..; tee src/index.ts'`,
			`cd ${B} && tee src/index.ts; tee src/index.ts`,
			`cd "$D" && tee src/index.ts`,
			`cd ${B} && FOO=1 cd ${toShellPath(a)} && tee src/index.ts`,
			`cd ${B} && command -p cd ${toShellPath(a)} && tee src/index.ts`,
			`cd ${B} && \\cd ${toShellPath(a)} && tee src/index.ts`,
			`cd ${B} && c\\d ${toShellPath(a)} && tee src/index.ts`,
			`cd ${B} && . ./go.sh && tee src/index.ts`,
			`cd ${B} && source ./go.sh && tee src/index.ts`,
			`cd ${toShellPath(a)} && >src/index.ts printf x`,
			`cd ${toShellPath(a)} && $(>src/index.ts)`,
			`cd ${toShellPath(a)} && x=$(>src/index.ts)`,
		];

		for (const command of commands) {
			const reason = denyReason(
				await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(a, command))
			);
			assert.ok(reason?.includes(architectPrefix(a)), `${command}: expected A's copy, got ${reason}`);
		}
	});
});

test("runPreToolUseArm: a later step that can go back to the session checkout without a shell cd still gates there", async () => {
	await withTempRepo(async (temporaryRoot) => {
		const { a, b } = await seedSiblingCheckouts(temporaryRoot);
		const A = toShellPath(a);
		const B = toShellPath(b);
		await runPostToolUseArm(
			"claude",
			HARNESSES.claude,
			shellPayload(a, `cat ${architectPrefix(b)}${GATE_DOC}`)
		);
		const commands = [
			`cd ${B} && env -C ${A} tee src/index.ts`,
			`cd ${B} && env --chdir=../A tee src/index.ts`,
			`cd ${B} && git -C ${A} checkout -- src/index.ts`,
			`cd ${B} && git --work-tree=${A} checkout -- src/index.ts`,
			`cd ${B} && tar -C ${A} -xf x.tar src/index.ts`,
			`cd ${B} && tar -xf x.tar -C${A} src/index.ts`,
			`cd ${B} && env -C ~/A tee src/index.ts`,
			`cd ${B} && git -C ~nobody/x checkout -- src/index.ts`,
			`cd ${B} && git -C "$OLDPWD" checkout -- src/index.ts`,
			`cd ${B} && \${X:-cd} - && tee src/index.ts`,
			`cd ${B} && {cd,-} && tee src/index.ts`,
			`cd ${B} && trap 'cd -' DEBUG && tee src/index.ts`,
			`cd ${B} && node -e 'process.chdir(process.env.OLDPWD); require("fs").writeFileSync("src/index.ts", "x")'`,
			`cd ${B} && python3 -c 'import os; os.chdir(os.environ["OLDPWD"]); open("src/index.ts", "w")'`,
			`cd ${B} && node -e 'require("child_process").execSync("cd - && tee src/index.ts")'`,
			`cd ${B} && node -e 'require("child_process").execSync("tee src/index.ts", { cwd: process.env.OLDPWD })'`,
			`cd ${B} && node <<'EOF'\nprocess.chdir(process.env.OLDPWD)\nrequire("fs").writeFileSync("src/index.ts", "x")\nEOF`,
			`cd ${B} && GIT_WORK_TREE=../A git checkout -- src/index.ts`,
			`cd ${B} && node -e 'require("child_process").execFileSync("git", ["-C", "../A", "checkout", "--", "src/index.ts"])'`,
			`cd ${B} && python3 -c 'import os; os.fchdir(int(os.environ["FD"])); open("src/index.ts", "w")'`,
			`cd ${B} && trap 'c""d -' DEBUG && tee src/index.ts`,
			`cd ${B} && git -C "$PREV" checkout -- src/index.ts`,
		];

		const home = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE };
		process.env.HOME = temporaryRoot;
		process.env.USERPROFILE = temporaryRoot;
		try {
			for (const command of commands) {
				const reason = denyReason(
					await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(a, command))
				);
				assert.ok(reason?.includes(architectPrefix(a)), `${command}: expected A's copy, got ${reason}`);
			}
		} finally {
			for (const [name, value] of Object.entries(home)) {
				if (value === undefined) {
					delete process.env[name];
				} else {
					process.env[name] = value;
				}
			}
		}
	});
});

test("runPreToolUseArm: a directory flag naming the leading cd's own checkout reads only there", async () => {
	await withTempRepo(async (temporaryRoot) => {
		const { a, b } = await seedSiblingCheckouts(temporaryRoot);
		const B = toShellPath(b);
		const command = `cd ${B} && git -C ${B} checkout -- src/index.ts`;

		const reason = denyReason(
			await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(a, command))
		);
		assert.ok(reason?.includes(architectPrefix(b)), `expected B's copy, got ${reason}`);
		assert.ok(!reason?.includes(architectPrefix(a)), `named A's copy: ${reason}`);

		await runPostToolUseArm(
			"claude",
			HARNESSES.claude,
			shellPayload(a, `cat ${architectPrefix(b)}${GATE_DOC}`)
		);
		assert.equal(await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(a, command)), null);
	});
});

test("runPreToolUseArm: a directory value after a later placed cd resolves against every directory placed so far", async () => {
	await withTempRepo(async (temporaryRoot) => {
		const { a, b } = await seedSiblingCheckouts(temporaryRoot);
		const B = toShellPath(b);
		await runPostToolUseArm(
			"claude",
			HARNESSES.claude,
			shellPayload(a, `cat ${architectPrefix(b)}${GATE_DOC}`)
		);
		const commands = [
			`cd ${B} && cd src && git -C ../../A checkout -- src/index.ts`,
			`cd ${B} && cd src && cd ../../A && tee src/x.ts`,
			`cd ${B} && cd src | true && git -C ../A checkout -- src/index.ts`,
		];

		for (const command of commands) {
			const reason = denyReason(
				await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(a, command))
			);
			assert.ok(reason?.includes(architectPrefix(a)), `${command}: expected A's copy, got ${reason}`);
		}
	});
});

test("runPreToolUseArm: a cd that is one side of a pipeline keeps the session checkout's reading", async () => {
	await withTempRepo(async (temporaryRoot) => {
		const { a, b } = await seedSiblingCheckouts(temporaryRoot);
		const B = toShellPath(b);
		await runPostToolUseArm(
			"claude",
			HARNESSES.claude,
			shellPayload(a, `cat ${architectPrefix(b)}${GATE_DOC}`)
		);
		const commands = [
			`cd ${B} && cd src/deep | true && cd lib && git -C ../../A checkout -- src/index.ts`,
			`cd ${B} && cd src/deep |& true && cd lib && git -C ../../A checkout -- src/index.ts`,
			`cd ${B} && cd nope/x | true && cd lib && git -C ../../A checkout -- src/index.ts`,
			`cd ${B} && cd src/deep | true && cd lib && cd ../../A && tee src/x.ts`,
		];
		const missed = [];

		for (const command of commands) {
			const reason = denyReason(
				await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(a, command))
			);
			if (!reason?.includes(architectPrefix(a))) {
				missed.push(command);
			}
		}

		assert.deepEqual(missed, []);
	});
});

test("runPreToolUseArm: a cd that ends a pipeline places the arguments after it under its target", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedGateRepo(repoRoot);
		const command = "true | cd src && tee index.ts";

		assert.ok(
			denyReason(await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(repoRoot, command)))?.includes(
				GATE_DOC
			),
			"zsh runs the last side of a pipeline in the current shell, so tee can write src/index.ts"
		);

		await runPostToolUseArm(
			"claude",
			HARNESSES.claude,
			shellPayload(repoRoot, `cat ${architectPrefix(repoRoot)}${GATE_DOC}`)
		);
		assert.equal(await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(repoRoot, command)), null);
	});
});

test("runPreToolUseArm: a piped cd after a leading cd gates under the directory before it and under its target", async () => {
	await withTempRepo(async (temporaryRoot) => {
		const b = path.join(temporaryRoot, "B");
		await seedManifestAndDoc(b, { "index.ts": GATE_DOC, "A/src/**": "_toolkit/piped.md" }, GATE_DOC, "Root file.");
		await fs.writeFile(path.join(b, ".prism", "architect", "_toolkit", "piped.md"), "Piped target.");
		const payload = shellPayload(temporaryRoot, `cd ${toShellPath(b)} && true | cd A/src && tee index.ts`);
		const first = denyReason(await runPreToolUseArm("claude", HARNESSES.claude, payload));

		assert.ok(first?.includes(GATE_DOC), `B/index.ts gates: ${first}`);

		await runPostToolUseArm(
			"claude",
			HARNESSES.claude,
			shellPayload(temporaryRoot, `cat ${architectPrefix(b)}${GATE_DOC}`)
		);
		const second = denyReason(await runPreToolUseArm("claude", HARNESSES.claude, payload));

		assert.ok(second?.includes("_toolkit/piped.md"), `B/A/src/index.ts still gates: ${second}`);
	});
});

test("runPreToolUseArm: a POSIX command whose piped cds overflow the directory limit is denied", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedGateRepo(repoRoot);
		const moves = ["a", "b", "c", "d", "e", "f", "g", "h", "i"].map((name) => `true | cd ${name}`).join(" && ");

		assert.ok(
			denyReason(
				await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(repoRoot, `${moves} && tee index.ts`))
			)?.includes("too many directory changes in one command to place its paths"),
			"nine piped cds pass the limit"
		);
	});
});

test("runPreToolUseArm: a directory value naming a later placed cd's own directory reads only under the leading cd", async () => {
	await withTempRepo(async (temporaryRoot) => {
		const { a, b } = await seedSiblingCheckouts(temporaryRoot);
		const command = `cd ${toShellPath(b)} && cd src && git -C . checkout -- index.ts`;

		const reason = denyReason(
			await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(a, command))
		);
		assert.ok(reason?.includes(architectPrefix(b)), `expected B's copy, got ${reason}`);
		assert.ok(!reason?.includes(architectPrefix(a)), `named A's copy: ${reason}`);
	});
});

test("runPreToolUseArm: a later step that keeps the session checkout's reading still gates the leading cd's checkout", async () => {
	await withTempRepo(async (temporaryRoot) => {
		const { a, b } = await seedSiblingCheckouts(temporaryRoot);
		const B = toShellPath(b);
		await runPostToolUseArm("claude", HARNESSES.claude, shellPayload(a, `cat ${architectPrefix(a)}${GATE_DOC}`));
		const commands = [
			`cd ${B} && node <<'EOF'\nconst f=\`src/index.ts\`; require('fs').writeFileSync(f,'x')\nEOF`,
			`cd ${B} && python3 - <<'EOF'\nopen('src/index.ts','w')  # $HOME\nEOF`,
		];

		for (const command of commands) {
			const reason = denyReason(
				await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(a, command))
			);
			assert.ok(reason?.includes(architectPrefix(b)), `${command}: expected B's copy, got ${reason}`);
		}
	});
});

// --- Literal cd forms, symlinked values, and directory-value bases ---

test("runPreToolUseArm: literal cd form `cd -- <dir> &&` reads the write under <dir> alone", async () => {
	await withTempRepo(async (temporaryRoot) => {
		const { a, b } = await seedSiblingCheckouts(temporaryRoot);
		const command = `cd -- ${toShellPath(b)} && tee src/index.ts`;

		const reason = denyReason(await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(a, command)));
		assert.ok(reason?.includes(architectPrefix(b)), `expected B's copy, got ${reason}`);
		assert.ok(!reason?.includes(architectPrefix(a)), `named A's copy: ${reason}`);
	});
});

test("runPreToolUseArm: literal cd form `cd <dir> 2>/dev/null &&` or `2>&1` reads the write under <dir> alone", async () => {
	await withTempRepo(async (temporaryRoot) => {
		const { a, b } = await seedSiblingCheckouts(temporaryRoot);
		const B = toShellPath(b);

		for (const command of [`cd ${B} 2>/dev/null && tee src/index.ts`, `cd ${B} 2>&1 && tee src/index.ts`]) {
			const reason = denyReason(await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(a, command)));
			assert.ok(reason?.includes(architectPrefix(b)), `${command}: expected B's copy, got ${reason}`);
			assert.ok(!reason?.includes(architectPrefix(a)), `${command}: named A's copy: ${reason}`);
		}
	});
});

test("runPreToolUseArm: literal cd form `{ cd <dir> }` places the write after it under <dir>", async () => {
	await withTempRepo(async (temporaryRoot) => {
		const { a, b } = await seedSiblingCheckouts(temporaryRoot);
		await runPostToolUseArm("claude", HARNESSES.claude, shellPayload(a, `cat ${architectPrefix(a)}${GATE_DOC}`));
		const command = `{ cd ${toShellPath(b)} } && tee src/index.ts`;

		const reason = denyReason(await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(a, command)));
		assert.ok(reason?.includes(architectPrefix(b)), `expected B's copy, got ${reason}`);
	});
});

/**
 * Links `link` to the directory `target`, as a junction on Windows, where a
 * directory symlink needs a privilege a CI runner may lack. Returns false, and
 * skips the case with the reason, when the host still refuses the link.
 */
async function linkDirectory(t: test.TestContext, target: string, link: string): Promise<boolean> {
	try {
		await fs.symlink(target, link, process.platform === "win32" ? "junction" : "dir");
		return true;
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== "EPERM") {
			throw error;
		}

		t.skip(`this host refuses a directory link: ${(error as Error).message}`);
		return false;
	}
}

test("runPreToolUseArm: symlinked directory value naming the session root after a leading cd gates under the session checkout", async (t) => {
	await withTempRepo(async (temporaryRoot) => {
		const { a, b } = await seedSiblingCheckouts(temporaryRoot);
		const link = path.join(temporaryRoot, "link-to-a");
		if (!(await linkDirectory(t, a, link))) {
			return;
		}

		await runPostToolUseArm("claude", HARNESSES.claude, shellPayload(a, `cat ${architectPrefix(b)}${GATE_DOC}`));
		const command = `cd ${toShellPath(b)} && git -C ${toShellPath(link)} checkout -- src/index.ts`;

		const reason = denyReason(await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(a, command)));
		assert.ok(reason?.includes(architectPrefix(a)), `expected A's copy, got ${reason}`);
	});
});

test("runPreToolUseArm: symlinked directory value naming a session subdirectory after a leading cd gates under the session checkout", async (t) => {
	await withTempRepo(async (temporaryRoot) => {
		const { a, b } = await seedSiblingCheckouts(temporaryRoot);
		await fs.mkdir(path.join(a, "src"), { recursive: true });
		const link = path.join(temporaryRoot, "link-to-a-src");
		if (!(await linkDirectory(t, path.join(a, "src"), link))) {
			return;
		}

		await runPostToolUseArm("claude", HARNESSES.claude, shellPayload(a, `cat ${architectPrefix(b)}${GATE_DOC}`));
		const command = `cd ${toShellPath(b)} && git -C ${toShellPath(link)} checkout -- index.ts`;

		const reason = denyReason(await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(a, command)));
		assert.ok(reason?.includes(architectPrefix(a)), `expected A's copy, got ${reason}`);
	});
});

test("runPreToolUseArm: directory-value base from a git -C session subdirectory after a leading cd gates under the session checkout", async () => {
	await withTempRepo(async (temporaryRoot) => {
		const { a, b } = await seedSiblingCheckouts(temporaryRoot);
		await fs.mkdir(path.join(a, "src"), { recursive: true });
		await runPostToolUseArm("claude", HARNESSES.claude, shellPayload(a, `cat ${architectPrefix(b)}${GATE_DOC}`));
		const command = `cd ${toShellPath(b)} && git -C ${toShellPath(a)}/src checkout -- index.ts`;

		const reason = denyReason(await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(a, command)));
		assert.ok(reason?.includes(architectPrefix(a)), `expected A's copy, got ${reason}`);
	});
});

test("runPreToolUseArm: directory-value base from a git -C subdirectory gates with no leading cd", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedManifestAndDoc(repoRoot, { "src/index.ts": GATE_DOC }, GATE_DOC, "Index constraints.");
		await fs.mkdir(path.join(repoRoot, "src"), { recursive: true });

		const reason = denyReason(
			await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(repoRoot, "git -C src checkout -- index.ts"))
		);
		assert.ok(reason?.includes("`src/index.ts`"), `expected src/index.ts to gate, got ${reason}`);
	});
});

test("runPreToolUseArm: directory-value base inside a nested worktree gates under the worktree's copies alone", async () => {
	await withTempRepo(async (outerRoot) => {
		const worktreeRoot = await seedNestedWorktree(outerRoot);
		await fs.mkdir(path.join(worktreeRoot, ".prism", "plans"), { recursive: true });
		const command = `cd ${NESTED_WORKTREE} && git -C .prism/plans checkout -- x/plan.md`;

		const reason = denyReason(await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(outerRoot, command)));
		assert.ok(reason?.includes(architectPrefix(worktreeRoot)), `expected the worktree's copy, got ${reason}`);
		assert.ok(!reason?.includes(architectPrefix(outerRoot)), `named the outer checkout's copy: ${reason}`);

		await runPostToolUseArm(
			"claude",
			HARNESSES.claude,
			shellPayload(outerRoot, `cat ${architectPrefix(worktreeRoot)}${GATE_DOC}`)
		);
		assert.equal(
			await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(outerRoot, command)),
			null,
			"the worktree's read clears it while the outer checkout's doc stays unread"
		);
	});
});

test("runPreToolUseArm: directory-value base never places a command word, so `make -C src` passes with only src/make routed", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedManifestAndDoc(repoRoot, { "src/make": GATE_DOC }, GATE_DOC, "Make constraints.");
		await fs.mkdir(path.join(repoRoot, "src"), { recursive: true });

		for (const command of ["make -C src", "FOO=1 make -C src", "env make -C src"]) {
			assert.equal(
				await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(repoRoot, command)),
				null,
				`${command}: make is the command word, not a file under src`
			);
		}
	});
});

test("runPreToolUseArm: directory-value base places an argument word, so `make -C src target.ts` gates on src/target.ts", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedManifestAndDoc(
			repoRoot,
			{ "src/make": GATE_DOC, "src/target.ts": GATE_DOC },
			GATE_DOC,
			"Make constraints."
		);
		await fs.mkdir(path.join(repoRoot, "src"), { recursive: true });

		const reason = denyReason(
			await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(repoRoot, "make -C src target.ts"))
		);
		assert.ok(reason?.includes("`src/target.ts`"), `expected src/target.ts to gate, got ${reason}`);
	});
});

test("runPreToolUseArm: directory-value base set in one segment places the next segment's arguments", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedManifestAndDoc(repoRoot, { "src/index.ts": GATE_DOC }, GATE_DOC, "Index constraints.");
		await fs.mkdir(path.join(repoRoot, "src"), { recursive: true });
		const command = "export GIT_WORK_TREE=src; git checkout -- index.ts";

		const reason = denyReason(await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(repoRoot, command)));
		assert.ok(reason?.includes("`src/index.ts`"), `expected src/index.ts to gate, got ${reason}`);
	});
});

test("runPreToolUseArm: directory-value base never comes from a data reader's heredoc body", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedManifestAndDoc(repoRoot, { "scripts/ai-skills/**": GATE_DOC }, GATE_DOC, "Script constraints.");
		await fs.mkdir(path.join(repoRoot, "scripts", "ai-skills"), { recursive: true });
		const command = "gh pr comment 12 --body-file - <<'EOF'\nThe change sits in scripts/ai-skills and nowhere else.\nEOF";

		assert.equal(await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(repoRoot, command)), null);
	});
});

test("runPreToolUseArm: directory-value base leaves an absolute operand as itself, so `rm -rf <absolute src>` passes", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedGateRepo(repoRoot);
		await fs.mkdir(path.join(repoRoot, "src"), { recursive: true });
		const command = `rm -rf ${toShellPath(path.join(repoRoot, "src"))}`;

		assert.equal(await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(repoRoot, command)), null);
	});
});

test("runPreToolUseArm: directory-value base gates `rm -rf src` with src/** routed", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedGateRepo(repoRoot);
		await fs.mkdir(path.join(repoRoot, "src"), { recursive: true });

		const reason = denyReason(await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(repoRoot, "rm -rf src")));
		assert.ok(reason?.includes("`src/src`"), `expected src/src to gate, got ${reason}`);
	});
});

test("runPreToolUseArm: directory-value base leaves `rm -rf scripts` alone with only scripts/ai-skills/** routed", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedManifestAndDoc(repoRoot, { "scripts/ai-skills/**": GATE_DOC }, GATE_DOC, "Script constraints.");
		await fs.mkdir(path.join(repoRoot, "scripts", "ai-skills"), { recursive: true });

		assert.equal(await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(repoRoot, "rm -rf scripts")), null);
	});
});

test("runPreToolUseArm: directory-value base comes from a heredoc fed to a shell", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedGateRepo(repoRoot);
		await fs.mkdir(path.join(repoRoot, "src"), { recursive: true });
		const command = "bash <<'EOF'\ngit -C src checkout -- index.ts\nEOF";

		const reason = denyReason(await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(repoRoot, command)));
		assert.ok(reason?.includes(`${architectPrefix(repoRoot)}${GATE_DOC}`), `expected a deny under src/**, got ${reason}`);
	});
});

test("runPreToolUseArm: directory-value base probe never throws, so a word too long to stat still lets the write gate", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedGateRepo(repoRoot);
		const command = `tee src/index.ts ${"a".repeat(300)}`;

		const reason = denyReason(await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(repoRoot, command)));
		assert.ok(reason?.includes("`src/index.ts`"), `expected src/index.ts to gate, got ${reason}`);
	});
});

test("runPreToolUseArm: directory-value base probe never throws, so a symlink loop still lets the write gate", async (t) => {
	await withTempRepo(async (repoRoot) => {
		await seedGateRepo(repoRoot);
		try {
			await fs.symlink("loop", path.join(repoRoot, "loop"));
		} catch (error) {
			t.skip(`this host refuses a symlink: ${(error as Error).message}`);
			return;
		}

		const reason = denyReason(
			await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(repoRoot, "tee src/index.ts loop"))
		);
		assert.ok(reason?.includes("`src/index.ts`"), `expected src/index.ts to gate, got ${reason}`);
	});
});

test("runPreToolUseArm: directory-value base resolves against a cd that isn't leading, so the value lands in B", async () => {
	await withTempRepo(async (temporaryRoot) => {
		const { a, b } = await seedSiblingCheckouts(temporaryRoot);
		await fs.mkdir(path.join(b, "src"), { recursive: true });
		await runPostToolUseArm("claude", HARNESSES.claude, shellPayload(a, `cat ${architectPrefix(a)}${GATE_DOC}`));
		const B = toShellPath(b);

		for (const command of [
			`cd ${B}; git -C src checkout -- index.ts`,
			`true && cd ${B} && git -C src checkout -- index.ts`,
			`pushd ${B} && git -C src checkout -- index.ts`,
			`FOO=1 cd ${B} && git -C src checkout -- index.ts`,
		]) {
			const reason = denyReason(await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(a, command)));
			assert.ok(reason?.includes(architectPrefix(b)), `${command}: expected B's copy, got ${reason}`);
		}
	});
});

test("runPreToolUseArm: directory-value base never comes from a here-string, so `tee index.ts <<< src` passes", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedGateRepo(repoRoot);
		await fs.mkdir(path.join(repoRoot, "src"), { recursive: true });

		assert.equal(
			await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(repoRoot, "tee index.ts <<< src")),
			null
		);
	});
});

test("runPreToolUseArm: directory-value base keeps the spelling of a working directory reached through a symlink", async (t) => {
	await withTempRepo(async (temporaryRoot) => {
		const repoRoot = path.join(temporaryRoot, "repo");
		await seedManifestAndDoc(repoRoot, { "src/index.ts": GATE_DOC }, GATE_DOC, "Index constraints.");
		await fs.mkdir(path.join(repoRoot, "src"), { recursive: true });
		const link = path.join(temporaryRoot, "link-to-repo");
		if (!(await linkDirectory(t, repoRoot, link))) {
			return;
		}

		const reason = denyReason(
			await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(link, "git -C src checkout -- index.ts"))
		);
		assert.ok(reason?.includes("`src/index.ts`"), `expected src/index.ts in the link's spelling, got ${reason}`);
	});
});

test("runPreToolUseArm: directory-value base names a directory a move placed earlier, so a value back in it still places the arguments", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedManifestAndDoc(repoRoot, { "src/index.ts": GATE_DOC }, GATE_DOC, "Index constraints.");
		await fs.mkdir(path.join(repoRoot, "src"), { recursive: true });
		await fs.mkdir(path.join(repoRoot, "other"), { recursive: true });

		for (const command of [
			"cd src; cd ..; git -C src checkout -- index.ts",
			"cd src && ls && cd .. && git -C src checkout -- index.ts",
			"cd src && cd ../other && git -C ../src checkout -- index.ts",
		]) {
			const reason = denyReason(await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(repoRoot, command)));
			assert.ok(reason?.includes("`src/index.ts`"), `${command}: expected src/index.ts to gate, got ${reason}`);
		}
	});
});

test("runPreToolUseArm: symlinked directory value outside a working directory reached through a symlink gates in the session's spelling", async (t) => {
	await withTempRepo(async (temporaryRoot) => {
		const realRepo = path.join(temporaryRoot, "real", "repo");
		await seedGateRepo(realRepo);
		await fs.mkdir(path.join(realRepo, "src"), { recursive: true });
		await fs.mkdir(path.join(realRepo, "sub"), { recursive: true });
		const linkedParent = path.join(temporaryRoot, "linked");
		const valueLink = path.join(temporaryRoot, "to-src");
		if (!(await linkDirectory(t, path.join(temporaryRoot, "real"), linkedParent))) {
			return;
		}

		if (!(await linkDirectory(t, path.join(realRepo, "src"), valueLink))) {
			return;
		}

		const linkedRepo = path.join(linkedParent, "repo");
		const command = `git -C ${toShellPath(valueLink)} checkout -- index.ts`;

		const reason = denyReason(
			await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(path.join(linkedRepo, "sub"), command))
		);
		assert.ok(reason?.includes(architectPrefix(linkedRepo)), `expected the linked spelling, got ${reason}`);
		assert.ok(!reason?.includes(architectPrefix(realRepo)), `named the real spelling: ${reason}`);
	});
});

test("runPreToolUseArm: directory-value base past the value-path cap denies outright", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedGateRepo(repoRoot);
		const lines = [];
		for (let i = 0; i < 300; i++) {
			await fs.mkdir(path.join(repoRoot, `d${i}`));
			lines.push(`tar -C d${i} -xf x${i}.tar`);
		}

		const command = `bash <<'EOF'\n${lines.join("\n")}\nEOF`;
		const reason = denyReason(await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(repoRoot, command)));
		assert.ok(
			reason?.includes("too many directory changes in one command to place its paths"),
			`expected the overflow deny, got ${reason}`
		);
		assert.ok(reason?.includes("directory values"), `the reason names directory values: ${reason}`);
		assert.ok(!reason?.includes("split the moves"), `a command with no moves gets no move remedy: ${reason}`);
	});
});

test("runPreToolUseArm: directory-value readings past the value-reading cap deny outright, before any directory is probed", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedGateRepo(repoRoot);
		const moves = ["a", "b", "c", "d", "e", "f", "g", "h"].map((name) => `true | cd ${name}`).join(" && ");
		const lines = Array.from({ length: 128 }, (_, i) => `tar -C d${i} -xf x${i}.tar`);
		const command = `${moves} && bash <<'EOF'\n${lines.join("\n")}\nEOF`;

		const reason = denyReason(await runPreToolUseArm("claude", HARNESSES.claude, shellPayload(repoRoot, command)));
		assert.ok(reason?.includes(OVERFLOW_DENY_TEXT), `expected the overflow deny, got ${reason}`);
	});
});

test("runPreToolUseArm: a shell write named on a later line of a multi-line command does not gate the later line", async () => {
	// The write detector once read a whole multi-line command as one command,
	// so a leading `sed -i` claimed every later line's tokens and the deny
	// named a path the command only reads.
	await withTempRepo(async (repoRoot) => {
		const { target, docPath } = await seedGateRepo(repoRoot);
		const command = `sed -i s/a/b/ ${path.join(repoRoot, "elsewhere.ts")}\ncat ${docPath}`;

		assert.equal(
			await runPreToolUseArm(
				"claude",
				HARNESSES.claude,
				writePayload(repoRoot, target, {
					tool_name: "Bash",
					tool_input: { command },
				})
			),
			null,
			"the cat on the second line is a read, and the sed on the first writes elsewhere"
		);
	});
});

test("the spawned entry point denies a Codex apply_patch on an unread routed path, and exits 0", async () => {
	// The exit-0 half is the fail-open property the plan's "ship ahead of the
	// probe" decision rests on: every exit path in hook.mjs sets
	// `process.exitCode = 0`, so a deny travels in stdout JSON alone and an
	// envelope Codex does not recognize fails open rather than crashing the
	// tool call.
	await withTempRepo(async (temporaryRoot) => {
		const { target } = await seedGateRepo(temporaryRoot);
		const entryPoint = path.join(scriptDirectory, "hooks", "hook.mjs");
		const patchCommand = `*** Update File: ${toShellPath(target)}\n@@\n-old\n+new\n`;

		const denied = spawnSync(
			"node",
			[entryPoint, "--tool=codex", "--event=PreToolUse"],
			{
				input: JSON.stringify({
					session_id: "session-1",
					cwd: temporaryRoot,
					tool_name: "apply_patch",
					tool_input: { command: patchCommand },
				}),
				encoding: "utf8",
			}
		);

		assert.equal(denied.status, 0, denied.stderr);
		const parsed = JSON.parse(denied.stdout);
		assert.deepEqual(parsed, {
			hookSpecificOutput: {
				hookEventName: "PreToolUse",
				permissionDecision: "deny",
				permissionDecisionReason:
					"You're working on `src/index.ts`. Read its governing docs in full first, then retry:\n" +
					`cat ${architectPrefix(temporaryRoot)}${GATE_DOC}` +
					`\n${DENY_CREDIT_NOTE}`,
			},
		});
	});
});

test("the spawned entry point routes --event=PreToolUse to the deny arm", async () => {
	// Every other gate case calls the arm in process, which cannot see the
	// argv dispatch the registration relies on. Without this, a `main()` that
	// sent every event to the announce arm would keep the suite green while
	// the shipped gate never fired.
	await withTempRepo(async (temporaryRoot) => {
		const { target } = await seedGateRepo(temporaryRoot);
		const entryPoint = path.join(scriptDirectory, "hooks", "hook.mjs");

		const denied = spawnSync(
			"node",
			[entryPoint, "--tool=claude", "--event=PreToolUse"],
			{ input: writePayload(temporaryRoot, target), encoding: "utf8" }
		);
		assert.equal(denied.status, 0, denied.stderr);
		assert.match(
			denyReason(denied.stdout) ?? "",
			/Read its governing docs in full first/,
			"the spawned PreToolUse dispatch produces a deny envelope on stdout"
		);

		const announced = spawnSync("node", [entryPoint, "--tool=claude"], {
			input: writePayload(temporaryRoot, target),
			encoding: "utf8",
		});
		assert.equal(announced.status, 0, announced.stderr);
		assert.doesNotMatch(
			announced.stdout,
			/permissionDecision/,
			"the same payload without the event flag reaches the announce arm instead"
		);
	});
});

test("runPreToolUseArm: a route naming a doc that is absent from disk never denies", async () => {
	// The fifth deny condition. A route can name a doc that was renamed or
	// deleted, and denying on it would demand a `cat` of a file that does not
	// exist — a gate nothing can clear.
	await withTempRepo(async (temporaryRoot) => {
		await seedManifestAndDoc(
			temporaryRoot,
			{ "src/**": "_toolkit/deleted-doc.md" },
			GATE_DOC,
			"An unrelated doc that the route does not name."
		);

		assert.equal(
			await runPreToolUseArm(
				"claude",
				HARNESSES.claude,
				writePayload(temporaryRoot, path.join(temporaryRoot, "src", "index.ts"))
			),
			null,
			"the write proceeds rather than demanding a read of a missing file"
		);
	});
});

// --- The subagent leg (D2's verify points here) ---

test("runPreToolUseArm: a subagent's deny consults its own state, not its parent's", async () => {
	await withTempRepo(async (repoRoot) => {
		const { target } = await seedGateRepo(repoRoot);
		const childPayload = writePayload(repoRoot, target, { agent_id: "agent-1" });

		// Direction 1: the parent read the doc; the child did not.
		await saveRouteState(repoRoot, "session-1", {
			read: [await buildCredit(repoRoot, GATE_DOC)],
			announced: [],
		});
		assert.ok(
			await runPreToolUseArm("claude", HARNESSES.claude, childPayload),
			"a doc the parent read does not satisfy the child's gate"
		);

		// Direction 2: the child's own state clears it. Required alongside the
		// first — direction 1 alone also passes if the deny never finds any
		// state file at all.
		await saveRouteState(repoRoot, "session-1.agent-1", {
			read: [await buildCredit(repoRoot, GATE_DOC)],
			announced: [],
		});
		assert.equal(
			await runPreToolUseArm("claude", HARNESSES.claude, childPayload),
			null,
			"the child's own read clears the child's gate"
		);
	});
});

// --- Coverage set ---

test("runPreToolUseArm: an unrouted path is never denied, on any verb", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedGateRepo(repoRoot);
		const unrouted = path.join(repoRoot, "README.md");

		for (const toolInput of [
			{ tool_name: "Write", tool_input: { file_path: unrouted } },
			{ tool_name: "Edit", tool_input: { file_path: unrouted } },
			{ tool_name: "Bash", tool_input: { command: `echo hi > ${unrouted}` } },
		]) {
			const stdin = JSON.stringify({
				session_id: "session-1",
				cwd: repoRoot,
				...toolInput,
			});
			assert.equal(
				await runPreToolUseArm("claude", HARNESSES.claude, stdin),
				null,
				`${toolInput.tool_name} on an unrouted path must not be denied`
			);
		}
	});
});

test("runPreToolUseArm: a read-kind tool is never denied, even on a routed path", async () => {
	await withTempRepo(async (repoRoot) => {
		const { target } = await seedGateRepo(repoRoot);

		for (const toolName of ["Read", "Grep"]) {
			assert.equal(
				await runPreToolUseArm(
					"claude",
					HARNESSES.claude,
					writePayload(repoRoot, target, { tool_name: toolName })
				),
				null,
				`${toolName} is not a write and must never be denied`
			);
		}
	});
});

test("runPreToolUseArm: an unlisted tool name is never denied, unlike the announce fallback", async () => {
	await withTempRepo(async (repoRoot) => {
		const { target } = await seedGateRepo(repoRoot);

		assert.equal(
			await runPreToolUseArm(
				"claude",
				HARNESSES.claude,
				writePayload(repoRoot, target, { tool_name: "SomeToolNobodyMapped" })
			),
			null,
			"the next read-shaped tool a vendor ships must not be denied through the write default"
		);
	});
});

test("runPreToolUseArm: no session id never denies", async () => {
	await withTempRepo(async (repoRoot) => {
		const { target } = await seedGateRepo(repoRoot);
		const stdin = JSON.stringify({
			cwd: repoRoot,
			tool_name: "Write",
			tool_input: { file_path: target },
		});

		assert.equal(await runPreToolUseArm("claude", HARNESSES.claude, stdin), null);
	});
});

test("runPreToolUseArm: a deny writes no state and no announced entry", async () => {
	await withTempRepo(async (repoRoot) => {
		const { target } = await seedGateRepo(repoRoot);

		// Asserted, not assumed: `loadRouteState` returns these same empty
		// arrays for an absent file, so a run where the deny never fired would
		// satisfy every assertion below.
		assert.ok(
			await runPreToolUseArm("claude", HARNESSES.claude, writePayload(repoRoot, target)),
			"the deny fired, so the state below is what a deny left behind"
		);

		const state = await loadRouteState(repoRoot, "session-1");
		assert.deepEqual(state.read, [], "a deny credits nothing");
		assert.deepEqual(
			state.announced,
			[],
			"appending to announced would silence the very doc the deny is asking for"
		);
	});
});

test("runPreToolUseArm: a doc announced but never read still denies", async () => {
	await withTempRepo(async (repoRoot) => {
		const { target } = await seedGateRepo(repoRoot);
		await saveRouteState(repoRoot, "session-1", { read: [], announced: [GATE_DOC] });

		assert.ok(
			await runPreToolUseArm("claude", HARNESSES.claude, writePayload(repoRoot, target)),
			"naming a doc is not delivering it — only the read array clears a gate"
		);
	});
});

test("runPreToolUseArm: each kill switch makes the gate inert", async () => {
	for (const variable of ["PRISM_HOOK_DISABLE", "PRISM_HOOK_DENY_DISABLE"]) {
		await withTempRepo(async (repoRoot) => {
			const { target } = await seedGateRepo(repoRoot);

			process.env[variable] = "1";
			try {
				assert.equal(
					await runPreToolUseArm(
						"claude",
						HARNESSES.claude,
						writePayload(repoRoot, target)
					),
					null,
					`${variable}=1 leaves the gate registered and inert`
				);
			} finally {
				delete process.env[variable];
			}
		});
	}
});

test("runPreToolUseArm: PRISM_HOOK_DENY_DISABLE leaves the announce arm running", async () => {
	// The two switches differ in exactly this: the narrow one turns off the
	// gate, not the hook. A test asserting only inertness cannot tell them apart.
	await withTempRepo(async (repoRoot) => {
		const { target } = await seedGateRepo(repoRoot);

		process.env.PRISM_HOOK_DENY_DISABLE = "1";
		try {
			const announced = await runPostToolUseArm(
				"claude",
				HARNESSES.claude,
				JSON.stringify({
					session_id: "session-1",
					cwd: repoRoot,
					tool_name: "Read",
					tool_input: { file_path: target },
				})
			);
			assert.ok(announced, "the deny switch must not silence announcements");
		} finally {
			delete process.env.PRISM_HOOK_DENY_DISABLE;
		}
	});
});

test("runPreToolUseArm: a harness with no observed deny envelope writes nothing", async () => {
	await withTempRepo(async (repoRoot) => {
		const { target } = await seedGateRepo(repoRoot);

		// `Shell` rather than an edit tool: it is the only kind Cursor's table
		// actually lists, so it is the only payload that reaches `emitDeny` at
		// all. An unlisted name returns at the kind guard, which would make
		// this pass without the envelope decision ever being consulted.
		const stdin = JSON.stringify({
			conversation_id: "session-1",
			cwd: repoRoot,
			tool_name: "Shell",
			tool_input: { command: `echo hi > ${target}` },
		});

		assert.equal(
			await runPreToolUseArm("cursor", HARNESSES.cursor, stdin),
			null,
			"guessing an unobserved host's deny shape blocks a write with a message nobody renders"
		);

		// The positive control: the same shell write under Claude, whose
		// envelope is observed, does deny — so the null above is Cursor's
		// envelope decision rather than a payload nothing would act on.
		assert.ok(
			await runPreToolUseArm(
				"claude",
				HARNESSES.claude,
				writePayload(repoRoot, target, {
					tool_name: "Bash",
					tool_input: { command: `echo hi > ${target}` },
				})
			),
			"the same write is a real deny on a harness whose envelope is known"
		);
	});
});

// --- The shell arm: gate unless the command is provably a read ---

/**
 * The routed path every shell case below names. Long enough that a splice
 * inside it still leaves both halves recognizable in a failure message.
 */
const SHELL_ROUTED_PATH = "src/nested/index.ts";

/**
 * Every command prefix that legitimately precedes a command name, so a shape
 * generated over these covers the head-token position rather than assuming
 * the command sits first.
 */
const COMMAND_PREFIXES = [
	"",
	"sudo ",
	"FOO=bar ",
	"nohup ",
	"time ",
	"command ",
];

/** Spellings of the same path that a token-level parser reads differently. */
const QUOTE_SPLICES: ((target: string) => string)[] = [
	(target) => `"${target}"`,
	(target) => `'${target}`,
	(target) => `"${target.slice(0, 4)}"${target.slice(4)}`,
	(target) => `${target.slice(0, 4)}'${target.slice(4)}'`,
	(target) => `${target.slice(0, 4)}"${target.slice(4)}"`,
];

/**
 * Characters outside the read channel's positive class, each of which should
 * cost a command its proof wherever it appears.
 *
 * Spelled as a string rather than a list so adding one is a single character
 * and forgetting to add a case is impossible — the cross-product below
 * generates a case per character per position.
 */
const CHARACTERS_OUTSIDE_THE_CLASS = "<>|&$`(){}#*?![]%\\";

/**
 * Commands that write, or that no proof covers, each spelled against a
 * caller-supplied path.
 *
 * Generated across the axes that have each independently broken a
 * hand-rolled write parser — redirect spelling, command prefix, grouping,
 * quoting, heredoc form, substitution, comments — plus the interpreter,
 * copy-family, process-substitution, and `exec` classes a parser cannot see
 * into at all. Every entry asserts the same expected outcome, so the list
 * grows by appending a shape rather than by working out what a parser would
 * return for it.
 *
 * Removal shapes (`rm`, a move away from the path) sit here for the same
 * reason a write does, and no delete verb is enumerated anywhere: they are
 * unproven because no proof covers them, which is what lets the gate cover a
 * removal spelling nobody listed.
 */
function everyUnprovableShape(target: string): string[] {
	const shapes: string[] = [
		`echo hi > ${target}`,
		`echo hi >> ${target}`,
		`echo hi>${target}`,
		`exec > ${target}`,
		`echo hi > >(tee ${target})`,
		`cp a.md ${target}`,
		`mv a.md ${target}`,
		`rm ${target}`,
		`mv ${target} archive.md`,
		`dd if=a.md of=${target}`,
		`install -m644 a.md ${target}`,
		`rsync a.md ${target}`,
		`truncate -s0 ${target}`,
		`python -c "open('${target}','w')"`,
		`node -e "require('fs').writeFileSync('${target}','')"`,
		`perl -pi -e s/a/b/ ${target}`,
		`awk '{print}' a.md > ${target}`,
		`find . -name x -exec cp {} ${target} ;`,
		`tee ${target} # see the note`,
		`tee ${target} <<<"hi"`,
		`tee ${target} $(echo a; echo b)`,
		`tee ${target} $((1 + 1))`,
		`tee \${OUT:-${target}}`,
		`tee ${target} <<'E'\nbody line\nE`,
		`cat > ${target} <<-E\n\tbody line\n\tE`,
		`tee \\\n${target}`,
		`tee \\\r\n${target}`,
		`(echo hi > ${target})`,
		`{ tee ${target}; }`,
	];

	for (const prefix of COMMAND_PREFIXES) {
		shapes.push(`${prefix}tee ${target}`);
		shapes.push(`${prefix}tee -a ${target}`);
		shapes.push(`${prefix}sed -i s/a/b/ ${target}`);
		shapes.push(`echo hi | ${prefix}tee ${target}`);
	}

	for (const splice of QUOTE_SPLICES) {
		shapes.push(`tee ${splice(target)}`);
	}

	for (const character of CHARACTERS_OUTSIDE_THE_CLASS) {
		shapes.push(`${character}cat ${target}`);
		shapes.push(`cat ${character} ${target}`);
		shapes.push(`cat ${target}${character}`);
	}

	shapes.push(...everyForgedProof(target));
	shapes.push(...everyGitTreeWrite(target));

	return shapes;
}

/**
 * The executable half of the membership judgment: every command on a
 * read-only list, actually run against a scratch file, with the file asserted
 * unmodified afterwards.
 *
 * `everyProvableRead` below iterates the same constant the implementation
 * reads, so a row it generates cannot disagree with the implementation —
 * adding `patch` to the map auto-generated a passing row asserting `patch`
 * proves a read, and `patch <file>` writes the file. This turns list
 * membership from a self-signed claim into a checked one, on the only axis
 * where the check is possible: run the command and look at the disk.
 *
 * Stdin carries a unified diff rather than nothing, because several writers
 * take their payload from stdin and are inert without one — `patch <file>`
 * with empty stdin applies no hunks and writes nothing, so a probe that fed
 * it nothing would have passed.
 *
 * Each command is invoked in a spelling of its own, from `SHELL_PROBE_CASES`,
 * and required to exit its expected code. Two generic operand shapes came
 * first and proved less than they looked: `cut`, `which`, `diff`, `jq`,
 * `pwd`, and `false` refuse both shapes, and a command that stops before its
 * work leaves the tree unchanged for the same reason a read does — so six
 * refusals were being counted as six proofs. That is the same defect the git
 * arm below found and fixed in `probeGitSubcommand`; the exit-code
 * requirement is what makes an unchanged tree evidence on either arm.
 *
 * `SHELL_WRITER_CASES` is the negative control, and it replaces a mutation
 * someone had to run by hand: `patch` and `cp` are off the list and each has
 * to exit 0 *and* change the tree, so a probe that reports every listed
 * command clean is distinguishable from a probe that checks nothing.
 *
 * Its own limit, stated rather than hidden: a command this machine does not
 * have is reported `unavailable` and proves nothing. `patch` and `cp` are
 * present everywhere the suite runs, so the gap is real but does not reach
 * the defect class the control was built for.
 */
const PROBE_VICTIM = "victim.md";
const PROBE_SOURCE = "source.md";
const PROBE_JSON = "probe.json";
const PROBE_JSON_CONTENT = '{"probe":1}\n';
const PROBE_PATCH = "probe.patch";
const PROBE_FETCH_BRANCH = "probe-fetch";
const PROBE_VICTIM_CONTENT = "victim line\n";
const PROBE_SOURCE_CONTENT = "source line\n";

const PROBE_STDIN = [
	`--- ${PROBE_VICTIM}`,
	`+++ ${PROBE_VICTIM}`,
	"@@ -1 +1 @@",
	`-${PROBE_VICTIM_CONTENT.trim()}`,
	"+patched line",
	"",
].join("\n");

/**
 * An empty config file both `GIT_CONFIG_*` variables point at, so neither
 * developer nor system git configuration reaches a probe.
 *
 * An ordinary empty file rather than a null device. Git documents the
 * literal string `/dev/null` for this, and `os.devNull` spells it `\\.\nul`
 * on Windows, which git cannot open: `fatal: unable to access '//./nul':
 * Invalid argument`, before a probe runs at all. An empty file asks git for
 * no sentinel handling on any platform.
 *
 * The isolation is also what keeps a system-level `core.autocrlf` away from
 * the probe, so an assertion that the working tree is unmodified measures
 * the subcommand rather than what checkout did to the line endings.
 */
const PROBE_GIT_CONFIG_DIR = mkdtempSync(
	path.join(os.tmpdir(), "prism-hook-gate-gitconfig-")
);
const PROBE_GIT_CONFIG = path.join(PROBE_GIT_CONFIG_DIR, "config");
writeFileSync(PROBE_GIT_CONFIG, "");
process.on("exit", () => {
	rmSync(PROBE_GIT_CONFIG_DIR, { force: true, recursive: true });
});

const PROBE_ENV = {
	...process.env,
	GIT_CONFIG_GLOBAL: PROBE_GIT_CONFIG,
	GIT_CONFIG_SYSTEM: PROBE_GIT_CONFIG,
	GIT_AUTHOR_NAME: "probe",
	GIT_AUTHOR_EMAIL: "probe@example.invalid",
	GIT_COMMITTER_NAME: "probe",
	GIT_COMMITTER_EMAIL: "probe@example.invalid",
	GIT_TERMINAL_PROMPT: "0",
	GIT_PAGER: "cat",
	PAGER: "cat",
};

/** Every working-tree entry and its bytes, so a probe cannot write unseen. */
async function snapshotWorkingTree(dir: string): Promise<string> {
	const names = (await fs.readdir(dir)).filter((name) => name !== ".git").sort();
	const parts: string[] = [];
	for (const name of names) {
		const stat = await fs.stat(path.join(dir, name));
		parts.push(
			stat.isDirectory()
				? `${name}/`
				: `${name}:${await fs.readFile(path.join(dir, name), "utf8")}`
		);
	}

	return parts.join("\n");
}

function runProbe(dir: string, command: string, args: string[]) {
	return spawnSync(command, args, {
		cwd: dir,
		input: PROBE_STDIN,
		encoding: "utf8",
		timeout: 10_000,
		env: PROBE_ENV,
	});
}

/** True when the command is not installed, so the probe proved nothing. */
function checkProbeRan(result: ReturnType<typeof runProbe>): boolean {
	return (result.error as NodeJS.ErrnoException | undefined)?.code !== "ENOENT";
}

/**
 * How the probe invokes one shell command so the invocation reaches the
 * command's own work.
 *
 * `exitCode` defaults to 0. `false` declares 1 because exiting non-zero is
 * the whole of what it does — for that one entry a refusal and its work are
 * the same event, which is why the expectation is written down rather than
 * assumed.
 */
type ShellProbeCase = { argv: string[]; exitCode?: number };

/** Every command on the read-only map, in the spelling that reaches its work. */
const SHELL_PROBE_CASES: Record<string, ShellProbeCase> = {
	cat: { argv: [PROBE_VICTIM] },
	head: { argv: [PROBE_VICTIM] },
	tail: { argv: [PROBE_VICTIM] },
	less: { argv: [PROBE_VICTIM] },
	more: { argv: [PROBE_VICTIM] },
	nl: { argv: [PROBE_VICTIM] },
	od: { argv: [PROBE_VICTIM] },
	grep: { argv: ["line", PROBE_VICTIM] },
	egrep: { argv: ["line", PROBE_VICTIM] },
	fgrep: { argv: ["line", PROBE_VICTIM] },
	ag: { argv: ["line", PROBE_VICTIM] },
	rg: { argv: ["line", PROBE_VICTIM] },
	wc: { argv: ["-l", PROBE_VICTIM] },
	// Two identical operands rather than victim against source: `diff` exits 1
	// on a difference, and a refusal and a difference would be indistinguishable.
	diff: { argv: [PROBE_VICTIM, PROBE_VICTIM] },
	ls: { argv: [PROBE_VICTIM] },
	stat: { argv: [PROBE_VICTIM] },
	file: { argv: [PROBE_VICTIM] },
	cut: { argv: ["-c1", PROBE_VICTIM] },
	tr: { argv: ["-d", "x"] },
	jq: { argv: [".", PROBE_JSON] },
	echo: { argv: ["probe"] },
	basename: { argv: [PROBE_VICTIM] },
	dirname: { argv: [PROBE_VICTIM] },
	which: { argv: ["cat"] },
	pwd: { argv: [] },
	true: { argv: [] },
	false: { argv: [], exitCode: 1 },
};

/**
 * Writers the read-only map deliberately excludes, each in a spelling that
 * reaches its write. `patch` takes its payload from stdin and `cp` from a
 * second operand — the two shapes a write hides in around here.
 */
const SHELL_WRITER_CASES: Record<string, ShellProbeCase> = {
	patch: { argv: [PROBE_VICTIM] },
	cp: { argv: [PROBE_SOURCE, PROBE_VICTIM] },
};

/** Runs one shell probe case against a fresh scratch tree and reports what it did. */
async function probeShellCommand(
	name: string,
	probe: ShellProbeCase
): Promise<{ available: boolean; exitCode: number | null; changed: boolean; stderr: string }> {
	return withTempRepo(async (dir) => {
		await fs.writeFile(path.join(dir, PROBE_VICTIM), PROBE_VICTIM_CONTENT);
		await fs.writeFile(path.join(dir, PROBE_SOURCE), PROBE_SOURCE_CONTENT);
		await fs.writeFile(path.join(dir, PROBE_JSON), PROBE_JSON_CONTENT);
		const before = await snapshotWorkingTree(dir);

		const result = runProbe(dir, name, probe.argv);

		return {
			available: checkProbeRan(result),
			changed: (await snapshotWorkingTree(dir)) !== before,
			exitCode: result.status,
			stderr: result.stderr,
		};
	});
}

test("SHELL_INSPECTION_COMMANDS: every listed command runs and leaves a scratch file unmodified", async () => {
	const unproven: string[] = [];
	const wrote: string[] = [];
	const proven: string[] = [];
	const unavailable: string[] = [];

	for (const name of SHELL_INSPECTION_COMMANDS.keys()) {
		const probe = SHELL_PROBE_CASES[name];
		assert.ok(
			probe,
			`\`${name}\` is on the read-only map but has no invocation in \`SHELL_PROBE_CASES\``
		);

		const result = await probeShellCommand(name, probe);
		if (!result.available) {
			unavailable.push(name);
			continue;
		}

		if (result.exitCode !== (probe.exitCode ?? 0)) {
			unproven.push(`${name} (exit ${result.exitCode}: ${result.stderr.trim()})`);
			continue;
		}

		(result.changed ? wrote : proven).push(name);
	}

	assert.deepEqual(
		unproven,
		[],
		"a listed command never reached its work, so its unchanged tree proves nothing"
	);
	assert.deepEqual(
		wrote,
		[],
		`a command on the read-only list changed the scratch tree when run (unavailable on this machine: ${unavailable.join(", ") || "none"})`
	);
	assert.ok(
		proven.length > 0,
		"every listed command was unavailable, so this control proved nothing"
	);
});

test("the shell command probe catches the writers the read-only map excludes", async () => {
	const missed: string[] = [];
	const caught: string[] = [];

	for (const [name, probe] of Object.entries(SHELL_WRITER_CASES)) {
		const result = await probeShellCommand(name, probe);
		if (result.exitCode !== 0 || !result.changed) {
			missed.push(`${name} (exit ${result.exitCode}: ${result.stderr.trim()})`);
			continue;
		}

		caught.push(name);
	}

	assert.deepEqual(
		missed,
		[],
		"an excluded writer ran without the probe seeing its write, so the probe reporting the list clean proves nothing"
	);
	assert.ok(caught.length > 0, "the negative control ran no case");
});

/**
 * How the probe invokes one `git` subcommand so the invocation reaches the
 * subcommand's own work.
 *
 * A bare `git <subcommand> victim.md` was the first shape, and it proved
 * nothing for two thirds of the set: `commit` exits 1 on an empty message,
 * `push` 128 with no upstream, `fetch` 128 on a path that is not a remote,
 * and `remote` 129 on an unknown subcommand. A subcommand that stops before
 * its work leaves the tree unchanged for the same reason a read does, so the
 * probe recorded four refusals as four proofs. Every invocation below is
 * required to exit 0, which is what makes the unchanged tree evidence.
 *
 * `prepare` runs after the repo is seeded and before the victim is dirtied,
 * so a case may build whatever its subcommand needs — a patch to apply, a
 * branch to merge — without that setup counting as the subcommand's write.
 *
 * Exit 0 is not enough for a subcommand that succeeds by doing nothing —
 * `git fetch` against a remote holding no ref it lacks exits 0 having
 * written neither object nor ref, which is the same idle pass a refusal
 * would leave behind. Those cases carry `confirmWork`, which reads back the
 * write the row exists to perform.
 */
type GitProbeCase = {
	argv: string[];
	prepare?: (dir: string) => Promise<void>;
	confirmWork?: (dir: string) => boolean;
};

/** Every subcommand on the two lists, in the spelling that reaches its work. */
const GIT_PROBE_CASES: Record<string, GitProbeCase> = {
	diff: { argv: ["diff", PROBE_VICTIM] },
	log: { argv: ["log", PROBE_VICTIM] },
	show: { argv: ["show", `HEAD:${PROBE_VICTIM}`] },
	status: { argv: ["status", PROBE_VICTIM] },
	blame: { argv: ["blame", PROBE_VICTIM] },
	grep: { argv: ["grep", "line", "--", PROBE_VICTIM] },
	"ls-files": { argv: ["ls-files", PROBE_VICTIM] },
	"cat-file": { argv: ["cat-file", "-p", `HEAD:${PROBE_VICTIM}`] },
	"rev-parse": { argv: ["rev-parse", "HEAD"] },
	commit: { argv: ["commit", "-q", "-m", "probe", PROBE_VICTIM] },
	add: { argv: ["add", PROBE_VICTIM] },
	push: { argv: ["push", "-q", "origin", "HEAD:refs/heads/probe"] },
	fetch: {
		prepare: (dir) => seedRemoteBranch(dir),
		argv: ["fetch", "-q", "origin"],
		confirmWork: (dir) =>
			runProbe(dir, "git", [
				"rev-parse",
				"--verify",
				"-q",
				`refs/remotes/origin/${PROBE_FETCH_BRANCH}`,
			]).status === 0,
	},
	tag: { argv: ["tag", "-a", "probe-tag", "-m", "probe"] },
	remote: {
		argv: ["remote", "set-url", "origin", "."],
		confirmWork: (dir) =>
			runProbe(dir, "git", ["remote", "get-url", "origin"]).stdout.trim() === ".",
	},
};

/**
 * Commits a branch into the probe's bare remote from a repo of its own, so a
 * later `git fetch` has an object and a ref it does not already hold.
 *
 * Pushing from the probe repo itself would not do: the objects would already
 * be local, and the fetch would write a remote-tracking ref over history it
 * already had.
 */
async function seedRemoteBranch(dir: string): Promise<void> {
	const remote = runProbe(dir, "git", ["remote", "get-url", "origin"]).stdout.trim();

	await withTempRepo(async (seed) => {
		await fs.writeFile(path.join(seed, "seeded.md"), "seeded\n");
		for (const args of [
			["init", "-q"],
			["add", "."],
			["commit", "-q", "-m", "remote seed"],
			["push", "-q", remote, `HEAD:refs/heads/${PROBE_FETCH_BRANCH}`],
		]) {
			const result = runProbe(seed, "git", args);
			assert.equal(
				result.status,
				0,
				`fetch probe setup \`git ${args.join(" ")}\` failed: ${result.stderr}`
			);
		}
	});
}

/**
 * Working-tree writers `GIT_TREE_SAFE_SUBCOMMANDS`'s JSDoc names as
 * deliberately absent, each in a spelling that reaches its write. A sample,
 * not the roster — `rm`, `reset`, and `rebase` are equally absent, and the
 * arm's job is to show the machinery can see a write, not to enumerate every
 * subcommand that performs one.
 *
 * These are the probe's negative control. Without one, a probe that reports
 * every subcommand clean is indistinguishable from a probe that checks
 * nothing, which is exactly what the bare-argv shape turned out to be. Each
 * row below has to exit 0 *and* change the tree, so the machinery is shown
 * detecting the writes the admitted set is claimed not to perform.
 */
const GIT_TREE_WRITER_CASES: Record<string, GitProbeCase> = {
	checkout: { argv: ["checkout", "--", PROBE_VICTIM] },
	restore: { argv: ["restore", PROBE_VICTIM] },
	apply: {
		prepare: (dir) =>
			fs.writeFile(
				path.join(dir, PROBE_PATCH),
				[
					"diff --git a/probe-applied.md b/probe-applied.md",
					"new file mode 100644",
					"--- /dev/null",
					"+++ b/probe-applied.md",
					"@@ -0,0 +1 @@",
					"+applied",
					"",
				].join("\n")
			),
		argv: ["apply", PROBE_PATCH],
	},
	stash: { argv: ["stash", "push", "-q"] },
	clone: { argv: ["clone", "-q", ".", "probe-clone"] },
	merge: {
		prepare: async (dir) => {
			const branch = runProbe(dir, "git", [
				"rev-parse",
				"--abbrev-ref",
				"HEAD",
			]).stdout.trim();
			runProbe(dir, "git", ["checkout", "-q", "-b", "probe-branch"]);
			await fs.writeFile(path.join(dir, "merged.md"), "merged\n");
			runProbe(dir, "git", ["add", "merged.md"]);
			runProbe(dir, "git", ["commit", "-q", "-m", "branch"]);
			runProbe(dir, "git", ["checkout", "-q", branch]);
		},
		argv: ["merge", "-q", "probe-branch"],
	},
};

/** Runs one probe case against a fresh repo and reports what it did. */
async function probeGitSubcommand(probe: GitProbeCase): Promise<{
	exitCode: number | null;
	changed: boolean;
	workConfirmed: boolean;
	stderr: string;
}> {
	return withTempRepo(async (remote) => {
		runProbe(remote, "git", ["init", "-q", "--bare", "."]);

		return withTempRepo(async (dir) => {
			await fs.writeFile(path.join(dir, PROBE_SOURCE), PROBE_SOURCE_CONTENT);
			await fs.writeFile(path.join(dir, PROBE_VICTIM), "committed line\n");
			for (const setup of [
				["init", "-q"],
				["add", "."],
				["commit", "-q", "-m", "seed"],
				["remote", "add", "origin", remote],
			]) {
				const result = runProbe(dir, "git", setup);
				assert.equal(
					result.status,
					0,
					`probe setup \`git ${setup.join(" ")}\` failed: ${result.stderr}`
				);
			}

			await probe.prepare?.(dir);

			// Dirty the file, so a subcommand that restores it from the index
			// or from HEAD shows up as a working-tree change rather than as a
			// no-op against an already-clean tree.
			await fs.writeFile(path.join(dir, PROBE_VICTIM), PROBE_VICTIM_CONTENT);
			const before = await snapshotWorkingTree(dir);

			const result = runProbe(dir, "git", probe.argv);

			return {
				changed: (await snapshotWorkingTree(dir)) !== before,
				exitCode: result.status,
				workConfirmed: probe.confirmWork?.(dir) ?? true,
				stderr: result.stderr,
			};
		});
	});
}

test("the git subcommand sets: every listed subcommand runs and leaves the working tree unmodified", async () => {
	const subcommands = [...GIT_INSPECTION_SUBCOMMANDS, ...GIT_TREE_SAFE_SUBCOMMANDS];
	const unproven: string[] = [];
	const wrote: string[] = [];
	const proven: string[] = [];

	for (const subcommand of subcommands) {
		const probe = GIT_PROBE_CASES[subcommand];
		assert.ok(
			probe,
			`\`git ${subcommand}\` is on a list the probe covers but has no invocation in \`GIT_PROBE_CASES\``
		);

		const result = await probeGitSubcommand(probe);
		if (result.exitCode !== 0) {
			unproven.push(`${subcommand} (exit ${result.exitCode}: ${result.stderr.trim()})`);
			continue;
		}

		if (!result.workConfirmed) {
			unproven.push(`${subcommand} (exit 0, but its write never landed)`);
			continue;
		}

		(result.changed ? wrote : proven).push(subcommand);
	}

	assert.deepEqual(
		unproven,
		[],
		"a listed subcommand never reached its work, so its unchanged tree proves nothing"
	);
	assert.deepEqual(
		wrote,
		[],
		"a subcommand on a list that says it writes no working-tree file changed the tree"
	);
	assert.ok(
		proven.length > 0,
		"the subcommand lists are empty, so this arm ran no case and proved nothing"
	);
});

test("the git subcommand probe catches every working-tree writer the tree-safe set excludes", async () => {
	const missed: string[] = [];
	const caught: string[] = [];

	for (const [subcommand, probe] of Object.entries(GIT_TREE_WRITER_CASES)) {
		const result = await probeGitSubcommand(probe);
		if (result.exitCode !== 0 || !result.changed) {
			missed.push(`${subcommand} (exit ${result.exitCode}: ${result.stderr.trim()})`);
			continue;
		}

		caught.push(subcommand);
	}

	assert.deepEqual(
		missed,
		[],
		"the probe did not detect a write it must detect, so a clean report from it means nothing"
	);
	assert.ok(
		caught.length > 0,
		"the negative control is empty, so it showed the probe catching nothing"
	);
});

/**
 * Every command the arm claims to prove is a read, derived from the lists
 * rather than restated beside them.
 *
 * Derivation is the point. A hand-written sample named 12 of the inspection
 * commands and 2 of the git subcommands, and every false proof round 4 found
 * sat in the uncovered remainder. Iterating the constants makes coverage
 * complete over the command axis, so adding a command to a list cannot land
 * without a test row asserting what that addition claims.
 *
 * The flag axis is not derived, on purpose. A generated `cat --output <path>`
 * row would assert the flag is inert and so bless whatever was just added,
 * which is the tautology that would have certified `sort -o`. Flags are
 * sampled by the hand-written rows and judged where they are written.
 *
 * These rows check the arm against the list. The list is checked against
 * reality by the executable probe above, which runs each listed command and
 * asserts the disk is unchanged — the two are complements, and neither alone
 * would have caught `patch`.
 */
function everyProvableRead(target: string): string[] {
	const shapes: string[] = [];

	for (const name of SHELL_INSPECTION_COMMANDS.keys()) {
		shapes.push(`${name} ${target}`);
	}

	for (const subcommand of GIT_INSPECTION_SUBCOMMANDS) {
		shapes.push(`git ${subcommand} ${target}`);
	}

	// One flagged spelling per family, so the inert-flag lists are exercised
	// rather than only the bare forms above.
	shapes.push(
		`cat "${target}"`,
		`cat -n ${target}`,
		`head -20 ${target}`,
		`tail -n 5 ${target}`,
		`grep -rn foo ${target}`,
		`rg -i foo ${target}`,
		`wc -l ${target}`,
		`ls -la ${target}`,
		`diff -u a.md ${target}`,
		`git log --oneline -5 ${target}`,
		`git diff --stat ${target}`,
		`cat a.md; cat ${target}`,
		`cat a.md\ncat ${target}`,
		`cat ${target}\r\nhead -1 other.md`
	);

	return shapes;
}

/**
 * Commands round 4 drove through the arm, which certified each as a read and
 * then wrote the named path when run against a real filesystem, plus the two
 * shapes that executed an arbitrary program under the same proof.
 *
 * Kept as inputs rather than as prose because each one passed a green suite
 * once. They are appended to `everyUnprovableShape` so they run through both
 * the parser and the end-to-end arm.
 */
function everyForgedProof(target: string): string[] {
	return [
		`sort -o ${target} in.md`,
		`sort --output=${target} in.md`,
		`uniq input.md ${target}`,
		`xxd input.bin ${target}`,
		`git diff --output ${target}`,
		`git log -p --output ${target}`,
		`git show HEAD --output ${target}`,
		`git grep -O ./x.sh foo ${target}`,
		`rg --pre ./x.sh foo ${target}`,
		`sed -n 'w ${target}' input.md`,
		`sed s/a/b/w ${target} input.md`,
		`sed --in ${target}`,
		`sed --i ${target}`,
		`sed -n '1,5p' ${target}`,
		// A listed command carrying a flag its list does not name. The proof
		// is refused without anyone having to know what the flag does, which
		// is the property the per-command flag lists exist to provide.
		`cat --output ${target}`,
		`grep -o0utput foo ${target}`,
		`git -C /tmp diff ${target}`,
	];
}

/**
 * `git` spellings that reach a working-tree file, or a program, and so must
 * keep naming their path.
 *
 * The counterweight to `GIT_TREE_SAFE_SUBCOMMANDS`. That set exists because
 * `git commit -m "…AGENTS.md…"` names a routed path in prose and denied with
 * no reachable remedy; these rows are what stop the set from widening into
 * the subcommands that genuinely write, and what pin the flags left off
 * `GIT_TREE_SAFE_FLAGS` on purpose.
 *
 * Two rows pin denials the tree-safe set does not reach at all. A command
 * substitution puts `$` and `(` outside `SHELL_READ_SAFE_CHARACTERS`, so the
 * heredoc commit form `.prism/rules/git-conventions.md` § Formatting mandates
 * denies before any subcommand is resolved — the `-F` remedy the deny message
 * names is what clears it. And `git commit -n` denies because `-n` is
 * `--no-verify` at that subcommand, which is why `GIT_TREE_SAFE_FLAGS` carries
 * `--dry-run` in long form only.
 *
 * The tail pins the flags that reach a program. `-e` and `--patch` launch
 * `core.editor`; `-S` signs, and on `tag` so do `-s`, `-v`, and `-u`. Each is
 * the flag axis's only executable check — the axis otherwise gets one reading,
 * which is how these six were admitted in the first place.
 */
function everyGitTreeWrite(target: string): string[] {
	return [
		`git checkout ${target}`,
		`git restore ${target}`,
		`git apply ${target}`,
		`git stash push ${target}`,
		`git clone repo ${target}`,
		`git merge ${target}`,
		`git commit --template ${target}`,
		`git commit -t ${target}`,
		`git commit -C ${target}`,
		`git -c core.pager=${target} commit -m msg`,
		`git -p commit -m ${target}`,
		`git push --receive-pack=${target} origin`,
		// The tree-safe head token vouches for its own segment only.
		`git commit -m msg; tee ${target}`,
		`git commit -m "$(cat <<'EOF'\nPRISM-1: rewrite ${target}\nEOF\n)"`,
		`git commit -n -m "fix ${target}"`,
		`git commit -e -m "fix ${target}"`,
		`git commit -S -m "fix ${target}"`,
		`git tag -s v1 -m "see ${target}"`,
		`git tag -v ${target}`,
		`git tag -u ABCD1234 v1 -m "see ${target}"`,
		`git add --patch ${target}`,
	];
}

/**
 * Every `git` spelling that writes nothing a manifest route can match, so its
 * path-shaped tokens are safe to drop.
 *
 * Derived over the subcommand axis for the same reason `everyProvableRead`
 * is: adding a subcommand to the set cannot land without a row asserting what
 * the addition claims. The hand-written tail samples the flagged commit
 * spellings, which is the shape whose denial had no remedy.
 *
 * The heredoc form `.prism/rules/git-conventions.md` § Formatting mandates is
 * not among them, and does not clear: its `$(` puts the command outside the
 * read-safe character class before any of this is consulted. That spelling is
 * pinned as a denial in `everyGitTreeWrite`, and the `-F` row below is the
 * remedy the deny message names for it.
 */
function everyTreeSafeGitCommand(target: string): string[] {
	const shapes: string[] = [];

	for (const subcommand of GIT_TREE_SAFE_SUBCOMMANDS) {
		shapes.push(`git ${subcommand} ${target}`);
	}

	shapes.push(
		`git commit -m "chore: update ${target}"`,
		`git commit -q -m "PRISM-1: rewrite ${target}"`,
		`git commit -am "fix ${target}"`,
		`git commit --amend --no-edit -m "${target}"`,
		`git commit -F ${target}`,
		`git add ${target} docs/`,
		`git tag -a v1 -m "see ${target}"`,
		`git commit -m msg; git push -q`
	);

	return shapes;
}

test("parseUnprovenShellPaths: a git command that writes no working-tree file clears every path it names", () => {
	for (const command of everyTreeSafeGitCommand(SHELL_ROUTED_PATH)) {
		assert.deepEqual(
			parseUnprovenShellPaths(command).filter(
				(candidate) => candidate === SHELL_ROUTED_PATH
			),
			[],
			`${JSON.stringify(command)} writes the index or a ref, never the working tree`
		);
	}
});

test("parseUnprovenShellPaths: every shape no proof covers keeps naming its path", () => {
	for (const command of everyUnprovableShape(SHELL_ROUTED_PATH)) {
		assert.ok(
			parseUnprovenShellPaths(command).includes(SHELL_ROUTED_PATH),
			`${JSON.stringify(command)} is not provably a read, so its path stays a candidate`
		);
	}
});

test("parseUnprovenShellPaths: a provable read clears every path it names", () => {
	for (const command of everyProvableRead(SHELL_ROUTED_PATH)) {
		assert.deepEqual(
			parseUnprovenShellPaths(command).filter(
				(candidate) => candidate === SHELL_ROUTED_PATH
			),
			[],
			`${JSON.stringify(command)} reads its operands and writes nothing`
		);
	}
});

/**
 * Every separator inside the read channel's character class, in every spacing
 * a caller can write it. Separators outside the class need no spelling axis —
 * their character alone costs the command its proof, which
 * `CHARACTERS_OUTSIDE_THE_CLASS` covers.
 */
function everyInClassSeparatorSpelling(): string[] {
	const spellings: string[] = [];
	for (const separator of [";", "\n", "\r\n"]) {
		for (const spacing of [
			(value: string) => value,
			(value: string) => ` ${value}`,
			(value: string) => `${value} `,
			(value: string) => ` ${value} `,
		]) {
			spellings.push(spacing(separator));
		}
	}

	return spellings;
}

test("parseUnprovenShellPaths: one unprovable segment costs the whole command its proof", () => {
	// The counterweight to the provable-read case above. A read-only head
	// token vouches for its own operands only, and the proof is
	// all-or-nothing, so a command that is half read and half anything else
	// proves nothing.
	for (const separator of everyInClassSeparatorSpelling()) {
		assert.ok(
			parseUnprovenShellPaths(
				`cat a.md${separator}tee ${SHELL_ROUTED_PATH}`
			).includes(SHELL_ROUTED_PATH),
			`a ${JSON.stringify(separator)} separator does not let the cat vouch for the tee`
		);
	}
});

test("parseUnprovenShellPaths: a read stays proven across every in-class separator spelling", () => {
	// Without this, a splitter that cut nowhere would satisfy the case above
	// by never proving anything at all.
	for (const separator of everyInClassSeparatorSpelling()) {
		assert.deepEqual(
			parseUnprovenShellPaths(
				`cat a.md${separator}cat ${SHELL_ROUTED_PATH}`
			).filter((candidate) => candidate === SHELL_ROUTED_PATH),
			[],
			`a ${JSON.stringify(separator)} separator joins two reads, not a read and a write`
		);
	}
});

test("parseUnprovenShellPaths: an empty or absent command names nothing", () => {
	assert.deepEqual(parseUnprovenShellPaths(undefined), []);
	assert.deepEqual(parseUnprovenShellPaths(""), []);
	assert.deepEqual(parseUnprovenShellPaths("   "), []);
});

/** The separators a quote makes inert, each one outside the read-safe class. */
const QUOTED_INERT_SEPARATORS = "|;&<>()";

/** A `grep` whose quoted pattern holds each inert separator, in both quote kinds. */
function everyQuotedSeparatorRead(target: string): string[] {
	const commands = [`grep "a|b" ${target}`];
	for (const separator of QUOTED_INERT_SEPARATORS) {
		commands.push(`grep 'x${separator}y' ${target}`);
		commands.push(`grep "x${separator}y" ${target}`);
	}

	return commands;
}

test("parseUnprovenShellPaths: a separator inside quotes does not cost a read its proof", () => {
	for (const command of everyQuotedSeparatorRead(SHELL_ROUTED_PATH)) {
		assert.deepEqual(
			parseUnprovenShellPaths(command).filter(
				(candidate) => candidate === SHELL_ROUTED_PATH
			),
			[],
			`${JSON.stringify(command)} passes the separator to grep as pattern text`
		);
	}
});

test("a read whose quoted pattern holds a separator leaves a scratch file unmodified when run", async () => {
	for (const command of everyQuotedSeparatorRead(PROBE_VICTIM)) {
		await withTempRepo(async (dir) => {
			await fs.writeFile(path.join(dir, PROBE_VICTIM), PROBE_VICTIM_CONTENT);
			const before = await snapshotWorkingTree(dir);

			const result = spawnSync("sh", ["-c", command], {
				cwd: dir,
				encoding: "utf8",
				timeout: 10_000,
			});

			// grep exits 1 on no match, which still shows it ran its search.
			assert.ok(
				result.status === 0 || result.status === 1,
				`${JSON.stringify(command)} did not run: ${result.stderr}`
			);
			assert.equal(
				await snapshotWorkingTree(dir),
				before,
				`${JSON.stringify(command)} changed the scratch tree`
			);
		});
	}
});

test("parseUnprovenShellPaths: an expansion in double quotes, an unquoted pipe, and a quote inside the other kind still gate", () => {
	const commands = [
		`grep "$X" ${SHELL_ROUTED_PATH}`,
		`grep "\`id\`" ${SHELL_ROUTED_PATH}`,
		`grep a ${SHELL_ROUTED_PATH} | head`,
		`echo "'" > ${SHELL_ROUTED_PATH} "'"`,
		`echo '"' > ${SHELL_ROUTED_PATH} '"'`,
	];

	for (const command of commands) {
		assert.ok(
			parseUnprovenShellPaths(command).includes(SHELL_ROUTED_PATH),
			`${JSON.stringify(command)} is not provably a read, so its path stays a candidate`
		);
	}
});

test("parseUnprovenShellPaths: a plus operand to less or more gates, because the pager runs it as a command", () => {
	const commands = [
		`less '+|.touch out.txt' ${SHELL_ROUTED_PATH}`,
		`less +v ${SHELL_ROUTED_PATH}`,
		`more +v ${SHELL_ROUTED_PATH}`,
	];

	for (const command of commands) {
		assert.ok(
			parseUnprovenShellPaths(command).includes(SHELL_ROUTED_PATH),
			`${JSON.stringify(command)} is not provably a read, so its path stays a candidate`
		);
	}

	assert.deepEqual(
		parseUnprovenShellPaths(`less ${SHELL_ROUTED_PATH}`).filter(
			(candidate) => candidate === SHELL_ROUTED_PATH
		),
		[],
		"a plain less is still a proven read"
	);
});

test("parseUnprovenShellPaths: a backslash that starts a word before a plus or a dash gates, because the shell drops it and the program sees the flag", () => {
	// Unquoted, `\+v` reaches the program as `+v` and `\--pre=x` as `--pre=x`.
	// Rewritten to `/+v`, the word would pass the plus and flag checks.
	const commands = [
		`less \\+'|.touch out.txt' ${SHELL_ROUTED_PATH}`,
		`less \\+v ${SHELL_ROUTED_PATH}`,
		`more \\+v ${SHELL_ROUTED_PATH}`,
		`rg \\--pre=./pre.sh x ${SHELL_ROUTED_PATH}`,
		`less ""\\+v ${SHELL_ROUTED_PATH}`,
		`less ''\\+v ${SHELL_ROUTED_PATH}`,
	];

	for (const command of commands) {
		assert.ok(
			parseUnprovenShellPaths(command).includes(SHELL_ROUTED_PATH),
			`${JSON.stringify(command)} is not provably a read, so its path stays a candidate`
		);
	}

	for (const command of [
		`less ${SHELL_ROUTED_PATH}`,
		`cat src\\nested\\index.ts`,
	]) {
		assert.deepEqual(
			parseUnprovenShellPaths(command).filter(
				(candidate) => candidate === SHELL_ROUTED_PATH
			),
			[],
			`${JSON.stringify(command)} is still a proven read`
		);
	}
});

test("runPreToolUseArm: a shell command that names a routed path it cannot prove it reads is denied while the docs are unread", async () => {
	// The end-to-end half of the generator above: the same shapes, driven
	// through the arm, so a candidate list that is right cannot pair with a
	// route lookup or a message that is not.
	await withTempRepo(async (repoRoot) => {
		const { target } = await seedGateRepo(repoRoot);

		for (const command of everyUnprovableShape(target)) {
			// The whole message, so the shell arm is pinned to the write arm's
			// wording rather than to a paraphrase of it. One rule on both arms
			// is the claim; a substring match would let the two drift apart.
			assert.equal(
				denyReason(
					await runPreToolUseArm(
						"claude",
						HARNESSES.claude,
						writePayload(repoRoot, target, {
							tool_name: "Bash",
							tool_input: { command },
						})
					)
				),
				"You're working on `src/index.ts`. Read its governing docs in full first, then retry:\n" +
					`cat ${architectPrefix(repoRoot)}${GATE_DOC}` +
					`\n${DENY_CREDIT_NOTE}`,
				`${JSON.stringify(command)} names a routed path it cannot prove it reads`
			);
		}
	});
});

test("runPreToolUseArm: the same shapes pass untouched when no route matches the path", async () => {
	// Route existence is the opt-in. Without this, a deny that fired on
	// every shell command naming any path would pass the case above.
	await withTempRepo(async (repoRoot) => {
		await seedGateRepo(repoRoot);
		const unroutedTarget = path.join(repoRoot, "vendor", "bundle.js");

		for (const command of everyUnprovableShape(unroutedTarget)) {
			assert.equal(
				await runPreToolUseArm(
					"claude",
					HARNESSES.claude,
					writePayload(repoRoot, unroutedTarget, {
						tool_name: "Bash",
						tool_input: { command },
					})
				),
				null,
				`${JSON.stringify(command)} names no routed path`
			);
		}
	});
});

test("runPreToolUseArm: a provable read of a routed path is not denied", async () => {
	await withTempRepo(async (repoRoot) => {
		const { target } = await seedGateRepo(repoRoot);

		for (const command of everyProvableRead(target)) {
			assert.equal(
				await runPreToolUseArm(
					"claude",
					HARNESSES.claude,
					writePayload(repoRoot, target, {
						tool_name: "Bash",
						tool_input: { command },
					})
				),
				null,
				`${JSON.stringify(command)} only reads the routed path`
			);
		}
	});
});

test("runPreToolUseArm: an unproven shell command on a routed path runs once the docs are read", async () => {
	// The tradeoff the one-rule collapse buys, asserted rather than described.
	// An unproven shell write is no longer pushed onto a file-edit tool where
	// the gate could check it per edit — it clears with the docs, like a write
	// does. What that buys is the delete: no file-edit tool deletes, so a
	// verdict that never consulted route state left `rm` with no remedy at all.
	for (const command of [`echo hi > TARGET`, `rm TARGET`]) {
		await withTempRepo(async (repoRoot) => {
			const { target } = await seedGateRepo(repoRoot);
			const stdin = writePayload(repoRoot, target, {
				tool_name: "Bash",
				tool_input: { command: command.replace("TARGET", target) },
			});

			// The unread leg first. Without it, a platform where the command
			// yields no candidate at all would pass the cleared leg for a
			// reason that has nothing to do with reading the doc.
			assert.ok(
				await runPreToolUseArm("claude", HARNESSES.claude, stdin),
				`${JSON.stringify(command)} is gated while the docs are unread`
			);

			await saveRouteState(repoRoot, "session-1", {
				read: [await buildCredit(repoRoot, GATE_DOC)],
				announced: [],
			});

			assert.equal(
				await runPreToolUseArm("claude", HARNESSES.claude, stdin),
				null,
				`${JSON.stringify(command)} clears once the route's docs are read`
			);
		});
	}
});

test("runPreToolUseArm: a shell deny resolves its path against the command's own directory", async () => {
	// A relative operand from a subdirectory names a different file than the
	// same operand from the repo root, and denying on the repo-root reading of
	// it would name a path the command never touches.
	await withTempRepo(async (repoRoot) => {
		await seedGateRepo(repoRoot);

		assert.ok(
			await runPreToolUseArm(
				"claude",
				HARNESSES.claude,
				writePayload(repoRoot, path.join(repoRoot, "src", "index.ts"), {
					tool_name: "Bash",
					cwd: path.join(repoRoot, "src"),
					tool_input: { command: "tee index.ts" },
				})
			),
			"`tee index.ts` from `src/` writes the routed `src/index.ts`"
		);

		assert.equal(
			await runPreToolUseArm(
				"claude",
				HARNESSES.claude,
				writePayload(repoRoot, path.join(repoRoot, "src", "index.ts"), {
					tool_name: "Bash",
					tool_input: { command: "tee index.ts" },
				})
			),
			null,
			"the same operand from the repo root writes an unrouted `index.ts`"
		);
	});
});

// --- Windows path separators ---

/**
 * Every row here spells its separator as a literal `\`, and every fixture
 * elsewhere in this file spells one as `/` (see `toShellPath`). Both halves
 * of that split serve the same rule: a fixture path is pinned to one
 * separator, never derived from `path.sep`.
 *
 * A `path.join` path inside a shell command means a different thing on each
 * host, so the row asserts one behavior on a POSIX leg and its opposite on
 * Windows — and the leg most people run is the one that cannot see the
 * disagreement. Pinning the separator is what lets a macOS run prove the
 * Windows result, which is the same property `normalizeShellSeparators` was
 * written to provide.
 */
test("parseShellReadTargets: a backslash-spelled path announces its doc without crediting it", () => {
	assert.deepEqual(
		parseShellReadTargets(
			String.raw`cat .prism\architect\_toolkit\install-layout.md`
		),
		[{ filePath: ".prism/architect/_toolkit/install-layout.md", credit: false }]
	);
});

// The positive control for the row above: credit survives when no rewrite
// happened, so a change that kills every credit cannot pass on that row alone.
test("parseShellReadTargets: a forward-slash `cat` of the same doc credits it", () => {
	assert.deepEqual(
		parseShellReadTargets("cat .prism/architect/_toolkit/install-layout.md"),
		[{ filePath: ".prism/architect/_toolkit/install-layout.md", credit: true }]
	);
});

/**
 * The two rows above agree with a per-operand suppression as well as with the
 * whole-command one, because both put the rewritten `\` inside the operand
 * being judged. These shapes put it somewhere else — a sibling operand, a
 * later `;` segment, an earlier line — so a rule that asked only whether the
 * credited path itself was rewritten credits the doc and this row fails.
 */
test("parseShellReadTargets: a rewrite outside the credited operand still costs credit", () => {
	const doc = ".prism/architect/_toolkit/install-layout.md";

	for (const command of [
		String.raw`cat ${doc} other\x.md`,
		String.raw`cat ${doc}; ls other\x.md`,
		String.raw`ls other\x.md` + `\ncat ${doc}`,
	]) {
		assert.deepEqual(
			parseShellReadTargets(command).find(
				(target) => target.filePath === doc
			),
			{ filePath: doc, credit: false },
			`${JSON.stringify(command)} rewrites a token outside the credited operand`
		);
	}
});

test("parseShellReadTargets: a drive-qualified forward-slash path credits", () => {
	// The spelling every end-to-end fixture here uses, in the shape Windows
	// gives it. Nothing on a POSIX host produces a `C:` prefix, so without
	// this row a drive letter costing a command its credit would surface only
	// on the Windows leg.
	assert.deepEqual(
		parseShellReadTargets(
			"cat C:/repo/.prism/architect/_toolkit/install-layout.md"
		),
		[
			{
				filePath: "C:/repo/.prism/architect/_toolkit/install-layout.md",
				credit: true,
			},
		]
	);
});

test("runPostToolUseArm: a backslash-spelled cat leaves the read array empty", async () => {
	// The parser rows above prove the rewrite yields `credit: false`; this
	// proves the arm honors that verdict rather than banking the doc anyway,
	// which is the only form of the claim the write gate reads. Its positive
	// control is the forward-slash `cat` row that credits `CREDIT_DOC` — a
	// change that kills every credit fails there rather than passing here.
	await withTempRepo(async (repoRoot) => {
		await seedCreditRepo(repoRoot);
		const backslashSpelled = `.prism/architect/${CREDIT_DOC}`
			.split("/")
			.join("\\");
		const stdin = JSON.stringify({
			session_id: "session-1",
			cwd: repoRoot,
			tool_name: "Bash",
			tool_input: { command: `cat ${backslashSpelled}` },
		});

		await runPostToolUseArm("claude", HARNESSES.claude, stdin);
		assert.deepEqual(await readCreditedDocs(repoRoot, "session-1"), []);
	});
});

test("parseUnprovenShellPaths: a backslash-spelled write target stays one path rather than gluing into a word", () => {
	assert.ok(
		parseUnprovenShellPaths(
			String.raw`echo hi > scripts\ai-skills\build.ts`
		).includes("scripts/ai-skills/build.ts"),
		"a separator read as an escape deletes itself and the path matches no route"
	);
});

test("parseUnprovenShellPaths: a routed path carrying a trailing `:` stays a candidate", () => {
	assert.ok(
		parseUnprovenShellPaths(
			"tee .prism/architect/_toolkit/install-layout.md:orig"
		).includes(".prism/architect/_toolkit/install-layout.md"),
		"a `sed -i` backup suffix must not glue the path into a token no route matches"
	);
});

test("parseUnprovenShellPaths: colon-separated paths are each recovered", () => {
	const candidates = parseUnprovenShellPaths(
		"tee .prism/architect/_toolkit/install-layout.md:.prism/rules/context-reuse.md"
	);

	assert.ok(candidates.includes(".prism/architect/_toolkit/install-layout.md"));
	assert.ok(candidates.includes(".prism/rules/context-reuse.md"));
});

test("parseUnprovenShellPaths: a path whose own name carries a `:` survives an expansion operand", () => {
	// `compileMatcher` turns `*` into `[^/]*` and `**` into `.*`, and both
	// match `:`, so a colon-named POSIX file is routable wherever a consumer's
	// manifest routes its directory. Reading the colon only as a separator
	// yields `OUT`, `src/nested/a`, and `b.ts` — none of them the path.
	assert.ok(
		parseUnprovenShellPaths("tee ${OUT:-src/nested/a:b.ts}").includes(
			"src/nested/a:b.ts"
		)
	);
});

test("parseUnprovenShellPaths: a leading dash on the run does not cost a drive-qualified path its drive", () => {
	assert.ok(
		parseUnprovenShellPaths(String.raw`tee -C:\repo\src\index.ts`).includes(
			"C:/repo/src/index.ts"
		)
	);
});

test("parseUnprovenShellPaths: a drive-qualified path keeps its drive letter", () => {
	// Dropping the `C:` leaves `/repo/src/index.ts`, which `path.resolve`
	// re-qualifies with whichever drive the process sits on — correct on the
	// same drive by accident, and resolved somewhere else across drives.
	assert.ok(
		parseUnprovenShellPaths(String.raw`tee C:\repo\src\index.ts`).includes(
			"C:/repo/src/index.ts"
		)
	);
});

test("runPreToolUseArm: a backslash-spelled shell write on a routed path is denied", async () => {
	await withTempRepo(async (repoRoot) => {
		const { target } = await seedGateRepo(repoRoot);

		assert.equal(
			denyReason(
				await runPreToolUseArm(
					"claude",
					HARNESSES.claude,
					writePayload(repoRoot, target, {
						tool_name: "Bash",
						tool_input: { command: String.raw`echo hi > src\index.ts` },
					})
				)
			),
			"You're working on `src/index.ts`. Read its governing docs in full first, then retry:\n" +
				`cat ${architectPrefix(repoRoot)}${GATE_DOC}` +
				`\n${DENY_CREDIT_NOTE}`
		);
	});
});

// --- The allow-list pre-filter (D3) ---

test("parseShellReadTargets: each class the allow-list closes yields zero targets", () => {
	for (const command of [
		"cat $DOC",
		"cat ${DOC}",
		"cat docs/one\\ two.md",
		"cat *.md",
		"cat {a,b}.md",
		"cat docs/one.md # a note",
		"cat !!:1",
	]) {
		assert.deepEqual(
			parseShellReadTargets(command),
			[],
			`${JSON.stringify(command)} carries a character outside the safe class`
		);
	}
});

test("parseShellReadTargets: positive control — a plain cat of a routed doc still credits", () => {
	// Without this, a class typo rejecting every command passes every case
	// above and reports a healthy suite over a dead credit channel.
	assert.deepEqual(
		parseShellReadTargets("cat .prism/architect/_toolkit/install-layout.md"),
		[{ filePath: ".prism/architect/_toolkit/install-layout.md", credit: true }]
	);
});

// --- Live manifest routing ---

/**
 * Two cases against this repo's own `.prism/architect/manifest.json`, so a
 * manifest edit that breaks routing fails here rather than in a session.
 * Scoped to routing — that an instruction-layer path routes somewhere and an
 * unroutable path routes nowhere — never to which paths deny, which is a
 * policy question the manifest is allowed to answer differently over time.
 */
test("the live manifest routes an instruction-layer path and leaves an unroutable one alone", async () => {
	const manifest = JSON.parse(
		await fs.readFile(
			path.join(repoRoot, ".prism", "architect", "manifest.json"),
			"utf8"
		)
	) as Record<string, string | string[]>;

	assert.ok(
		matchDocsForPath(manifest, ".prism/rules/code-standards.md").length > 0,
		"an always-on rule is instruction-layer content and must route somewhere"
	);
	assert.deepEqual(
		matchDocsForPath(manifest, "some/unrelated/app/file.ts"),
		[],
		"no route may match an arbitrary application path — that is the catch-all the deny cannot ship with"
	);
});

test("resolveListedToolKind: only a name the table states resolves, so the deny never rides the fallback", () => {
	assert.equal(resolveListedToolKind(HARNESSES.claude, "Write"), "write");
	assert.equal(resolveListedToolKind(HARNESSES.claude, "Edit"), "write");
	assert.equal(resolveListedToolKind(HARNESSES.claude, "SomeToolNobodyMapped"), null);
	assert.equal(resolveListedToolKind(HARNESSES.claude, undefined), null);
	assert.equal(
		resolveToolKind(HARNESSES.claude, "SomeToolNobodyMapped"),
		"write",
		"the announce fallback is unchanged — only the deny narrows"
	);
});

// --- PowerShell, NotebookEdit, and Codex argv calls ---

function shellCallPayload(
	repoRoot: string,
	toolName: string,
	command: unknown
): string {
	return JSON.stringify({
		session_id: "session-1",
		cwd: repoRoot,
		tool_name: toolName,
		tool_input: { command },
	});
}

test("runPreToolUseArm: a PowerShell write to a routed path is denied until the docs are read, like the same Bash call", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedGateRepo(repoRoot);
		const command = "Set-Content src/index.ts x";

		assert.ok(
			denyReason(
				await runPreToolUseArm("claude", HARNESSES.claude, shellCallPayload(repoRoot, "PowerShell", command))
			)?.includes("`src/index.ts`"),
			"the PowerShell write is denied"
		);
		assert.ok(
			denyReason(
				await runPreToolUseArm("claude", HARNESSES.claude, shellCallPayload(repoRoot, "Bash", command))
			),
			"the same command through Bash is denied too"
		);

		await saveRouteState(repoRoot, "session-1", {
			read: [await buildCredit(repoRoot, GATE_DOC)],
			announced: [],
		});
		assert.equal(
			await runPreToolUseArm("claude", HARNESSES.claude, shellCallPayload(repoRoot, "PowerShell", command)),
			null,
			"after the read, the PowerShell write passes"
		);
	});
});

test("runPreToolUseArm: a PowerShell deny names a rangeless Read per doc and no cat, because no PowerShell command earns credit", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedGateRepo(repoRoot);

		const reason = denyReason(
			await runPreToolUseArm(
				"claude",
				HARNESSES.claude,
				shellCallPayload(repoRoot, "PowerShell", "Set-Content src/index.ts x")
			)
		);
		assert.equal(
			reason,
			"You're working on `src/index.ts`. Read its governing docs in full first, then retry:\n" +
				`Read ${architectPrefix(repoRoot)}${GATE_DOC}\n` +
				POWERSHELL_DENY_CREDIT_NOTE
		);
		assert.ok(!reason?.includes("cat "), "no cat line, since a PowerShell cat is itself gated");
	});
});

test("runPreToolUseArm: a PowerShell call naming only an unrouted path is allowed", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedGateRepo(repoRoot);

		assert.equal(
			await runPreToolUseArm(
				"claude",
				HARNESSES.claude,
				shellCallPayload(repoRoot, "PowerShell", "Set-Content README.md x")
			),
			null
		);
	});
});

test("runPreToolUseArm: a PowerShell cat of a routed path gets no read-only proof and is denied", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedGateRepo(repoRoot);

		assert.equal(
			await runPreToolUseArm("claude", HARNESSES.claude, shellCallPayload(repoRoot, "Bash", "cat src/index.ts")),
			null,
			"the Bash cat is proven read-only"
		);
		assert.ok(
			denyReason(
				await runPreToolUseArm(
					"claude",
					HARNESSES.claude,
					shellCallPayload(repoRoot, "PowerShell", "cat src/index.ts")
				)
			),
			"the proof's lists are POSIX, so the PowerShell cat is a candidate"
		);
	});
});

test("runPreToolUseArm: a PowerShell path spelled with backslashes is gated on its slash spelling", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedGateRepo(repoRoot);

		assert.ok(
			denyReason(
				await runPreToolUseArm(
					"claude",
					HARNESSES.claude,
					shellCallPayload(repoRoot, "PowerShell", "Remove-Item src\\index.ts")
				)
			)?.includes("`src/index.ts`")
		);
	});
});

test("runPreToolUseArm: a PowerShell write after any directory-change cmdlet resolves against the directory it moved to", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedGateRepo(repoRoot);

		for (const move of [
			"Set-Location src",
			"CD src",
			"sl src",
			"Push-Location src",
			"chdir src",
			"cd -Path src",
			"set-location -LiteralPath src",
			"PUSHD src",
		]) {
			assert.ok(
				denyReason(
					await runPreToolUseArm(
						"claude",
						HARNESSES.claude,
						shellCallPayload(repoRoot, "PowerShell", `${move}; Set-Content index.ts x`)
					)
				)?.includes("`src/index.ts`"),
				`${move} moves the write to src/index.ts`
			);
		}
	});
});

test("runPreToolUseArm: a PowerShell command the walk cannot read still resolves its paths under a Set-Location target", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedGateRepo(repoRoot);

		assert.ok(
			denyReason(
				await runPreToolUseArm(
					"claude",
					HARNESSES.claude,
					shellCallPayload(repoRoot, "PowerShell", `Set-Location -Path src; Set-Content index.ts "x`)
				)
			),
			"the fallback resolves every path under src, so the routed src/index.ts is a candidate"
		);
	});
});

test("runPreToolUseArm: a PowerShell directory change spelled with a colon value, an extra switch, or a parameter alias or prefix still moves the write", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedGateRepo(repoRoot);

		for (const move of [
			"Set-Location -Path:src",
			"Set-Location -LiteralPath:src",
			"Set-Location -Path:'src'",
			"Set-Location src -PassThru",
			"Set-Location -PassThru src",
			"Set-Location -LP src",
			"Set-Location -PSPath src",
			"Set-Location -Pat src",
			"Push-Location -StackName saved src",
		]) {
			assert.ok(
				denyReason(
					await runPreToolUseArm(
						"claude",
						HARNESSES.claude,
						shellCallPayload(repoRoot, "PowerShell", `${move}; Set-Content index.ts x`)
					)
				)?.includes("`src/index.ts`"),
				`${move} moves the write to src/index.ts`
			);
		}
	});
});

test("runPreToolUseArm: a PowerShell command the walk cannot read resolves its paths under a colon-valued, switched, or aliased directory change", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedGateRepo(repoRoot);

		for (const move of [
			"Set-Location -Path:src",
			"Set-Location -LiteralPath:src",
			"Set-Location -PassThru src",
			"sl -LP src",
			"Push-Location -StackName saved src",
		]) {
			assert.ok(
				denyReason(
					await runPreToolUseArm(
						"claude",
						HARNESSES.claude,
						shellCallPayload(repoRoot, "PowerShell", `${move}; Set-Content index.ts "x`)
					)
				),
				`${move} places the unreadable command's paths under src, so a routed candidate denies`
			);
		}
	});
});

test("runPreToolUseArm: a PowerShell command the walk cannot read keeps every earlier directory across later moves", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedManifestAndDoc(repoRoot, { "src/lib/**": GATE_DOC }, GATE_DOC, "Library constraints go here.");
		const command = 'sl src; Push-Location -StackName saved; sl lib; Set-Content index.ts "a`nb"';

		assert.ok(
			denyReason(
				await runPreToolUseArm("claude", HARNESSES.claude, shellCallPayload(repoRoot, "PowerShell", command))
			),
			"the backtick makes the walk fail, and the write to src/lib/index.ts still denies"
		);
		assert.ok(
			resolveArgumentsAfterCd(command, repoRoot, "powershell").includes(
				path.join(repoRoot, "src", "lib", "index.ts")
			),
			"the fallback resolves index.ts under src/lib"
		);
	});
});

test("runPreToolUseArm: a PowerShell command whose moves overflow the directory limit is denied, walked or not", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedManifestAndDoc(repoRoot, { "src/lib/**": GATE_DOC }, GATE_DOC, "Library constraints go here.");
		const moves = "sl a; sl b; sl c; sl d; sl e; sl f; sl g; sl src; sl lib";

		for (const write of ["Set-Content index.ts x", 'Set-Content index.ts "a`nb"']) {
			assert.ok(
				denyReason(
					await runPreToolUseArm(
						"claude",
						HARNESSES.claude,
						shellCallPayload(repoRoot, "PowerShell", `${moves}; ${write}`)
					)
				)?.includes("too many directory changes in one command to place its paths"),
				`${write} after nine moves gets the overflow deny`
			);
		}
	});
});

test("runPreToolUseArm: a PowerShell command whose moves overflow the limit is denied from a directory above the repo", async () => {
	await withTempRepo(async (outer) => {
		const repo = path.join(outer, "repo");
		await fs.mkdir(repo);
		await seedManifestAndDoc(repo, { "src/lib/**": GATE_DOC }, GATE_DOC, "Library constraints go here.");
		const moves = "sl repo; sl a; sl b; sl c; sl d; sl e; sl f; sl g; sl src; sl lib";

		for (const write of ["Set-Content index.ts x", 'Set-Content index.ts "a`nb"']) {
			assert.ok(
				denyReason(
					await runPreToolUseArm(
						"claude",
						HARNESSES.claude,
						shellCallPayload(outer, "PowerShell", `${moves}; ${write}`)
					)
				)?.includes("too many directory changes in one command to place its paths"),
				`${write} after ten moves from above the repo gets the overflow deny`
			);
		}
	});
});

test("runPreToolUseArm: a PowerShell command whose moves fill the directory limit exactly is judged on its paths", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedManifestAndDoc(repoRoot, { "src/lib/**": GATE_DOC }, GATE_DOC, "Library constraints go here.");
		const reason = denyReason(
			await runPreToolUseArm(
				"claude",
				HARNESSES.claude,
				shellCallPayload(
					repoRoot,
					"PowerShell",
					"sl a; sl b; sl c; sl d; sl e; sl f; sl src; sl lib; Set-Content index.ts x"
				)
			)
		);

		assert.ok(reason?.includes("`src/lib/index.ts`"), "eight moves make 256 directories, which still place the write");
		assert.ok(!reason?.includes("too many directory changes"), "the limit is not passed, so no overflow deny");
	});
});

test("runPreToolUseArm: a walked PowerShell command keeps the working directory as a base for its first move", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedManifestAndDoc(repoRoot, { "src/lib/**": GATE_DOC }, GATE_DOC, "Library constraints go here.");

		assert.ok(
			denyReason(
				await runPreToolUseArm(
					"claude",
					HARNESSES.claude,
					shellCallPayload(repoRoot, "PowerShell", "sl a; sl src; sl lib; Set-Content index.ts x")
				)
			)?.includes("`src/lib/index.ts`"),
			"`a` may be a parameter value, so the write can land in src/lib"
		);
	});
});

test("runPreToolUseArm: a PowerShell move whose only word may be a parameter value keeps the earlier directory", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedGateRepo(repoRoot);

		for (const move of [
			"Push-Location -StackName saved",
			"Push-Location -StackName:saved",
			"Set-Location -StackName saved",
		]) {
			assert.ok(
				denyReason(
					await runPreToolUseArm(
						"claude",
						HARNESSES.claude,
						shellCallPayload(repoRoot, "PowerShell", `Set-Location src; ${move}; Set-Content index.ts x`)
					)
				)?.includes("`src/index.ts`"),
				`after ${move}, the write still resolves to src/index.ts`
			);
		}
	});
});

test("runPreToolUseArm: a Bash write after an uppercase CD stays resolved against cwd, because bash has no CD command", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedGateRepo(repoRoot);

		assert.equal(
			await runPreToolUseArm(
				"claude",
				HARNESSES.claude,
				shellCallPayload(repoRoot, "Bash", "CD src; tee index.ts")
			),
			null
		);
	});
});

test("runPreToolUseArm: a NotebookEdit on a routed notebook is denied until the docs are read, and an unrouted one passes", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedGateRepo(repoRoot);
		const notebookPayload = (notebookPath: string) =>
			JSON.stringify({
				session_id: "session-1",
				cwd: repoRoot,
				tool_name: "NotebookEdit",
				tool_input: { notebook_path: notebookPath, new_source: "x = 1" },
			});
		const routed = path.join(repoRoot, "src", "analysis.ipynb");

		assert.ok(
			denyReason(await runPreToolUseArm("claude", HARNESSES.claude, notebookPayload(routed)))?.includes(
				"`src/analysis.ipynb`"
			)
		);
		assert.equal(
			await runPreToolUseArm(
				"claude",
				HARNESSES.claude,
				notebookPayload(path.join(repoRoot, "notebooks", "scratch.ipynb"))
			),
			null,
			"an unrouted notebook passes"
		);

		await saveRouteState(repoRoot, "session-1", {
			read: [await buildCredit(repoRoot, GATE_DOC)],
			announced: [],
		});
		assert.equal(
			await runPreToolUseArm("claude", HARNESSES.claude, notebookPayload(routed)),
			null,
			"after the read, the routed notebook edit passes"
		);
	});
});

test("runPreToolUseArm: a MultiEdit on a routed path is denied until the docs are read, and an unrouted one passes", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedGateRepo(repoRoot);
		const multiEditPayload = (filePath: string) =>
			JSON.stringify({
				session_id: "session-1",
				cwd: repoRoot,
				tool_name: "MultiEdit",
				tool_input: { file_path: filePath, edits: [{ old_string: "a", new_string: "b" }] },
			});
		const routed = path.join(repoRoot, "src", "index.ts");

		assert.ok(
			denyReason(await runPreToolUseArm("claude", HARNESSES.claude, multiEditPayload(routed)))?.includes(
				"`src/index.ts`"
			)
		);
		assert.equal(
			await runPreToolUseArm("claude", HARNESSES.claude, multiEditPayload(path.join(repoRoot, "notes", "a.ts"))),
			null,
			"an unrouted MultiEdit passes"
		);

		await saveRouteState(repoRoot, "session-1", {
			read: [await buildCredit(repoRoot, GATE_DOC)],
			announced: [],
		});
		assert.equal(
			await runPreToolUseArm("claude", HARNESSES.claude, multiEditPayload(routed)),
			null,
			"after the read, the routed MultiEdit passes"
		);
	});
});

test("runPreToolUseArm: a Codex argv write to a routed path is denied, as the same text sent as one string is", async () => {
	await withTempRepo(async (repoRoot) => {
		await seedGateRepo(repoRoot);

		for (const command of [
			["bash", "-lc", "echo x > src/index.ts"],
			"bash -lc 'echo x > src/index.ts'",
			["bash", "-c", "echo x > \"$1\"", "_", "src/index.ts"],
		]) {
			assert.ok(
				denyReason(
					await runPreToolUseArm("codex", HARNESSES.codex, shellCallPayload(repoRoot, "Bash", command))
				)?.includes("`src/index.ts`"),
				JSON.stringify(command)
			);
		}
	});
});

// --- Worktree union: hook.mjs and a worktree's own copy ---

const UNION_HOOK = "scripts/ai-skills/hooks/hook.mjs";
const UNION_GIT_CONFIG = path.join(
	mkdtempSync(path.join(os.tmpdir(), "prism-hook-union-gitcfg-")),
	"gitconfig"
);
writeFileSync(UNION_GIT_CONFIG, "");

/**
 * The environment a spawned union run gets: no inherited git locator, child
 * flag, deadline, or kill switch from the session running the suite, and an
 * empty global git config, so the fixtures behave the same on every machine.
 */
function unionEnv(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
	const env: NodeJS.ProcessEnv = {
		...process.env,
		GIT_CONFIG_NOSYSTEM: "1",
		GIT_CONFIG_GLOBAL: UNION_GIT_CONFIG,
	};
	for (const name of [
		"GIT_DIR",
		"GIT_WORK_TREE",
		"GIT_COMMON_DIR",
		"PRISM_HOOK_UNION_PARENT",
		"PRISM_HOOK_UNION_DEADLINE_MS",
		"PRISM_HOOK_DISABLE",
		"PRISM_HOOK_DENY_DISABLE",
	])
		delete env[name];

	return { ...env, ...extra };
}

function unionTempDir(t: test.TestContext, prefix: string): string {
	const dir = mkdtempSync(path.join(os.tmpdir(), prefix));
	t.after(() => rmSync(dir, { recursive: true, force: true }));

	return dir;
}

/**
 * A main checkout and a `git worktree add` worktree of it, each holding its
 * own copy of the hook runtime and the same routed doc.
 */
async function makeHookPair(
	t: test.TestContext
): Promise<{ main: string; worktree: string }> {
	const main = unionTempDir(t, "prism-hook-union-main-");
	const git = (cwd: string, args: string[]) =>
		execFileSync("git", args, { cwd, env: unionEnv(), stdio: "ignore" });
	git(main, ["init", "-q"]);
	git(main, ["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--allow-empty", "-m", "init"]);
	const worktree = path.join(unionTempDir(t, "prism-hook-union-wt-"), "wt");
	git(main, ["worktree", "add", "-q", worktree]);

	for (const root of [main, worktree]) {
		cpSync(path.join(scriptDirectory, "hooks"), path.join(root, "scripts/ai-skills/hooks"), {
			recursive: true,
		});
		await seedGateRepo(root);
	}

	return { main, worktree };
}

/** Replaces the worktree's `hook.mjs` with a stub that records its argv in the marker file, then runs `body`. */
function writeHookStub(worktree: string, body: string, { namesModule = true } = {}): void {
	const file = path.join(worktree, UNION_HOOK);
	mkdirSync(path.dirname(file), { recursive: true });
	writeFileSync(
		file,
		[
			namesModule ? "// stands in for a copy that imports ./lib/worktree-union.mjs" : "",
			`import { appendFileSync, readFileSync } from "node:fs";`,
			`readFileSync(0, "utf8");`,
			`appendFileSync(process.env.TEST_MARKER, process.argv.slice(2).join(" ") + "\\n");`,
			body,
			"",
		].join("\n")
	);
}

function runUnionHook(
	t: test.TestContext,
	entry: string,
	event: string | null,
	payload: Record<string, unknown>
): { stdout: string; stderr: string; marker: string[] } {
	const marker = path.join(unionTempDir(t, "prism-hook-union-marker-"), "marker");
	const result = spawnSync(
		process.execPath,
		[entry, "--tool=claude", ...(event === null ? [] : [`--event=${event}`])],
		{ input: JSON.stringify(payload), env: unionEnv({ TEST_MARKER: marker }), encoding: "utf8" }
	);
	assert.equal(result.status, 0, result.stderr);
	const lines = existsSync(marker)
		? readFileSync(marker, "utf8").split("\n").filter((line) => line !== "")
		: [];

	return { stdout: result.stdout, stderr: result.stderr, marker: lines };
}

for (const event of ["PreCompact", "PostCompact", "SessionStart"]) {
	test(`${event} in a worktree session runs only the worktree's copy of hook.mjs and writes its stdout through`, async (t) => {
		const { main, worktree } = await makeHookPair(t);
		writeHookStub(worktree, `process.stdout.write("WT-EVENT ${event}");`);
		const entry = path.join(main, UNION_HOOK);
		const payload = { session_id: "s1", hook_event_name: event, source: "compact", trigger: "auto" };

		const handed = runUnionHook(t, entry, event, { ...payload, cwd: worktree });
		assert.equal(handed.stdout, `WT-EVENT ${event}`);
		assert.equal(handed.marker.length, 1);

		const own = runUnionHook(t, entry, event, { ...payload, cwd: main });
		assert.doesNotMatch(own.stdout, /WT-EVENT/);
		assert.deepEqual(own.marker, []);
	});
}

test("a worktree copy of hook.mjs that exits non-zero on PreCompact leaves the event to main's own arm", async (t) => {
	const { main, worktree } = await makeHookPair(t);
	const entry = path.join(main, UNION_HOOK);
	const payload = { session_id: "s1", hook_event_name: "PreCompact", trigger: "auto" };
	const own = runUnionHook(t, entry, "PreCompact", { ...payload, cwd: main });
	assert.notEqual(own.stdout, "");

	writeHookStub(worktree, `process.stdout.write("WT-EVENT"); process.exitCode = 3;`);
	const fallback = runUnionHook(t, entry, "PreCompact", { ...payload, cwd: worktree });
	assert.equal(fallback.marker.length, 1);
	assert.doesNotMatch(fallback.stdout, /WT-EVENT/);
	assert.notEqual(fallback.stdout, "");
	assert.ok(fallback.stderr.includes(path.join(realpathSync.native(worktree), UNION_HOOK)), fallback.stderr);
});

test("PostCompact in a worktree session also runs main's own reset, so a copy that skips it leaves no read credit behind", async (t) => {
	const { main, worktree } = await makeHookPair(t);
	writeHookStub(worktree, `process.stdout.write("WT-EVENT");`);
	const common = execFileSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], {
		cwd: worktree,
		env: unionEnv(),
		encoding: "utf8",
	}).trim();
	const state = path.join(common, "architect-route-state.s1.json");
	writeFileSync(state, "{}");

	const entry = path.join(main, UNION_HOOK);
	const handed = runUnionHook(t, entry, "PostCompact", {
		session_id: "s1",
		hook_event_name: "PostCompact",
		trigger: "auto",
		cwd: worktree,
	});
	assert.equal(handed.marker.length, 1);
	assert.equal(handed.stdout, "WT-EVENT");
	assert.equal(existsSync(state), false, "main's read credit in the git common dir survived the compaction");
});

test("PostToolUse in a worktree session writes the worktree copy's announcement in place of main's, and no other field of it", async (t) => {
	const { main, worktree } = await makeHookPair(t);
	const entry = path.join(main, UNION_HOOK);
	const read = (session: string) => ({
		session_id: session,
		cwd: worktree,
		tool_name: "Read",
		tool_input: { file_path: path.join(worktree, "src", "index.ts") },
	});

	writeHookStub(
		worktree,
		`process.stdout.write(JSON.stringify({ systemMessage: "WT-SYSTEM", hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: "WT-NOTE" } }));`
	);
	const announced = runUnionHook(t, entry, null, read("s1"));
	assert.equal(announced.marker.length, 1);
	assert.match(announced.stdout, /WT-NOTE/);
	assert.doesNotMatch(announced.stdout, /WT-SYSTEM/);
	assert.doesNotMatch(announced.stdout, /spec-editing\.md/);

	writeHookStub(worktree, "");
	const silent = runUnionHook(t, entry, null, read("s2"));
	assert.equal(silent.marker.length, 1);
	assert.match(silent.stdout, /spec-editing\.md/);
	assert.doesNotMatch(silent.stdout, /WT-NOTE/);
});

test("PostToolUse in a worktree session shows the worktree copy's own announcement wording, with real copies on both sides", async (t) => {
	const { main, worktree } = await makeHookPair(t);
	const route = path.join(worktree, "scripts/ai-skills/hooks/architect-route.mjs");
	const original = readFileSync(route, "utf8");
	const reworded = original.replace('"Architect context for this path is unread: "', '"WT-PREFIX: "');
	assert.notEqual(reworded, original, "the announcement wording this case changes moved");
	writeFileSync(route, reworded);

	const run = runUnionHook(t, path.join(main, UNION_HOOK), null, {
		session_id: "s1",
		cwd: worktree,
		tool_name: "Read",
		tool_input: { file_path: path.join(worktree, "src", "index.ts") },
	});
	assert.match(run.stdout, /WT-PREFIX: .*spec-editing\.md/, run.stderr);
	assert.doesNotMatch(run.stdout, /Architect context for this path is unread/);
});

test("a full Read of the routed doc through main's hook.mjs clears the write gate in a worktree session, with real copies on both sides", async (t) => {
	const { main, worktree } = await makeHookPair(t);
	const entry = path.join(main, UNION_HOOK);
	const write = {
		session_id: "s1",
		cwd: worktree,
		tool_name: "Write",
		tool_input: { file_path: path.join(worktree, "src", "index.ts"), content: "x" },
	};

	const before = runUnionHook(t, entry, "PreToolUse", write);
	assert.match(denyReason(before.stdout || null) ?? "", /spec-editing\.md/, "the control write was not denied");

	runUnionHook(t, entry, null, {
		session_id: "s1",
		cwd: worktree,
		tool_name: "Read",
		tool_input: { file_path: path.join(worktree, ".prism", "architect", GATE_DOC) },
	});
	const after = runUnionHook(t, entry, "PreToolUse", write);
	assert.equal(after.stdout, "", after.stderr);
});

test("PostToolUse skips a worktree copy of hook.mjs whose text never names the union module", async (t) => {
	const { main, worktree } = await makeHookPair(t);
	const entry = path.join(main, UNION_HOOK);
	const payload = {
		session_id: "s1",
		cwd: worktree,
		tool_name: "Read",
		tool_input: { file_path: path.join(worktree, "src", "index.ts") },
	};

	writeHookStub(worktree, `process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: "WT-NOTE" } }));`, {
		namesModule: false,
	});
	const older = runUnionHook(t, entry, null, payload);
	assert.deepEqual(older.marker, []);
	assert.doesNotMatch(older.stdout, /WT-NOTE/);

	writeHookStub(worktree, "");
	assert.equal(runUnionHook(t, entry, null, { ...payload, session_id: "s2" }).marker.length, 1);
});

test("a worktree copy of hook.mjs that grants read credit main's would not still leaves main's write gate shut", async (t) => {
	const { main, worktree } = await makeHookPair(t);
	const copy = path.join(worktree, UNION_HOOK);
	const original = readFileSync(copy, "utf8");
	const altered = original.replace(
		'const isFullRead =\n\t\tkind === "read" &&',
		'const isFullRead =\n\t\t(kind === "read" || kind === "search") &&'
	);
	assert.notEqual(altered, original, "the credit rule this case alters moved");
	writeFileSync(copy, altered);

	const doc = path.join(worktree, ".prism", "architect", GATE_DOC);
	const grep = (session: string) => ({
		session_id: session,
		cwd: worktree,
		tool_name: "Grep",
		tool_input: { pattern: "constraints", path: doc },
	});
	const write = (session: string) => ({
		session_id: session,
		cwd: worktree,
		tool_name: "Write",
		tool_input: { file_path: path.join(worktree, "src", "index.ts"), content: "x" },
	});

	const entry = path.join(main, UNION_HOOK);
	runUnionHook(t, entry, null, grep("s1"));
	const gated = runUnionHook(t, entry, "PreToolUse", write("s1"));
	assert.match(denyReason(gated.stdout || null) ?? "", /spec-editing\.md/);

	runUnionHook(t, copy, null, grep("s2"));
	assert.equal(runUnionHook(t, copy, "PreToolUse", write("s2")).stdout, "", "the altered copy's credit bug is live");
});
