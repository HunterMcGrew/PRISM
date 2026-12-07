// @prism-hook-runtime — PRISM delivers this file into a consumer's `.claude/hooks/`.
// A copy carrying this line is PRISM's own and is replaced in place; one without it
// is the consumer's own file and is backed up to `.bak` before being replaced.
/**
 * The pattern ratchet: validates the pattern registry and its baseline, counts
 * each entry's regex in the files its globs cover, and holds every count at or
 * below its baseline.
 *
 * `node ratchet.mjs [--update | --report --json] [--timeout-ms <n>]`
 *
 * With no flag it runs the full scan and exits 0 when every total equals its
 * baseline, 1 on a failure it names, and 2 on a usage error, a malformed
 * registry or baseline, or a directory outside a git repo. `--update` rewrites
 * the baseline within the ratchet's rules. `--report --json` prints every
 * entry's state and exits 0 whatever it finds. With no registry each mode
 * passes and writes nothing.
 *
 * Each entry's matching runs in a child process killed at its time budget,
 * because an in-process `RegExp` that backtracks catastrophically cannot be
 * interrupted. The child is this module, started through `process.execPath` on
 * its own realpath, so a caller that imports the counter starts the same copy
 * it imported.
 */
import { spawnSync } from "node:child_process";
import { lstatSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { runGit } from "../commit-gate/tree.mjs";
import { compileMatcher } from "../lib/match.mjs";

/**
 * @typedef {{
 *   id: string,
 *   regex: string,
 *   flags?: string,
 *   globs: string[],
 *   lintRule?: string,
 *   replacement: string,
 *   exemplar: string,
 *   reason: string,
 * }} PatternEntry
 * @typedef {{ schemaVersion: 1, entries: PatternEntry[] }} Registry
 * @typedef {{ schemaVersion: 1, counts: Record<string, number> }} Baseline
 * @typedef {{ entry: string | null, field: string | null, message: string }} Problem
 * @typedef {{ path: string, text?: string }} CountFile
 * @typedef {{ counts: Record<string, Record<string, number>>, timedOut: string[] }} CountResult
 * @typedef {"ok" | "missing" | "matches-own-pattern" | "unknown"} ExemplarState
 * @typedef {{
 *   entry: PatternEntry,
 *   files: Record<string, number> | null,
 *   count: number | null,
 *   exemplar: ExemplarState,
 *   exemplarCount: number,
 * }} EntryResult
 */

export const REGISTRY_PATH = ".prism/patterns.json";
export const BASELINE_PATH = ".prism/patterns-baseline.json";
export const DEFAULT_TIMEOUT_MS = 10_000;

// Only the parent starts a child with this argument, so the usage text leaves it out.
const CHILD_ARG = "--prism-ratchet-count";
const SELF = realpathSync(fileURLToPath(import.meta.url));
const NUL_WINDOW_BYTES = 8000;
const MAX_BUFFER = 256 * 1024 * 1024;
const ALLOWED_FLAGS = "imsu";
const KEBAB_CASE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const REGISTRY_KEYS = ["schemaVersion", "entries"];
const BASELINE_KEYS = ["schemaVersion", "counts"];
const ENTRY_KEYS = [
	"id",
	"regex",
	"flags",
	"globs",
	"lintRule",
	"replacement",
	"exemplar",
	"reason",
];
const USAGE = "Usage: ratchet.mjs [--update | --report --json] [--timeout-ms <n>]";

/** @type {WeakMap<PatternEntry, ((filePath: string) => boolean)[]>} */
const matcherCache = new WeakMap();

/**
 * Validates registry text, reporting every problem rather than the first.
 *
 * Each problem names the entry by its `id`, or by its position such as
 * `entries[2]` when the `id` itself is bad, and the field at fault. Both are
 * null for a fault in the whole file. `registry` is null whenever there is a
 * problem. Touches no disk and runs no git, so a caller can validate a blob.
 *
 * @param {string} text
 * @returns {{ registry: Registry | null, problems: Problem[] }}
 */
export function parseRegistry(text) {
	/** @type {Problem[]} */
	const problems = [];
	const data = parseObject(text, "registry", problems);
	if (data === null) return { registry: null, problems };

	for (const key of Object.keys(data)) {
		if (!REGISTRY_KEYS.includes(key)) {
			problems.push(
				makeProblem(null, key, `the registry has an unknown key "${key}"; its keys are "schemaVersion" and "entries".`)
			);
		}
	}

	if (data["schemaVersion"] !== 1) {
		problems.push(
			makeProblem(null, "schemaVersion", `schemaVersion is ${formatValue(data["schemaVersion"])}; it must be 1.`)
		);
	}

	const entries = data["entries"];
	if (Array.isArray(entries)) {
		/** @type {Set<string>} */
		const seen = new Set();
		entries.forEach((entry, index) => checkEntry(entry, index, seen, problems));
	} else {
		problems.push(makeProblem(null, "entries", `entries is ${formatValue(entries)}; it must be a list of entries.`));
	}

	return problems.length > 0
		? { registry: null, problems }
		: { registry: /** @type {Registry} */ (/** @type {unknown} */ (data)), problems };
}

/**
 * Validates baseline text: `{ "schemaVersion": 1, "counts": { "<id>": <n> } }`
 * with every count a non-negative integer. A bad count's problem names its id
 * as `entry` and `counts` as the field.
 *
 * @param {string} text
 * @returns {{ baseline: Baseline | null, problems: Problem[] }}
 */
export function parseBaseline(text) {
	/** @type {Problem[]} */
	const problems = [];
	const data = parseObject(text, "baseline", problems);
	if (data === null) return { baseline: null, problems };

	for (const key of Object.keys(data)) {
		if (!BASELINE_KEYS.includes(key)) {
			problems.push(
				makeProblem(null, key, `the baseline has an unknown key "${key}"; its keys are "schemaVersion" and "counts".`)
			);
		}
	}

	if (data["schemaVersion"] !== 1) {
		problems.push(
			makeProblem(null, "schemaVersion", `schemaVersion is ${formatValue(data["schemaVersion"])}; it must be 1.`)
		);
	}

	const counts = data["counts"];
	if (isPlainObject(counts)) {
		for (const [id, count] of Object.entries(counts)) {
			if (!Number.isInteger(count) || /** @type {number} */ (count) < 0) {
				problems.push(
					makeProblem(id, "counts", `counts["${id}"] is ${formatValue(count)}; a count is a non-negative integer.`)
				);
			}
		}
	} else {
		problems.push(makeProblem(null, "counts", `counts is ${formatValue(counts)}; it must be an object of id to count.`));
	}

	return problems.length > 0
		? { baseline: null, problems }
		: { baseline: /** @type {Baseline} */ (/** @type {unknown} */ (data)), problems };
}

/**
 * True when one of the entry's globs matches the repo-relative path and the
 * path is not the registry or the baseline, which are never counted.
 *
 * @param {PatternEntry} entry
 * @param {string} filePath
 * @returns {boolean}
 */
export function entryCoversPath(entry, filePath) {
	if (filePath === REGISTRY_PATH || filePath === BASELINE_PATH) return false;

	let matchers = matcherCache.get(entry);
	if (!matchers) {
		matchers = entry.globs.map(compileMatcher);
		matcherCache.set(entry, matchers);
	}

	return matchers.some((matches) => matches(filePath));
}

/**
 * Counts each entry's matches in the files its globs cover, one child process
 * per entry, each killed at `timeoutMs`.
 *
 * The budget is per entry, so a call with several slow entries can take up to
 * their number times the budget. A file given with `text` is counted as given;
 * one without is read from the working tree under `root`, and is skipped when
 * it is missing, not a regular file, or reached through a symlink. Either way a
 * file whose first 8,000 bytes hold a NUL byte is skipped. A file with no match
 * is left out of its entry's counts, and a timed-out entry has no counts at
 * all. Throws a RangeError when `timeoutMs` is not a positive integer, because
 * a zero budget would run the child unbounded.
 *
 * @param {PatternEntry[]} entries
 * @param {CountFile[]} files
 * @param {{ root: string, timeoutMs: number }} options
 * @returns {CountResult}
 */
export function countFiles(entries, files, { root, timeoutMs }) {
	assertBudget(timeoutMs);
	/** @type {CountResult} */
	const result = { counts: {}, timedOut: [] };
	for (const entry of entries) {
		const covered = files.filter((file) => entryCoversPath(entry, file.path));
		const counted = countEntry(entry, covered, root, timeoutMs, null);
		if (counted === null) {
			result.timedOut.push(entry.id);
		} else {
			result.counts[entry.id] = counted.counts;
		}
	}

	return result;
}

// --- Private utilities ---

/**
 * @param {string | null} entry
 * @param {string | null} field
 * @param {string} message
 * @returns {Problem}
 */
function makeProblem(entry, field, message) {
	return { entry, field, message };
}

/** @param {unknown} value */
function formatValue(value) {
	return value === undefined ? "missing" : JSON.stringify(value);
}

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isPlainObject(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * The parsed JSON object, or null after recording why the text is not one.
 *
 * @param {string} text
 * @param {string} name
 * @param {Problem[]} problems
 * @returns {Record<string, unknown> | null}
 */
function parseObject(text, name, problems) {
	/** @type {unknown} */
	let data;
	try {
		data = JSON.parse(text);
	} catch (error) {
		const reason = error instanceof Error ? error.message : String(error);
		problems.push(makeProblem(null, null, `the ${name} is not valid JSON: ${reason}`));

		return null;
	}

	if (!isPlainObject(data)) {
		problems.push(makeProblem(null, null, `the ${name} is ${formatValue(data)}, not a JSON object.`));

		return null;
	}

	return data;
}

/**
 * Records every problem in one registry entry. The entry is named by its id
 * once the id is valid and not a repeat, and by its position otherwise.
 *
 * @param {unknown} entry
 * @param {number} index
 * @param {Set<string>} seen
 * @param {Problem[]} problems
 */
function checkEntry(entry, index, seen, problems) {
	const position = `entries[${index}]`;
	if (!isPlainObject(entry)) {
		problems.push(makeProblem(position, null, `${position} is ${formatValue(entry)}, not an object.`));

		return;
	}

	let label = position;
	const id = entry["id"];
	if (typeof id !== "string" || !KEBAB_CASE.test(id)) {
		problems.push(
			makeProblem(position, "id", `${position}: id is ${formatValue(id)}; an id is kebab-case, such as "no-legacy-fetch".`)
		);
	} else if (seen.has(id)) {
		problems.push(makeProblem(position, "id", `${position}: id "${id}" repeats an earlier entry's; each id is unique.`));
	} else {
		seen.add(id);
		label = id;
	}

	/**
	 * @param {string} field
	 * @param {string} message
	 */
	const fault = (field, message) => problems.push(makeProblem(label, field, `${label}: ${message}`));

	for (const key of Object.keys(entry)) {
		if (!ENTRY_KEYS.includes(key)) {
			fault(key, `unknown key "${key}"; an entry's keys are ${ENTRY_KEYS.map((name) => `"${name}"`).join(", ")}.`);
		}
	}

	const flags = entry["flags"];
	const flagsValid = flags === undefined || checkFlags(flags);
	checkRegex(entry["regex"], flagsValid && typeof flags === "string" ? flags : "", fault);
	if (!flagsValid) {
		fault(
			"flags",
			`flags is ${formatValue(flags)}; flags may hold only ${ALLOWED_FLAGS.split("").join(", ")}, each once, because the engine adds g itself.`
		);
	}

	checkGlobs(entry["globs"], fault);
	if (entry["lintRule"] !== undefined && typeof entry["lintRule"] !== "string") {
		fault("lintRule", `lintRule is ${formatValue(entry["lintRule"])}, not a string.`);
	}

	for (const field of ["replacement", "exemplar", "reason"]) {
		const value = entry[field];
		if (typeof value !== "string" || value.trim() === "") {
			fault(field, `${field} is ${formatValue(value)}; it must be a non-empty string.`);
		} else if (field === "exemplar") {
			const pathFault = findPathFault(value);
			if (pathFault) fault(field, `exemplar "${value}" ${pathFault}.`);
		}
	}
}

/**
 * @param {unknown} flags
 * @returns {boolean}
 */
function checkFlags(flags) {
	if (typeof flags !== "string") return false;

	const letters = flags.split("");

	return (
		letters.every((letter) => ALLOWED_FLAGS.includes(letter)) &&
		new Set(letters).size === letters.length
	);
}

/**
 * @param {unknown} regex
 * @param {string} flags
 * @param {(field: string, message: string) => void} fault
 */
function checkRegex(regex, flags, fault) {
	if (typeof regex !== "string") {
		fault("regex", `regex is ${formatValue(regex)}, not a string.`);

		return;
	}

	/** @type {RegExp} */
	let compiled;
	try {
		compiled = new RegExp(regex, flags);
	} catch (error) {
		fault("regex", `regex ${formatValue(regex)} does not compile: ${error instanceof Error ? error.message : String(error)}`);

		return;
	}

	if (compiled.test("")) {
		fault("regex", `regex ${formatValue(regex)} matches the empty string, so it would count every position in a file.`);
	}
}

/**
 * @param {unknown} globs
 * @param {(field: string, message: string) => void} fault
 */
function checkGlobs(globs, fault) {
	if (!Array.isArray(globs) || globs.length === 0) {
		fault("globs", `globs is ${formatValue(globs)}; it must be a non-empty list of glob strings.`);

		return;
	}

	globs.forEach((glob, index) => {
		if (typeof glob !== "string" || glob === "") {
			fault("globs", `globs[${index}] is ${formatValue(glob)}, not a glob string.`);

			return;
		}

		const pathFault = findPathFault(glob);
		if (pathFault) fault("globs", `globs[${index}] "${glob}" ${pathFault}.`);
	});
}

/**
 * Why a registry path can't be used, or null when it can. Braces never expand
 * in the glob dialect, and the path checks read forward slashes, so a
 * backslash path would slip past them.
 *
 * @param {string} value
 * @returns {string | null}
 */
function findPathFault(value) {
	if (value.includes("\\")) return "holds a backslash; paths use forward slashes";
	if (value.startsWith("/") || /^[A-Za-z]:/.test(value)) return "is absolute; paths are relative to the repo root";
	if (value.split("/").includes("..")) return 'has a ".." segment, which leaves the repo root';
	if (value.includes("{")) return "holds a brace, and braces never expand";

	return null;
}

/** @param {unknown} timeoutMs */
function assertBudget(timeoutMs) {
	if (!Number.isSafeInteger(timeoutMs) || /** @type {number} */ (timeoutMs) <= 0) {
		throw new RangeError(`a time budget is a positive integer of milliseconds, not ${formatValue(timeoutMs)}.`);
	}
}

/**
 * Counts one entry in a child process, with the exemplar's self-match check
 * under the same budget. Returns null when the child runs past the budget.
 * Starts no child when there is nothing to read. `exemplarCount` is null when
 * the exemplar was given but could not be read as text, such as a binary file.
 *
 * @param {PatternEntry} entry
 * @param {CountFile[]} files
 * @param {string} root
 * @param {number} timeoutMs
 * @param {string | null} exemplar
 * @returns {{ counts: Record<string, number>, exemplarCount: number | null } | null}
 */
function countEntry(entry, files, root, timeoutMs, exemplar) {
	if (files.length === 0 && exemplar === null) return { counts: {}, exemplarCount: 0 };

	const input = JSON.stringify({ regex: entry.regex, flags: entry.flags ?? "", root, files, exemplar });
	const child = spawnSync(process.execPath, [SELF, CHILD_ARG], {
		input,
		encoding: "utf8",
		timeout: timeoutMs,
		killSignal: "SIGKILL",
		maxBuffer: MAX_BUFFER,
	});
	if (child.error && /** @type {NodeJS.ErrnoException} */ (child.error).code === "ETIMEDOUT") return null;
	if (child.error) throw child.error;
	if (child.status !== 0) {
		const detail = child.stderr.trim() || `exit ${child.status ?? child.signal}`;
		throw new Error(`the count for "${entry.id}" failed: ${detail}`);
	}

	return JSON.parse(child.stdout);
}

/**
 * The child's side of `countEntry`: reads the job from stdin and prints the
 * counts as JSON.
 */
function runCountChild() {
	const job = JSON.parse(readFileSync(0, "utf8"));
	const pattern = new RegExp(job.regex, `${job.flags}g`);
	/** @type {string | null} */
	let realRoot = null;
	const readFromRoot = (/** @type {string} */ file) => {
		realRoot ??= realpathSync.native(job.root);

		return readTrackedText(realRoot, file);
	};

	// A null prototype keeps a file named `__proto__` as an own key, where `{}` would drop it.
	/** @type {Record<string, number>} */
	const counts = Object.create(null);
	for (const file of /** @type {CountFile[]} */ (job.files)) {
		const text = typeof file.text === "string" ? textUnlessBinary(file.text) : readFromRoot(file.path);
		if (text === null) continue;

		const count = countMatches(pattern, text);
		if (count > 0) counts[file.path] = count;
	}

	/** @type {number | null} */
	let exemplarCount = 0;
	if (job.exemplar !== null) {
		const exemplarText = readFromRoot(job.exemplar);
		exemplarCount = exemplarText === null ? null : countMatches(pattern, exemplarText);
	}

	process.stdout.write(JSON.stringify({ counts, exemplarCount }));
}

/**
 * @param {RegExp} pattern
 * @param {string} text
 */
function countMatches(pattern, text) {
	let count = 0;
	const matches = text.matchAll(pattern);
	while (!matches.next().done) count += 1;

	return count;
}

/**
 * @param {string} text
 * @returns {string | null}
 */
function textUnlessBinary(text) {
	return isBinary(Buffer.from(text.slice(0, NUL_WINDOW_BYTES))) ? null : text;
}

/** @param {Buffer} content */
function isBinary(content) {
	return content.subarray(0, NUL_WINDOW_BYTES).includes(0);
}

/**
 * The real path of a regular file at `file` under `realRoot`, or null when it
 * is missing, not a regular file, or reached through a symlink at any segment,
 * which could lead outside the repo.
 *
 * @param {string} realRoot
 * @param {string} file
 * @returns {string | null}
 */
function resolveRegularFile(realRoot, file) {
	const segments = file.split("/");
	if (path.isAbsolute(file) || segments.includes("..")) return null;

	const expected = path.join(realRoot, ...segments);
	try {
		return realpathSync.native(expected) === expected && lstatSync(expected).isFile() ? expected : null;
	} catch {
		return null;
	}
}

/**
 * @param {string} realRoot
 * @param {string} file
 * @returns {string | null}
 */
function readTrackedText(realRoot, file) {
	const resolved = resolveRegularFile(realRoot, file);
	if (resolved === null) return null;

	const content = readFileSync(resolved);

	return isBinary(content) ? null : content.toString("utf8");
}

/**
 * The tracked paths whose index entries are neither a symlink (mode 120000)
 * nor a submodule (mode 160000). A path at several merge stages is listed
 * once, and is dropped when any stage is one of those.
 *
 * @param {string} root
 * @returns {Set<string>}
 */
function listTrackedFiles(root) {
	/** @type {Map<string, boolean>} */
	const regular = new Map();
	for (const record of runGit(root, ["ls-files", "-s", "-z"], { trim: false }).split("\0")) {
		if (!record) continue;

		const mode = record.slice(0, record.indexOf(" "));
		const file = record.slice(record.indexOf("\t") + 1);
		regular.set(file, (regular.get(file) ?? true) && mode !== "120000" && mode !== "160000");
	}

	return new Set([...regular].filter(([, isRegular]) => isRegular).map(([file]) => file));
}

/**
 * The text of the registry or the baseline, or null when it does not exist.
 *
 * Throws when the file is reached through a symlink at any segment or is not a
 * regular file, because following a symlink could read, and `--update` could
 * write, outside the repo.
 *
 * @param {string} realRoot
 * @param {string} file
 * @returns {string | null}
 */
function readRatchetFile(realRoot, file) {
	const resolved = resolveRegularFile(realRoot, file);
	if (resolved !== null) return readFileSync(resolved, "utf8");

	try {
		lstatSync(path.join(realRoot, file));
	} catch (error) {
		if (/** @type {NodeJS.ErrnoException} */ (error).code === "ENOENT") return null;

		throw error;
	}

	throw new Error(`${file} is reached through a symlink or is not a regular file, so the ratchet leaves it alone.`);
}

/**
 * Counts every entry over the tracked files its globs cover, and checks each
 * exemplar: tracked as a regular file, present on disk, and free of its own
 * pattern.
 *
 * @param {string} root
 * @param {PatternEntry[]} entries
 * @param {number} timeoutMs
 * @returns {EntryResult[]}
 */
function scanEntries(root, entries, timeoutMs) {
	const realRoot = realpathSync.native(root);
	const tracked = listTrackedFiles(root);
	const files = [...tracked].map((file) => ({ path: file }));

	return entries.map((entry) => {
		const exemplarPresent =
			tracked.has(entry.exemplar) && resolveRegularFile(realRoot, entry.exemplar) !== null;
		const covered = files.filter((file) => entryCoversPath(entry, file.path));
		const counted = countEntry(entry, covered, root, timeoutMs, exemplarPresent ? entry.exemplar : null);
		/** @type {ExemplarState} */
		let exemplar = "ok";
		if (!exemplarPresent) {
			exemplar = "missing";
		} else if (counted === null) {
			exemplar = "unknown";
		} else if (counted.exemplarCount === null) {
			exemplar = "missing";
		} else if (counted.exemplarCount > 0) {
			exemplar = "matches-own-pattern";
		}

		return {
			entry,
			files: counted?.counts ?? null,
			count: counted ? Object.values(counted.counts).reduce((sum, count) => sum + count, 0) : null,
			exemplar,
			exemplarCount: counted?.exemplarCount ?? 0,
		};
	});
}

/**
 * @param {number} count
 * @param {string} one
 * @param {string} many
 */
function formatCount(count, one, many) {
	return `${count} ${count === 1 ? one : many}`;
}

/**
 * The lines that tell an agent how to fix an entry's failure.
 *
 * @param {PatternEntry} entry
 * @returns {string[]}
 */
function formatRemedy(entry) {
	return [
		`  replacement: ${entry.replacement}`,
		`  exemplar: ${entry.exemplar}`,
		`  reason: ${entry.reason}`,
	];
}

/**
 * Each file holding a match, with its count, so the agent can find the copies.
 *
 * @param {Record<string, number>} files
 * @returns {string[]}
 */
function formatFiles(files) {
	const paths = Object.keys(files).sort();

	return paths.length === 0 ? [] : ["  files:", ...paths.map((file) => `    ${file}: ${files[file]}`)];
}

/**
 * The exemplar failure for an entry, or null when its exemplar is fine.
 *
 * @param {EntryResult} result
 * @returns {string | null}
 */
function formatExemplarFailure({ entry, exemplar, exemplarCount }) {
	if (exemplar === "missing") {
		return `${entry.id}: exemplar ${entry.exemplar} is missing, untracked, binary, or not a regular file.`;
	}

	if (exemplar === "matches-own-pattern") {
		return `${entry.id}: exemplar ${entry.exemplar} matches its own pattern ${formatCount(exemplarCount, "time", "times")}.`;
	}

	return null;
}

/**
 * The command that rewrites the baseline, spelled from the repo root when
 * this script sits inside the repo.
 *
 * @param {string} realRoot
 */
function formatUpdateCommand(realRoot) {
	const relative = path.relative(realRoot, SELF);
	const script =
		relative.startsWith("..") || path.isAbsolute(relative) ? SELF : relative.split(path.sep).join("/");

	return `node ${script} --update`;
}

/**
 * @param {string} file
 * @param {Problem[]} problems
 */
function formatProblems(file, problems) {
	return [
		`ratchet: ${file} has ${formatCount(problems.length, "problem", "problems")}:`,
		...problems.map((fault) => `  ${fault.message}`),
	].join("\n");
}

/**
 * The full scan's failures, one block per failing entry, then any baseline
 * id the registry no longer holds.
 *
 * @param {EntryResult[]} results
 * @param {Record<string, number> | null} counts
 * @param {number} timeoutMs
 * @param {string} updateCommand
 * @returns {string[]}
 */
function findScanFailures(results, counts, timeoutMs, updateCommand) {
	const lines = [];
	for (const result of results) {
		const { entry, count } = result;
		const baseline = counts && Object.hasOwn(counts, entry.id) ? counts[entry.id] : undefined;
		const failures = [];
		let listFiles = false;
		if (count === null) {
			failures.push(`${entry.id}: timed out after ${timeoutMs} ms, so its count is unknown.`);
		} else if (baseline === undefined) {
			failures.push(
				`${entry.id}: ${formatCount(count, "match", "matches")} and no baseline count; run \`${updateCommand}\` to record it.`
			);
		} else if (count > baseline) {
			failures.push(
				`${entry.id}: ${formatCount(count, "match", "matches")}, above its baseline of ${baseline}. Fix the new copies; the baseline never rises.`
			);
			listFiles = true;
		} else if (count < baseline) {
			failures.push(
				`${entry.id}: ${formatCount(count, "match", "matches")}, below its baseline of ${baseline}; run \`${updateCommand}\` to lower the baseline.`
			);
			listFiles = true;
		}

		const exemplarFailure = formatExemplarFailure(result);
		if (exemplarFailure) failures.push(exemplarFailure);
		if (failures.length === 0) continue;

		lines.push(...failures, ...formatRemedy(entry));
		if (listFiles && result.files) lines.push(...formatFiles(result.files));
	}

	const ids = new Set(results.map((result) => result.entry.id));
	for (const id of Object.keys(counts ?? {}).sort()) {
		if (!ids.has(id)) {
			lines.push(
				`baseline: ${id} has a count of ${counts?.[id]} but no registry entry; run \`${updateCommand}\` to drop it.`
			);
		}
	}

	return lines;
}

/**
 * The baseline `--update` writes: falls lowered, new entries added at their
 * count, retired ids dropped, and a rise or a timeout kept at its old value,
 * with a line for each kept value and each exemplar failure.
 *
 * @param {EntryResult[]} results
 * @param {Record<string, number> | null} counts
 * @param {number} timeoutMs
 * @returns {{ next: Record<string, number>, lines: string[] }}
 */
function planUpdate(results, counts, timeoutMs) {
	/** @type {Record<string, number>} */
	const next = {};
	const lines = [];
	for (const result of results) {
		const { entry, count } = result;
		const old = counts && Object.hasOwn(counts, entry.id) ? counts[entry.id] : undefined;
		const failures = [];
		let listFiles = false;
		if (count === null) {
			if (old !== undefined) next[entry.id] = old;
			const kept = old === undefined ? "it is left out of the baseline" : `its baseline stays at ${old}`;
			failures.push(`${entry.id}: timed out after ${timeoutMs} ms, so ${kept}.`);
		} else if (old === undefined || count < old) {
			next[entry.id] = count;
		} else {
			next[entry.id] = old;
			if (count > old) {
				failures.push(
					`${entry.id}: ${formatCount(count, "match", "matches")}, above its baseline of ${old}, which stays at ${old}. Fix the new copies; the baseline never rises.`
				);
				listFiles = true;
			}
		}

		const exemplarFailure = formatExemplarFailure(result);
		if (exemplarFailure) failures.push(exemplarFailure);
		if (failures.length === 0) continue;

		lines.push(...failures, ...formatRemedy(entry));
		if (listFiles && result.files) lines.push(...formatFiles(result.files));
	}

	return { next, lines };
}

/**
 * The baseline file's text: keys sorted, tab indent, and a final newline.
 * Written by hand because `JSON.stringify` puts an integer-like key such as
 * `"404"` before every other key, whatever order it was added in.
 *
 * @param {Record<string, number>} counts
 */
function serializeBaseline(counts) {
	const ids = Object.keys(counts).sort();
	const body = ids.map((id) => `\t\t${JSON.stringify(id)}: ${counts[id]}`).join(",\n");

	return `{\n\t"schemaVersion": 1,\n\t"counts": {${ids.length > 0 ? `\n${body}\n\t` : ""}}\n}\n`;
}

/**
 * Runs one mode of the command from `cwd`.
 *
 * @param {string} cwd
 * @param {"scan" | "update" | "report"} mode
 * @param {number} timeoutMs
 * @returns {{ code: 0 | 1 | 2, stdout: string, stderr: string }}
 */
function runRatchet(cwd, mode, timeoutMs) {
	const root = runGit(cwd, ["rev-parse", "--show-toplevel"], { fallback: null });
	if (root === null) return { code: 2, stdout: "", stderr: `ratchet: ${cwd} is not inside a git repo.` };

	const realRoot = realpathSync.native(root);
	const registryText = readRatchetFile(realRoot, REGISTRY_PATH);
	if (registryText === null) {
		const stdout =
			mode === "report"
				? JSON.stringify({ schemaVersion: 1, entries: [] })
				: `ratchet: no registry at ${REGISTRY_PATH}, so there is nothing to check.`;

		return { code: 0, stdout, stderr: "" };
	}

	const { registry, problems } = parseRegistry(registryText);
	if (registry === null) return { code: 2, stdout: "", stderr: formatProblems(REGISTRY_PATH, problems) };

	const baselineText = readRatchetFile(realRoot, BASELINE_PATH);
	/** @type {Record<string, number> | null} */
	let counts = null;
	if (baselineText !== null) {
		const parsed = parseBaseline(baselineText);
		if (parsed.baseline === null) {
			return { code: 2, stdout: "", stderr: formatProblems(BASELINE_PATH, parsed.problems) };
		}

		counts = parsed.baseline.counts;
	}

	const results = scanEntries(root, registry.entries, timeoutMs);
	if (mode === "report") {
		const entries = results.map(({ entry, count, exemplar }) => ({
			id: entry.id,
			count,
			baseline: counts && Object.hasOwn(counts, entry.id) ? counts[entry.id] : null,
			exemplar,
			timedOut: count === null,
		}));

		return { code: 0, stdout: JSON.stringify({ schemaVersion: 1, entries }), stderr: "" };
	}

	if (mode === "update") {
		const { next, lines } = planUpdate(results, counts, timeoutMs);
		const text = serializeBaseline(next);
		const changed = text !== baselineText;
		// Reading the registry proved `.prism` sits in the repo through no symlink, so
		// a missing baseline is created there and an existing one was checked on read.
		if (changed) writeFileSync(path.join(realRoot, BASELINE_PATH), text);
		const status = changed ? `ratchet: wrote ${BASELINE_PATH}.` : `ratchet: ${BASELINE_PATH} is already current.`;

		return { code: lines.length > 0 ? 1 : 0, stdout: [status, ...lines].join("\n"), stderr: "" };
	}

	const lines = findScanFailures(results, counts, timeoutMs, formatUpdateCommand(realRoot));
	if (lines.length > 0) return { code: 1, stdout: lines.join("\n"), stderr: "" };

	return {
		code: 0,
		stdout: `ratchet: ${formatCount(results.length, "pattern matches its", "patterns match their")} baseline.`,
		stderr: "",
	};
}

/**
 * The mode and budget the arguments ask for, or null on a usage error.
 *
 * @param {string[]} args
 * @returns {{ mode: "scan" | "update" | "report", timeoutMs: number } | null}
 */
function parseArgs(args) {
	/** @type {Set<string>} */
	const flags = new Set();
	let timeoutMs = DEFAULT_TIMEOUT_MS;
	for (let i = 0; i < args.length; i++) {
		const arg = args[i];
		if (flags.has(arg) || !["--update", "--report", "--json", "--timeout-ms"].includes(arg)) return null;

		flags.add(arg);
		if (arg === "--timeout-ms") {
			const value = args[++i];
			if (value === undefined || !/^\d+$/.test(value)) return null;

			timeoutMs = Number(value);
			if (!Number.isSafeInteger(timeoutMs) || timeoutMs === 0) return null;
		}
	}

	const report = flags.has("--report");
	if (report !== flags.has("--json") || (report && flags.has("--update"))) return null;

	return { mode: report ? "report" : flags.has("--update") ? "update" : "scan", timeoutMs };
}

// --- CLI ---

/** @param {string[]} args */
function runCli(args) {
	if (args.length === 1 && args[0] === CHILD_ARG) {
		runCountChild();

		return;
	}

	const parsed = parseArgs(args);
	if (parsed === null) {
		process.stderr.write(`${USAGE}\n`);
		process.exitCode = 2;

		return;
	}

	/** @type {ReturnType<typeof runRatchet>} */
	let result;
	try {
		result = runRatchet(process.cwd(), parsed.mode, parsed.timeoutMs);
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		result = { code: 2, stdout: "", stderr: `ratchet: ${message}` };
	}

	if (result.stdout) process.stdout.write(`${result.stdout}\n`);
	if (result.stderr) process.stderr.write(`${result.stderr}\n`);
	process.exitCode = result.code;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
	runCli(process.argv.slice(2));
}
