#!/usr/bin/env node
// @prism-hook-runtime — PRISM delivers this file into a consumer's `.claude/hooks/`.
// A copy carrying this line is PRISM's own and is replaced in place; one without it
// is the consumer's own file and is backed up to `.bak` before being replaced.
/**
 * Two `PreToolUse` gates on the shell tool, switched by
 * `.ai-skills/config.json#hooks` (ADR-0076). PRISM's config fill writes both
 * flags as `true`, and only a `true` value turns a gate on.
 *
 * - **Commit cleanup pass** (`hooks.commitCleanupPass`): the first `git
 *   commit` on each HEAD is denied with a pointer to
 *   `.prism/references/cleanup-pass.md`; the retry of the same command goes
 *   through. State is saved before the deny, so a crash between the deny and
 *   the retry fails open rather than looping.
 * - **Push verification** (`hooks.pushVerification`): `commands.lint` and
 *   `commands.format` run before every `git push`, and a non-zero exit denies
 *   the push with the output tail. A command that times out or cannot start
 *   allows the push and says so — a silent allow would make a broken lint
 *   command indistinguishable from a passing one. `lint` is skipped when git
 *   runs PRISM's own `pre-push` shim and `gitHooks.prePush.command`, trimmed,
 *   equals `commands.lint`, trimmed, and `format` the same way against
 *   PRISM's `pre-commit` shim and `gitHooks.preCommit.command`, because the
 *   git hook already ran that command. A different command still runs, since
 *   the git hook covers only its own globs and a broad lint would go unrun.
 *
 * The contract every path keeps: exit 0, at most one deny per invocation, and
 * nothing written when the config has no `hooks` block. A `git commit && git
 * push` one-liner surfaces the commit hold first; the retry evaluates the
 * push.
 *
 * The gate recognizes a `git commit` / `git push` segment in the command text
 * — the same technique `hook.mjs` uses to judge `git` subcommands for the
 * write gate — because no harness exposes a pre-commit event of its own.
 */
import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";

import { MAX_EMISSION_BYTES, pruneStaleRouteState } from "./architect-route.mjs";
import { readShellCall } from "./harnesses.mjs";
import {
	isForeignPayload,
	parseEventFlag,
	readStdin,
	resolveHarnessFromArgv,
	walkCommand,
} from "./hook.mjs";
import { readGitHooksState } from "./git-hooks/install.mjs";
import { asRecord, isCommandNotFound } from "./lib/command.mjs";
import {
	judgeWorktreeCopy,
	readChildDeny,
	UNION_PARENT_ENV,
	UNTIMED_GATE_DEADLINE_MS,
} from "./lib/worktree-union.mjs";

const STATE_FILE_PREFIX = "git-gates-state.";

const DEFAULT_PUSH_VERIFICATION_TIMEOUT_MS = 120000;

/**
 * The push-verification command slots, each paired with the git hook that
 * already runs the same check once that hook is installed and configured.
 *
 * @type {Array<{ slot: "lint" | "format", gitHook: "pre-push" | "pre-commit", gitHooksKey: "prePush" | "preCommit" }>}
 */
const PUSH_VERIFICATION_SLOTS = [
	{ slot: "lint", gitHook: "pre-push", gitHooksKey: "prePush" },
	{ slot: "format", gitHook: "pre-commit", gitHooksKey: "preCommit" },
];

const COMMIT_DENY_REASON = [
	"Cleanup pass before this commit (once per HEAD — the retry of this same command goes through).",
	"Re-read the diff with the three lenses, fix what is in the local frame, log the rest under ## Cleanup Items:",
	"cat .prism/references/cleanup-pass.md",
	"git diff --cached",
].join("\n");

/**
 * One recognized segment: which gate it reaches, and every `-C <dir>` the
 * invocation carried, in order, unresolved — git applies each relative to
 * the one before, so the caller resolves the chain against the command's
 * own working directory.
 *
 * @typedef {Object} GitGateSegment
 * @property {"commit" | "push"} subcommand
 * @property {string[]} directories
 */

/**
 * The `git` subcommand one command segment runs, or `null` when the segment
 * is not a `git` invocation.
 *
 * Leading `NAME=value` assignments and a leading `env` are skipped, so
 * `MSYS_NO_PATHCONV=1 git commit` reads as a commit. The head token must be
 * `git` or a path ending in `git`. Between the head and the subcommand, `-C
 * <dir>`, `-c <k=v>`, `--git-dir`, `--work-tree`, `--namespace`, and
 * `--config-env` consume their value and every other `-`-prefixed token is
 * skipped; the first bare token is the subcommand. `-C` values are kept because they move the repo the commit
 * lands in; `--git-dir` and `--work-tree` also do, and are an accepted gap —
 * a commit spelled that way is keyed on the working directory's HEAD.
 *
 * @param {string[]} tokens
 * @returns {{subcommand: string, args: string[], directories: string[]} | null}
 */
function resolveGitInvocation(tokens) {
	let index = 0;
	while (
		index < tokens.length &&
		(/^[A-Za-z_][A-Za-z0-9_]*=/.test(tokens[index]) || tokens[index] === "env")
	) {
		index++;
	}

	const head = tokens[index] ?? "";
	if (head !== "git" && !/[/\\]git$/.test(head)) {
		return null;
	}

	/** @type {string[]} */
	const directories = [];
	index++;
	while (index < tokens.length) {
		const token = tokens[index];
		if (!token.startsWith("-")) {
			return { subcommand: token, args: tokens.slice(index + 1), directories };
		}

		if (token === "-C" && index + 1 < tokens.length) {
			directories.push(tokens[index + 1]);
		}

		const takesValue = [
			"-C",
			"-c",
			"--git-dir",
			"--work-tree",
			"--namespace",
			"--config-env",
		].includes(token);
		index += takesValue ? 2 : 1;
	}

	return null;
}

/**
 * The directories an `env` wrapper in a segment's words moves to, in order,
 * from its `-C <dir>`, `--chdir <dir>`, and `--chdir=<dir>` options. `env`
 * runs before `git`, so each resolves before the `git -C` chain does.
 *
 * `segment.cwd` cannot supply these: an `env -C` to a relative directory
 * reads as null there, the same as no change.
 *
 * @param {import("./lib/segments.mjs").Segment} segment
 * @returns {string[]}
 */
function readEnvDirectories(segment) {
	if (!segment.wrappers.includes("env")) {
		return [];
	}

	const { words } = segment;
	const start = words.findIndex((word) => path.basename(word) === "env");
	/** @type {string[]} */
	const directories = [];
	for (let index = start + 1; start !== -1 && index < words.length; ) {
		const word = words[index];
		if (!word.startsWith("-") || word === "--") {
			break;
		}

		if ((word === "-C" || word === "--chdir") && index + 1 < words.length) {
			directories.push(words[index + 1]);
		} else if (word.startsWith("--chdir=")) {
			directories.push(word.slice("--chdir=".length));
		}

		const takesValue = ["-u", "--unset", "-C", "--chdir", "-S", "--split-string"].includes(word);
		index += takesValue ? 2 : 1;
	}

	return directories;
}

/**
 * The `commit` and `push` segments a shell command runs, in order, one entry
 * per matching segment, each carrying the `-C` directories it was given.
 *
 * `commit` counts with any flags — an `--amend` rewrites content the cleanup
 * pass should see. `push` counts with any flags except `--delete`/`-d`, where
 * there is nothing to verify. Every other subcommand, and any command whose
 * head is not `git`, yields nothing: `gh pr create`, `git merge`, and
 * `echo "git commit"` are all silent.
 *
 * The walk unwraps `bash -c`, `env`, and `timeout`, and reads a heredoc body
 * as data unless a shell reads it, so a body line is a command only when a
 * shell reads the heredoc. A segment that runs in a container is skipped: its
 * repo is not the session's. An `env -C` or `env --chdir` directory leads the
 * segment's directories, ahead of the `git -C` chain.
 *
 * Text the walk could not read is split on `;`, `&`, `|`, parentheses, and
 * line breaks, and each piece is read from its first word that is `git` or a
 * path ending in `/git`. That finds a commit or push behind a wrapper such as
 * `timeout 60` or a brace, but it is a text scan and not a parse: it also
 * reads a `git` that only a quoted string or an argument names, which holds
 * a commit or push that was never going to run.
 *
 * @param {string | undefined} command
 * @returns {GitGateSegment[]}
 */
export function detectGitSegments(command) {
	if (typeof command !== "string" || command.trim().length === 0) {
		return [];
	}

	/** @type {GitGateSegment[]} */
	const segments = [];
	const { segments: walked, unreadable } = walkCommand(command);
	for (const segment of walked) {
		if (segment.container !== null) {
			continue;
		}

		const invocation = resolveGitInvocation(segment.argv);
		if (invocation !== null) {
			segments.push(
				...toGateSegments(invocation, readEnvDirectories(segment))
			);
		}
	}

	for (const text of unreadable) {
		for (const piece of text.split(/[;&|()\n]+/)) {
			const words = piece.replace(/["'`$]/g, "").split(/\s+/).filter(Boolean);
			const gitAt = words.findIndex((word) => /^git$|[/\\]git$/.test(word));
			const invocation = gitAt === -1 ? null : resolveGitInvocation(words.slice(gitAt));
			if (invocation !== null) {
				segments.push(...toGateSegments(invocation, []));
			}
		}
	}

	return segments;
}

/**
 * The gate segment a `git` invocation reaches, as a list of zero or one.
 *
 * @param {{subcommand: string, args: string[], directories: string[]}} invocation
 * @param {string[]} envDirectories
 * @returns {GitGateSegment[]}
 */
function toGateSegments(invocation, envDirectories) {
	const directories = [...envDirectories, ...invocation.directories];
	if (invocation.subcommand === "commit") {
		return [{ subcommand: "commit", directories }];
	}

	const deletes = invocation.args.some((arg) => arg === "--delete" || arg === "-d");

	return invocation.subcommand === "push" && !deletes
		? [{ subcommand: "push", directories }]
		: [];
}

/**
 * The real, canonical spelling of `dir` — on Windows this expands an 8.3
 * short name and resolves a junction; on POSIX it resolves a symlink — or
 * `path.resolve(dir)` when the directory cannot be inspected.
 *
 * The fallback is required, not defensive: `resolveSegmentDir` builds a
 * segment's directory from `-C` tokens with no filesystem check, so a
 * command like `git -C does-not-exist commit` reaches this walk with a
 * `startDir` that is not on disk, and `realpathSync.native` throws `ENOENT`
 * on a path that does not exist.
 *
 * @param {string} dir
 * @returns {string}
 */
function resolveCanonicalDir(dir) {
	try {
		return realpathSync.native(dir);
	} catch {
		return path.resolve(dir);
	}
}

/**
 * Walks upward from `startDir` to the first directory containing
 * `.ai-skills/config.json`, or `null` when the walk reaches `stopDir` (or
 * the filesystem root) without finding one. `stopDir` is inclusive: it is
 * checked, and the walk ends there.
 *
 * Both bounds are canonicalized before the walk starts, because a caller's
 * `stopDir` — typically `git rev-parse --show-toplevel`, which always
 * answers in the canonical long form — can spell the same directory
 * differently than `startDir` does. Comparing the two spellings as plain
 * text would make the stop check never fire, and the walk would climb past
 * the intended boundary into an enclosing repo's config.
 *
 * Deliberately not `findRepoRoot` from `architect-route.mjs`: that keys on
 * `.prism/architect/manifest.json`, a different feature's file, and a consumer
 * with a config but no manifest would have the gates silently off.
 *
 * @param {string} startDir
 * @param {string | null} [stopDir]
 * @returns {Promise<string | null>}
 */
export async function findConfigRoot(startDir, stopDir = null) {
	let dir = resolveCanonicalDir(startDir);
	const canonicalStopDir = stopDir === null ? null : resolveCanonicalDir(stopDir);

	while (true) {
		try {
			await fs.access(path.join(dir, ".ai-skills", "config.json"));
			return dir;
		} catch {
			// Not here — keep walking up.
		}

		if (canonicalStopDir !== null && path.relative(canonicalStopDir, dir) === "") {
			return null;
		}

		const parent = path.dirname(dir);
		if (parent === dir) {
			return null;
		}
		dir = parent;
	}
}

/**
 * The working-tree root of the git repo `dir` sits in, or `null` when `dir`
 * is not inside one.
 *
 * @param {string} dir
 * @returns {string | null}
 */
function resolveGitToplevel(dir) {
	const result = spawnSync("git", ["rev-parse", "--show-toplevel"], {
		cwd: dir,
		encoding: "utf8",
		timeout: 5000,
		windowsHide: true,
	});
	if (result.error || result.status !== 0) {
		return null;
	}

	const toplevel = result.stdout.trim();
	return toplevel.length > 0 ? path.resolve(toplevel) : null;
}

/**
 * The directory a segment's `git` runs in: the command's own working
 * directory with each `-C` applied in order, the way git applies them.
 *
 * @param {string} cwd
 * @param {GitGateSegment} segment
 * @returns {string}
 */
function resolveSegmentDir(cwd, segment) {
	return segment.directories.reduce((dir, next) => path.resolve(dir, next), cwd);
}

/**
 * The parsed consumer config, or `null` when it cannot be read or is not
 * JSON. A parse failure announces itself on stderr because a config the
 * consumer just edited by hand is the likeliest cause, and a gate that goes
 * quiet on a typo is one the consumer will not know to fix.
 *
 * @param {string} configRoot
 * @returns {Promise<Record<string, unknown> | null>}
 */
async function loadConsumerConfig(configRoot) {
	let raw;
	try {
		raw = await fs.readFile(path.join(configRoot, ".ai-skills", "config.json"), "utf8");
	} catch {
		return null;
	}

	try {
		const parsed = JSON.parse(raw);
		return typeof parsed === "object" && parsed !== null ? parsed : null;
	} catch {
		process.stderr.write("git-gates: .ai-skills/config.json is not valid JSON — gates off\n");
		return null;
	}
}

/**
 * @param {string} configRoot
 * @param {string} scopeId
 * @returns {string}
 */
function buildStateFilePath(configRoot, scopeId) {
	const safeScopeId = scopeId.replace(/[^a-zA-Z0-9._-]/g, "_");
	return path.join(configRoot, ".prism", `${STATE_FILE_PREFIX}${safeScopeId}.json`);
}

/**
 * The per-scope cleanup-pass state, or an empty one when the file is absent,
 * unreadable, or not the shape this version writes. The file is a cache: an
 * unrecognized one costs one repeated hold rather than a bricked gate.
 *
 * @param {string} statePath
 * @returns {Promise<{cleanupPassSeen: string[]}>}
 */
async function loadGateState(statePath) {
	try {
		const parsed = JSON.parse(await fs.readFile(statePath, "utf8"));
		return {
			cleanupPassSeen: Array.isArray(parsed.cleanupPassSeen) ? parsed.cleanupPassSeen : [],
		};
	} catch {
		return { cleanupPassSeen: [] };
	}
}

/**
 * Persists the gate state atomically — a tmp file in the same directory
 * followed by `rename`, the pattern `saveRouteState` uses, so a hook process
 * killed mid-write leaves either the prior state or the new one.
 *
 * @param {string} statePath
 * @param {{cleanupPassSeen: string[]}} state
 * @returns {Promise<void>}
 */
async function saveGateState(statePath, state) {
	await fs.mkdir(path.dirname(statePath), { recursive: true });

	const tmpPath = `${statePath}.tmp`;
	await fs.writeFile(tmpPath, `${JSON.stringify(state, null, "\t")}\n`, "utf8");

	try {
		await fs.rename(tmpPath, statePath);
	} catch (error) {
		await fs.rm(tmpPath, { force: true });
		throw error;
	}
}

/**
 * The HEAD sha of the repo a commit lands in, or `"unborn"` when there is
 * none — a repo with no commits yet is still gated once on its first commit.
 *
 * Resolved from the commit's own directory rather than the config root: a
 * `git -C <dir> commit` into a separate nested repo would otherwise be keyed
 * on the config root's unchanging HEAD and skip the hold for the rest of the
 * session after the first one.
 *
 * @param {string} commitDir
 * @returns {string}
 */
function resolveHeadKey(commitDir) {
	const head = spawnSync("git", ["rev-parse", "HEAD"], {
		cwd: commitDir,
		encoding: "utf8",
		timeout: 5000,
		windowsHide: true,
	});
	if (head.error || head.status !== 0) {
		return "unborn";
	}

	const sha = head.stdout.trim();
	return sha.length > 0 ? sha : "unborn";
}

/**
 * Serializes one harness envelope, or `null` on a host whose envelope is not
 * known — the same fail-open `hook.mjs` applies to `emitDeny`.
 *
 * @param {unknown} envelope
 * @returns {string | null}
 */
function serializeEnvelope(envelope) {
	return envelope === null || envelope === undefined ? null : JSON.stringify(envelope);
}

/**
 * The cleanup-pass hold: one deny per HEAD per scope. Save-before-deny is what makes
 * the retry go through — if the save itself fails (a read-only `.prism/`), the
 * commit is allowed with a stderr line rather than held forever.
 *
 * @param {import("./harnesses.mjs").HarnessSpec} spec
 * @param {string} configRoot
 * @param {string} scopeId
 * @param {string} commitDir the directory the commit runs in, after any `-C`
 * @returns {Promise<string | null>}
 */
async function runCommitGate(spec, configRoot, scopeId, commitDir) {
	await pruneStaleRouteState(configRoot, STATE_FILE_PREFIX);

	const statePath = buildStateFilePath(configRoot, scopeId);
	const state = await loadGateState(statePath);
	const headKey = resolveHeadKey(commitDir);
	if (state.cleanupPassSeen.includes(headKey)) {
		return null;
	}

	state.cleanupPassSeen.push(headKey);
	try {
		await saveGateState(statePath, state);
	} catch {
		process.stderr.write("git-gates: could not record cleanup-pass state — commit allowed\n");
		return null;
	}

	return serializeEnvelope(spec.emitDeny(COMMIT_DENY_REASON));
}

/**
 * The last `MAX_EMISSION_BYTES` of a command's combined output, cut at a line
 * boundary so the reason never opens mid-line.
 *
 * @param {string} stdout
 * @param {string} stderr
 * @returns {string}
 */
function formatOutputTail(stdout, stderr) {
	const combined = `${stdout ?? ""}${stderr ?? ""}`.trimEnd();
	if (Buffer.byteLength(combined, "utf8") <= MAX_EMISSION_BYTES) {
		return combined;
	}

	const tail = Buffer.from(combined, "utf8")
		.subarray(-MAX_EMISSION_BYTES)
		.toString("utf8");
	const firstLineBreak = tail.indexOf("\n");

	return firstLineBreak === -1 ? tail : tail.slice(firstLineBreak + 1);
}

/**
 * The push gate: `commands.lint` then `commands.format`, sequentially so a
 * deny names exactly one command. `shell: true` because `pnpm` is a `.cmd`
 * shim on Windows and the config value is a shell line, not an argv.
 *
 * @param {import("./harnesses.mjs").HarnessSpec} spec
 * @param {string} configRoot
 * @param {Record<string, unknown>} config
 * @param {Record<string, unknown>} hooks
 * @returns {string | null}
 */
function runPushGate(spec, configRoot, config, hooks) {
	const commands =
		typeof config.commands === "object" && config.commands !== null
			? /** @type {Record<string, unknown>} */ (config.commands)
			: {};
	const configuredTimeout = hooks.pushVerificationTimeoutMs;
	const timeout =
		typeof configuredTimeout === "number" && configuredTimeout > 0
			? configuredTimeout
			: DEFAULT_PUSH_VERIFICATION_TIMEOUT_MS;

	const gitHooks = asRecord(config.gitHooks);
	const activeGitHooks = readGitHooksState(configRoot).active;

	for (const { slot, gitHook, gitHooksKey } of PUSH_VERIFICATION_SLOTS) {
		const command = commands[slot];
		if (typeof command !== "string" || command.trim().length === 0) {
			continue;
		}

		const gitHookCommand = asRecord(gitHooks[gitHooksKey]).command;
		if (
			activeGitHooks[gitHook] &&
			typeof gitHookCommand === "string" &&
			gitHookCommand.trim() === command.trim()
		) {
			process.stderr.write(
				`git-gates: skipped commands.${slot}; the installed ${gitHook} git hook runs the same command\n`
			);
			continue;
		}

		const result = spawnSync(command, {
			shell: true,
			cwd: configRoot,
			encoding: "utf8",
			timeout,
			maxBuffer: 8 * 1024 * 1024,
			windowsHide: true,
		});

		const spawnError = /** @type {NodeJS.ErrnoException | undefined} */ (result.error);
		if (spawnError || isCommandNotFound(result)) {
			const why =
				spawnError?.code === "ETIMEDOUT"
					? `timed out after ${timeout}ms`
					: `could not start (${spawnError?.code ?? "command not found"})`;
			const line = `git-gates: \`${command}\` ${why} — push allowed, run it yourself`;
			process.stderr.write(`${line}\n`);

			return serializeEnvelope(spec.emitAllow(line));
		}

		if (result.status !== 0) {
			const reason =
				`Push verification failed: \`${command}\` exited ${result.status}. Fix, commit the fix, then retry the push.\n` +
				`--- last lines of output ---\n${formatOutputTail(result.stdout, result.stderr)}`;

			return serializeEnvelope(spec.emitDeny(reason));
		}
	}

	return null;
}

/**
 * The config that governs a segment: found by walking up from the directory
 * the segment's `git` runs in, and no further than that repo's own toplevel.
 * A separate nested repo is therefore governed by its own config or by none
 * — the enclosing repo's gates never reach into it, and its `commands.*`
 * never run there. Returns `null` when no config governs the directory or the
 * config carries no `hooks` block.
 *
 * `cache` is keyed by config root so a `git commit && git push` one-liner
 * reads and, on a parse error, announces the same file once.
 *
 * @param {string} dir
 * @param {Map<string, GateContext | null>} cache
 * @returns {Promise<GateContext | null>}
 */
async function resolveGateContext(dir, cache) {
	const configRoot = await findConfigRoot(dir, resolveGitToplevel(dir));
	if (configRoot === null) {
		return null;
	}

	if (cache.has(configRoot)) {
		return cache.get(configRoot) ?? null;
	}

	const config = await loadConsumerConfig(configRoot);
	const context =
		config === null || typeof config.hooks !== "object" || config.hooks === null
			? null
			: {
					configRoot,
					config,
					hooks: /** @type {Record<string, unknown>} */ (config.hooks),
				};
	cache.set(configRoot, context);

	return context;
}

/**
 * @typedef {Object} GateContext
 * @property {string} configRoot
 * @property {Record<string, unknown>} config
 * @property {Record<string, unknown>} hooks
 */

/**
 * Computes one harness's git-gates result for an already-read stdin payload —
 * the JSON string to write to stdout, or `null` when nothing should be written.
 * Every early exit is a `null`: a kill switch, an unparseable payload, a
 * foreign payload, a tool the harness does not list as shell, a missing scope
 * id, a command with no `commit`/`push` segment, no config governing the
 * directory a segment runs in, or a config with no `hooks` block.
 *
 * Does no process-level I/O beyond stderr, so a test can call it directly.
 * `env` is a parameter for the same reason.
 *
 * @param {string} tool
 * @param {import("./harnesses.mjs").HarnessSpec} spec
 * @param {string} rawStdin
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {Promise<string | null>}
 */
export async function runGitGatesArm(tool, spec, rawStdin, env = process.env) {
	if (env.PRISM_HOOK_DISABLE === "1" || env.PRISM_HOOK_DENY_DISABLE === "1") {
		return null;
	}

	try {
		/** @type {import("./harnesses.mjs").HookPayload} */
		let payload;
		try {
			payload = JSON.parse(rawStdin);
		} catch {
			return null;
		}

		if (isForeignPayload(tool, payload)) {
			return null;
		}

		const call = readShellCall(tool, payload);
		if (call === null) {
			return null;
		}

		const scopeId = spec.scopeId(payload);
		if (!scopeId) {
			return null;
		}

		const segments = detectGitSegments(call.command);
		const commit = segments.find((segment) => segment.subcommand === "commit");
		const push = segments.find((segment) => segment.subcommand === "push");
		if (commit === undefined && push === undefined) {
			return null;
		}

		const cwd = payload.cwd ?? process.cwd();
		/** @type {Map<string, GateContext | null>} */
		const contexts = new Map();

		if (commit !== undefined) {
			const commitDir = resolveSegmentDir(cwd, commit);
			const context = await resolveGateContext(commitDir, contexts);
			if (context !== null && context.hooks.commitCleanupPass === true) {
				const deny = await runCommitGate(spec, context.configRoot, scopeId, commitDir);
				if (deny !== null) {
					return deny;
				}
			}
		}

		// A union child skips the push commands, because main's copy already
		// ran them for this push.
		if (push !== undefined && !env[UNION_PARENT_ENV]) {
			const context = await resolveGateContext(resolveSegmentDir(cwd, push), contexts);
			if (context !== null && context.hooks.pushVerification === true) {
				return runPushGate(spec, context.configRoot, context.config, context.hooks);
			}
		}

		return null;
	} catch (error) {
		process.stderr.write(
			`git-gates failed: ${error instanceof Error ? error.message : String(error)}\n`
		);
		return null;
	}
}

/**
 * Entry path. Mirrors `hook.mjs`'s `main`: the kill switch is checked before
 * stdin is parsed, every path sets `process.exitCode` and returns so pending
 * stdout writes drain, and only `--event=PreToolUse` dispatches — any other
 * event exits 0 with nothing written.
 */
async function main() {
	if (process.env.PRISM_HOOK_DISABLE === "1") {
		process.exitCode = 0;
		return;
	}

	const argv = process.argv.slice(2);
	const resolved = resolveHarnessFromArgv(argv);
	if (resolved === null) {
		process.exitCode = 0;
		return;
	}

	let rawStdin = "";
	try {
		rawStdin = await readStdin();
	} catch {
		process.exitCode = 0;
		return;
	}

	if (parseEventFlag(argv) !== "PreToolUse") {
		process.exitCode = 0;
		return;
	}

	const started = performance.now();
	let output = await runGitGatesArm(resolved.tool, resolved.spec, rawStdin);
	// The fail-open allow envelope is not a deny, so a worktree copy's deny
	// still replaces it.
	if (output === null || readChildDeny(output) === null) {
		const reason = judgeWorktreeCopy({
			self: fileURLToPath(import.meta.url),
			cwd: readPayloadCwd(rawStdin),
			argv,
			stdin: rawStdin,
			deadlineMs: UNTIMED_GATE_DEADLINE_MS,
			// Main already budgets its push commands inside the host's
			// timeout, so the child's deadline starts after them.
			excludedMs: performance.now() - started,
		});
		const envelope = reason === null ? null : resolved.spec.emitDeny(reason);
		if (envelope !== null) {
			output = serializeEnvelope(envelope);
		}
	}
	if (output !== null) {
		process.stdout.write(output);
	}
	process.exitCode = 0;
}

/**
 * The directory a payload names, read the way the arm reads it: its `cwd`,
 * or this process's own directory when the payload names none.
 *
 * @param {string} rawStdin
 * @returns {string | undefined}
 */
function readPayloadCwd(rawStdin) {
	try {
		const payload = JSON.parse(rawStdin);
		return typeof payload?.cwd === "string" ? payload.cwd : process.cwd();
	} catch {
		return undefined;
	}
}

/**
 * Only runs `main()` — which blocks on stdin — when this file is the process
 * entry point, so a test importing `runGitGatesArm` does not hang on a stdin
 * that never ends. `argv[1]` is resolved through symlinks, as Node resolves the
 * module's own URL, so a gate started through a symlinked directory still runs.
 */
const isEntryPoint =
	process.argv[1] !== undefined &&
	fileURLToPath(import.meta.url) === realpathSync(process.argv[1]);

if (isEntryPoint) {
	main().catch(() => {
		process.exitCode = 0;
	});
}
