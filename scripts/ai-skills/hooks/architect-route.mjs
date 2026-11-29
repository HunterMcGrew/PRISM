// @prism-hook-runtime — PRISM delivers this file into a consumer's `.claude/hooks/`.
// A copy carrying this line is PRISM's own and is replaced in place; one without it
// is the consumer's own file and is backed up to `.bak` before being replaced.
/**
 * Read-triggered architect-context routing (ADR-0071).
 *
 * Architect-context routing keys on the working diff — `prism-plan`
 * startup step 3 matches the diff against `.prism/architect/manifest.json`.
 * A prompt-driven task carries an unrelated diff (or none at all), so the
 * target path's own architect doc never loads through that route. `Read` is
 * a strict precondition for `Edit` in every host that gates on it, so a hook
 * firing after `Read` lands the governing doc before any edit is possible —
 * nearer the work than a session-start copy, and current because it re-reads
 * the doc from disk on every call rather than replaying a cached one.
 *
 * `resolveArchitectNag` is host-agnostic: it takes a file path and a session
 * id and returns a nag naming the matched docs by path, or `null` when
 * nothing matches or every matched doc has already been read or announced
 * this session. It never injects a doc's body, and it names each doc at
 * most once per session. Reading and announcing are tracked separately:
 * only a real `Read` of a doc's own path credits it as delivered, because
 * naming is not delivering. Each harness's own wire
 * shape (`hooks/harnesses.mjs`) owns only the stdin/stdout envelope for its
 * host; `hooks/hook.mjs` dispatches to this resolver for the actual
 * decision, so the routing logic is written and tested once.
 *
 * A zero-dependency `.mjs` module, so the hook delivered into a consumer's
 * `.claude/hooks/` runs under plain `node` with no `tsx` or `node_modules`
 * on hand. `architect-route.d.mts` ships beside it in PRISM's own tree so
 * `verify-manifest-coverage.ts` and any other TypeScript importer resolve
 * its types.
 */
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { constants as fsConstants } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";

import {
	compileMatcher,
	listManifestRoutes,
	listManifestUmbrellas,
} from "./lib/match.mjs";

/**
 * Where every manifest route value resolves from. Exported because the deny
 * arm's remedy names a `cat`-able repo-relative path while the `read` array
 * and the routes themselves speak in values relative to this directory —
 * spelling the prefix a second time at the message site is how the two
 * notions drift apart.
 */
export const ARCHITECT_DIR_PREFIX = ".prism/architect/";

const NAG_PREFIX = "Architect context for this path is unread: ";
const NAG_SUFFIX = " (under .prism/architect/).";

/**
 * Ceiling on the total emitted nag payload, in bytes — insurance against a
 * future manifest fan-out pushing the joined nag toward Claude Code's
 * `additionalContext` truncation point (10,000 characters, past which the
 * channel swaps in a file preview the model never opens; see ADR-0071), not
 * what keeps today's nag safe on its own. One exception: the nag never
 * emits zero docs, so a single doc's own formatted entry is still emitted
 * even if it alone exceeds this bound (`formatNag` forces `included` to at
 * least 1) — no doc path in this repo's manifest is long enough to trigger it.
 */
export const MAX_EMISSION_BYTES = 8000;

/** The manifest itself lives under `.prism/architect/` but is never a routable doc value — see `extractArchitectDocPath`. */
const MANIFEST_FILE_NAME = "manifest.json";

/**
 * Returns the doc identifier (relative to `.prism/architect/`, matching the
 * value shape manifest routes use) when `relativePath` is a read of a doc
 * file under that directory, or `null` otherwise. A read of `manifest.json`
 * itself returns `null` — it's the routing table, not a doc, and no route's
 * value is ever `"manifest.json"`, so crediting it into the `read` array
 * would add a name that can never mean anything to a caller.
 *
 * @param {string} relativePath
 * @returns {string | null}
 */
function extractArchitectDocPath(relativePath) {
	if (!relativePath.startsWith(ARCHITECT_DIR_PREFIX)) {
		return null;
	}

	const docPath = relativePath.slice(ARCHITECT_DIR_PREFIX.length);
	return docPath.length > 0 && docPath !== MANIFEST_FILE_NAME ? docPath : null;
}

/**
 * Formats the nag payload naming every doc in `unreadDocs` by path, holding
 * the joined text under `MAX_EMISSION_BYTES` whenever the list allows it.
 * When the full list doesn't fit, names as many docs as fit and appends a
 * `(+N more matched)` count for the rest — a truncated list that says so is
 * honest about what was dropped; a silently clipped one reads as complete.
 * One doc is always named even when its own formatted entry alone exceeds
 * the ceiling — see `MAX_EMISSION_BYTES`.
 *
 * Returns the docs the text actually named alongside it, not just the text.
 * Announce-once bookkeeping marks a doc as delivered, and a doc dropped
 * behind the `(+N more matched)` tail was not delivered — deriving that
 * boundary a second time at the call site would have to stay in sync with
 * this function forever, so the boundary is reported from where it is drawn.
 *
 * @param {string[]} unreadDocs
 * @returns {{text: string, includedDocs: string[]}}
 */
export function formatNag(unreadDocs) {
	const full = `${NAG_PREFIX}${unreadDocs.join(", ")}${NAG_SUFFIX}`;
	if (Buffer.byteLength(full, "utf8") <= MAX_EMISSION_BYTES) {
		return { text: full, includedDocs: [...unreadDocs] };
	}

	let included = 0;
	for (let count = 1; count <= unreadDocs.length; count++) {
		const remaining = unreadDocs.length - count;
		const tail = remaining > 0 ? ` (+${remaining} more matched)` : "";
		const candidate = `${NAG_PREFIX}${unreadDocs.slice(0, count).join(", ")}${NAG_SUFFIX}${tail}`;
		if (Buffer.byteLength(candidate, "utf8") > MAX_EMISSION_BYTES) {
			break;
		}
		included = count;
	}
	included = Math.max(included, 1);

	const includedDocs = unreadDocs.slice(0, included);
	const remaining = unreadDocs.length - included;
	const tail = remaining > 0 ? ` (+${remaining} more matched)` : "";

	return {
		text: `${NAG_PREFIX}${includedDocs.join(", ")}${NAG_SUFFIX}${tail}`,
		includedDocs,
	};
}

/**
 * Converts a hook-supplied file path (absolute on every host observed so far)
 * to a manifest-matchable path relative to the repo root, using forward
 * slashes regardless of platform. Returns `null` for a path outside the repo
 * — nothing in `manifest.json` can match it, and treating it as a miss here
 * keeps that judgment call in one place instead of leaking into every caller.
 *
 * @param {string} repoRoot
 * @param {string} filePath
 * @returns {string | null}
 */
export function toRepoRelativePath(repoRoot, filePath) {
	const absoluteFilePath = path.isAbsolute(filePath)
		? filePath
		: path.resolve(repoRoot, filePath);
	const relative = path.relative(repoRoot, absoluteFilePath);

	if (relative.startsWith("..") || path.isAbsolute(relative)) {
		return null;
	}

	return relative.split(path.sep).join("/");
}

/**
 * Walks upward from `startDir` looking for `.prism/architect/manifest.json`,
 * returning the first directory that contains it, or `null` if the walk
 * reaches the filesystem root without finding one.
 *
 * A hook's `cwd` is the session's working directory, not necessarily the
 * repo root. Without this walk, a session started in a subdirectory makes
 * `loadManifest` throw `ENOENT` for the whole session — indistinguishable,
 * from the transcript, from a path that genuinely has no manifest route.
 * Resolving the real root first means a missing manifest afterward tells the
 * truth: there really is no manifest to route against.
 *
 * @param {string} startDir
 * @returns {Promise<string | null>}
 */
export async function findRepoRoot(startDir) {
	let dir = path.resolve(startDir);

	while (true) {
		const candidate = path.join(dir, ".prism", "architect", "manifest.json");
		try {
			await fs.access(candidate);
			return dir;
		} catch {
			// Not here — keep walking up.
		}

		const parent = path.dirname(dir);
		if (parent === dir) {
			return null;
		}
		dir = parent;
	}
}

/**
 * Reads and parses `.prism/architect/manifest.json` from the given repo root.
 *
 * @param {string} repoRoot
 * @returns {Promise<Record<string, string | string[]>>}
 */
async function loadManifest(repoRoot) {
	const manifestPath = path.join(
		repoRoot,
		".prism",
		"architect",
		"manifest.json"
	);
	const raw = await fs.readFile(manifestPath, "utf8");
	return JSON.parse(raw);
}

/**
 * One compiled matcher per route pattern, for the life of the process.
 *
 * `compileMatcher` builds a fresh `RegExp` on every call, and the shell arm
 * asks about every path-shaped token in a command — a long `git commit -m`
 * yields hundreds of tokens, each one walking the whole manifest, all of it
 * on the synchronous `PreToolUse` path. Keyed by the pattern string and
 * bounded by the manifest's route count, which is small and fixed.
 *
 * @type {Map<string, (filePath: string) => boolean>}
 */
const matcherCache = new Map();

/** @param {string} pattern @returns {(filePath: string) => boolean} */
function resolveMatcher(pattern) {
	let matcher = matcherCache.get(pattern);
	if (matcher === undefined) {
		matcher = compileMatcher(pattern);
		matcherCache.set(pattern, matcher);
	}

	return matcher;
}

/**
 * Returns every doc the manifest routes `relativePath` to, in first-match
 * order with duplicates removed. Reuses `compileMatcher` from
 * `lib/match.mjs` rather than re-deriving the three matcher shapes (exact,
 * directory-prefix, glob) a second time.
 *
 * @param {Record<string, string | string[]>} manifest
 * @param {string} relativePath
 * @returns {string[]}
 */
export function matchDocsForPath(manifest, relativePath) {
	const docs = [];
	const seen = new Set();

	for (const [pattern, docOrDocs] of listManifestRoutes(manifest)) {
		if (!resolveMatcher(pattern)(relativePath)) {
			continue;
		}

		const entryDocs = Array.isArray(docOrDocs) ? docOrDocs : [docOrDocs];
		for (const doc of entryDocs) {
			if (!seen.has(doc)) {
				seen.add(doc);
				docs.push(doc);
			}
		}
	}

	return docs;
}

/**
 * Returns the subset of `docs` (relative to `.prism/architect/`) that exist
 * on disk under `repoRoot`, logging each missing one to stderr. A manifest
 * route can name a doc that was renamed or deleted without the route being
 * updated to match; nagging a path forever would follow, because crediting a
 * doc as read requires an observed `Read` of that exact path (see
 * `resolveArchitectNag` step 1), and a file that does not exist can never
 * produce one. Skipping it here is the fail-open choice consistent with the
 * rest of this hook: a stale manifest entry degrades to silence, not to a
 * permanent unreadable nag.
 *
 * @param {string} repoRoot
 * @param {string[]} docs
 * @returns {Promise<string[]>}
 */
async function filterDocsOnDisk(repoRoot, docs) {
	const checked = await Promise.all(
		docs.map(async (doc) => {
			const docPath = path.join(repoRoot, ARCHITECT_DIR_PREFIX, doc);
			try {
				await fs.access(docPath);
				return doc;
			} catch {
				process.stderr.write(
					`architect-route: manifest doc "${doc}" does not exist on disk — skipping from nag\n`
				);
				return null;
			}
		})
	);
	return checked.filter((doc) => doc !== null);
}

/** How long the state-directory lookup waits on `git` before falling back, the same limit the commit gate gives each git call. */
const GIT_LOOKUP_TIMEOUT_MS = 5_000;

/** @type {Map<string, Promise<string>>} */
const routeStateDirCache = new Map();

/**
 * Returns the directory that holds `repoRoot`'s route state: the repo's git
 * common dir, or `<repoRoot>/.prism` when there is none to use.
 *
 * Every worktree of one repo shares the common dir, so keeping the state
 * there lets a doc read in one worktree clear a gate in another (see
 * `checkDocCredited`). A root outside any git repo, a `git` call that fails
 * or outlives `GIT_LOOKUP_TIMEOUT_MS`, or a common dir that fails a `W_OK`
 * check falls back to `.prism`, because a host sandbox that keeps `.git`
 * read-only would otherwise drop every credit and deny the same doc forever.
 *
 * Cached per root for the life of the process, so a hook call spawns `git`
 * at most once per root it judges.
 *
 * @param {string} repoRoot
 * @returns {Promise<string>}
 */
export function resolveRouteStateDir(repoRoot) {
	let stateDir = routeStateDirCache.get(repoRoot);
	if (stateDir === undefined) {
		stateDir = findRouteStateDir(repoRoot);
		routeStateDirCache.set(repoRoot, stateDir);
	}

	return stateDir;
}

/** @param {string} repoRoot @returns {Promise<string>} */
async function findRouteStateDir(repoRoot) {
	// An inherited `GIT_DIR`, such as from a hook run inside a git hook, would
	// point git at another repo than the one `repoRoot` sits in.
	const env = { ...process.env };
	delete env.GIT_DIR;
	delete env.GIT_WORK_TREE;
	delete env.GIT_COMMON_DIR;

	try {
		const stdout = await new Promise((resolve, reject) => {
			execFile(
				"git",
				["-C", repoRoot, "rev-parse", "--path-format=absolute", "--git-common-dir"],
				{ env, timeout: GIT_LOOKUP_TIMEOUT_MS },
				(error, out) => (error ? reject(error) : resolve(out))
			);
		});
		const commonDir = await fs.realpath(String(stdout).trim());
		await fs.access(commonDir, fsConstants.W_OK);
		return commonDir;
	} catch {
		return path.join(repoRoot, ".prism");
	}
}

/**
 * @param {string} repoRoot
 * @param {string} scopeId
 * @returns {Promise<string>}
 */
async function buildStateFilePath(repoRoot, scopeId) {
	const safeScopeId = scopeId.replace(/[^a-zA-Z0-9._-]/g, "_");
	return path.join(
		await resolveRouteStateDir(repoRoot),
		`architect-route-state.${safeScopeId}.json`
	);
}

/** @type {Map<string, Promise<string>>} */
const realRootCache = new Map();

/**
 * The realpath a credit records and compares roots by, so a worktree reached
 * through a symlink is still one root.
 *
 * @param {string} repoRoot
 * @returns {Promise<string>}
 */
function resolveRealRoot(repoRoot) {
	let realRoot = realRootCache.get(repoRoot);
	if (realRoot === undefined) {
		realRoot = fs.realpath(repoRoot).catch(() => path.resolve(repoRoot));
		realRootCache.set(repoRoot, realRoot);
	}

	return realRoot;
}

/**
 * The sha256 hex of `repoRoot`'s copy of `doc`, or `null` when it cannot be
 * read.
 *
 * @param {string} repoRoot
 * @param {string} doc
 * @returns {Promise<string | null>}
 */
async function hashDoc(repoRoot, doc) {
	try {
		const bytes = await fs.readFile(path.join(repoRoot, ARCHITECT_DIR_PREFIX, doc));
		return createHash("sha256").update(bytes).digest("hex");
	} catch {
		return null;
	}
}

/**
 * Whether a `read` entry is a credit this version recognizes. A bare doc
 * string from an older runtime is not, so it clears nothing and costs one
 * re-read rather than an unchecked allow.
 *
 * @param {unknown} entry
 * @returns {entry is {doc: string, root: string, hash: string}}
 */
function isRouteCredit(entry) {
	if (entry === null || typeof entry !== "object") {
		return false;
	}

	const { doc, root, hash } = /** @type {Record<string, unknown>} */ (entry);
	return typeof doc === "string" && typeof root === "string" && typeof hash === "string";
}

/**
 * Builds the one test both the deny arm and the announce arm use to decide
 * whether this scope has read `doc` for `repoRoot`.
 *
 * A credit clears its doc at the root it was read under whatever the doc's
 * text is now, so a scope that edits a doc it read is not sent back to read
 * it again. At any other root it clears only when that root's copy hashes to
 * the bytes that were read, so a worktree whose copy differs still gates. A
 * doc with no credit at all is never hashed.
 *
 * Hashes are cached for the life of the returned function only, so a caller
 * that edits a doc and asks again in the same process never sees a stale one.
 *
 * @param {{doc: string, root: string, hash: string}[]} credits
 * @param {string} repoRoot
 * @returns {Promise<(doc: string) => Promise<boolean>>}
 */
async function checkDocCredited(credits, repoRoot) {
	const realRoot = await resolveRealRoot(repoRoot);
	/** @type {Map<string, Promise<string | null>>} */
	const hashes = new Map();

	return async (doc) => {
		const docCredits = credits.filter((credit) => credit.doc === doc);
		if (docCredits.length === 0) {
			return false;
		}
		if (docCredits.some((credit) => credit.root === realRoot)) {
			return true;
		}

		let hash = hashes.get(doc);
		if (hash === undefined) {
			hash = hashDoc(repoRoot, doc);
			hashes.set(doc, hash);
		}
		const currentHash = await hash;

		return currentHash !== null && docCredits.some((credit) => credit.hash === currentHash);
	};
}

/**
 * The docs in `docs` that `isCredited` does not clear, in input order.
 *
 * @param {string[]} docs
 * @param {(doc: string) => Promise<boolean>} isCredited
 * @returns {Promise<string[]>}
 */
async function filterUncreditedDocs(docs, isCredited) {
	const credited = await Promise.all(docs.map(isCredited));
	return docs.filter((_, index) => !credited[index]);
}

/**
 * Loads the per-scope read-tracking state. Returns `{ read: [], announced: [] }`
 * when no state file exists yet — per `lazy-artifacts.md`, this file is
 * created on first write, never seeded — and also when an existing file
 * cannot be read or parsed, or has no `read`/`announced` array (missing,
 * truncated, hand-edited into invalid JSON, or written under a schema this
 * version doesn't recognize). This state is a cache, not a record: treating
 * unrecognized state the same as absent costs nothing and the worst outcome
 * is one doc getting re-nagged, versus re-throwing and bricking the hook for
 * the rest of the session with no repair path.
 *
 * `read` keeps only `{doc, root, hash}` credits (`isRouteCredit`), so the
 * next save drops any entry an older runtime wrote.
 *
 * `umbrellaAcks` holds the `<doc>\n<heading>` keys the umbrella speed bump
 * has already stopped once. Every save rewrites the whole file, so a load
 * that dropped the list would make the next save erase it and re-deny the
 * retry the speed bump promised would pass.
 *
 * @param {string} repoRoot
 * @param {string} scopeId
 * @returns {Promise<{read: {doc: string, root: string, hash: string}[], announced: string[], umbrellaAcks: string[]}>}
 */
export async function loadRouteState(repoRoot, scopeId) {
	try {
		const raw = await fs.readFile(await buildStateFilePath(repoRoot, scopeId), "utf8");
		const parsed = JSON.parse(raw);
		return {
			read: Array.isArray(parsed.read) ? parsed.read.filter(isRouteCredit) : [],
			announced: Array.isArray(parsed.announced) ? parsed.announced : [],
			umbrellaAcks: Array.isArray(parsed.umbrellaAcks) ? parsed.umbrellaAcks : [],
		};
	} catch {
		return { read: [], announced: [], umbrellaAcks: [] };
	}
}

/** State files older than this are pruned on every save — see `pruneStaleRouteState`. */
const STALE_STATE_FILE_AGE_MS = 24 * 60 * 60 * 1000;

/**
 * Removes sibling `<filePrefix>*.json` and orphaned `<filePrefix>*.json.tmp`
 * files, and `<filePrefix>*.json.lock` directories a killed hook left behind,
 * last modified more than `STALE_STATE_FILE_AGE_MS` ago. One file
 * accumulates per session with nothing to remove them otherwise — the
 * `.gitignore` glob keeps them out of `git status`, so they'd otherwise grow
 * unbounded and invisibly in `.prism/`. A `.tmp` orphan is exactly the file
 * an atomic write leaves behind when a hook process is killed mid-write
 * (before the `rename` to the final path), so it earns the same reap as a
 * stale finished state file. A day is long enough that no session still in
 * progress loses its state; failures here (a file removed between the listing
 * and the unlink, a permissions error) are swallowed — pruning is best-effort
 * housekeeping, never a reason to fail the save it rides along with.
 *
 * The prefix is a parameter because `git-gates.mjs` keeps its own state
 * family beside this one and reaps it on the same schedule; one sweep with
 * two age constants in two files would be two sources of truth for one
 * concern.
 *
 * @param {string} repoRoot
 * @param {string} [filePrefix]
 * @returns {Promise<void>}
 */
export async function pruneStaleRouteState(
	repoRoot,
	filePrefix = "architect-route-state."
) {
	const stateDir = path.join(repoRoot, ".prism");
	const now = Date.now();

	let entries;
	try {
		entries = await fs.readdir(stateDir);
	} catch {
		return;
	}

	for (const entry of entries) {
		const isLock = entry.endsWith(".json.lock");
		if (
			!entry.startsWith(filePrefix) ||
			!(entry.endsWith(".json") || entry.endsWith(".json.tmp") || isLock)
		) {
			continue;
		}

		const entryPath = path.join(stateDir, entry);
		try {
			const stats = await fs.stat(entryPath);
			if (now - stats.mtimeMs > STALE_STATE_FILE_AGE_MS) {
				await (isLock ? fs.rmdir(entryPath) : fs.rm(entryPath, { force: true }));
			}
		} catch {
			// Best-effort — a file removed between readdir and stat, or a
			// permissions error, is not a reason to fail the caller's save.
		}
	}
}

/**
 * The 24-hour sweep of `pruneStaleRouteState`, run over a state directory
 * other than `<repoRoot>/.prism`, such as the git common dir. It repeats the
 * loop rather than sharing one with `pruneStaleRouteState`, because that
 * function's signature and body are also used by `git-gates.mjs`.
 *
 * @param {string} stateDir
 * @returns {Promise<void>}
 */
async function pruneStaleRouteStateDir(stateDir) {
	const now = Date.now();

	let entries;
	try {
		entries = await fs.readdir(stateDir);
	} catch {
		return;
	}

	for (const entry of entries) {
		const isLock = entry.endsWith(".json.lock");
		if (
			!entry.startsWith("architect-route-state.") ||
			!(entry.endsWith(".json") || entry.endsWith(".json.tmp") || isLock)
		) {
			continue;
		}

		const entryPath = path.join(stateDir, entry);
		try {
			const stats = await fs.stat(entryPath);
			if (now - stats.mtimeMs > STALE_STATE_FILE_AGE_MS) {
				await (isLock ? fs.rmdir(entryPath) : fs.rm(entryPath, { force: true }));
			}
		} catch {
			// Best-effort, as in `pruneStaleRouteState`.
		}
	}
}

/**
 * Persists the per-scope read-tracking state atomically — a tmp file in
 * the same directory followed by `rename`, so a hook process killed
 * mid-write leaves either the prior state or the new one, never a
 * half-written file the next `Read` would choke on. Also prunes stale
 * sibling state files from past sessions, in the state directory and in
 * `<repoRoot>/.prism`, where files from before the common-dir move age out.
 *
 * @param {string} repoRoot
 * @param {string} scopeId
 * @param {{read: {doc: string, root: string, hash: string}[], announced: string[], umbrellaAcks?: string[]}} state
 * @returns {Promise<void>}
 */
export async function saveRouteState(repoRoot, scopeId, state) {
	const targetPath = await buildStateFilePath(repoRoot, scopeId);
	const stateDir = path.dirname(targetPath);
	await fs.mkdir(stateDir, { recursive: true });

	const tmpPath = `${targetPath}.tmp`;
	await fs.writeFile(tmpPath, `${JSON.stringify(state, null, "\t")}\n`, "utf8");

	try {
		await fs.rename(tmpPath, targetPath);
	} catch (error) {
		await fs.rm(tmpPath, { force: true });
		throw error;
	}

	if (stateDir !== path.join(repoRoot, ".prism")) {
		await pruneStaleRouteStateDir(stateDir);
	}
	await pruneStaleRouteState(repoRoot);
}

/** A lock older than this was left by a killed process, and the next taker removes it. */
const STATE_LOCK_STALE_MS = 10_000;

/** How long a hook waits for the lock before updating unlocked, so a stuck lock never stalls a tool call. */
const STATE_LOCK_WAIT_MS = 2_000;

const STATE_LOCK_RETRY_MS = 10;

/**
 * Runs `update` while holding the scope's state lock, so its load and its save
 * are one step that no other hook process can interleave with.
 *
 * Every hook call is its own process, and a tool batch spawns them at once.
 * Without the lock, each loads the same state, adds its own doc, and saves, so
 * every save but the last drops the docs the others added. The deny arm reads
 * that same `read` array, so a lost credit is a doc the gate demands again
 * right after it was read. Eight concurrent reads credited four before this
 * lock existed.
 *
 * The lock is a directory, because `mkdir` either creates it or fails on every
 * platform the runtime runs on, with no dependency. A lock the hook cannot take
 * within `STATE_LOCK_WAIT_MS` is skipped and the update runs unlocked. That
 * brings back the lost-update risk for that one call, which is cheaper than a
 * hook that stalls the tool call it observes. Removing a stale lock races with
 * a second taker that saw it stale too, which costs the same.
 *
 * @template T
 * @param {string} repoRoot
 * @param {string} scopeId
 * @param {() => Promise<T>} update
 * @returns {Promise<T>}
 */
export async function withRouteStateLock(repoRoot, scopeId, update) {
	const lockPath = `${await buildStateFilePath(repoRoot, scopeId)}.lock`;
	await fs.mkdir(path.dirname(lockPath), { recursive: true });

	const held = await acquireStateLock(lockPath);
	try {
		return await update();
	} finally {
		if (held) {
			await fs.rmdir(lockPath).catch(() => {});
		}
	}
}

/**
 * Takes the lock at `lockPath`, returning `false` when it could not within
 * `STATE_LOCK_WAIT_MS`.
 *
 * @param {string} lockPath
 * @returns {Promise<boolean>}
 */
async function acquireStateLock(lockPath) {
	const deadline = Date.now() + STATE_LOCK_WAIT_MS;

	while (true) {
		try {
			await fs.mkdir(lockPath);
			return true;
		} catch (error) {
			if (/** @type {NodeJS.ErrnoException} */ (error).code !== "EEXIST") {
				return false;
			}
		}

		if (Date.now() >= deadline) {
			return false;
		}

		// A stale lock that will not come away, such as a file squatting the
		// path, ends the wait. Retrying it would spin until the host kills
		// the hook.
		const stats = await fs.stat(lockPath).catch(() => null);
		if (stats !== null && Date.now() - stats.mtimeMs > STATE_LOCK_STALE_MS) {
			const removed = await fs.rmdir(lockPath).then(
				() => true,
				() => false
			);
			if (!removed) {
				return false;
			}

			continue;
		}

		await new Promise((resolve) => setTimeout(resolve, STATE_LOCK_RETRY_MS));
	}
}

/**
 * Returns the docs a write to `filePath` is gated on — every doc a manifest
 * route names for that path that this scope's credits do not clear at
 * `repoRoot` (`checkDocCredited`) and that still exists on disk — or an
 * empty array when the write is clear. Values are
 * relative to `ARCHITECT_DIR_PREFIX`, the same shape the `read` array and the
 * routes themselves use.
 *
 * Read-only by construction, and that is the point rather than an
 * incidental property. `resolveArchitectNag` above writes state on every
 * call; a deny must not, because a denied write has to be able to produce the
 * same message again after the model's remedy fails. `announced` is ignored
 * here for the same reason the announce arm tracks it separately: naming a
 * doc is not delivering it, so an announced-but-unread doc still gates.
 *
 * @param {string} repoRoot
 * @param {string} filePath
 * @param {string} scopeId
 * @returns {Promise<string[]>}
 */
export async function resolveUnreadDocs(repoRoot, filePath, scopeId) {
	const relativePath = toRepoRelativePath(repoRoot, filePath);
	if (relativePath === null) {
		return [];
	}

	const manifest = await loadManifest(repoRoot);
	const matchedDocs = matchDocsForPath(manifest, relativePath);
	if (matchedDocs.length === 0) {
		return [];
	}

	const state = await loadRouteState(repoRoot, scopeId);
	const unreadDocs = await filterUncreditedDocs(
		matchedDocs,
		await checkDocCredited(state.read, repoRoot)
	);
	if (unreadDocs.length === 0) {
		return [];
	}

	return filterDocsOnDisk(repoRoot, unreadDocs);
}

/**
 * Narrows `filePaths` to the ones a manifest route matches, preserving input
 * order — the narrowing the shell arm runs before it asks the shared deny
 * question (see `resolveShellCandidatePaths` in `hook.mjs`). A path no route
 * matches is never denied on any verb.
 *
 * Batched rather than one-path-at-a-time because the shell arm asks about
 * every path-shaped token in a command, and a per-path entry point would
 * re-read and re-parse the manifest once per token. Batching hoists the read
 * and the parse only — each token still walks every route, which is why
 * `matchDocsForPath` compiles each route's matcher once per process rather
 * than once per token.
 *
 * @param {string} repoRoot
 * @param {string[]} filePaths
 * @returns {Promise<string[]>}
 */
export async function filterRoutedPaths(repoRoot, filePaths) {
	if (filePaths.length === 0) {
		return [];
	}

	const manifest = await loadManifest(repoRoot);

	return filePaths.filter((filePath) => {
		const relativePath = toRepoRelativePath(repoRoot, filePath);
		return (
			relativePath !== null && matchDocsForPath(manifest, relativePath).length > 0
		);
	});
}

/**
 * Resolves what to tell the model about architect context for a file read,
 * or `null` when there is nothing to say — either no manifest route matches
 * the path, or every matching doc has already been named this session
 * (`announced`).
 *
 * Two things happen on every call, in order:
 *
 * 1. **Credit a read.** If `filePath` is itself a doc under
 *    `.prism/architect/` *and* the caller passed `credit: true`, that doc is
 *    marked read — an observed effect, not an assumption. The credit records
 *    the root's realpath and the sha256 of the bytes on disk, replacing any
 *    earlier credit for the same doc and root, so a re-read after an edit
 *    refreshes the hash other roots compare against. A doc counts as
 *    delivered only once its own path is actually read; naming it in a nag
 *    is not delivery, so an unread doc keeps being named until this fires
 *    for it. `read` is the only array a write-time deny gate ever clears
 *    against. The caller owns the `credit` judgment because only it can see
 *    whether the observed call read the whole document: a ranged `Read`, a
 *    `head`, and a `Grep` hit all name a path without delivering it.
 *    Under-crediting costs one re-read, while over-crediting silently
 *    defeats the gate, so `credit` defaults to `false`.
 * 2. **Announce the unannounced.** If `filePath` matches one or more
 *    manifest routes, every matched doc that is neither credited at this
 *    root, by the deny arm's rule (`checkDocCredited`), nor already
 *    `announced` this session, and confirmed to still exist on disk
 *    (`filterDocsOnDisk`), is named by path in a single payload — no doc
 *    bodies are ever injected. Excluding `read` docs here matters for the
 *    same-call case: step 1 may have just credited the doc this very read
 *    is of, and that doc must never announce itself. Each doc is named at
 *    most once per session: once emitted it is added to `announced` and
 *    never emitted again, even if it is never actually read. The payload is
 *    capped at `MAX_EMISSION_BYTES`; see `formatNag`. Only the docs the
 *    emitted text names enter `announced` — a doc dropped behind the
 *    `(+N more matched)` tail is still unannounced, so a later read in the
 *    same session names it. Marking the whole candidate list announced
 *    would silence the dropped tail for the session without ever naming it,
 *    which is exactly the honesty the truncation exists to keep.
 *
 * Both steps run under the scope's state lock (`withRouteStateLock`), because
 * a tool batch spawns one hook process per call and the deny arm reads the
 * same `read` array this writes.
 *
 * @param {string} repoRoot
 * @param {string} filePath
 * @param {string} scopeId
 * @param {{credit?: boolean}} [options]
 * @returns {Promise<string | null>}
 */
export async function resolveArchitectNag(
	repoRoot,
	filePath,
	scopeId,
	options = {}
) {
	const relativePath = toRepoRelativePath(repoRoot, filePath);
	if (relativePath === null) {
		return null;
	}

	return withRouteStateLock(repoRoot, scopeId, () =>
		creditAndAnnounce(repoRoot, relativePath, scopeId, options.credit === true)
	);
}

/**
 * The body of `resolveArchitectNag`, run while its caller holds the lock.
 *
 * @param {string} repoRoot
 * @param {string} relativePath
 * @param {string} scopeId
 * @param {boolean} credit
 * @returns {Promise<string | null>}
 */
async function creditAndAnnounce(repoRoot, relativePath, scopeId, credit) {
	const state = await loadRouteState(repoRoot, scopeId);
	let read = state.read;
	const announcedSet = new Set(state.announced);

	const docJustRead = credit ? extractArchitectDocPath(relativePath) : null;
	// A doc that cannot be read back, such as one deleted since the `Read`,
	// earns no credit, because a credit with no hash could never be checked.
	const hash = docJustRead === null ? null : await hashDoc(repoRoot, docJustRead);
	if (docJustRead !== null && hash !== null) {
		const root = await resolveRealRoot(repoRoot);
		const isSameCredit = (/** @type {{doc: string, root: string}} */ entry) =>
			entry.doc === docJustRead && entry.root === root;
		if (read.find(isSameCredit)?.hash !== hash) {
			read = [...read.filter((entry) => !isSameCredit(entry)), { doc: docJustRead, root, hash }];
			await saveRouteState(repoRoot, scopeId, {
				...state,
				read,
				announced: [...announcedSet],
			});
		}
	}

	const manifest = await loadManifest(repoRoot);
	const matchedDocs = matchDocsForPath(manifest, relativePath);
	const unreadDocs = await filterUncreditedDocs(
		matchedDocs,
		await checkDocCredited(read, repoRoot)
	);
	const unannouncedDocs = unreadDocs.filter((doc) => !announcedSet.has(doc));
	if (unannouncedDocs.length === 0) {
		return null;
	}

	const resolvableDocs = await filterDocsOnDisk(repoRoot, unannouncedDocs);
	if (resolvableDocs.length === 0) {
		return null;
	}

	const { text, includedDocs } = formatNag(resolvableDocs);
	for (const doc of includedDocs) {
		announcedSet.add(doc);
	}
	await saveRouteState(repoRoot, scopeId, {
		...state,
		read,
		announced: [...announcedSet],
	});

	return text;
}

// --- Umbrella-section speed bump ---

// A path under one of these gets the rule wording, keyed on its `load:` key.
const RULE_DIR_PREFIXES = [".prism/rules/", ".prism/custom/rules/"];
const PLACEMENT_POINTER =
	".prism/architect/guides/writing-an-architect-doc.md § Where new content goes";
const BREVITY_POINTER =
	".prism/rules/writing-voice.md § Keep it short enough to be read";
const HEADINGS_SHOWN = 3;
const ROUTES_SHOWN = 4;

/**
 * Returns the `##` to `######` heading lines an edit adds to a file, trimmed,
 * in order, without duplicates. A heading the file already carries is not
 * new, which covers an edit that repeats one as surrounding context. A `#`
 * line is a document's title and never counts.
 *
 * A line inside a fenced code block in the edit text is quoted text, not
 * structure, so it is skipped. Fence tracking is best effort: it sees only
 * the edit text, so an `Edit` whose `new_string` opens mid-fence reads its
 * closing fence as an opening one and can miss a heading after it.
 *
 * @param {string} editText
 * @param {string} currentText
 * @returns {string[]}
 */
export function extractNewHeadings(editText, currentText) {
	const existing = new Set(currentText.split("\n").map((line) => line.trim()));
	/** @type {string[]} */
	const headings = [];
	/** @type {string | null} */
	let openFence = null;

	for (const rawLine of editText.split("\n")) {
		const line = rawLine.trim();
		const fence = /^(`{3,}|~{3,})/.exec(line)?.[1];
		if (fence !== undefined) {
			// A fence closes only on a run of the same character at least as long
			// as the one that opened it, so a ``` line inside a ```` block is text.
			if (openFence === null) {
				openFence = fence;
			} else if (fence[0] === openFence[0] && fence.length >= openFence.length) {
				openFence = null;
			}
			continue;
		}
		if (openFence !== null || !/^#{2,6}\s+\S/.test(line)) {
			continue;
		}
		if (!existing.has(line) && !headings.includes(line)) {
			headings.push(line);
		}
	}

	return headings;
}

/** Joins up to `shown` items with commas, then appends `and N more`. @param {string[]} items @param {number} shown @returns {string} */
function joinCapped(items, shown) {
	const listed = items.slice(0, shown).join(", ");
	const rest = items.length - shown;
	return rest > 0 ? `${listed}, and ${rest} more` : listed;
}

/**
 * The route patterns that deliver an architect doc, in manifest order. A doc
 * outside `.prism/architect/` has none.
 *
 * @param {Record<string, unknown>} manifest
 * @param {string} relativePath
 * @returns {string[]}
 */
function findDocRoutes(manifest, relativePath) {
	const doc = extractArchitectDocPath(relativePath);
	if (doc === null) {
		return [];
	}

	return listManifestRoutes(manifest)
		.filter(([, value]) => (Array.isArray(value) ? value : [value]).includes(doc))
		.map(([pattern]) => pattern);
}

/**
 * Says when a rule file loads, read off its own `load:` frontmatter key. A
 * rule with no key, or one this does not recognize, is described as always
 * loaded, because that is the costliest reading and the one a writer should
 * weigh.
 *
 * @param {string} currentText
 * @returns {string}
 */
function describeRuleLoad(currentText) {
	const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---/.exec(currentText)?.[1] ?? "";
	const load = /^load:\s*(\w+)/m.exec(frontmatter)?.[1];
	if (load === "paths") {
		return "a rule file that loads whenever its `paths` match";
	}
	if (load === "skill") {
		return "a rule file that loads whenever a skill cites it";
	}
	return "a rule file that loads in every session";
}

/**
 * The speed bump's deny text. A rule file has no route to show, so it gets
 * its own wording, keyed on the rule directory rather than on the absence of
 * a route — an ADR has no route either and loads in no session.
 *
 * @param {string} relativePath
 * @param {string[]} headings
 * @param {string[]} routes
 * @param {string} currentText
 * @returns {string}
 */
export function formatUmbrellaReason(relativePath, headings, routes, currentText) {
	const headingList = joinCapped(
		headings.map((heading) => `"${heading}"`),
		HEADINGS_SHOWN
	);

	if (RULE_DIR_PREFIXES.some((prefix) => relativePath.startsWith(prefix))) {
		return `You're adding ${headingList} to \`${relativePath}\`, ${describeRuleLoad(currentText)}. Name the files this section governs. If it applies whichever file is being touched, retry this edit unchanged. If not, put it in a routed architect doc, per ${PLACEMENT_POINTER}, and keep what stays short, per ${BREVITY_POINTER}.`;
	}

	const placement = `put it in the topic doc that owns the subject or a new doc with its own route, per ${PLACEMENT_POINTER}`;
	if (routes.length === 0) {
		return `You're adding ${headingList} to \`${relativePath}\`, an umbrella doc no route delivers yet. Name the files this section governs. If it belongs to the whole area this doc covers, retry this edit unchanged. If not, ${placement}.`;
	}

	return `You're adding ${headingList} to \`${relativePath}\`, an umbrella doc that loads on ${joinCapped(routes, ROUTES_SHOWN)}. A section here costs every session that reaches those routes. Name the files this section governs. If it applies to every file those routes reach, retry this edit unchanged. If not, ${placement}.`;
}

/**
 * The umbrella speed bump, run once a write has cleared the read-credit gate.
 * Returns the deny reason for the first umbrella file in `edits` whose edit
 * adds a heading this scope has not been stopped on, or `null` when every
 * edit is clear.
 *
 * The acknowledgement is saved before the reason is returned, so the retry of
 * the same edit finds it and passes. A save that fails returns `null` instead:
 * a deny with no recorded acknowledgement would deny every retry, which turns
 * a speed bump into a wall with no way through. Every new heading in the
 * edit is acknowledged at once, including those the deny counts in its
 * `and N more` tail rather than naming, so one retry clears the whole edit.
 *
 * @param {string} repoRoot
 * @param {string} scopeId
 * @param {{filePath: string, editText: string}[]} edits
 * @returns {Promise<string | null>}
 */
export async function resolveUmbrellaSpeedBump(repoRoot, scopeId, edits) {
	if (edits.length === 0) {
		return null;
	}

	const manifest = await loadManifest(repoRoot);
	const umbrellaMatchers = listManifestUmbrellas(manifest).map(resolveMatcher);
	if (umbrellaMatchers.length === 0) {
		return null;
	}

	const state = await loadRouteState(repoRoot, scopeId);
	const acked = new Set(state.umbrellaAcks);

	for (const { filePath, editText } of edits) {
		const relativePath = toRepoRelativePath(repoRoot, filePath);
		if (
			relativePath === null ||
			!umbrellaMatchers.some((matches) => matches(relativePath))
		) {
			continue;
		}

		// A file being created has no headings yet, so every one it adds is new.
		const currentText = await fs
			.readFile(path.join(repoRoot, relativePath), "utf8")
			.catch(() => "");
		const unacked = extractNewHeadings(editText, currentText).filter(
			(heading) => !acked.has(`${relativePath}\n${heading}`)
		);
		if (unacked.length === 0) {
			continue;
		}

		try {
			// Reloaded under the lock, so a credit another hook process saved
			// since `state` was read survives this save.
			await withRouteStateLock(repoRoot, scopeId, async () => {
				const latest = await loadRouteState(repoRoot, scopeId);
				await saveRouteState(repoRoot, scopeId, {
					...latest,
					umbrellaAcks: [
						...new Set([
							...latest.umbrellaAcks,
							...unacked.map((heading) => `${relativePath}\n${heading}`),
						]),
					],
				});
			});
		} catch (error) {
			process.stderr.write(
				`architect-route: umbrella acknowledgement not saved, allowing: ${error instanceof Error ? error.message : String(error)}\n`
			);
			return null;
		}

		return formatUmbrellaReason(
			relativePath,
			unacked,
			findDocRoutes(manifest, relativePath),
			// A file being created has no `load:` key on disk yet, so read the one
			// the new content declares.
			currentText === "" ? editText : currentText
		);
	}

	return null;
}
