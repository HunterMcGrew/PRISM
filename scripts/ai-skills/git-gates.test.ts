/**
 * Regression suite for the git gates (ADR-0076): the `commit`/`push` segment
 * detector, the once-per-HEAD commit hold, the push gate's deny and fail-open
 * paths, every inert path that must write nothing, and the spawned entry point's
 * argv dispatch.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import assert from "node:assert/strict";

import { MAX_EMISSION_BYTES } from "./hooks/architect-route.mjs";
import {
	detectGitSegments,
	findConfigRoot,
	runGitGatesArm,
} from "./hooks/git-gates.mjs";
import { HARNESSES } from "./hooks/harnesses.mjs";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const claude = HARNESSES.claude;

/** An env with no kill switch set, so a developer's own shell env cannot silence the arm under test. */
const CLEAN_ENV: NodeJS.ProcessEnv = {};

async function withTempRepo<T>(build: (repoRoot: string) => Promise<T>): Promise<T> {
	const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "prism-git-gates-"));
	try {
		return await build(tempRoot);
	} finally {
		// A lint child the push gate killed on timeout can still hold the
		// directory open for a moment on Windows, so the removal retries.
		await fs.rm(tempRoot, { force: true, recursive: true, maxRetries: 10, retryDelay: 200 });
	}
}

/** A path spelled the way a shell command spells one: `/` separators on every platform. */
function toShellPath(filePath: string): string {
	return filePath.split(path.sep).join("/");
}

function git(root: string, ...args: string[]): string {
	return execFileSync(
		"git",
		["-c", "user.name=t", "-c", "user.email=t@t", ...args],
		{ cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }
	).trim();
}

/**
 * A git repo with one commit and a config carrying the given `hooks` and
 * `commands` blocks. `initialCommit: false` leaves the repo unborn.
 */
async function seedGitRepo(
	root: string,
	hooks: Record<string, unknown> | undefined,
	commands: Record<string, string> = {},
	options: { initialCommit?: boolean } = {}
): Promise<void> {
	git(root, "init", "-q");
	if (options.initialCommit !== false) {
		git(root, "commit", "-q", "--allow-empty", "-m", "init");
	}

	const config: Record<string, unknown> = { commands };
	if (hooks !== undefined) {
		config.hooks = hooks;
	}
	await fs.mkdir(path.join(root, ".ai-skills"), { recursive: true });
	await fs.writeFile(
		path.join(root, ".ai-skills", "config.json"),
		`${JSON.stringify(config, null, "\t")}\n`,
		"utf8"
	);
}

function shellPayload(
	root: string,
	command: string,
	overrides: Record<string, unknown> = {}
): string {
	return JSON.stringify({
		session_id: "s1",
		cwd: root,
		tool_name: "Bash",
		tool_input: { command },
		...overrides,
	});
}

/** The deny envelope's reason text, or `null` when the call was allowed silently. */
function denyReason(result: string | null): string | null {
	if (result === null) {
		return null;
	}
	const parsed = JSON.parse(result);
	assert.equal(parsed.hookSpecificOutput.hookEventName, "PreToolUse");
	assert.equal(parsed.hookSpecificOutput.permissionDecision, "deny");
	return parsed.hookSpecificOutput.permissionDecisionReason;
}

/** The allow envelope's reason text — asserts the envelope is an explicit allow, not a deny or a silence. */
function allowReason(result: string | null): string {
	assert.ok(result !== null, "an explicit allow envelope is written, not silence");
	const parsed = JSON.parse(result);
	assert.equal(parsed.hookSpecificOutput.hookEventName, "PreToolUse");
	assert.equal(parsed.hookSpecificOutput.permissionDecision, "allow");
	return parsed.hookSpecificOutput.permissionDecisionReason;
}

/** Runs `body` with `process.stderr.write` captured, returning what was written. */
async function captureStderr(body: () => Promise<void>): Promise<string> {
	const original = process.stderr.write;
	let captured = "";
	process.stderr.write = ((chunk: string | Uint8Array) => {
		captured += String(chunk);
		return true;
	}) as typeof process.stderr.write;
	try {
		await body();
	} finally {
		process.stderr.write = original;
	}
	return captured;
}

const HEREDOC_COMMIT = `git commit -m "$(cat <<'EOF'
PRISM-1: Subject

git push
EOF
)"`;

// --- detectGitSegments ---

test("detectGitSegments: recognizes commit and push in every spelling the shipping flow uses, and nothing else", () => {
	const rows: Array<[string, string[]]> = [
		['git commit -m "x"', ["commit"]],
		["git commit --amend --no-edit", ["commit"]],
		[HEREDOC_COMMIT, ["commit"]],
		["MSYS_NO_PATHCONV=1 git commit -m x", ["commit"]],
		["git -C sub commit -m x", ["commit"]],
		["git --namespace n commit -m x -- a.ts", ["commit"]],
		["git --config-env=k=V -c a=b push", ["push"]],
		["git --config-env k=V push", ["push"]],
		["git add -A && git commit -m x && git push -q", ["commit", "push"]],
		["git push -u origin HEAD:refs/heads/x", ["push"]],
		["git push --delete origin x", []],
		["gh pr create --draft", []],
		["git merge origin/main", []],
		["git log --oneline", []],
		['echo "git commit"', []],
		["tee f <<'E'\ngit push\nE", []],
	];

	for (const [command, expected] of rows) {
		assert.deepEqual(
			detectGitSegments(command).map((segment) => segment.subcommand),
			expected,
			command
		);
	}
});

test("detectGitSegments: a CRLF line ending does not hide a commit or push", () => {
	const rows: Array<[string, string[]]> = [
		["git push\r\n", ["push"]],
		["git commit -m x\r\n", ["commit"]],
		["git add -A\r\ngit commit -m x\r\ngit push\r\n", ["commit", "push"]],
	];

	for (const [command, expected] of rows) {
		assert.deepEqual(
			detectGitSegments(command).map((segment) => segment.subcommand),
			expected,
			JSON.stringify(command)
		);
	}
});

test("detectGitSegments: a command that runs in a container is not this repo's commit or push", () => {
	const rows: Array<[string, string[]]> = [
		["docker exec app git push", []],
		["docker compose exec web git commit -m x", []],
		["env FOO=1 git -C sub push", ["push"]],
		["env FOO=1 git push", ["push"]],
		["cd /abs && git push", ["push"]],
	];

	for (const [command, expected] of rows) {
		assert.deepEqual(
			detectGitSegments(command).map((segment) => segment.subcommand),
			expected,
			command
		);
	}
});

test("detectGitSegments: an env directory leads the segment's directories, ahead of git -C", () => {
	const rows: Array<[string, string[]]> = [
		["env -C /other git push", ["/other"]],
		["env -C . git push", ["."]],
		["env -C sub git push", ["sub"]],
		["env --chdir=/other git commit -m x", ["/other"]],
		["env --chdir /other git push", ["/other"]],
		["env -C sub git -C deeper push", ["sub", "deeper"]],
		["env X=1 git -C sub push 2>&1", ["sub"]],
		["env FOO=1 git -C sub push 2>/dev/null", ["sub"]],
		["env -u HOME -C sub git push", ["sub"]],
		["timeout 5 env -C sub git push", ["sub"]],
		["env git push", []],
	];

	for (const [command, expected] of rows) {
		const [segment] = detectGitSegments(command);
		assert.deepEqual(segment?.directories, expected, command);
	}
});

test("detectGitSegments: a wrapper or subshell around a commit or push does not hide it", () => {
	const rows: Array<[string, string[]]> = [
		["timeout 5 git push", ["push"]],
		["(git push)", ["push"]],
		["(cd sub && git commit -m x)", ["commit"]],
		["nice -n 5 git commit -m x", ["commit"]],
	];

	for (const [command, expected] of rows) {
		assert.deepEqual(
			detectGitSegments(command).map((segment) => segment.subcommand),
			expected,
			command
		);
	}
});

test("detectGitSegments: a command the walk cannot read is scanned for a commit or push", () => {
	const unreadable = 'echo "$(echo ")")"';
	const rows: Array<[string, string[]]> = [
		[`${unreadable}; git push`, ["push"]],
		[`${unreadable}; git commit -m x`, ["commit"]],
		[`${unreadable}\ngit add -A && git commit -m x`, ["commit"]],
		[`${unreadable}; timeout 60 git push`, ["push"]],
		[`${unreadable}; { git push; }`, ["push"]],
		[`${unreadable}; git push --delete origin x`, []],
		[`${unreadable}; git status`, []],
	];

	for (const [command, expected] of rows) {
		assert.deepEqual(
			detectGitSegments(command).map((segment) => segment.subcommand),
			expected,
			command
		);
	}

	assert.deepEqual(detectGitSegments(`${unreadable}; git -C sub push`), [
		{ subcommand: "push", directories: ["sub"] },
	]);
});

test("detectGitSegments: carries every -C directory a segment was given, in order", () => {
	assert.deepEqual(detectGitSegments("git -C sub -C deeper commit -m x"), [
		{ subcommand: "commit", directories: ["sub", "deeper"] },
	]);
	assert.deepEqual(detectGitSegments('git -C "a dir" push'), [
		{ subcommand: "push", directories: ["a dir"] },
	]);
});

test("detectGitSegments: a non-string or empty command yields nothing", () => {
	assert.deepEqual(detectGitSegments(undefined), []);
	assert.deepEqual(detectGitSegments("   "), []);
});

// --- commit gate ---

test("commit gate: holds the first commit on a HEAD once, then lets the retry and an amend through", async () => {
	await withTempRepo(async (root) => {
		await seedGitRepo(root, { commitCleanupPass: true });
		const commit = shellPayload(root, 'git commit -m "x"');

		const first = denyReason(await runGitGatesArm("claude", claude, commit, CLEAN_ENV));
		assert.ok(first, "the first commit on this HEAD is held");
		assert.match(first, /cat \.prism\/references\/cleanup-pass\.md/);
		assert.match(first, /git diff --cached/);

		const statePath = path.join(root, ".prism", "git-gates-state.s1.json");
		const state = JSON.parse(await fs.readFile(statePath, "utf8"));
		assert.deepEqual(
			state.cleanupPassSeen,
			[git(root, "rev-parse", "HEAD")],
			"the state file lists the HEAD sha the hold fired on"
		);

		assert.equal(
			await runGitGatesArm("claude", claude, commit, CLEAN_ENV),
			null,
			"the retry of the same command goes through"
		);
		assert.equal(
			await runGitGatesArm(
				"claude",
				claude,
				shellPayload(root, "git commit --amend --no-edit"),
				CLEAN_ENV
			),
			null,
			"an amend on a seen HEAD is not held again"
		);

		git(root, "commit", "-q", "--allow-empty", "-m", "next");
		assert.ok(
			denyReason(await runGitGatesArm("claude", claude, commit, CLEAN_ENV)),
			"a new HEAD is held once more"
		);
	});
});

test("commit gate: a repo with no commits is gated once under the unborn key", async () => {
	await withTempRepo(async (root) => {
		await seedGitRepo(root, { commitCleanupPass: true }, {}, { initialCommit: false });
		const commit = shellPayload(root, "git commit -m first");

		assert.ok(denyReason(await runGitGatesArm("claude", claude, commit, CLEAN_ENV)));
		const state = JSON.parse(
			await fs.readFile(path.join(root, ".prism", "git-gates-state.s1.json"), "utf8")
		);
		assert.deepEqual(state.cleanupPassSeen, ["unborn"]);
		assert.equal(await runGitGatesArm("claude", claude, commit, CLEAN_ENV), null);
	});
});

test("-C into a separate nested repo: governed by that repo's own config, never by the enclosing one", async () => {
	await withTempRepo(async (root) => {
		await seedGitRepo(
			root,
			{ commitCleanupPass: true, pushVerification: true },
			{ lint: 'node -e "process.exit(3)"' }
		);
		const nested = path.join(root, "sub");
		await fs.mkdir(nested, { recursive: true });
		git(nested, "init", "-q");
		git(nested, "commit", "-q", "--allow-empty", "-m", "nested init");
		const nestedCommit = shellPayload(root, "git -C sub commit -m x");
		const nestedPush = shellPayload(root, "git -C sub push");

		assert.equal(
			await runGitGatesArm("claude", claude, nestedCommit, CLEAN_ENV),
			null,
			"no config inside the nested repo — the enclosing config does not reach it"
		);
		assert.equal(
			await runGitGatesArm("claude", claude, nestedPush, CLEAN_ENV),
			null,
			"the enclosing repo's lint never runs for a push of the nested repo"
		);

		await seedGitRepo(
			nested,
			{ commitCleanupPass: true, pushVerification: true },
			{ lint: 'node -e "process.exit(4)"' }
		);
		assert.ok(
			denyReason(await runGitGatesArm("claude", claude, nestedCommit, CLEAN_ENV)),
			"the nested repo's own config holds its commit"
		);
		const nestedState = JSON.parse(
			await fs.readFile(path.join(nested, ".prism", "git-gates-state.s1.json"), "utf8")
		);
		assert.deepEqual(
			nestedState.cleanupPassSeen,
			[git(nested, "rev-parse", "HEAD")],
			"the hold is keyed on the nested repo's HEAD and recorded under its own .prism"
		);
		assert.equal(await runGitGatesArm("claude", claude, nestedCommit, CLEAN_ENV), null);
		assert.match(
			denyReason(await runGitGatesArm("claude", claude, nestedPush, CLEAN_ENV)) ?? "",
			/exited 4/,
			"the nested repo's own lint is what verifies its push"
		);
		assert.ok(
			denyReason(await runGitGatesArm("claude", claude, shellPayload(root, "git commit -m x"), CLEAN_ENV)),
			"the enclosing repo's own HEAD is still unseen"
		);
	});
});

test("-C into a subdirectory of the same repo: governed by the repo root's config", async () => {
	await withTempRepo(async (root) => {
		await seedGitRepo(root, { commitCleanupPass: true });
		await fs.mkdir(path.join(root, "packages", "app"), { recursive: true });
		const commit = shellPayload(root, "git -C packages/app commit -m x");

		assert.ok(denyReason(await runGitGatesArm("claude", claude, commit, CLEAN_ENV)));
		assert.equal(await runGitGatesArm("claude", claude, commit, CLEAN_ENV), null);
		assert.equal(
			await runGitGatesArm("claude", claude, shellPayload(root, "git commit -m x"), CLEAN_ENV),
			null,
			"same repo, same HEAD — the hold was already spent"
		);
	});
});

test("commit gate: a commit-and-push one-liner surfaces the commit hold first", async () => {
	await withTempRepo(async (root) => {
		await seedGitRepo(
			root,
			{ commitCleanupPass: true, pushVerification: true },
			{ lint: 'node -e "process.exit(3)"' }
		);
		const both = shellPayload(root, "git commit -m x && git push -q");

		assert.match(
			denyReason(await runGitGatesArm("claude", claude, both, CLEAN_ENV)) ?? "",
			/Cleanup pass/,
			"the commit hold is reported, not the push failure"
		);
		assert.match(
			denyReason(await runGitGatesArm("claude", claude, both, CLEAN_ENV)) ?? "",
			/exited 3/,
			"the retry evaluates the push"
		);
	});
});

// --- push gate ---

test("push gate: a failing lint denies with the exit status and the output tail", async () => {
	await withTempRepo(async (root) => {
		await seedGitRepo(
			root,
			{ pushVerification: true },
			{ lint: "node -e \"console.log('boom'); process.exit(3)\"" }
		);

		const reason = denyReason(
			await runGitGatesArm("claude", claude, shellPayload(root, "git push -q"), CLEAN_ENV)
		);
		assert.ok(reason);
		assert.match(reason, /exited 3/);
		assert.match(reason, /boom/);
	});
});

test("push gate: passing commands allow silently, an unset slot is skipped, and no commands at all is inert", async () => {
	await withTempRepo(async (root) => {
		await seedGitRepo(root, { pushVerification: true }, { lint: "node -e \"console.log('ok')\"" });
		const push = shellPayload(root, "git push");
		assert.equal(await runGitGatesArm("claude", claude, push, CLEAN_ENV), null);

		await seedGitRepo(root, { pushVerification: true }, { lint: "node -e 0", format: "" });
		assert.equal(await runGitGatesArm("claude", claude, push, CLEAN_ENV), null);

		await seedGitRepo(root, { pushVerification: true }, {});
		assert.equal(await runGitGatesArm("claude", claude, push, CLEAN_ENV), null);
	});
});

test("push gate: format runs after lint, so a failing format is what denies once lint passes", async () => {
	await withTempRepo(async (root) => {
		await seedGitRepo(
			root,
			{ pushVerification: true },
			{ lint: "node -e 0", format: 'node -e "process.exit(5)"' }
		);

		assert.match(
			denyReason(
				await runGitGatesArm("claude", claude, shellPayload(root, "git push"), CLEAN_ENV)
			) ?? "",
			/exited 5/
		);
	});
});

test("push gate: a command over its budget allows with an announced timeout on stdout and stderr", async () => {
	await withTempRepo(async (root) => {
		await seedGitRepo(
			root,
			{ pushVerification: true, pushVerificationTimeoutMs: 100 },
			{ lint: 'node -e "setTimeout(()=>{},5000)"' }
		);

		let result: string | null = null;
		const stderr = await captureStderr(async () => {
			result = await runGitGatesArm("claude", claude, shellPayload(root, "git push"), CLEAN_ENV);
		});
		assert.match(allowReason(result), /timed out/);
		assert.match(stderr, /timed out/);
	});
});

test("push gate: a command that does not exist allows with an announcement rather than holding every push", async () => {
	await withTempRepo(async (root) => {
		await seedGitRepo(root, { pushVerification: true }, { lint: "definitely-not-a-binary-xyz" });

		let result: string | null = null;
		await captureStderr(async () => {
			result = await runGitGatesArm("claude", claude, shellPayload(root, "git push"), CLEAN_ENV);
		});
		assert.match(allowReason(result), /could not start/);
	});
});

const MARKED_GIT_HOOK_SHIM = "#!/bin/sh\n# @prism-hook-runtime: PRISM git hook shim.\n";

/** A command that appends one line to `file` each time it runs, so a test can count its runs. */
function countingCommand(file: string): string {
	return `node -e "require('node:fs').appendFileSync('${file}', 'x\\n')"`;
}

/**
 * A repo whose config carries `commands` and a `gitHooks` block, with both of
 * PRISM's marked, executable shims in `.githooks/`. The push gate reads git
 * config through `process.env`, so it is isolated from the developer's own for
 * the duration of `body`.
 */
async function withGitHooksRepo(
	gitHooks: Record<string, unknown>,
	commands: Record<string, string>,
	body: (root: string) => Promise<void>
): Promise<void> {
	await withTempRepo(async (root) => {
		await seedGitRepo(root, { pushVerification: true }, commands);
		const config = JSON.parse(
			await fs.readFile(path.join(root, ".ai-skills", "config.json"), "utf8")
		);
		await fs.writeFile(
			path.join(root, ".ai-skills", "config.json"),
			JSON.stringify({ ...config, gitHooks }),
			"utf8"
		);
		await fs.mkdir(path.join(root, ".githooks"));
		for (const name of ["pre-commit", "pre-push"]) {
			await fs.writeFile(path.join(root, ".githooks", name), MARKED_GIT_HOOK_SHIM, {
				encoding: "utf8",
				mode: 0o755,
			});
		}

		const saved = { ...process.env };
		try {
			for (const key of Object.keys(process.env)) {
				if (key.startsWith("GIT_")) {
					delete process.env[key];
				}
			}
			const emptyConfig = path.join(root, ".git", "empty-gitconfig");
			await fs.writeFile(emptyConfig, "", "utf8");
			process.env.GIT_CONFIG_NOSYSTEM = "1";
			process.env.GIT_CONFIG_GLOBAL = emptyConfig;

			await body(root);
		} finally {
			for (const key of Object.keys(process.env)) {
				delete process.env[key];
			}
			Object.assign(process.env, saved);
		}
	});
}

async function countLines(root: string, file: string): Promise<number> {
	try {
		return (await fs.readFile(path.join(root, file), "utf8")).split("\n").filter(Boolean).length;
	} catch {
		return 0;
	}
}

test("push gate: lint is skipped and announced when the installed pre-push git hook runs the same command", async () => {
	const lint = countingCommand("lint-ran.txt");
	await withGitHooksRepo(
		{ prePush: { command: `  ${lint}\n`, globs: ["**/*.ts"] } },
		{ lint },
		async (root) => {
			git(root, "config", "--local", "core.hooksPath", ".githooks");

			let result: string | null = null;
			const stderr = await captureStderr(async () => {
				result = await runGitGatesArm("claude", claude, shellPayload(root, "git push"), CLEAN_ENV);
			});

			assert.equal(result, null);
			assert.equal(await countLines(root, "lint-ran.txt"), 0, "lint never ran");
			assert.match(
				stderr,
				/git-gates: skipped commands\.lint; the installed pre-push git hook runs the same command/
			);
		}
	);
});

test("push gate: lint still runs when the installed pre-push git hook runs a different command", async () => {
	await withGitHooksRepo(
		{ prePush: { command: "eslint {files}", globs: ["**/*.ts"] } },
		{ lint: countingCommand("lint-ran.txt") },
		async (root) => {
			git(root, "config", "--local", "core.hooksPath", ".githooks");

			let result: string | null = null;
			const stderr = await captureStderr(async () => {
				result = await runGitGatesArm("claude", claude, shellPayload(root, "git push"), CLEAN_ENV);
			});

			assert.equal(result, null);
			assert.equal(await countLines(root, "lint-ran.txt"), 1, "the broader lint the git hook never runs still ran");
			assert.doesNotMatch(stderr, /skipped/);
		}
	);
});

test("push gate: with core.hooksPath unset the same config runs lint exactly once", async () => {
	const lint = countingCommand("lint-ran.txt");
	await withGitHooksRepo(
		{ prePush: { command: lint, globs: ["**/*.ts"] } },
		{ lint },
		async (root) => {
			const result = await runGitGatesArm(
				"claude",
				claude,
				shellPayload(root, "git push"),
				CLEAN_ENV
			);

			assert.equal(result, null);
			assert.equal(await countLines(root, "lint-ran.txt"), 1);
		}
	);
});

test("push gate: with only prePush configured, commands.format still runs", async () => {
	const lint = countingCommand("lint-ran.txt");
	await withGitHooksRepo(
		{ prePush: { command: lint, globs: ["**/*.ts"] } },
		{ lint, format: countingCommand("format-ran.txt") },
		async (root) => {
			git(root, "config", "--local", "core.hooksPath", ".githooks");

			await runGitGatesArm("claude", claude, shellPayload(root, "git push"), CLEAN_ENV);

			assert.equal(await countLines(root, "lint-ran.txt"), 0);
			assert.equal(await countLines(root, "format-ran.txt"), 1);
		}
	);
});

test("push gate: a consumer's own unmarked pre-push beside PRISM's pre-commit does not skip lint", async () => {
	const lint = countingCommand("lint-ran.txt");
	await withGitHooksRepo(
		{ prePush: { command: lint, globs: ["**/*.ts"] } },
		{ lint },
		async (root) => {
			await fs.writeFile(path.join(root, ".githooks", "pre-push"), "#!/bin/sh\necho mine\n", "utf8");
			git(root, "config", "--local", "core.hooksPath", ".githooks");

			await runGitGatesArm("claude", claude, shellPayload(root, "git push"), CLEAN_ENV);

			assert.equal(await countLines(root, "lint-ran.txt"), 1, "PRISM's lint never ran in the git hook");
		}
	);
});

test(
	"push gate: a pre-push shim without its executable bit does not skip lint",
	{ skip: process.platform === "win32" && "Windows has no executable bit" },
	async () => {
		const lint = countingCommand("lint-ran.txt");
		await withGitHooksRepo(
			{ prePush: { command: lint, globs: ["**/*.ts"] } },
			{ lint },
			async (root) => {
				await fs.chmod(path.join(root, ".githooks", "pre-push"), 0o644);
				git(root, "config", "--local", "core.hooksPath", ".githooks");

				await runGitGatesArm("claude", claude, shellPayload(root, "git push"), CLEAN_ENV);

				assert.equal(await countLines(root, "lint-ran.txt"), 1, "git skips the hook, so the gate runs lint");
			}
		);
	}
);

test("push gate: format is skipped when the installed pre-commit git hook runs the same command", async () => {
	const format = countingCommand("format-ran.txt");
	await withGitHooksRepo(
		{ preCommit: { command: ` ${format} `, globs: ["**/*.ts"] } },
		{ format },
		async (root) => {
			git(root, "config", "--local", "core.hooksPath", ".githooks");

			const stderr = await captureStderr(async () => {
				await runGitGatesArm("claude", claude, shellPayload(root, "git push"), CLEAN_ENV);
			});

			assert.equal(await countLines(root, "format-ran.txt"), 0);
			assert.match(stderr, /skipped commands\.format; the installed pre-commit git hook runs the same command/);
		}
	);
});

test("push gate: format still runs when the installed pre-commit git hook runs a different command", async () => {
	await withGitHooksRepo(
		{ preCommit: { command: "prettier --stdin-filepath {path}", globs: ["**/*.ts"] } },
		{ format: countingCommand("format-ran.txt") },
		async (root) => {
			git(root, "config", "--local", "core.hooksPath", ".githooks");

			const stderr = await captureStderr(async () => {
				await runGitGatesArm("claude", claude, shellPayload(root, "git push"), CLEAN_ENV);
			});

			assert.equal(await countLines(root, "format-ran.txt"), 1);
			assert.doesNotMatch(stderr, /skipped/);
		}
	);
});

test("push gate: the output tail is bounded by MAX_EMISSION_BYTES", async () => {
	await withTempRepo(async (root) => {
		await seedGitRepo(
			root,
			{ pushVerification: true },
			{ lint: 'node -e "process.stdout.write(\'x\'.repeat(20000)+\'\\n\'); process.exit(2)"' }
		);

		const reason = denyReason(
			await runGitGatesArm("claude", claude, shellPayload(root, "git push"), CLEAN_ENV)
		);
		assert.ok(reason);
		assert.match(reason, /exited 2/);
		const [prefix] = reason.split("--- last lines of output ---");
		assert.ok(
			Buffer.byteLength(reason, "utf8") <= MAX_EMISSION_BYTES + Buffer.byteLength(prefix, "utf8") + 64,
			`reason is ${Buffer.byteLength(reason, "utf8")} bytes`
		);
	});
});

// --- inert paths ---

test("inert paths: no config, no hooks block, both flags off, a foreign tool, and a non-shell tool all write nothing", async () => {
	await withTempRepo(async (root) => {
		git(root, "init", "-q");
		git(root, "commit", "-q", "--allow-empty", "-m", "init");
		const commit = shellPayload(root, "git commit -m x");
		assert.equal(await runGitGatesArm("claude", claude, commit, CLEAN_ENV), null, "no config");

		await seedGitRepo(root, undefined);
		assert.equal(await runGitGatesArm("claude", claude, commit, CLEAN_ENV), null, "no hooks block");

		await seedGitRepo(root, { commitCleanupPass: false, pushVerification: false });
		assert.equal(await runGitGatesArm("claude", claude, commit, CLEAN_ENV), null, "both off");

		await seedGitRepo(root, { commitCleanupPass: true });
		assert.equal(
			await runGitGatesArm("cursor", HARNESSES.cursor, commit, CLEAN_ENV),
			null,
			"a cursor payload naming Bash is not a listed shell tool on that harness"
		);
		assert.equal(
			await runGitGatesArm("claude", claude, shellPayload(root, "git commit -m x", { tool_name: "Write" }), CLEAN_ENV),
			null,
			"a non-shell tool"
		);
		assert.equal(
			await runGitGatesArm("claude", claude, shellPayload(root, "git commit -m x", { session_id: undefined }), CLEAN_ENV),
			null,
			"no scope id"
		);
	});
});

test("inert paths: either kill switch silences the gate", async () => {
	await withTempRepo(async (root) => {
		await seedGitRepo(root, { commitCleanupPass: true });
		const commit = shellPayload(root, "git commit -m x");

		assert.equal(await runGitGatesArm("claude", claude, commit, { PRISM_HOOK_DISABLE: "1" }), null);
		assert.equal(await runGitGatesArm("claude", claude, commit, { PRISM_HOOK_DENY_DISABLE: "1" }), null);
		assert.ok(
			denyReason(await runGitGatesArm("claude", claude, commit, CLEAN_ENV)),
			"the same payload is held once the switches are off — the switch was what silenced it"
		);
	});
});

test("inert paths: a config that is not JSON writes nothing and says so once on stderr", async () => {
	await withTempRepo(async (root) => {
		await seedGitRepo(root, { commitCleanupPass: true });
		await fs.writeFile(path.join(root, ".ai-skills", "config.json"), "{ not json\n", "utf8");

		let result: string | null = "unset";
		const stderr = await captureStderr(async () => {
			result = await runGitGatesArm("claude", claude, shellPayload(root, "git commit -m x"), CLEAN_ENV);
		});
		assert.equal(result, null);
		assert.equal(stderr.trim().split("\n").length, 1);
		assert.match(stderr, /not valid JSON — gates off/);
	});
});

test("findConfigRoot: walks up from a subdirectory to the directory holding .ai-skills/config.json", async () => {
	await withTempRepo(async (root) => {
		await seedGitRepo(root, { commitCleanupPass: true });
		const nested = path.join(root, "packages", "app");
		await fs.mkdir(nested, { recursive: true });
		// findConfigRoot canonicalizes internally (see the inclusive-stop test
		// below), so a windows-latest runner whose own temp dir is an 8.3 short
		// name — `root` itself — gets back the long form, not `root` verbatim.
		const canonicalRoot = realpathSync.native(root);

		assert.equal(await findConfigRoot(nested), canonicalRoot);
		assert.equal(await findConfigRoot(path.join(os.tmpdir(), "prism-no-config-here")), null);
		assert.equal(
			await findConfigRoot(nested, path.join(root, "packages")),
			null,
			"an inclusive stop directory ends the walk before the config above it"
		);
		assert.equal(
			await findConfigRoot(nested, root),
			canonicalRoot,
			"the stop directory itself is checked"
		);
	});
});

test("findConfigRoot: the inclusive stop fires when startDir and stopDir spell the same directory two different ways", async (t) => {
	await withTempRepo(async (root) => {
		await seedGitRepo(root, { commitCleanupPass: true });
		const target = path.join(root, "packages", "app");
		await fs.mkdir(target, { recursive: true });
		const link = path.join(root, "app-link");

		try {
			await fs.symlink(target, link, process.platform === "win32" ? "junction" : "dir");
		} catch (error) {
			// A junction needs no elevated privileges on Windows, but some locked-down
			// runners still refuse it — skip rather than fail the whole suite on that.
			if ((error as NodeJS.ErrnoException).code === "EPERM") {
				t.skip("junction creation refused (EPERM) — locked-down runner");
				return;
			}
			throw error;
		}

		const sub = path.join(link, "sub");
		await fs.mkdir(sub);
		// The real path git itself would report for `sub`, reached through the link's
		// target rather than the link — the two spellings a bare `path.relative`
		// comparison treats as different directories unless both sides are canonicalized first.
		const realSub = path.join(await fs.realpath(target), "sub");

		assert.equal(
			await findConfigRoot(sub, realSub),
			null,
			"a stop directory spelled through the symlink and one spelled by its real path name the same place"
		);
	});
});

// --- spawned entry point ---

test("the spawned entry point dispatches only on --event=PreToolUse", async () => {
	await withTempRepo(async (root) => {
		await seedGitRepo(root, { commitCleanupPass: true });
		const entryPoint = path.join(scriptDirectory, "hooks", "git-gates.mjs");
		const input = shellPayload(toShellPath(root), 'git commit -m "x"');
		const env = { ...process.env, PRISM_HOOK_DISABLE: "", PRISM_HOOK_DENY_DISABLE: "" };

		const denied = spawnSync("node", [entryPoint, "--tool=claude", "--event=PreToolUse"], {
			input,
			encoding: "utf8",
			env,
		});
		assert.equal(denied.status, 0, denied.stderr);
		assert.match(denyReason(denied.stdout) ?? "", /Cleanup pass/);

		const announceOnly = spawnSync("node", [entryPoint, "--tool=claude"], {
			input,
			encoding: "utf8",
			env,
		});
		assert.equal(announceOnly.status, 0, announceOnly.stderr);
		assert.equal(announceOnly.stdout, "", "without the event flag nothing is written");
	});
});

// --- shell calls beyond a Claude Bash string ---

test("commit gate: holds the first commit sent as a Codex argv array, bare or through bash -lc", async () => {
	for (const command of [
		["git", "commit", "-m", "x"],
		["bash", "-lc", 'git commit -m "x"'],
	]) {
		await withTempRepo(async (root) => {
			await seedGitRepo(root, { commitCleanupPass: true });
			const payload = JSON.stringify({
				session_id: "s1",
				cwd: root,
				tool_name: "Bash",
				tool_input: { command },
			});

			assert.match(
				denyReason(await runGitGatesArm("codex", HARNESSES.codex, payload, CLEAN_ENV)) ?? "",
				/cleanup-pass\.md/,
				JSON.stringify(command)
			);
		});
	}
});

test("commit gate: holds the first commit sent as a Claude PowerShell command", async () => {
	await withTempRepo(async (root) => {
		await seedGitRepo(root, { commitCleanupPass: true });

		assert.match(
			denyReason(
				await runGitGatesArm(
					"claude",
					claude,
					shellPayload(root, 'git commit -m "x"', { tool_name: "PowerShell" }),
					CLEAN_ENV
				)
			) ?? "",
			/cleanup-pass\.md/
		);
	});
});

// --- Worktree union: git-gates.mjs and a worktree's own copy ---

const UNION_GATE = "scripts/ai-skills/hooks/git-gates.mjs";

/**
 * The environment a spawned union run gets: no inherited git locator, child
 * flag, deadline, or kill switch, and an empty global git config.
 */
function unionEnv(gitConfig: string): NodeJS.ProcessEnv {
	const env: NodeJS.ProcessEnv = {
		...process.env,
		GIT_CONFIG_NOSYSTEM: "1",
		GIT_CONFIG_GLOBAL: gitConfig,
	};
	for (const key of Object.keys(env)) {
		if (key.startsWith("GIT_") && key !== "GIT_CONFIG_NOSYSTEM" && key !== "GIT_CONFIG_GLOBAL")
			delete env[key];
	}
	for (const name of [
		"PRISM_HOOK_UNION_PARENT",
		"PRISM_HOOK_UNION_DEADLINE_MS",
		"PRISM_HOOK_DISABLE",
		"PRISM_HOOK_DENY_DISABLE",
	])
		delete env[name];

	return env;
}

/**
 * A main checkout and a `git worktree add` worktree of it under `root`, each
 * holding its own copy of the hook runtime and a config with push
 * verification on and the given commands.
 */
async function seedGatePair(
	root: string,
	commands: Record<string, string>
): Promise<{ main: string; worktree: string; gitConfig: string }> {
	const main = path.join(root, "main");
	const worktree = path.join(root, "wt");
	const gitConfig = path.join(root, "gitconfig");
	await fs.writeFile(gitConfig, "", "utf8");
	await fs.mkdir(main);
	await seedGitRepo(main, { pushVerification: true }, commands);
	execFileSync("git", ["worktree", "add", "-q", worktree], {
		cwd: main,
		env: unionEnv(gitConfig),
		stdio: "ignore",
	});

	for (const checkout of [main, worktree]) {
		await fs.cp(path.join(scriptDirectory, "hooks"), path.join(checkout, "scripts/ai-skills/hooks"), {
			recursive: true,
		});
		await fs.mkdir(path.join(checkout, ".ai-skills"), { recursive: true });
		await fs.writeFile(
			path.join(checkout, ".ai-skills", "config.json"),
			JSON.stringify({ commands, hooks: { pushVerification: true } }),
			"utf8"
		);
	}

	return { main, worktree, gitConfig };
}

function runUnionGate(main: string, cwd: string, command: string, gitConfig: string) {
	const result = spawnSync(
		process.execPath,
		[path.join(main, UNION_GATE), "--tool=claude", "--event=PreToolUse"],
		{ input: shellPayload(cwd, command), env: unionEnv(gitConfig), encoding: "utf8" }
	);
	assert.equal(result.status, 0, result.stderr);

	return result;
}

test("a push from a worktree session runs each configured push command once", async () => {
	await withTempRepo(async (root) => {
		const counter = toShellPath(path.join(root, "counter"));
		const commands = { lint: countingCommand(counter), format: countingCommand(counter) };
		const { main, worktree, gitConfig } = await seedGatePair(root, commands);

		runUnionGate(main, worktree, "git push", gitConfig);
		assert.equal(await countLines(root, "counter"), 2);

		await fs.rm(path.join(root, "counter"));
		runUnionGate(main, main, "git push", gitConfig);
		assert.equal(await countLines(root, "counter"), 2);
	});
});

test("a worktree copy's deny replaces main's fail-open allow on a push", async () => {
	await withTempRepo(async (root) => {
		const { main, worktree, gitConfig } = await seedGatePair(root, {
			lint: "definitely-not-a-binary-xyz",
		});
		const own = runUnionGate(main, main, "git push", gitConfig);
		assert.match(allowReason(own.stdout), /could not start/);

		await fs.writeFile(
			path.join(worktree, UNION_GATE),
			`import { readFileSync } from "node:fs"; readFileSync(0, "utf8"); process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: "WT-DENY" } }));\n`,
			"utf8"
		);
		const replaced = runUnionGate(main, worktree, "git push", gitConfig);
		assert.equal(denyReason(replaced.stdout), "WT-DENY");
	});
});

test("a worktree copy's deadline leaves out the time main's push commands took, so a slow lint still leaves it time to deny", async () => {
	await withTempRepo(async (root) => {
		const { main, worktree, gitConfig } = await seedGatePair(root, {
			lint: `node -e "setTimeout(function () {}, 2000)"`,
		});
		await fs.writeFile(
			path.join(worktree, UNION_GATE),
			`import { readFileSync } from "node:fs"; readFileSync(0, "utf8"); process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: "WT-DENY" } }));\n`,
			"utf8"
		);

		const result = spawnSync(
			process.execPath,
			[path.join(main, UNION_GATE), "--tool=claude", "--event=PreToolUse"],
			{
				input: shellPayload(worktree, "git push"),
				env: { ...unionEnv(gitConfig), PRISM_HOOK_UNION_DEADLINE_MS: "1500" },
				encoding: "utf8",
			}
		);
		assert.equal(result.status, 0, result.stderr);
		assert.equal(denyReason(result.stdout), "WT-DENY", result.stderr);
	});
});

test("runGitGatesArm reads the union child flag from its env parameter, and a child skips the push commands", async () => {
	await withTempRepo(async (root) => {
		await seedGitRepo(root, { pushVerification: true }, { lint: countingCommand("lint-ran.txt") });
		const push = shellPayload(root, "git push");

		assert.equal(process.env.PRISM_HOOK_UNION_PARENT, undefined);
		assert.equal(
			await runGitGatesArm("claude", claude, push, { PRISM_HOOK_UNION_PARENT: "/elsewhere/git-gates.mjs" }),
			null
		);
		assert.equal(await countLines(root, "lint-ran.txt"), 0, "a child ran the push commands");

		await runGitGatesArm("claude", claude, push, CLEAN_ENV);
		assert.equal(await countLines(root, "lint-ran.txt"), 1, "the control never ran lint");
	});
});
