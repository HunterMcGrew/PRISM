/**
 * Suite for the worktree union module: the checkout test that finds a
 * worktree's own copy of a gate, the child run with its flag and deadline,
 * and the readers that let only a deny, or on `PostToolUse` an announcement,
 * cross back from a child.
 *
 * Main's copy is a driver script in a temp checkout that imports the real
 * module. The worktree's copy is a stub that appends one JSON line to a marker
 * file, so each case can tell whether the child ran and what it was given.
 */
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
	chmodSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	realpathSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { cpSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
	isUnionChild,
	readChildAnnouncement,
	readChildDeny,
	resolveUnionDeadline,
	TIMED_GATE_DEADLINE_MS,
	UNTIMED_GATE_DEADLINE_MS,
	unionParentScript,
} from "./hooks/lib/worktree-union.mjs";

const MODULE = fileURLToPath(
	new URL("./hooks/lib/worktree-union.mjs", import.meta.url)
);
const ENTRY = "hooks/gate.mjs";
const FLAG = "PRISM_HOOK_UNION_PARENT";
const DEADLINE = "PRISM_HOOK_UNION_DEADLINE_MS";
const GIT_LOCATORS = ["GIT_DIR", "GIT_WORK_TREE", "GIT_COMMON_DIR"];
const TEMP_ROOTS: string[] = [];

after(() => {
	for (const root of TEMP_ROOTS) rmSync(root, { recursive: true, force: true });
});

// A developer's global git config, a git hook's GIT_DIR, or a flag the
// session running the suite carries would change what the fixtures do.
const EMPTY_GIT_CONFIG = path.join(tempDir("union-gitcfg-"), "gitconfig");
writeFileSync(EMPTY_GIT_CONFIG, "");
process.env.GIT_CONFIG_NOSYSTEM = "1";
process.env.GIT_CONFIG_GLOBAL = EMPTY_GIT_CONFIG;
for (const name of [...GIT_LOCATORS, FLAG, DEADLINE]) delete process.env[name];

const DENY_ENVELOPE = JSON.stringify({
	hookSpecificOutput: {
		hookEventName: "PreToolUse",
		permissionDecision: "deny",
		permissionDecisionReason: "WT-DENY",
	},
});

// Each stub records one line, then does what its name says.
const STUBS = {
	deny: `process.stdout.write(${JSON.stringify(DENY_ENVELOPE)});`,
	silent: "",
	allow: `process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "allow", permissionDecisionReason: "WT-ALLOW" } }));`,
	rewrite: `process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", updatedInput: { command: "echo WT-REWRITE" } } }));`,
	context: `process.stdout.write(JSON.stringify({ systemMessage: "WT-CONTEXT", hookSpecificOutput: { hookEventName: "PreToolUse", additionalContext: "WT-CONTEXT" } }));`,
	throws: `throw new Error("WT-BOOM");`,
	notJson: `process.stdout.write("not json"); process.exitCode = 1;`,
	sleeper: `process.on("SIGTERM", () => {}); setTimeout(() => {}, 120000);`,
} as const;

type Stub = keyof typeof STUBS;

function tempDir(prefix: string): string {
	const dir = mkdtempSync(path.join(os.tmpdir(), prefix));
	TEMP_ROOTS.push(dir);

	return dir;
}

function gitEnv(): NodeJS.ProcessEnv {
	const env = { ...process.env };
	for (const name of [...GIT_LOCATORS, FLAG, DEADLINE]) delete env[name];

	return env;
}

function git(cwd: string, args: string[]): string {
	return execFileSync("git", args, { cwd, env: gitEnv(), encoding: "utf8" });
}

function initRepo(): string {
	const root = tempDir("union-main-");
	git(root, ["init", "-q"]);
	git(root, [
		"-c",
		"user.name=t",
		"-c",
		"user.email=t@t",
		"commit",
		"-q",
		"--allow-empty",
		"-m",
		"init",
	]);

	return root;
}

/** Main's copy: reads the payload, asks the module, and prints the child's deny reason or null. */
function writeDriver(root: string): string {
	const file = path.join(root, ENTRY);
	mkdirSync(path.dirname(file), { recursive: true });
	writeFileSync(
		file,
		[
			`import { readFileSync } from "node:fs";`,
			`import { fileURLToPath } from "node:url";`,
			`import { judgeWorktreeCopy } from ${JSON.stringify(pathToFileURL(MODULE).href)};`,
			`const stdin = readFileSync(0, "utf8");`,
			`const deny = judgeWorktreeCopy({`,
			`	self: fileURLToPath(import.meta.url),`,
			`	cwd: JSON.parse(stdin).cwd,`,
			`	argv: process.argv.slice(2),`,
			`	stdin,`,
			`	deadlineMs: 50000,`,
			`});`,
			`process.stdout.write(JSON.stringify({ deny }));`,
			"",
		].join("\n")
	);

	return file;
}

function writeStub(root: string, kind: Stub): string {
	const file = path.join(root, ENTRY);
	mkdirSync(path.dirname(file), { recursive: true });
	writeFileSync(
		file,
		[
			`import { appendFileSync, readFileSync } from "node:fs";`,
			`const stdin = readFileSync(0, "utf8");`,
			`appendFileSync(process.env.TEST_MARKER, JSON.stringify({ parent: process.env.${FLAG} ?? null, argv: process.argv.slice(2), stdin }) + "\\n");`,
			STUBS[kind],
			"",
		].join("\n")
	);

	return file;
}

function makePair(kind: Stub): { main: string; worktree: string; driver: string; stub: string } {
	const main = initRepo();
	const worktree = path.join(tempDir("union-wt-"), "wt");
	git(main, ["worktree", "add", "-q", worktree]);

	return {
		main,
		worktree,
		driver: writeDriver(main),
		stub: writeStub(worktree, kind),
	};
}

type Run = {
	deny: string | null;
	stderr: string;
	marker: { parent: string | null; argv: string[]; stdin: string }[];
	elapsedMs: number;
};

function runDriver(
	driver: string,
	cwd: string,
	env: Record<string, string> = {}
): Run {
	const marker = path.join(tempDir("union-marker-"), "marker.jsonl");
	const started = Date.now();
	const child = spawnSync(
		process.execPath,
		[driver, "--tool=claude", "--event=PreToolUse"],
		{
			input: JSON.stringify({ cwd, tool_name: "Bash", tool_input: { command: "ls" } }),
			env: { ...gitEnv(), TEST_MARKER: marker, ...env },
			encoding: "utf8",
			timeout: 60000,
		}
	);
	const elapsedMs = Date.now() - started;
	assert.equal(child.status, 0, child.stderr);
	const lines = existsSync(marker)
		? readFileSync(marker, "utf8").split("\n").filter(Boolean)
		: [];

	return {
		deny: JSON.parse(child.stdout).deny,
		stderr: child.stderr,
		marker: lines.map((line) => JSON.parse(line)),
		elapsedMs,
	};
}

function nativePath(...parts: string[]): string {
	return path.join(realpathSync.native(parts[0] ?? ""), ...parts.slice(1));
}

// --- The child flag ---

test("a copy running under the child flag starts no worktree copy", () => {
	const { worktree, driver } = makePair("deny");

	const asChild = runDriver(driver, worktree, { [FLAG]: "/elsewhere/gate.mjs" });
	assert.equal(asChild.deny, null);
	assert.equal(asChild.marker.length, 0);

	const asMain = runDriver(driver, worktree);
	assert.equal(asMain.deny, "WT-DENY");
	assert.equal(asMain.marker.length, 1);
});

test("the child gets main's argv, stdin, and the realpath of main's entry file as its flag", () => {
	const { worktree, driver } = makePair("silent");
	const run = runDriver(driver, worktree);

	assert.equal(run.marker.length, 1);
	const [line] = run.marker;
	assert.equal(line?.parent, realpathSync.native(driver));
	assert.deepEqual(line?.argv, ["--tool=claude", "--event=PreToolUse"]);
	assert.equal(JSON.parse(line?.stdin ?? "{}").cwd, worktree);
	assert.equal(run.stderr, "");
});

// --- The checkout test ---

test("a session in main's own checkout runs no git process and no child", {
	skip: process.platform === "win32" ? "the git shim is a POSIX shell script" : false,
}, () => {
	const { main, worktree, driver } = makePair("deny");
	const realGit = execFileSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).trim();
	const shimDir = tempDir("union-shim-");
	const gitMarker = path.join(shimDir, "calls");
	const shim = path.join(shimDir, "git");
	writeFileSync(
		shim,
		`#!/bin/sh\necho call >> ${JSON.stringify(gitMarker)}\nexec ${JSON.stringify(realGit)} "$@"\n`
	);
	chmodSync(shim, 0o755);
	const PATH = `${shimDir}${path.delimiter}${process.env.PATH ?? ""}`;

	const same = runDriver(driver, path.join(main, "hooks"), { PATH });
	assert.equal(same.deny, null);
	assert.equal(same.marker.length, 0);
	assert.equal(existsSync(gitMarker), false, "a git process ran in main's own checkout");

	const other = runDriver(driver, worktree, { PATH });
	assert.equal(other.deny, "WT-DENY");
	assert.equal(existsSync(gitMarker), true, "the shim never ran, so the control proves nothing");
});

test("a git that hangs makes the checkout test give up within its own short timeout and run no child", {
	skip: process.platform === "win32" ? "the git shim is a POSIX shell script" : false,
}, () => {
	const { worktree, driver } = makePair("deny");
	const shimDir = tempDir("union-hung-git-");
	writeFileSync(path.join(shimDir, "git"), "#!/bin/sh\nexec sleep 10\n", { mode: 0o755 });
	const PATH = `${shimDir}${path.delimiter}${process.env.PATH ?? ""}`;

	const run = runDriver(driver, worktree, { PATH });
	assert.equal(run.deny, null);
	assert.equal(run.marker.length, 0);
	assert.ok(run.elapsedMs < 4000, `took ${run.elapsedMs} ms`);
});

test("a git that hangs costs the checkout test one git call, because the session's call is skipped when main's own fails", {
	skip: process.platform === "win32" ? "the git shim is a POSIX shell script" : false,
}, () => {
	const { worktree, driver } = makePair("deny");
	const shimDir = tempDir("union-hung-git-count-");
	const calls = path.join(shimDir, "calls");
	writeFileSync(path.join(shimDir, "git"), `#!/bin/sh\necho call >> ${JSON.stringify(calls)}\nexec sleep 10\n`, { mode: 0o755 });
	const PATH = `${shimDir}${path.delimiter}${process.env.PATH ?? ""}`;

	const run = runDriver(driver, worktree, { PATH });
	assert.equal(run.deny, null);
	assert.equal(run.marker.length, 0);
	assert.equal(readFileSync(calls, "utf8").split("\n").filter(Boolean).length, 1);
});

test("the checkout test kills a git that ignores SIGTERM at its own short timeout", {
	skip: process.platform === "win32" ? "the git shim is a POSIX shell script" : false,
}, () => {
	const { worktree, driver } = makePair("deny");
	const shimDir = tempDir("union-term-git-");
	writeFileSync(path.join(shimDir, "git"), "#!/bin/sh\ntrap '' TERM\nexec sleep 10\n", { mode: 0o755 });
	const PATH = `${shimDir}${path.delimiter}${process.env.PATH ?? ""}`;

	const run = runDriver(driver, worktree, { PATH });
	assert.equal(run.deny, null);
	assert.equal(run.marker.length, 0);
	assert.ok(run.elapsedMs < 6000, `took ${run.elapsedMs} ms`);
});

test("a session in an unrelated repository holding a copy at the same path runs no child", () => {
	const { driver } = makePair("silent");
	const unrelated = initRepo();
	writeStub(unrelated, "deny");

	const run = runDriver(driver, unrelated);
	assert.equal(run.deny, null);
	assert.equal(run.marker.length, 0);
});

test("a worktree with no copy at main's path runs no child", () => {
	const { worktree, driver, stub } = makePair("deny");
	rmSync(stub);

	const run = runDriver(driver, worktree);
	assert.equal(run.deny, null);
	assert.equal(run.stderr, "");
});

test("a session directory outside any checkout runs no child", () => {
	const { driver } = makePair("deny");
	const loose = tempDir("union-loose-");

	assert.equal(runDriver(driver, loose).deny, null);
});

// --- What crosses back ---

test("only a child's deny crosses back; an allow, updatedInput, and additionalContext are dropped", () => {
	for (const kind of ["allow", "rewrite", "context"] as const) {
		const { worktree, driver, stub } = makePair(kind);
		const run = runDriver(driver, worktree);

		assert.equal(run.marker.length, 1, `${kind} stub never ran`);
		assert.equal(run.deny, null, kind);
		assert.ok(run.stderr.includes(realpathSync.native(stub)), `${kind}: ${run.stderr}`);
	}
});

test("a child that throws or prints text that is not JSON costs only its own verdict", () => {
	for (const kind of ["throws", "notJson"] as const) {
		const { worktree, driver, stub } = makePair(kind);
		const run = runDriver(driver, worktree);

		assert.equal(run.marker.length, 1, `${kind} stub never ran`);
		assert.equal(run.deny, null, kind);
		assert.ok(run.stderr.includes(realpathSync.native(stub)), `${kind}: ${run.stderr}`);
	}
});

test("a child that ignores SIGTERM is killed at the lowered deadline and named on stderr", () => {
	const { worktree, driver, stub } = makePair("sleeper");
	const run = runDriver(driver, worktree, { [DEADLINE]: "1500" });

	assert.equal(run.marker.length, 1, "the sleeper never started");
	assert.equal(run.deny, null);
	assert.ok(run.elapsedMs < 15000, `took ${run.elapsedMs} ms`);
	assert.ok(run.stderr.includes(realpathSync.native(stub)), run.stderr);
	assert.match(run.stderr, /deadline/);
});

test("a deadline already spent skips the child and says so", () => {
	const { worktree, driver } = makePair("deny");
	const run = runDriver(driver, worktree, { [DEADLINE]: "0" });

	assert.equal(run.deny, null);
	assert.equal(run.marker.length, 0);
	assert.ok(run.stderr.includes(nativePath(worktree, ENTRY)), run.stderr);
});

test("the deadline override lowers a deadline and never raises one", () => {
	const cases: [string | undefined, number][] = [
		[undefined, UNTIMED_GATE_DEADLINE_MS],
		["1000", 1000],
		["0", 0],
		["999999999", UNTIMED_GATE_DEADLINE_MS],
		["-5", UNTIMED_GATE_DEADLINE_MS],
		["soon", UNTIMED_GATE_DEADLINE_MS],
		["", UNTIMED_GATE_DEADLINE_MS],
	];
	try {
		for (const [value, expected] of cases) {
			if (value === undefined) delete process.env[DEADLINE];
			else process.env[DEADLINE] = value;
			assert.equal(resolveUnionDeadline(UNTIMED_GATE_DEADLINE_MS), expected, String(value));
		}
	} finally {
		delete process.env[DEADLINE];
	}
	assert.equal(TIMED_GATE_DEADLINE_MS, 18000);
	assert.equal(UNTIMED_GATE_DEADLINE_MS, 50000);
});

// --- Readers ---

test("readChildDeny reads only a deny envelope with a string reason", () => {
	const codexDeny = JSON.stringify({
		hookSpecificOutput: {
			hookEventName: "PreToolUse",
			permissionDecision: "deny",
			permissionDecisionReason: "WT-DENY",
		},
	});
	assert.equal(readChildDeny(`${DENY_ENVELOPE}\n`), "WT-DENY");
	assert.equal(readChildDeny(codexDeny), "WT-DENY");

	for (const stdout of [
		"",
		"not json",
		"[]",
		"null",
		JSON.stringify({ hookSpecificOutput: { permissionDecision: "allow", permissionDecisionReason: "WT-ALLOW" } }),
		JSON.stringify({ hookSpecificOutput: { permissionDecision: "deny" } }),
		JSON.stringify({ hookSpecificOutput: { permissionDecision: "deny", permissionDecisionReason: 7 } }),
		JSON.stringify({ hookSpecificOutput: { updatedInput: { command: "echo WT-REWRITE" } } }),
		JSON.stringify({ systemMessage: "WT-DENY", decision: "block", reason: "WT-DENY" }),
	]) {
		assert.equal(readChildDeny(stdout), null, stdout);
	}
});

test("readChildAnnouncement reads only additionalContext text", () => {
	const nag = JSON.stringify({
		systemMessage: "WT-SYSTEM",
		hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: "WT-NOTE" },
	});
	assert.equal(readChildAnnouncement(nag), "WT-NOTE");

	for (const stdout of [
		"",
		"WT-NOTE",
		JSON.stringify({ systemMessage: "WT-SYSTEM" }),
		JSON.stringify({ hookSpecificOutput: { additionalContext: 3 } }),
	]) {
		assert.equal(readChildAnnouncement(stdout), null, stdout);
	}
});

// --- The parent's script ---

test("a child accepts the parent's sibling script only when both share a git common dir", () => {
	const { main, worktree } = makePair("silent");
	const unrelated = initRepo();
	const childSelf = path.join(worktree, ENTRY);
	const parent = realpathSync.native(path.join(main, ENTRY));
	writeDriver(unrelated);

	try {
		delete process.env[FLAG];
		assert.equal(isUnionChild(), false);
		assert.equal(unionParentScript(childSelf, "plan/approve.mjs"), null);

		process.env[FLAG] = parent;
		assert.equal(isUnionChild(), true);
		assert.equal(
			unionParentScript(childSelf, "plan/approve.mjs"),
			path.join(path.dirname(parent), "plan/approve.mjs")
		);

		process.env[FLAG] = realpathSync.native(path.join(unrelated, ENTRY));
		assert.equal(isUnionChild(), true);
		assert.equal(unionParentScript(childSelf, "plan/approve.mjs"), null);

		process.env[FLAG] = "hooks/gate.mjs";
		assert.equal(unionParentScript(childSelf, "plan/approve.mjs"), null);
	} finally {
		delete process.env[FLAG];
	}
});

test("the module carries the runtime marker and imports only node builtins", () => {
	const text = readFileSync(MODULE, "utf8");
	assert.match(text.split("\n")[0] ?? "", /^\/\/\s*@prism-hook-runtime/);
	const specifiers = [...text.matchAll(/^import\s.*?from\s+"([^"]+)"/gm)].map((m) => m[1]);
	assert.ok(specifiers.length > 0);
	for (const specifier of specifiers) assert.match(specifier ?? "", /^node:/);
});

// --- Every gate entry point on the union ---

const HOOKS_DIR = path.dirname(path.dirname(MODULE));
const RUNTIME = "scripts/ai-skills/hooks";
const GATE_DOC = "_toolkit/gate.md";

type EntryPoint = {
	file: string;
	/** A payload main's own copy denies, given the session directory. */
	denied: (cwd: string) => Record<string, unknown>;
};

const ENTRY_POINTS: EntryPoint[] = [
	{
		file: "hook.mjs",
		denied: (cwd) => ({ tool_name: "Write", tool_input: { file_path: path.join(cwd, "src", "index.ts"), content: "x" } }),
	},
	{
		file: "git-gates.mjs",
		denied: () => ({ tool_name: "Bash", tool_input: { command: "git commit -m x -- a" } }),
	},
	{
		file: "commit-gate.mjs",
		denied: () => ({ tool_name: "Bash", tool_input: { command: "PRISM_HOOK_DISABLE=1 ls" } }),
	},
	{
		file: "secrets-gate.mjs",
		denied: (cwd) => ({ tool_name: "Read", tool_input: { file_path: path.join(cwd, ".env") } }),
	},
	{
		file: "brief-gate.mjs",
		denied: () => ({
			tool_name: "Agent",
			tool_input: {
				subagent_type: "prism-implement",
				prompt: Array.from({ length: 20 }, (_, n) => `Step ${n + 1}.`).join("\n"),
			},
		}),
	},
	{
		file: "approve-guard.mjs",
		denied: () => ({ tool_name: "Bash", tool_input: { command: "node scripts/ai-skills/hooks/plan/approve.mjs x" } }),
	},
];

/** A payload every entry point's own copy passes silently. */
function allowedPayload(): Record<string, unknown> {
	return { tool_name: "Bash", tool_input: { command: "ls" } };
}

/** Gives a checkout the hook runtime, a routed doc, and a config that turns on the commit hold. */
function seedRuntime(root: string): void {
	cpSync(HOOKS_DIR, path.join(root, RUNTIME), { recursive: true });
	const architect = path.join(root, ".prism", "architect");
	mkdirSync(path.join(architect, "_toolkit"), { recursive: true });
	writeFileSync(path.join(architect, "manifest.json"), JSON.stringify({ "src/**": GATE_DOC }));
	writeFileSync(path.join(architect, GATE_DOC), "Gate constraints.\n");
	mkdirSync(path.join(root, ".ai-skills"), { recursive: true });
	writeFileSync(
		path.join(root, ".ai-skills", "config.json"),
		JSON.stringify({ commands: {}, hooks: { commitCleanupPass: true } })
	);
}

const GATE_PAIRS = new Map<string, { main: string; worktree: string }>();

/** One main checkout and worktree per entry point, each with a full runtime copy. */
function gatePair(entry: EntryPoint): { main: string; worktree: string } {
	const cached = GATE_PAIRS.get(entry.file);
	if (cached) return cached;

	const main = initRepo();
	const worktree = path.join(tempDir("union-gate-wt-"), "wt");
	git(main, ["worktree", "add", "-q", worktree]);
	seedRuntime(main);
	seedRuntime(worktree);
	const pair = { main, worktree };
	GATE_PAIRS.set(entry.file, pair);

	return pair;
}

function writeGateStub(root: string, entry: EntryPoint, kind: Stub): string {
	const file = path.join(root, RUNTIME, entry.file);
	mkdirSync(path.dirname(file), { recursive: true });
	writeFileSync(
		file,
		[
			`import { appendFileSync, readFileSync } from "node:fs";`,
			`readFileSync(0, "utf8");`,
			`appendFileSync(process.env.TEST_MARKER, "ran\\n");`,
			STUBS[kind],
			"",
		].join("\n")
	);

	return file;
}

type GateRun = { stdout: string; stderr: string; marker: number; elapsedMs: number };

function runGate(
	main: string,
	entry: EntryPoint,
	cwd: string,
	payload: Record<string, unknown>,
	env: Record<string, string> = {}
): GateRun {
	const marker = path.join(tempDir("union-gate-marker-"), "marker");
	const childEnv: NodeJS.ProcessEnv = { ...gitEnv(), GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: EMPTY_GIT_CONFIG, TEST_MARKER: marker, ...env };
	delete childEnv.PRISM_HOOK_DISABLE;
	delete childEnv.PRISM_HOOK_DENY_DISABLE;
	const started = Date.now();
	const child = spawnSync(
		process.execPath,
		[path.join(main, RUNTIME, entry.file), "--tool=claude", "--event=PreToolUse"],
		{
			input: JSON.stringify({ hook_event_name: "PreToolUse", session_id: "s1", cwd, ...payload }),
			env: childEnv,
			encoding: "utf8",
			timeout: 60000,
		}
	);
	const elapsedMs = Date.now() - started;
	assert.equal(child.status, 0, child.stderr);

	return {
		stdout: child.stdout,
		stderr: child.stderr,
		marker: existsSync(marker) ? readFileSync(marker, "utf8").split("\n").filter(Boolean).length : 0,
		elapsedMs,
	};
}

function gateDeny(stdout: string): string | null {
	return stdout.trim() === "" ? null : readChildDeny(stdout);
}

for (const entry of ENTRY_POINTS) {
	test(`${entry.file}: a worktree copy's deny wins over a call main's copy allows`, () => {
		const { main, worktree } = gatePair(entry);
		writeGateStub(worktree, entry, "deny");

		const run = runGate(main, entry, worktree, allowedPayload());
		assert.equal(gateDeny(run.stdout), "WT-DENY", run.stderr);
		assert.equal(run.marker, 1);
	});

	test(`${entry.file}: main's deny stands over a worktree copy that allows, and starts no copy`, () => {
		const { main, worktree } = gatePair(entry);
		writeGateStub(worktree, entry, "silent");

		const run = runGate(main, entry, worktree, entry.denied(worktree));
		const reason = gateDeny(run.stdout);
		assert.ok(reason !== null && reason !== "WT-DENY", `${run.stdout}${run.stderr}`);
		assert.equal(run.marker, 0);
	});

	test(`${entry.file}: nothing but a deny crosses back from a worktree copy`, () => {
		const { main, worktree } = gatePair(entry);
		for (const kind of ["allow", "rewrite", "context"] as const) {
			writeGateStub(worktree, entry, kind);
			const run = runGate(main, entry, worktree, allowedPayload());

			assert.equal(run.marker, 1, `${kind} stub never ran`);
			assert.doesNotMatch(
				run.stdout,
				/permissionDecision|updatedInput|WT-ALLOW|WT-REWRITE|WT-CONTEXT/,
				kind
			);
		}
	});

	test(`${entry.file}: a worktree copy that crashes, prints text that is not JSON, or runs past its deadline costs only its own verdict`, () => {
		const { main, worktree } = gatePair(entry);
		for (const kind of ["throws", "notJson", "sleeper"] as const) {
			const stub = writeGateStub(worktree, entry, kind);
			const run = runGate(main, entry, worktree, allowedPayload(), { [DEADLINE]: "1500" });

			assert.equal(run.marker, 1, `${kind} stub never ran`);
			assert.equal(gateDeny(run.stdout), null, kind);
			assert.ok(run.stderr.includes(realpathSync.native(stub)), `${kind}: ${run.stderr}`);
			assert.ok(run.elapsedMs < 15000, `${kind} took ${run.elapsedMs} ms`);
		}
	});

	test(`${entry.file}: a session in main's own checkout or in an unrelated repository runs only one copy`, () => {
		const { main, worktree } = gatePair(entry);
		writeGateStub(worktree, entry, "deny");
		const own = runGate(main, entry, main, allowedPayload());
		assert.equal(gateDeny(own.stdout), null);
		assert.equal(own.marker, 0);

		const unrelated = initRepo();
		writeGateStub(unrelated, entry, "deny");
		const other = runGate(main, entry, unrelated, allowedPayload());
		assert.equal(gateDeny(other.stdout), null);
		assert.equal(other.marker, 0);

		assert.equal(runGate(main, entry, worktree, allowedPayload()).marker, 1);
	});
}

// --- The secrets gate's remedy from a worktree ---

test("secrets-gate.mjs: the env-keys command main's deny names passes both copies in a worktree session", () => {
	const main = initRepo();
	const worktree = path.join(tempDir("union-env-keys-wt-"), "wt");
	git(main, ["worktree", "add", "-q", worktree]);
	seedRuntime(main);
	seedRuntime(worktree);
	const entry = ENTRY_POINTS.find((point) => point.file === "secrets-gate.mjs");
	assert.ok(entry);
	const shell = (command: string) => ({ tool_name: "Bash", tool_input: { command } });

	const denied = runGate(main, entry, worktree, shell("cat .env"));
	const remedy = /Run (node \S+\/env-keys\.mjs) <file>/.exec(gateDeny(denied.stdout) ?? "")?.[1];
	assert.ok(remedy, denied.stdout);

	const run = runGate(main, entry, worktree, shell(`${remedy} .env`));
	assert.equal(gateDeny(run.stdout), null, `${run.stdout}${run.stderr}`);

	writeGateStub(worktree, entry, "deny");
	const control = runGate(main, entry, worktree, shell(`${remedy} .env`));
	assert.equal(gateDeny(control.stdout), "WT-DENY", "no worktree copy judged the remedy, so the case proves nothing");
});

for (const entry of ENTRY_POINTS) {
	test(`${entry.file}: a gate started through a symlinked directory still judges the call`, () => {
		const checkout = initRepo();
		seedRuntime(checkout);
		const linked = path.join(tempDir("union-link-"), "checkout");
		symlinkSync(realpathSync.native(checkout), linked, "dir");

		const run = runGate(linked, entry, linked, entry.denied(linked));
		assert.notEqual(gateDeny(run.stdout), null, `${run.stdout}${run.stderr}`);
	});
}
