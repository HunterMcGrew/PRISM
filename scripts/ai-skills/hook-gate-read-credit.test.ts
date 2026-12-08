/**
 * The write gate's read-credit contract under conditions the main gate suite
 * does not reach: a tool batch that runs its hook processes at once, a command
 * that changes directory before it reads or writes, text a command reads on
 * stdin through a heredoc, and a remedy run inside a nested worktree.
 *
 * It imports nothing the gate added for these cases, so it also runs against
 * an older `hooks/` tree and shows which rows that tree fails.
 */
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFile, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";
import assert from "node:assert/strict";

import * as architectRoute from "./hooks/architect-route.mjs";

const { loadRouteState, saveRouteState } = architectRoute;
import { runPostToolUseArm, runPreToolUseArm } from "./hooks/hook.mjs";
import { HARNESSES } from "./hooks/harnesses.mjs";

const entryPoint = path.join(
	path.dirname(fileURLToPath(import.meta.url)),
	"hooks",
	"hook.mjs"
);

const GATE_DOC = "_toolkit/spec-editing.md";

async function withGateRepo<T>(build: (repoRoot: string) => Promise<T>): Promise<T> {
	const repoRoot = await fs.mkdtemp(path.join(os.tmpdir(), "prism-read-credit-"));
	try {
		const architectDir = path.join(repoRoot, ".prism", "architect");
		await fs.mkdir(path.join(architectDir, "_toolkit"), { recursive: true });
		await fs.mkdir(path.join(repoRoot, "src"), { recursive: true });
		await fs.writeFile(
			path.join(architectDir, "manifest.json"),
			JSON.stringify({ "src/**": GATE_DOC })
		);
		await fs.writeFile(path.join(architectDir, GATE_DOC), "Spec editing constraints.\n");
		return await build(repoRoot);
	} finally {
		await fs.rm(repoRoot, { force: true, recursive: true });
	}
}

function shellPayload(repoRoot: string, command: string, cwd = repoRoot): string {
	return JSON.stringify({
		session_id: "session-1",
		cwd,
		tool_name: "Bash",
		tool_input: { command },
	});
}

async function runGate(repoRoot: string, command: string, cwd = repoRoot): Promise<string | null> {
	const result = await runPreToolUseArm(
		"claude",
		HARNESSES.claude,
		shellPayload(repoRoot, command, cwd)
	);
	return result === null
		? null
		: JSON.parse(result).hookSpecificOutput.permissionDecisionReason;
}

async function runRead(repoRoot: string, command: string, cwd = repoRoot): Promise<string[]> {
	await runPostToolUseArm("claude", HARNESSES.claude, shellPayload(repoRoot, command, cwd));
	return (await loadRouteState(repoRoot, "session-1")).read.map((entry) => entry.doc);
}

function spawnPostToolUse(stdin: string): Promise<void> {
	return new Promise((resolve, reject) => {
		const child = spawn(process.execPath, [entryPoint, "--tool=claude"]);
		child.on("error", reject);
		child.on("close", () => resolve());
		child.stdin.end(stdin);
	});
}

// --- Concurrent reads ---

test("reads a tool batch runs at once are all credited", async () => {
	await withGateRepo(async (repoRoot) => {
		const docs = Array.from({ length: 8 }, (_, index) => `_toolkit/doc-${index}.md`);
		for (const doc of docs) {
			await fs.writeFile(path.join(repoRoot, ".prism", "architect", doc), `${doc}\n`);
		}

		await Promise.all(
			docs.map((doc) => spawnPostToolUse(shellPayload(repoRoot, `cat .prism/architect/${doc}`)))
		);

		const { read } = await loadRouteState(repoRoot, "session-1");
		assert.deepEqual(read.map((entry) => entry.doc).sort(), [...docs].sort());
	});
});

test("a stale lock that cannot be removed ends the wait instead of spinning", { timeout: 5000 }, async () => {
	await withGateRepo(async (repoRoot) => {
		const lockPath = path.join(repoRoot, ".prism", "architect-route-state.session-1.json.lock");
		await fs.writeFile(lockPath, "");
		const anHourAgo = new Date(Date.now() - 60 * 60 * 1000);
		await fs.utimes(lockPath, anHourAgo, anHourAgo);

		const started = Date.now();
		const result = await architectRoute.withRouteStateLock(repoRoot, "session-1", async () => "ran");
		assert.equal(result, "ran", "the update runs unlocked");
		assert.ok(Date.now() - started < 1000, "it returns without waiting out the deadline");
	});
});

test("a stale lock directory is taken over, and a held one is waited out", async () => {
	await withGateRepo(async (repoRoot) => {
		const lockPath = path.join(repoRoot, ".prism", "architect-route-state.session-1.json.lock");
		await fs.mkdir(lockPath);
		const anHourAgo = new Date(Date.now() - 60 * 60 * 1000);
		await fs.utimes(lockPath, anHourAgo, anHourAgo);

		await architectRoute.withRouteStateLock(repoRoot, "session-1", async () => {
			await assert.doesNotReject(fs.stat(lockPath), "the update holds a fresh lock");
		});
		await assert.rejects(fs.stat(lockPath), "the lock is released afterwards");

		await fs.mkdir(lockPath);
		const started = Date.now();
		assert.equal(
			await architectRoute.withRouteStateLock(repoRoot, "session-1", async () => "ran"),
			"ran"
		);
		assert.ok(Date.now() - started >= 1500, "a live lock is waited on before running unlocked");
	});
});

test("a lock directory left by a killed hook is pruned with the old state files", async () => {
	await withGateRepo(async (repoRoot) => {
		const orphan = path.join(repoRoot, ".prism", "architect-route-state.old.json.lock");
		await fs.mkdir(orphan);
		const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
		await fs.utimes(orphan, twoDaysAgo, twoDaysAgo);

		await saveRouteState(repoRoot, "session-1", { read: [], announced: [] });

		await assert.rejects(fs.stat(orphan));
	});
});

// --- A literal cd ---

test("a cat behind a cd credits the doc it reads from the new directory", async () => {
	await withGateRepo(async (repoRoot) => {
		const read = await runRead(
			repoRoot,
			`cd ${repoRoot.split(path.sep).join("/")} && cat .prism/architect/${GATE_DOC}`,
			path.join(repoRoot, "src")
		);
		assert.deepEqual(read, [GATE_DOC]);
	});
});

test("literal cd form `cd -- <dir>` before a cat credits the doc it reads from <dir>", async () => {
	await withGateRepo(async (repoRoot) => {
		const read = await runRead(
			repoRoot,
			`cd -- ${repoRoot.split(path.sep).join("/")} && cat .prism/architect/${GATE_DOC}`,
			path.join(repoRoot, "src")
		);
		assert.deepEqual(read, [GATE_DOC]);
	});
});

test("literal cd form with a redirect or a brace group before a cat earns no credit, because it fails the read-safe class", async () => {
	await withGateRepo(async (repoRoot) => {
		const root = repoRoot.split(path.sep).join("/");
		for (const command of [
			`cd ${root} 2>/dev/null && cat .prism/architect/${GATE_DOC}`,
			`{ cd ${root} } && cat .prism/architect/${GATE_DOC}`,
		]) {
			assert.deepEqual(await runRead(repoRoot, command, path.join(repoRoot, "src")), [], command);
		}
	});
});

test("a cat behind a cd resolves its operand inside the cd target, not the starting directory", async () => {
	await withGateRepo(async (repoRoot) => {
		assert.deepEqual(await runRead(repoRoot, `cd src && cat .prism/architect/${GATE_DOC}`), []);
		assert.deepEqual(await runRead(repoRoot, `cd src; cat .prism/architect/${GATE_DOC}`), []);
	});
});

test("a cd whose target the hook cannot know credits nothing after it", async () => {
	await withGateRepo(async (repoRoot) => {
		for (const command of [
			`cd - && cat .prism/architect/${GATE_DOC}`,
			`cd && cat .prism/architect/${GATE_DOC}`,
			`cd ~/repo && cat .prism/architect/${GATE_DOC}`,
			`cd missing/.. && cat .prism/architect/${GATE_DOC}`,
			`cd missing && cd .. && cat .prism/architect/${GATE_DOC}`,
			`cd missing; cd ..; cat .prism/architect/${GATE_DOC}`,
			`cd a/b && cd ../.. && cat .prism/architect/${GATE_DOC}`,
			`cd missing && cat ../.prism/architect/${GATE_DOC}`,
			`cd missing; cat ../.prism/architect/${GATE_DOC}`,
		]) {
			assert.deepEqual(await runRead(repoRoot, command), [], command);
		}
	});
});

test("a cd up to a parent credits the doc it reads from there", async () => {
	await withGateRepo(async (repoRoot) => {
		const read = await runRead(
			repoRoot,
			`cd .. && cat .prism/architect/${GATE_DOC}`,
			path.join(repoRoot, "src")
		);
		assert.deepEqual(read, [GATE_DOC]);

		const nested = path.join(repoRoot, "src", "deep");
		await fs.mkdir(nested);
		assert.deepEqual(
			await runRead(repoRoot, `cd .. && cd .. && cat .prism/architect/${GATE_DOC}`, nested),
			[GATE_DOC],
			"two leading steps up still credit"
		);
	});
});

test("a cd behind a subshell, a brace group, pushd, builtin, or command still moves the write", async () => {
	await withGateRepo(async (repoRoot) => {
		for (const command of [
			"(cd src && tee index.ts)",
			"{ cd src && tee index.ts; }",
			"pushd src && tee index.ts",
			"builtin cd src && tee index.ts",
			"command cd src && tee index.ts",
		]) {
			assert.match((await runGate(repoRoot, command)) ?? "", /src\/index\.ts/, command);
		}
	});
});

test("a write reached through a cd is denied like the same write spelled from the root", async () => {
	await withGateRepo(async (repoRoot) => {
		assert.match((await runGate(repoRoot, "tee src/index.ts")) ?? "", /src\/index\.ts/);

		for (const command of ["cd src && tee index.ts", "cd src; rm index.ts", "cd src/ && cd . && tee index.ts"]) {
			assert.match((await runGate(repoRoot, command)) ?? "", /src\/index\.ts/, command);
		}
	});
});

test("a read-only command run from inside a routed directory is not gated on its own command words", async () => {
	await withGateRepo(async (repoRoot) => {
		const routedCwd = path.join(repoRoot, "src");
		assert.equal(await runGate(repoRoot, "cat index.ts", routedCwd), null);
		assert.equal(await runGate(repoRoot, "grep -rn foo .", routedCwd), null);
		assert.match(
			(await runGate(repoRoot, "tee index.ts", routedCwd)) ?? "",
			/spec-editing\.md/,
			"a write from the same directory still gates"
		);
	});
});

test("a read behind a cd stays exempt from the gate", async () => {
	await withGateRepo(async (repoRoot) => {
		assert.equal(await runGate(repoRoot, "cd src && cat index.ts"), null);
		assert.equal(await runGate(repoRoot, "cd src && grep -n foo index.ts"), null);
	});
});

// --- Heredoc text on stdin ---

test("comment text a gh call reads on stdin is not read as paths", async () => {
	await withGateRepo(async (repoRoot) => {
		const command =
			"gh api -X PATCH repos/o/r/issues/comments/6989296224 --input - <<'EOF'\n" +
			'{"body": "Moved the check out of src/index.ts and into src"}\n' +
			"EOF";
		assert.equal(await runGate(repoRoot, command), null);

		const viaCat = "cat > /tmp/body.md <<'EOF'\nTouches src/index.ts.\nEOF";
		assert.equal(await runGate(repoRoot, viaCat), null);
	});
});

test("heredoc text something runs, or pipes on to something that runs it, is still read as paths", async () => {
	await withGateRepo(async (repoRoot) => {
		for (const command of [
			"bash <<'EOF'\nrm src/index.ts\nEOF",
			"cat <<'EOF' | sh\nrm src/index.ts\nEOF",
			"cat <<EOF\n$(rm src/index.ts)\nEOF",
			"<<'EOF' cat\nsrc/index.ts\nEOF",
			"tee <<'EOF' >(bash)\nrm src/index.ts\nEOF",
			"cat <<'EOF' > >(sh)\nrm src/index.ts\nEOF",
			"tee >(sh) <<'EOF'\nrm src/index.ts\nEOF",
			"cat > /tmp/x.sh <<'EOF'\nrm src/index.ts\nEOF\nsh /tmp/x.sh",
		]) {
			assert.match((await runGate(repoRoot, command)) ?? "", /src\/index\.ts/, command);
		}
	});
});

test("a here-string or a comment opens no heredoc that could hide a later command", async () => {
	await withGateRepo(async (repoRoot) => {
		for (const command of [
			"cat <<<EOF\ntee src/index.ts\nEOF",
			"cat # <<EOF\ntee src/index.ts\nEOF",
			'gh api x <<< "$J"\ntee src/index.ts',
		]) {
			assert.match((await runGate(repoRoot, command)) ?? "", /src\/index\.ts/, command);
		}
	});
});

test("a path on a data reader's own command line still gates", async () => {
	await withGateRepo(async (repoRoot) => {
		for (const command of [
			"tee src/index.ts <<'EOF'\nhello\nEOF",
			"cat > src/index.ts <<'EOF'\nhello\nEOF",
		]) {
			assert.match((await runGate(repoRoot, command)) ?? "", /src\/index\.ts/, command);
		}
	});
});

// --- A nested worktree ---

const NESTED_WORKTREE = ".claude/worktrees/w";

/**
 * Seeds a gate repo with a worktree under `.claude/worktrees/w` that carries
 * its own manifest and its own copy of the doc, and returns the worktree root.
 * Both roots route `src/**`, so a read of one root's copy never credits the
 * other.
 */
async function seedNestedWorktree(repoRoot: string): Promise<string> {
	const worktreeRoot = path.join(repoRoot, NESTED_WORKTREE);
	const architectDir = path.join(worktreeRoot, ".prism", "architect");
	await fs.mkdir(path.join(architectDir, "_toolkit"), { recursive: true });
	await fs.mkdir(path.join(worktreeRoot, "src"), { recursive: true });
	await fs.writeFile(
		path.join(architectDir, "manifest.json"),
		JSON.stringify({ "src/**": GATE_DOC })
	);
	await fs.writeFile(path.join(architectDir, GATE_DOC), "Spec editing constraints.\n");
	return worktreeRoot;
}

function toShellPath(filePath: string): string {
	return filePath.split(path.sep).join("/");
}

/** The deny's remedy line, which names the one unread doc. */
function readRemedy(reason: string | null): string {
	return reason?.split("\n")[1] ?? "";
}

test("the remedy for a session-root doc credits the session root when it runs after a cd into a nested worktree", async () => {
	await withGateRepo(async (repoRoot) => {
		await seedNestedWorktree(repoRoot);
		const write = "tee src/index.ts";

		const remedy = readRemedy(await runGate(repoRoot, write));
		assert.equal(remedy, `cat ${toShellPath(path.join(repoRoot, ".prism", "architect"))}/${GATE_DOC}`);

		await runRead(repoRoot, `cd ${NESTED_WORKTREE} && ${remedy}`);
		assert.equal(await runGate(repoRoot, write), null);
	});
});

test("a relative cat run after a cd into a nested worktree credits the worktree, not the session root the deny named", async () => {
	await withGateRepo(async (repoRoot) => {
		await seedNestedWorktree(repoRoot);
		const write = "tee src/index.ts";

		await runRead(repoRoot, `cd ${NESTED_WORKTREE} && cat .prism/architect/${GATE_DOC}`);
		assert.match((await runGate(repoRoot, write)) ?? "", /spec-editing\.md/);
	});
});

test("a worktree target denied from a main-checkout cwd names an absolute remedy that clears it", async () => {
	await withGateRepo(async (repoRoot) => {
		const worktreeRoot = await seedNestedWorktree(repoRoot);
		const write = `tee ${NESTED_WORKTREE}/src/index.ts`;

		const remedy = readRemedy(await runGate(repoRoot, write));
		assert.equal(remedy, `cat ${toShellPath(path.join(worktreeRoot, ".prism", "architect"))}/${GATE_DOC}`);

		await runPostToolUseArm("claude", HARNESSES.claude, shellPayload(repoRoot, remedy));
		assert.equal(await runGate(repoRoot, write), null);
	});
});

test("commit.mjs inside a nested worktree passes once the deny's remedy is read there", async () => {
	await withGateRepo(async (repoRoot) => {
		await seedNestedWorktree(repoRoot);
		const commit = `cd ${NESTED_WORKTREE} && node scripts/ai-skills/hooks/plan/commit.mjs "T1: Fix it" src/index.ts`;

		const reason = await runGate(repoRoot, commit);
		assert.ok(reason, "the commit is denied before the remedy");

		// The operand `src/index.ts` resolves only under the worktree the `cd`
		// moved to, so the first deny's remedy is the only read it needs.
		await runRead(repoRoot, `cd ${NESTED_WORKTREE} && ${readRemedy(reason)}`);
		assert.equal(await runGate(repoRoot, commit), null);
	});
});

test("commit.mjs inside a nested worktree passes once the docs are read through a worktree-relative cat", async () => {
	await withGateRepo(async (repoRoot) => {
		await seedNestedWorktree(repoRoot);
		const commit = `cd ${NESTED_WORKTREE} && node scripts/ai-skills/hooks/plan/commit.mjs "T1: Fix it" src/index.ts`;

		await runRead(repoRoot, `cd ${NESTED_WORKTREE} && cat .prism/architect/${GATE_DOC}`);
		assert.equal(await runGate(repoRoot, commit), null);
	});
});

// --- What counts ---

test("the deny says a redirected or piped read does not count", async () => {
	await withGateRepo(async (repoRoot) => {
		const reason = (await runGate(repoRoot, "cat src/index.ts > /dev/null")) ?? "";
		assert.match(reason, /redirected or piped `cat`/);
		assert.match(reason, /Read tool with no offset or limit/);
	});
});

// --- Codex argv and PowerShell reads ---

function toolPayload(repoRoot: string, toolName: string, command: unknown): string {
	return JSON.stringify({
		session_id: "session-1",
		cwd: repoRoot,
		tool_name: toolName,
		tool_input: { command },
	});
}

async function runCodexGate(repoRoot: string, command: unknown): Promise<string | null> {
	return runPreToolUseArm("codex", HARNESSES.codex, toolPayload(repoRoot, "Bash", command));
}

test("a Codex argv cat of the named doc credits it, so the denied argv write passes on retry", async () => {
	await withGateRepo(async (repoRoot) => {
		const write = ["bash", "-lc", "echo x > src/index.ts"];
		assert.notEqual(await runCodexGate(repoRoot, write), null, "the write is denied first");

		await runPostToolUseArm(
			"codex",
			HARNESSES.codex,
			toolPayload(repoRoot, "Bash", ["bash", "-lc", `cat .prism/architect/${GATE_DOC}`])
		);

		assert.deepEqual(
			(await loadRouteState(repoRoot, "session-1")).read.map((entry) => entry.doc),
			[GATE_DOC]
		);
		assert.equal(await runCodexGate(repoRoot, write), null, "the retry passes");
	});
});

test("a Codex argv cat whose path rides in a trailing positional argument earns no credit", async () => {
	await withGateRepo(async (repoRoot) => {
		await runPostToolUseArm(
			"codex",
			HARNESSES.codex,
			toolPayload(repoRoot, "Bash", ["bash", "-c", 'cat "$1"', "_", `.prism/architect/${GATE_DOC}`])
		);

		assert.deepEqual((await loadRouteState(repoRoot, "session-1")).read, []);
		assert.notEqual(
			await runCodexGate(repoRoot, ["bash", "-lc", "echo x > src/index.ts"]),
			null,
			"the write stays denied"
		);
	});
});

test("a PowerShell cat of the named doc earns no credit", async () => {
	await withGateRepo(async (repoRoot) => {
		await runPostToolUseArm(
			"claude",
			HARNESSES.claude,
			toolPayload(repoRoot, "PowerShell", `cat .prism/architect/${GATE_DOC}`)
		);

		assert.deepEqual((await loadRouteState(repoRoot, "session-1")).read, []);
	});
});

// --- Worktrees of one git repo ---

/** The env every git call and hook process runs under, so an outer git hook's `GIT_DIR` never points them at another repo. */
const GIT_FREE_ENV = Object.fromEntries(
	Object.entries(process.env).filter(
		([key]) => !["GIT_DIR", "GIT_WORK_TREE", "GIT_COMMON_DIR"].includes(key)
	)
);

const LINKED_WORKTREE = ".claude/worktrees/w";

function runGit(cwd: string, args: string[]): Promise<string> {
	return new Promise((resolve, reject) => {
		execFile("git", ["-C", cwd, ...args], { env: GIT_FREE_ENV }, (error, stdout) =>
			error ? reject(error) : resolve(stdout.trim())
		);
	});
}

async function resolveCommonDir(root: string): Promise<string> {
	return fs.realpath(
		await runGit(root, ["rev-parse", "--path-format=absolute", "--git-common-dir"])
	);
}

/**
 * A git repo holding the gate manifest and doc in a commit, with a linked
 * worktree of it under `.claude/worktrees/w`, so both checkouts start with the
 * same doc text and share one git common dir.
 */
async function withGitWorktrees<T>(
	build: (mainRoot: string, worktreeRoot: string) => Promise<T>
): Promise<T> {
	const tempRoot = await fs.realpath(
		await fs.mkdtemp(path.join(os.tmpdir(), "prism-read-credit-git-"))
	);
	try {
		const mainRoot = path.join(tempRoot, "main");
		const architectDir = path.join(mainRoot, ".prism", "architect");
		await fs.mkdir(path.join(architectDir, "_toolkit"), { recursive: true });
		await fs.writeFile(
			path.join(architectDir, "manifest.json"),
			JSON.stringify({ "src/**": GATE_DOC })
		);
		await fs.writeFile(path.join(architectDir, GATE_DOC), "Spec editing constraints.\n");

		await runGit(mainRoot, ["-c", "init.defaultBranch=main", "init", "-q"]);
		// Windows runners default to core.autocrlf=true, which checks the
		// worktree's doc out with CRLF while the main copy keeps the LF this test
		// wrote, so the two hashes would differ when the test means them to match.
		await runGit(mainRoot, ["config", "core.autocrlf", "false"]);
		await runGit(mainRoot, ["add", "-A"]);
		await runGit(mainRoot, [
			"-c", "user.name=PRISM Test", "-c", "user.email=test@example.com",
			"commit", "-q", "-m", "seed",
		]);
		await runGit(mainRoot, ["worktree", "add", "-q", "-b", "w", LINKED_WORKTREE]);

		return await build(mainRoot, path.join(mainRoot, LINKED_WORKTREE));
	} finally {
		await fs.rm(tempRoot, { force: true, recursive: true });
	}
}

/** A hook env with no `git` on `PATH`, so the state-directory lookup fails and falls back to `<root>/.prism`. */
const NO_GIT_ENV = { ...GIT_FREE_ENV, PATH: "/nonexistent" };

function runHookProcess(
	event: string,
	payload: Record<string, unknown>,
	env: NodeJS.ProcessEnv = GIT_FREE_ENV
): Promise<string> {
	return new Promise((resolve, reject) => {
		const child = spawn(process.execPath, [entryPoint, "--tool=claude", `--event=${event}`], {
			env,
		});
		let stdout = "";
		child.stdout.on("data", (chunk) => {
			stdout += chunk;
		});
		child.on("error", reject);
		child.on("close", () => resolve(stdout));
		child.stdin.end(JSON.stringify(payload));
	});
}

type Scope = { session?: string; agent?: string; env?: NodeJS.ProcessEnv };

function scopeFields({ session = "session-1", agent }: Scope): Record<string, string> {
	return agent ? { session_id: session, agent_id: agent } : { session_id: session };
}

/** Sends a `PreToolUse` `Write` through `hook.mjs`, returning the deny reason or `null` on allow. */
async function writeThroughHook(cwd: string, filePath: string, scope: Scope = {}): Promise<string | null> {
	const stdout = await runHookProcess(
		"PreToolUse",
		{
			...scopeFields(scope),
			cwd,
			tool_name: "Write",
			tool_input: { file_path: filePath, content: "x\n" },
		},
		scope.env
	);
	return stdout === "" ? null : JSON.parse(stdout).hookSpecificOutput.permissionDecisionReason;
}

/** Sends a whole-file `PostToolUse` `Read` of `filePath` through `hook.mjs`, returning its stdout. */
function readThroughHook(cwd: string, filePath: string, scope: Scope = {}): Promise<string> {
	return runHookProcess(
		"PostToolUse",
		{
			...scopeFields(scope),
			cwd,
			tool_name: "Read",
			tool_input: { file_path: filePath },
			tool_response: {},
		},
		scope.env
	);
}

/** Sends a whole-file `PostToolUse` `Read` of `root`'s copy of the gate doc through `hook.mjs`. */
async function readDocThroughHook(cwd: string, root: string, scope: Scope = {}): Promise<void> {
	await readThroughHook(cwd, path.join(root, ".prism", "architect", GATE_DOC), scope);
}

async function listRouteStateFiles(dir: string): Promise<string[]> {
	const entries = await fs.readdir(dir).catch(() => []);
	return entries.filter((name) => name.startsWith("architect-route-state.")).sort();
}

test("a doc read in the main checkout clears a write in a worktree whose copy has the same text", async () => {
	await withGitWorktrees(async (mainRoot, worktreeRoot) => {
		const target = path.join(worktreeRoot, "src", "index.ts");

		assert.match(
			(await writeThroughHook(mainRoot, target)) ?? "",
			/spec-editing\.md/,
			"with no read, the worktree write is denied naming the doc"
		);

		await readDocThroughHook(mainRoot, mainRoot);
		assert.equal(await writeThroughHook(mainRoot, target), null);
	});
});

test("a worktree copy whose text differs from the copy read still gates until that copy is read", async () => {
	await withGitWorktrees(async (mainRoot, worktreeRoot) => {
		const target = path.join(worktreeRoot, "src", "index.ts");
		await fs.writeFile(
			path.join(worktreeRoot, ".prism", "architect", GATE_DOC),
			"Branch-edited constraints.\n"
		);

		await readDocThroughHook(mainRoot, mainRoot);
		assert.match((await writeThroughHook(mainRoot, target)) ?? "", /spec-editing\.md/);

		await readDocThroughHook(mainRoot, worktreeRoot);
		assert.equal(await writeThroughHook(mainRoot, target), null);
	});
});

test("a doc edited in place after its read still clears its own checkout, and other checkouts by the recorded text", async () => {
	await withGitWorktrees(async (mainRoot, worktreeRoot) => {
		await readDocThroughHook(mainRoot, mainRoot);
		await fs.writeFile(path.join(mainRoot, ".prism", "architect", GATE_DOC), "Edited constraints.\n");

		assert.equal(
			await writeThroughHook(mainRoot, path.join(mainRoot, "src", "index.ts")),
			null,
			"the checkout the doc was read in stays credited after the edit"
		);

		const worktreeTarget = path.join(worktreeRoot, "src", "index.ts");
		assert.equal(
			await writeThroughHook(mainRoot, worktreeTarget),
			null,
			"a worktree still holding the text that was read clears through its hash"
		);

		await fs.writeFile(path.join(worktreeRoot, ".prism", "architect", GATE_DOC), "Edited constraints.\n");
		assert.match(
			(await writeThroughHook(mainRoot, worktreeTarget)) ?? "",
			/spec-editing\.md/,
			"a worktree holding the edited text, which was never read, is denied"
		);
	});
});

test("read credit is kept in the git common dir and in neither checkout's .prism", async () => {
	await withGitWorktrees(async (mainRoot, worktreeRoot) => {
		await readDocThroughHook(worktreeRoot, worktreeRoot);

		assert.deepEqual(await listRouteStateFiles(await resolveCommonDir(worktreeRoot)), [
			"architect-route-state.session-1.json",
		]);
		assert.deepEqual(await listRouteStateFiles(path.join(mainRoot, ".prism")), []);
		assert.deepEqual(await listRouteStateFiles(path.join(worktreeRoot, ".prism")), []);
	});
});

test("outside any git repo, read credit is kept in the root's .prism and still gates", async () => {
	await withGateRepo(async (repoRoot) => {
		const target = path.join(repoRoot, "src", "index.ts");

		assert.match((await writeThroughHook(repoRoot, target)) ?? "", /spec-editing\.md/);
		await readDocThroughHook(repoRoot, repoRoot);
		assert.equal(await writeThroughHook(repoRoot, target), null);

		assert.deepEqual(await listRouteStateFiles(path.join(repoRoot, ".prism")), [
			"architect-route-state.session-1.json",
		]);
	});
});

test("PostCompact resets a session's and its subagents' credit in every worktree, and a sibling session keeps its own", async () => {
	await withGitWorktrees(async (mainRoot, worktreeRoot) => {
		const sibling: Scope = { session: "session-10" };
		const scopes: Scope[] = [{}, { agent: "agent-1" }, sibling];
		for (const scope of scopes) {
			await readDocThroughHook(mainRoot, mainRoot, scope);
			await readDocThroughHook(worktreeRoot, worktreeRoot, scope);
		}

		const mainTarget = path.join(mainRoot, "src", "index.ts");
		const worktreeTarget = path.join(worktreeRoot, "src", "index.ts");
		for (const scope of scopes) {
			assert.equal(await writeThroughHook(mainRoot, mainTarget, scope), null, "credited before the compaction");
		}

		await runHookProcess("PostCompact", { session_id: "session-1", cwd: mainRoot });

		for (const scope of [{}, { agent: "agent-1" }]) {
			assert.match((await writeThroughHook(mainRoot, mainTarget, scope)) ?? "", /spec-editing\.md/);
			assert.match((await writeThroughHook(worktreeRoot, worktreeTarget, scope)) ?? "", /spec-editing\.md/);
		}
		assert.equal(await writeThroughHook(mainRoot, mainTarget, sibling), null);
		assert.equal(await writeThroughHook(worktreeRoot, worktreeTarget, sibling), null);
	});
});

const skipReadOnlyCase =
	process.platform === "win32" || process.getuid?.() === 0
		? "file modes do not block writes for root or on Windows"
		: false;

test("a git common dir that cannot be written sends read credit to the root's .prism, and the gate still clears", { skip: skipReadOnlyCase }, async () => {
	await withGitWorktrees(async (mainRoot) => {
		const target = path.join(mainRoot, "src", "index.ts");
		const commonDir = await resolveCommonDir(mainRoot);

		await readDocThroughHook(mainRoot, mainRoot, { session: "writable" });
		assert.deepEqual(
			await listRouteStateFiles(commonDir),
			["architect-route-state.writable.json"],
			"a writable common dir holds the credit"
		);

		const scope: Scope = { session: "read-only" };
		await fs.chmod(commonDir, 0o555);
		try {
			assert.match((await writeThroughHook(mainRoot, target, scope)) ?? "", /spec-editing\.md/);
			await readDocThroughHook(mainRoot, mainRoot, scope);
			assert.equal(await writeThroughHook(mainRoot, target, scope), null);

			assert.deepEqual(await listRouteStateFiles(path.join(mainRoot, ".prism")), [
				"architect-route-state.read-only.json",
			]);
		} finally {
			await fs.chmod(commonDir, 0o755);
		}
	});
});

test("PostCompact also resets credit a process whose git lookup failed left in the root's .prism", async () => {
	await withGitWorktrees(async (mainRoot) => {
		const target = path.join(mainRoot, "src", "index.ts");
		const fallback: Scope = { env: NO_GIT_ENV };
		await readDocThroughHook(mainRoot, mainRoot, fallback);
		await runHookProcess("PostCompact", { session_id: "session-1", cwd: mainRoot });
		assert.match(
			(await writeThroughHook(mainRoot, target, fallback)) ?? "",
			/spec-editing\.md/,
			"a normal reset also clears credit a fallback process left in .prism"
		);
	});
});

test("a read entry that is a bare doc string clears nothing", async () => {
	await withGateRepo(async (repoRoot) => {
		await fs.writeFile(
			path.join(repoRoot, ".prism", "architect-route-state.session-1.json"),
			JSON.stringify({ read: [GATE_DOC], announced: [] })
		);

		assert.match((await runGate(repoRoot, "tee src/index.ts")) ?? "", /spec-editing\.md/);
	});
});

test("a re-read after an in-place edit refreshes the recorded text, so a worktree holding the new text clears", async () => {
	await withGitWorktrees(async (mainRoot, worktreeRoot) => {
		await readDocThroughHook(mainRoot, mainRoot);
		await fs.writeFile(path.join(mainRoot, ".prism", "architect", GATE_DOC), "Edited constraints.\n");
		await readDocThroughHook(mainRoot, mainRoot);
		await fs.writeFile(path.join(worktreeRoot, ".prism", "architect", GATE_DOC), "Edited constraints.\n");

		assert.equal(await writeThroughHook(mainRoot, path.join(worktreeRoot, "src", "index.ts")), null);
	});
});

test("a doc read in one worktree is not announced in another whose copy has the same text", async () => {
	await withGitWorktrees(async (mainRoot, worktreeRoot) => {
		const worktreeSource = path.join(worktreeRoot, "src", "index.ts");

		assert.match(
			await readThroughHook(worktreeRoot, worktreeSource, { session: "fresh" }),
			/spec-editing\.md/,
			"a scope with no credit is told about the doc"
		);

		await readDocThroughHook(mainRoot, mainRoot);
		assert.doesNotMatch(await readThroughHook(worktreeRoot, worktreeSource), /spec-editing\.md/);
	});
});
