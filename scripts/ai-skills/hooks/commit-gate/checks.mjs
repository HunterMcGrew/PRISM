// @prism-hook-runtime — PRISM delivers this file into a consumer's `.claude/hooks/`.
// A copy carrying this line is PRISM's own and is replaced in place; one without it
// is the consumer's own file and is backed up to `.bak` before being replaced.
/**
 * The commit gate's config, size, stops, and ratchet checks, and the context
 * every check reads.
 *
 * Each check returns null to pass or `{ reason, remedy }` to deny, with a
 * one-line remedy. The gate never judges a commit's subject: any message
 * passes, and the `T<n>:` form is a prose convention. A subject that does name
 * tasks still feeds `ctx.namedTasks`, which the stops check and the
 * weakened-tests check read to learn which task owns a file. A subject that
 * names none leaves `namedTasks` empty, so the commit gets no task's
 * allowance: a contract path or a dependency change is denied, and so is a
 * removed test line. A branch is a folder-plan branch when the live plan
 * `resolvePlan` finds for the ticket ID in the branch name is a chain file
 * directly under `.prism/plans/<folder>/` and is not closed on the default
 * branch, so a flat plan, an archived plan, a plan whose dated `> Closed:` line
 * is on `origin/<defaultBranch>` (or on HEAD, in a repo with no `origin`
 * remote), and a branch with no plan all skip the
 * stop-path and weakened-test checks. The stops check's flag denies run on
 * every branch and read nothing from the config. Its stop-path half runs wherever a task list exists to read. The
 * weakened-tests check lives in `test-guard.mjs`. The size check runs only on
 * a folder-plan branch whose intent, read from the would-be tree, says
 * `size: small`, and judges the diff from the merge base with
 * `origin/<defaultBranch>` to that tree through `plan/size.mjs`. The ratchet
 * check runs on every branch and judges the commit against the pattern
 * registry at HEAD, through `patterns/ratchet.mjs`. The entry point runs five
 * checks: config, size, weakened tests, stops, and ratchet, in that order.
 *
 * `loadContext` reads `.ai-skills/config.json` before it looks for a plan,
 * because the plan lookup needs `ticketPrefix` and a plan skipped on a config
 * the gate couldn't read would pass unchecked. A config that doesn't parse, or a `stopPaths` or
 * `testGlobs` value that `resolveStopPaths` or `resolveTestGlobs` rejects,
 * lands in `ctx.configError`, and `CONFIG_CHECK` turns it into a deny, so the
 * gate never skips a check on a config it can't read.
 *
 * Known misses:
 * - a branch whose name carries no ticket ID matching `ticketPrefix` reads as
 *   having no plan, so the stop-path and weakened-test checks never see its
 *   plan
 * - a task named in a subject that the plan doesn't hold gives no allowance
 * - the stops check's stop-path half needs a task list, so a branch with no
 *   plan folder, or a folder whose `plan.md` isn't written yet, commits a
 *   dependency or contract change unasked
 * - a dependency file other than the npm and composer manifests counts on any
 *   change, since the gate reads no other manifest format
 * - a detached HEAD has no branch name to read a ticket from, so it reads as
 *   having no plan and skips the stop-path and weakened-test checks
 * - a small branch with no `origin/<defaultBranch>` ref has no base to measure
 *   from, so the size check passes it
 * - the ratchet check judges with HEAD's registry, so a commit that adds an
 *   entry and copies of its pattern together passes, and those copies are
 *   grandfathered into the entry's first baseline
 * - a branch can still read its own Closed line: renaming or removing the
 *   `origin` remote sends the closure read to HEAD, and pointing
 *   `refs/remotes/origin/<defaultBranch>` at HEAD makes HEAD's copy the one read
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { readFrontmatter } from "../plan/frontmatter.mjs";
import { CHAIN_FILES, resolvePlan } from "../plan/lookup.mjs";
import {
	classifyDiff,
	readChangedFiles,
	resolveSizeOptions,
} from "../plan/size.mjs";
import {
	BASELINE_PATH,
	countFiles,
	entryCoversPath,
	parseBaseline,
	parseRegistry,
	REGISTRY_PATH,
} from "../patterns/ratchet.mjs";
import { matchStopPath } from "../plan/stop-paths.mjs";
import { parseSubject, parseTasks, readPlanConfig } from "../plan/tasks.mjs";
import {
	claimsFile,
	NO_TASK_REASON,
	NO_TASK_REMEDY,
	SMALL_TICKET_REMEDY,
} from "./test-guard.mjs";
import { runGit } from "./tree.mjs";

/**
 * @typedef {import("./parse.mjs").Commit} Commit
 * @typedef {import("./parse.mjs").Deny} Deny
 * @typedef {import("./tree.mjs").WouldBeIndex} WouldBeIndex
 * @typedef {import("../plan/tasks.mjs").Task} Task
 * @typedef {import("../plan/stop-paths.mjs").StopPaths} StopPaths
 * @typedef {{ reason: string, remedy: string }} CheckResult
 * @typedef {object} Context
 * @property {string} repoRoot
 * @property {string | null} planFolder The absolute plan folder, or null off a folder-plan branch.
 * @property {Task[] | null} tasks Null when there is no `plan.md` to read, and empty when its tasks don't parse.
 * @property {Commit} commit
 * @property {ReturnType<typeof parseSubject>} subject
 * @property {WouldBeIndex} index
 * @property {string[]} paths The files the would-be index changes against HEAD.
 * @property {Task[]} namedTasks The tasks a task or fix subject names that the plan holds.
 * @property {boolean} noTaskNamed True when the plan holds tasks and the subject names none.
 * @property {StopPaths | null} stopPaths Null when the config couldn't be read.
 * @property {string[]} testGlobs
 * @property {string | null} docsRoot `documentation.location` as a path prefix, or null.
 * @property {boolean} smallIntent True when the plan folder's intent in the would-be tree says `size: small`.
 * @property {boolean} smallTaskless True when `smallIntent` holds and the working copy's `plan.md` is missing or parses to no tasks without an error.
 * @property {boolean} smallBehaviorChange True when `smallTaskless` holds and the working copy's `plan.md` records a `behavior change:` line.
 * @property {string} defaultBranch
 * @property {string | null} configError The message of the config error, or null.
 */

const PLANS_PREFIX = ".prism/plans/";
/**
 * The dated line `prism-retro` writes when it closes a plan, which counts only
 * before the plan's first `##` heading, so a Closed line quoted in a Decision
 * never closes it. It copies `CLOSED_LINE` in `plan-retro-line.ts`, which the
 * runtime can't import because it ships no TypeScript, and a test holds the two
 * equal.
 */
export const CLOSED_LINE = /^>\s*Closed:\s*\d{4}-\d{2}-\d{2}/;
const FALLBACK_BRANCH = "main";
// A small plan's record that its tests' behavior changed, the plan-wide twin of a
// task's field. Text must follow the colon, so an empty line records nothing.
const BEHAVIOR_CHANGE_LINE = /^(?:- )?behavior change:[ \t]*\S/m;
const CONFIG_REMEDY = "Fix .ai-skills/config.json, then commit again.";
// The manifest fields the stops check reads as dependency entries. Any other dependency file counts on any change, since the gate reads no other manifest format.
const DEPENDENCY_FIELDS = new Map([
	[
		"package.json",
		[
			"dependencies",
			"devDependencies",
			"peerDependencies",
			"optionalDependencies",
		],
	],
	["composer.json", ["require", "require-dev"]],
]);
const NAME_PATHS = "Name the paths: git add <path> && git commit -- <path>.";
/** @type {Record<string, (flag: string) => CheckResult>} */
const DENY_TEXT = {
	all: (flag) => ({
		reason: `\`${flag}\` commits every tracked change, including files other sessions are editing.`,
		remedy: NAME_PATHS,
	}),
	include: (flag) => ({
		reason: `\`${flag}\` commits the named paths on top of whatever the shared index holds, including files other sessions staged.`,
		remedy: `Drop ${flag}. ${NAME_PATHS}`,
	}),
	"expanded-paths": (flag) => ({
		reason: `The shell rewrites the path \`${flag}\` before git reads it, so the gate would judge different files than git commits.`,
		remedy: "Write each path out literally.",
	}),
	"magic-pathspec": (flag) => ({
		reason: `The pathspec \`${flag}\` uses git's \`:\` magic, which the gate doesn't read.`,
		remedy: "Write each path relative to the commit's directory, with no magic.",
	}),
	"multiple-commits": () => ({
		reason:
			"The command holds more than one commit, and the gate judges only the first.",
		remedy: "Run each commit as its own command.",
	}),
	"no-paths": () => ({
		reason:
			"The commit names no paths, so it would take whatever the shared index holds.",
		remedy: NAME_PATHS,
	}),
	"no-verify": (flag) => ({
		reason: `\`${flag}\` skips the git hooks.`,
		remedy: "Drop it, and fix what the hook reports.",
	}),
	"hooks-path": () => ({
		reason: "`-c core.hooksPath=` points git away from the repo's hooks.",
		remedy: "Drop the -c option, so .githooks runs.",
	}),
	"kill-switch": (flag) =>
		flag === "PRISM_HOOK_UNION_PARENT"
			? {
					reason:
						"The command sets PRISM_HOOK_UNION_PARENT, which makes every hook copy run as a worktree child: no worktree copy runs beside it, the push commands are skipped, the approval guard trusts the approval script beside the file the flag names, and the secrets gate trusts the env-keys.mjs there.",
					remedy:
						"Leave PRISM_HOOK_UNION_PARENT to the hook runtime, which sets it only on the copies it starts; run the command without it.",
				}
			: {
					reason: `The command sets ${flag}, which turns the agent hooks off.`,
					remedy:
						"Leave PRISM_HOOK_DISABLE and PRISM_HOOK_DENY_DISABLE to the person; run the command without them.",
				},
};

/** The whole ratchet check's time budget, its git reads included. */
export const RATCHET_BUDGET_MS = 5_000;
/** The least time a ratchet git read or count call gets, which leaves `node` room to start. */
export const RATCHET_MIN_SHARE_MS = 200;
const RATCHET_FIELDS = "regex, flags, or globs";
const REGULAR_FILE_MODES = ["100644", "100755"];

export const CONFIG_CHECK = { name: "config", run: checkConfig };
export const SIZE_CHECK = { name: "size", run: checkSize };
export const STOPS_CHECK = { name: "stops", run: checkStops };
export const RATCHET_CHECK = { name: "ratchet", run: checkRatchet };

/**
 * Gathers what the checks read for one commit.
 *
 * The config is read first, so a config error is held in `configError` and
 * the plan is skipped. The plan comes from the ticket ID in the branch name
 * through `resolvePlan`, and counts only when it is a chain file under
 * `.prism/plans/<folder>/` whose copy on the default branch holds no dated
 * Closed line, which sets `planFolder`. A lookup that throws, as
 * on an unreadable plans folder, writes one line to stderr and reads as no
 * plan, so the gate fails open on a filesystem fault where the config check
 * fails closed on a config one. `paths` are the files the
 * would-be index changes against HEAD, so a directory pathspec expands and an
 * unchanged named file drops out. `tasks` is null when the plan folder has no
 * `plan.md`, and empty when its tasks can't be parsed. `subject` is the commit
 * subject as `parseSubject` reads it, or null, and `namedTasks` are the tasks a
 * task or fix subject names that the plan holds. `noTaskNamed` is true when the
 * plan holds tasks and the subject names none, which every check that asks for
 * a task subject reads, so none restates the test. `smallIntent` reads the
 * intent from the would-be tree, so a commit that sets `size: standard` is
 * judged as standard and an uncommitted edit to the intent changes nothing.
 * `smallTaskless` needs a plan with no tasks that parsed cleanly, because a
 * commit that sets `size: small` on a standard plan, or on one whose task list
 * throws, would otherwise turn a task's `behavior change:` field into an
 * allowance for every test file. `smallBehaviorChange` reads the working
 * copy's `plan.md`, like `tasks`, so a line written in its own command before
 * the commit counts.
 *
 * @param {{ repoRoot: string, commit: Commit, index: WouldBeIndex }} options
 * @returns {Context}
 */
export function loadContext({ repoRoot, commit, index }) {
	const settings = readSettings(repoRoot);
	const planFolder = settings.configError ? null : findPlanFolder(repoRoot, settings.ticketPrefix, settings.defaultBranch);
	const planText = readPlanText(planFolder);
	/** @type {Task[] | null} */
	let tasks = null;
	let tasksUnparsed = false;
	if (planText !== null) {
		try {
			tasks = parseTasks(planText);
		} catch {
			tasks = [];
			tasksUnparsed = true;
		}
	}

	const subject = parseSubject(commit.subject ?? "", settings.ticketPrefix);
	const smallIntent = readSmallIntent(repoRoot, planFolder, index);
	const smallTaskless = smallIntent && !tasksUnparsed && (tasks?.length ?? 0) === 0;
	const context = {
		repoRoot,
		planFolder,
		tasks,
		commit,
		subject,
		index,
		paths: readChangedPaths(repoRoot, index),
		stopPaths: settings.stopPaths,
		testGlobs: settings.testGlobs,
		docsRoot: settings.docsRoot,
		smallIntent,
		smallTaskless,
		smallBehaviorChange: smallTaskless && recordsBehaviorChange(planText),
		defaultBranch: settings.defaultBranch,
		configError: settings.configError,
	};

	const namedTasks = findNamedTasks(context);

	return {
		...context,
		namedTasks,
		noTaskNamed: (tasks?.length ?? 0) > 0 && namedTasks.length === 0,
	};
}

// --- Checks ---

/**
 * Turns a config the gate can't read into a deny, so no later check runs on
 * guesses.
 *
 * @param {Context} ctx
 * @returns {CheckResult | null}
 */
function checkConfig(ctx) {
	return ctx.configError
		? { reason: ctx.configError, remedy: CONFIG_REMEDY }
		: null;
}

/**
 * Denies a commit on a small branch that takes the branch's diff past the
 * small limits, quoting `size.mjs`'s reasons. The base is the merge base with
 * `origin/<defaultBranch>` and has no HEAD fallback, since measuring from HEAD
 * would read only this commit. A missing ref, or any error while measuring,
 * passes, because a size the gate can't measure is no reason to block.
 *
 * @param {Context} ctx
 * @returns {CheckResult | null}
 */
function checkSize(ctx) {
	if (!ctx.smallIntent || !ctx.stopPaths) return null;

	try {
		const mergeBase = runGit(
			ctx.repoRoot,
			["merge-base", "HEAD", `origin/${ctx.defaultBranch}`],
			{ fallback: null }
		);
		if (!mergeBase) return null;

		const { size, reasons } = classifyDiff(
			readChangedFiles(ctx.repoRoot, mergeBase, ctx.index.treeHash),
			{ testGlobs: ctx.testGlobs, stopPaths: ctx.stopPaths, docsRoot: ctx.docsRoot }
		);
		if (size === "small") return null;

		return {
			reason: `The intent says size: small, and this commit takes the branch past the small limits (${reasons.join("; ")}).`,
			remedy: SMALL_TICKET_REMEDY,
		};
	} catch {
		return null;
	}
}

/**
 * The parser's flag denies, then stop paths. A dependency file whose
 * dependency entries change needs a named task that lists it and carries
 * `new dependency:`, and a contract path needs a named task that lists it.
 * The flag denies read only `ctx.commit`, so the entry point can judge them
 * before any config read.
 *
 * @param {Pick<Context, "commit"> & Partial<Context>} ctx
 * @returns {CheckResult | null}
 */
function checkStops(ctx) {
	const [deny] = ctx.commit.denies;
	if (deny) return denyText(deny);

	const { tasks, stopPaths, paths, repoRoot, index } = ctx;
	if (!tasks || !stopPaths || !paths || !repoRoot || !index) return null;

	const named = ctx.namedTasks ?? [];
	const unnamed = ctx.noTaskNamed ?? false;
	for (const p of paths) {
		const stop = matchStopPath(p, stopPaths);
		if (!stop) continue;

		const owners = named.filter((task) => claimsFile(task, p));
		if (stop.kind === "contract" && owners.length === 0) {
			return {
				reason: `${p} is a contract path (${stop.glob}), and ${
					unnamed ? NO_TASK_REASON : "no named task lists it"
				}.`,
				remedy: unnamed
					? NO_TASK_REMEDY
					: `Commit ${p} under the task that lists it, or stop and ask about the contract change.`,
			};
		}
		if (
			stop.kind === "dependency" &&
			!owners.some((task) => task.newDependency) &&
			changesDependencyEntry(repoRoot, index, p)
		) {
			return {
				reason: `${p} is a dependency file (${stop.glob}), and ${
					unnamed
						? NO_TASK_REASON
						: "no named task lists it with a new dependency: line"
				}.`,
				remedy:
					unnamed
						? NO_TASK_REMEDY
						: `Add "- new dependency: <package and why>" under the task that lists ${p}, or stop and ask.`,
			};
		}
	}

	return null;
}

/**
 * @param {Deny} deny
 * @returns {CheckResult}
 */
function denyText(deny) {
	const text = DENY_TEXT[deny.id];
	if (!text) throw new Error(`commit gate has no text for the "${deny.id}" deny`);

	return text(deny.flag);
}

/**
 * True when a dependency file's dependency entries differ between HEAD and the
 * would-be tree. Any other dependency file counts every change, and a manifest
 * that fails to parse on either side counts as changed, so the gate asks
 * rather than guesses.
 *
 * @param {string} repoRoot
 * @param {WouldBeIndex} index
 * @param {string} file
 */
function changesDependencyEntry(repoRoot, index, file) {
	const fields = DEPENDENCY_FIELDS.get(path.posix.basename(file).toLowerCase());
	const before = runGit(repoRoot, ["show", `HEAD:${file}`], {
		fallback: null,
	});
	const after = runGit(repoRoot, ["show", `${index.treeHash}:${file}`], {
		fallback: null,
	});
	if (!fields) return before !== after;

	/** @param {string | null} text */
	const entries = (text) => {
		if (text === null) return {};

		const manifest = JSON.parse(text);

		return Object.fromEntries(
			fields.map((field) => [field, sortKeys(manifest[field])])
		);
	};
	try {
		return JSON.stringify(entries(before)) !== JSON.stringify(entries(after));
	} catch {
		return true;
	}
}

/**
 * An object's entries in key order, so a re-sorted dependency list compares
 * equal. Any other value passes through.
 *
 * @param {unknown} value
 */
function sortKeys(value) {
	if (typeof value !== "object" || value === null || Array.isArray(value))
		return value;

	return Object.fromEntries(
		Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
	);
}

// --- Ratchet ---

/**
 * Thrown when a ratchet git read would get less than `RATCHET_MIN_SHARE_MS`,
 * so the check passes with its stderr line.
 */
class RatchetOutOfTime extends Error {}

/**
 * Judges the commit against the pattern ratchet, with HEAD's registry, under
 * one `RATCHET_BUDGET_MS` budget from its start.
 *
 * Any error, a git call Node killed at its timeout included, passes with one
 * `commit gate: ratchet` stderr line and never leaves the check. A throw that
 * reached the entry point would land in its own catch, which skips the
 * worktree copy's gate, so one ratchet fault would cancel that whole gate.
 *
 * @param {Context} ctx
 * @returns {CheckResult | null}
 */
function checkRatchet(ctx) {
	const deadline = performance.now() + RATCHET_BUDGET_MS;
	try {
		return judgeRatchet(ctx, deadline);
	} catch (error) {
		const timedOut =
			error instanceof RatchetOutOfTime ||
			/** @type {{ code?: string }} */ (error)?.code === "ETIMEDOUT";
		warnRatchet(
			timedOut
				? `ran out of its ${RATCHET_BUDGET_MS} ms budget`
				: `failed (${error instanceof Error ? error.message : String(error)})`
		);

		return null;
	}
}

/**
 * The ratchet check's steps: read both files on both sides, validate what the
 * commit changes, then the loosening and baseline guards on HEAD's registry.
 *
 * @param {Context} ctx
 * @param {number} deadline
 * @returns {CheckResult | null}
 */
function judgeRatchet(ctx, deadline) {
	const { repoRoot, index, paths } = ctx;
	const [headRegistryText, nextRegistryText, headBaselineText, nextBaselineText] =
		readBlobs(
			repoRoot,
			[
				`HEAD:${REGISTRY_PATH}`,
				`${index.treeHash}:${REGISTRY_PATH}`,
				`HEAD:${BASELINE_PATH}`,
				`${index.treeHash}:${BASELINE_PATH}`,
			],
			deadline
		);
	if (headRegistryText === null && nextRegistryText === null) return null;

	const malformed = [
		...(paths.includes(REGISTRY_PATH) && nextRegistryText !== null
			? parseRegistry(nextRegistryText).problems
			: []),
		...(paths.includes(BASELINE_PATH) && nextBaselineText !== null
			? parseBaseline(nextBaselineText).problems
			: []),
	];
	if (malformed.length > 0) {
		return {
			reason: `The commit writes a ${REGISTRY_PATH} or ${BASELINE_PATH} that doesn't validate: ${malformed.map(formatProblem).join("; ")}`,
			remedy: "Fix each problem, then commit again.",
		};
	}

	// A registry added in this commit judges nothing, because HEAD has none.
	if (headRegistryText === null) return null;

	const head = parseRegistry(headRegistryText);
	if (!head.registry) {
		warnRatchet(
			`skipped, because ${REGISTRY_PATH} at HEAD doesn't validate (${head.problems.map(formatProblem).join("; ")})`
		);

		return null;
	}

	const next =
		nextRegistryText === null ? null : parseRegistry(nextRegistryText).registry;
	const loosened = findLoosenedEntries(head.registry, next);
	const looseningDeny = loosened.length > 0 ? judgeLoosening(ctx, loosened) : null;
	if (looseningDeny) return looseningDeny;

	const raised = findRaisedCounts(
		headBaselineText,
		nextBaselineText,
		head.registry,
		next
	);
	if (raised.length > 0) {
		return {
			reason: `The commit raises baseline counts by hand (${raised.join(", ")}), and neither adds those entries nor changes their ${RATCHET_FIELDS}.`,
			remedy: `Put the counts back, since a count only falls. A detector change that finds more matches raises its entry's count in the commit that changes its ${RATCHET_FIELDS}.`,
		};
	}

	return judgeRises(ctx, head.registry.entries, deadline);
}

/**
 * Counts each HEAD entry in each changed file it covers, at HEAD and in the
 * would-be tree, and denies any rise. A rename is compared with its source at
 * HEAD, an added file starts at 0, and a would-be side that is deleted, a
 * symlink, or a submodule is left out, so it never rises.
 *
 * @param {Context} ctx
 * @param {import("../patterns/ratchet.mjs").PatternEntry[]} entries
 * @param {number} deadline
 * @returns {CheckResult | null}
 */
function judgeRises(ctx, entries, deadline) {
	const changes = readRatchetChanges(ctx, deadline).filter(
		(change) =>
			REGULAR_FILE_MODES.includes(change.nextMode) &&
			entries.some((entry) => entryCoversPath(entry, change.nextPath))
	);
	if (changes.length === 0) return null;

	const headSides = changes.filter(
		(change) =>
			change.headPath !== null &&
			REGULAR_FILE_MODES.includes(change.headMode) &&
			entries.some((entry) => entryCoversPath(entry, /** @type {string} */ (change.headPath)))
	);
	const shas = [...new Set([...changes.map((c) => c.nextSha), ...headSides.map((c) => c.headSha)])];
	const blobs = readBlobs(ctx.repoRoot, shas, deadline);
	const textOf = new Map(shas.map((sha, i) => [sha, blobs[i] ?? ""]));
	const headFiles = headSides.map((c) => ({ path: /** @type {string} */ (c.headPath), text: textOf.get(c.headSha) ?? "" }));
	const nextFiles = changes.map((c) => ({ path: c.nextPath, text: textOf.get(c.nextSha) ?? "" }));

	const { counts, timedOut } = countEachEntry(ctx.repoRoot, entries, headFiles, nextFiles, deadline);
	if (timedOut.length > 0) {
		// Not warnRatchet: another entry's rise can still deny this commit.
		process.stderr.write(
			`commit gate: ratchet timed out counting ${timedOut.join(", ")} inside its ${RATCHET_BUDGET_MS} ms budget, so ${timedOut.length === 1 ? "that entry is" : "those entries are"} not judged.\n`
		);
	}

	/** @type {string[]} */
	const rises = [];
	/** @type {Set<import("../patterns/ratchet.mjs").PatternEntry>} */
	const risen = new Set();
	let added = false;
	for (const change of changes) {
		for (const entry of entries) {
			const counted = counts.get(entry.id);
			if (!counted) continue;

			const before = change.headPath === null ? 0 : (counted.head[change.headPath] ?? 0);
			const after = counted.next[change.nextPath] ?? 0;
			if (after <= before) continue;

			rises.push(`${change.nextPath}: ${entry.id} ${before} -> ${after}`);
			risen.add(entry);
			added ||= change.headPath === null;
		}
	}
	if (rises.length === 0) return null;

	const fixes = [...risen].map(
		(entry) => `${entry.id}: ${entry.replacement} Exemplar: ${entry.exemplar}. Why: ${entry.reason}`
	);
	const rename = added
		? " If a new file is a renamed copy of another, commit the pure rename first, then the edit."
		: "";

	return {
		reason: `The commit raises a pattern count the ratchet holds: ${rises.join("; ")}.`,
		remedy: `Remove the new copies. ${fixes.join(" ")}${rename}`,
	};
}

/**
 * The commit's changed files as git reads them with rename detection, from a
 * raw diff of HEAD against the would-be index. `headPath` is null for an added
 * file and the source for a rename.
 *
 * @param {Context} ctx
 * @param {number} deadline
 * @returns {{ headPath: string | null, headMode: string, headSha: string, nextPath: string, nextMode: string, nextSha: string }[]}
 */
function readRatchetChanges(ctx, deadline) {
	// `--raw` abbreviates blob SHAs without `--no-abbrev`, and a short SHA can be
	// ambiguous when the blobs are read by name.
	const output = runGit(
		ctx.repoRoot,
		["diff", "--cached", "--raw", "--no-abbrev", "-M", "-z", "HEAD"],
		{
			env: { GIT_INDEX_FILE: ctx.index.indexFile },
			trim: false,
			timeoutMs: ratchetGitTimeout(deadline),
		}
	);
	const fields = output.split("\0");
	const changes = [];
	for (let i = 0; i < fields.length; i++) {
		if (!fields[i].startsWith(":")) continue;

		const [headMode, nextMode, headSha, nextSha, status] = fields[i].slice(1).split(" ");
		const paired = status.startsWith("R") || status.startsWith("C");
		const from = fields[++i];
		const to = paired ? fields[++i] : from;
		changes.push({
			headPath: status === "A" ? null : from,
			headMode,
			headSha,
			nextPath: to,
			nextMode,
			nextSha,
		});
	}

	return changes;
}

/**
 * Counts each entry once over the HEAD files and once over the would-be files,
 * each call under its share of the time left: the larger of an even share over
 * the calls still to make and `RATCHET_MIN_SHARE_MS`, capped at the time left.
 * A side that covers no file makes no call and takes no share. Once less than
 * `RATCHET_MIN_SHARE_MS` is left, every remaining entry is timed out without a
 * call, because `countFiles` throws on a budget under 1 ms. An entry that
 * times out on either side has no counts.
 *
 * @param {string} root
 * @param {import("../patterns/ratchet.mjs").PatternEntry[]} entries
 * @param {{ path: string, text: string }[]} headFiles
 * @param {{ path: string, text: string }[]} nextFiles
 * @param {number} deadline
 */
function countEachEntry(root, entries, headFiles, nextFiles, deadline) {
	const calls = entries.flatMap((entry) =>
		/** @type {const} */ (["head", "next"])
			.filter((side) =>
				(side === "head" ? headFiles : nextFiles).some((file) => entryCoversPath(entry, file.path))
			)
			.map((side) => ({ entry, side, files: side === "head" ? headFiles : nextFiles }))
	);
	/** @type {Map<string, { head: Record<string, number>, next: Record<string, number> }>} */
	const counts = new Map(entries.map((entry) => [entry.id, { head: {}, next: {} }]));
	/** @type {Set<string>} */
	const timedOut = new Set();
	for (const [i, { entry, side, files }] of calls.entries()) {
		if (timedOut.has(entry.id)) continue;

		const left = Math.floor(deadline - performance.now());
		if (left < RATCHET_MIN_SHARE_MS) {
			timedOut.add(entry.id);
			continue;
		}

		const callsLeft = calls.slice(i).filter((call) => !timedOut.has(call.entry.id)).length;
		const share = Math.min(left, Math.max(Math.floor(left / callsLeft), RATCHET_MIN_SHARE_MS));
		const result = countFiles([entry], files, { root, timeoutMs: share });
		const counted = counts.get(entry.id);
		if (result.timedOut.length > 0) {
			timedOut.add(entry.id);
		} else if (counted) {
			counted[side] = result.counts[entry.id] ?? {};
		}
	}
	for (const id of timedOut) counts.delete(id);

	return { counts, timedOut: [...timedOut] };
}

/**
 * The ids of HEAD entries the would-be registry removes or whose regex,
 * flags, or globs it changes. A would-be registry that is absent removes
 * every entry.
 *
 * @param {import("../patterns/ratchet.mjs").Registry} head
 * @param {import("../patterns/ratchet.mjs").Registry | null} next
 * @returns {string[]}
 */
function findLoosenedEntries(head, next) {
	const nextById = new Map((next?.entries ?? []).map((entry) => [entry.id, entry]));

	return head.entries
		.filter((entry) => {
			const after = nextById.get(entry.id);

			return !after || changesDetector(entry, after);
		})
		.map((entry) => entry.id);
}

/**
 * True when two entries count different things: a different `regex`, a
 * different `flags` with an absent value read as `""`, or a different set of
 * `globs`, so a reordered glob list is the same detector.
 *
 * @param {import("../patterns/ratchet.mjs").PatternEntry} before
 * @param {import("../patterns/ratchet.mjs").PatternEntry} after
 */
function changesDetector(before, after) {
	const globs = new Set(before.globs);

	return (
		before.regex !== after.regex ||
		(before.flags ?? "") !== (after.flags ?? "") ||
		globs.size !== new Set(after.globs).size ||
		!after.globs.every((glob) => globs.has(glob))
	);
}

/**
 * Denies a loosening the branch doesn't allow. On a branch whose plan holds
 * tasks, a named task has to list the registry, the question `checkStops` asks
 * of a contract path. Anywhere else the commit holds only the registry and the
 * baseline, so the loosening is a commit of its own.
 *
 * @param {Context} ctx
 * @param {string[]} ids
 * @returns {CheckResult | null}
 */
function judgeLoosening(ctx, ids) {
	const loosens = `The commit loosens the pattern ratchet: it removes ${ids.join(", ")} from ${REGISTRY_PATH} or changes ${ids.length === 1 ? "its" : "their"} ${RATCHET_FIELDS}`;
	if ((ctx.tasks?.length ?? 0) > 0) {
		if (ctx.namedTasks.some((task) => claimsFile(task, REGISTRY_PATH))) return null;

		return {
			reason: `${loosens}, and ${
				ctx.noTaskNamed ? NO_TASK_REASON : `no named task lists ${REGISTRY_PATH}`
			}.`,
			remedy: ctx.noTaskNamed
				? NO_TASK_REMEDY
				: `Commit the change under the task that lists ${REGISTRY_PATH}, or stop and ask about loosening the ratchet.`,
		};
	}

	const others = ctx.paths.filter(
		(p) => p !== REGISTRY_PATH && p !== BASELINE_PATH
	);
	if (others.length === 0) return null;

	return {
		reason: `${loosens}, beside other changes (${others.join(", ")}).`,
		remedy: `Commit ${REGISTRY_PATH} and ${BASELINE_PATH} alone, so the loosening is a commit of its own, then commit the rest.`,
	};
}

/**
 * Each baseline count the commit raises by hand, as `<id> <head> -> <next>`.
 * A raise is allowed when the would-be registry holds the entry and HEAD's
 * doesn't, or the entry's regex, flags, or globs changed. A count absent at
 * HEAD is not an existing count, and a baseline missing or malformed on
 * either side leaves nothing to compare.
 *
 * @param {string | null} headText
 * @param {string | null} nextText
 * @param {import("../patterns/ratchet.mjs").Registry} headRegistry
 * @param {import("../patterns/ratchet.mjs").Registry | null} nextRegistry
 * @returns {string[]}
 */
function findRaisedCounts(headText, nextText, headRegistry, nextRegistry) {
	const head = headText === null ? null : parseBaseline(headText).baseline;
	const next = nextText === null ? null : parseBaseline(nextText).baseline;
	if (!head || !next) return [];

	const before = new Map(headRegistry.entries.map((entry) => [entry.id, entry]));
	const after = new Map((nextRegistry?.entries ?? []).map((entry) => [entry.id, entry]));
	/** @type {string[]} */
	const raised = [];
	for (const [id, count] of Object.entries(next.counts)) {
		if (!Object.hasOwn(head.counts, id) || count <= head.counts[id]) continue;

		const nextEntry = after.get(id);
		const headEntry = before.get(id);
		if (nextEntry && (!headEntry || changesDetector(headEntry, nextEntry))) continue;

		raised.push(`${id} ${head.counts[id]} -> ${count}`);
	}

	return raised;
}

/**
 * Reads each `<rev>:<path>` or object name through one `git cat-file --batch`
 * call, returning its UTF-8 text, or null when git prints it as missing or it
 * is not a blob.
 *
 * The output is read as `latin1`, one character per byte, because each header
 * gives its object's size in bytes, and decoding UTF-8 first would change the
 * length of any text with an invalid byte.
 *
 * @param {string} repoRoot
 * @param {string[]} names
 * @param {number} deadline
 * @returns {(string | null)[]}
 */
function readBlobs(repoRoot, names, deadline) {
	const output = runGit(repoRoot, ["cat-file", "--batch"], {
		input: `${names.join("\n")}\n`,
		encoding: "latin1",
		trim: false,
		timeoutMs: ratchetGitTimeout(deadline),
	});
	/** @type {(string | null)[]} */
	const texts = [];
	let at = 0;
	for (const name of names) {
		const lineEnd = output.indexOf("\n", at);
		if (lineEnd === -1) throw new Error(`git cat-file --batch printed nothing for ${name}`);

		const header = /^[0-9a-f]+ (\S+) (\d+)$/.exec(output.slice(at, lineEnd));
		at = lineEnd + 1;
		if (!header) {
			texts.push(null);
			continue;
		}

		const size = Number(header[2]);
		const body = output.slice(at, at + size);
		at += size + 1;
		texts.push(header[1] === "blob" ? Buffer.from(body, "latin1").toString("utf8") : null);
	}

	return texts;
}

/**
 * The time left before `deadline`, in whole milliseconds, for one git call.
 *
 * @param {number} deadline
 */
function ratchetGitTimeout(deadline) {
	const left = Math.floor(deadline - performance.now());
	if (left < RATCHET_MIN_SHARE_MS) throw new RatchetOutOfTime();

	return left;
}

/**
 * One validation problem as `<entry> <field>: <message>`, leaving out a null
 * entry or field, and the entry when the message already starts with it.
 *
 * @param {import("../patterns/ratchet.mjs").Problem} problem
 */
function formatProblem({ entry, field, message }) {
	let label = entry;
	let text = message;
	if (entry && message.startsWith(`${entry}: `)) {
		text = message.slice(entry.length + 2);
	} else if (entry && message.startsWith(entry)) {
		label = null;
	}
	const prefix = [label, field].filter(Boolean).join(" ");

	return prefix ? `${prefix}: ${text}` : text;
}

/** @param {string} text */
function warnRatchet(text) {
	process.stderr.write(`commit gate: ratchet ${text}, so the commit passes unchecked.\n`);
}

// --- Context readers ---

/**
 * The config values the checks read, or `configError` when one can't be read.
 * `readPlanConfig` throws on a file that exists but doesn't parse, and
 * `resolveSizeOptions` throws on a `stopPaths` or `testGlobs` value that
 * `resolveStopPaths` or `resolveTestGlobs` rejects.
 *
 * @param {string} repoRoot
 * @returns {{ ticketPrefix: string | null, defaultBranch: string, stopPaths: StopPaths | null, testGlobs: string[], docsRoot: string | null, configError: string | null }}
 */
function readSettings(repoRoot) {
	try {
		const config = readPlanConfig(repoRoot);
		const defaultBranch = config?.["defaultBranch"];
		const ticketPrefix = config?.["ticketPrefix"];
		const { stopPaths, testGlobs, docsRoot } = resolveSizeOptions(config);

		return {
			ticketPrefix: typeof ticketPrefix === "string" ? ticketPrefix : null,
			defaultBranch:
				typeof defaultBranch === "string" && defaultBranch
					? defaultBranch
					: FALLBACK_BRANCH,
			stopPaths,
			testGlobs,
			docsRoot,
			configError: null,
		};
	} catch (error) {
		return {
			ticketPrefix: null,
			defaultBranch: FALLBACK_BRANCH,
			stopPaths: null,
			testGlobs: [],
			docsRoot: null,
			configError: error instanceof Error ? error.message : String(error),
		};
	}
}

/**
 * True when the plan folder's `intent.md` in the would-be tree says
 * `size: small`. Off a folder-plan branch, or with no intent in that tree, it
 * is false.
 *
 * @param {string} repoRoot
 * @param {string | null} planFolder
 * @param {WouldBeIndex} index
 */
function readSmallIntent(repoRoot, planFolder, index) {
	if (!planFolder) return false;

	const folder = path.relative(repoRoot, planFolder).split(path.sep).join("/");
	const text = runGit(repoRoot, ["show", `${index.treeHash}:${folder}/intent.md`], {
		fallback: null,
		trim: false,
	});

	return text !== null && readFrontmatter(text)?.fields["size"] === "small";
}

/**
 * The absolute plan folder for the branch, or null when its plan is not a chain
 * file directly under `.prism/plans/<folder>/`, or is closed on the default
 * branch. An archived plan lives under `.prism/archived/plans/`, so it never
 * matches.
 *
 * A closed plan stays under `.prism/plans/` until it is archived, so a
 * follow-up branch named for the same ticket would otherwise be judged against
 * tasks that no longer govern it. Closure is read from the default branch's copy
 * because the ticket branch, a follow-up, and the disk all hold the same Closed
 * line after the retro, and only the merge puts it on the default branch, so a
 * fix pushed to the ticket branch after its retro is still checked.
 *
 * @param {string} repoRoot
 * @param {string | null} prefix The config's `ticketPrefix`.
 * @param {string} defaultBranch
 * @returns {string | null}
 */
function findPlanFolder(repoRoot, prefix, defaultBranch) {
	const branch = runGit(repoRoot, ["symbolic-ref", "--short", "-q", "HEAD"], {
		fallback: "",
	});
	const id = prefix ? readTicketId(branch, prefix) : null;
	if (!id) return null;

	/** @type {import("../plan/lookup.mjs").PlanMatch | null} */
	let match;
	try {
		match = resolvePlan(repoRoot, id);
	} catch (error) {
		process.stderr.write(
			`commit gate: plan lookup failed (${error instanceof Error ? error.message : error}), so the plan checks are skipped.\n`
		);

		return null;
	}
	if (!match) return null;

	const file = match.file;
	const folder = path.posix.dirname(file);
	const isFolderPlan =
		CHAIN_FILES.includes(path.posix.basename(file)) &&
		`${path.posix.dirname(folder)}/` === PLANS_PREFIX;

	if (!isFolderPlan) return null;

	const shipped = readDefaultBranchCopy(repoRoot, file, defaultBranch);
	if (shipped !== null && holdsClosedLine(shipped)) return null;

	return path.join(repoRoot, ...folder.split("/"));
}

/**
 * The text of `file` on `origin/<defaultBranch>`, or on HEAD when the repo has
 * no `origin` remote, since a repo with no remote has no merge to wait for. Null
 * when the file is missing there or a read fails, which leaves the plan open and
 * its checks on.
 *
 * The fallback keys on the remote and not on the tracking ref, so a tracking
 * ref that is missing by accident never sends the closure read to HEAD. Against
 * a deliberate bypass it is friction and not a wall, as the header's known
 * misses say.
 *
 * @param {string} repoRoot
 * @param {string} file The repo-relative plan file.
 * @param {string} defaultBranch
 * @returns {string | null}
 */
function readDefaultBranchCopy(repoRoot, file, defaultBranch) {
	const text = runGit(repoRoot, ["show", `origin/${defaultBranch}:${file}`], {
		fallback: null,
		trim: false,
	});
	if (text !== null) return text;

	return lacksOrigin(repoRoot)
		? runGit(repoRoot, ["show", `HEAD:${file}`], { fallback: null, trim: false })
		: null;
}

/**
 * True only when git says the repo has no `origin` remote:
 * `git remote get-url origin` exits 2 for a missing remote (git 2.30 or later;
 * an older git exits 128 and keeps the plan open). Any other failure, a timeout
 * included, reads as false, so a failed probe never switches the plan checks
 * off.
 *
 * @param {string} repoRoot
 */
function lacksOrigin(repoRoot) {
	try {
		runGit(repoRoot, ["remote", "get-url", "origin"]);

		return false;
	} catch (error) {
		return /** @type {{ status?: number }} */ (error).status === 2;
	}
}

/** @param {string} text */
function holdsClosedLine(text) {
	for (const line of text.split("\n")) {
		if (/^##\s/.test(line)) return false;
		if (CLOSED_LINE.test(line)) return true;
	}

	return false;
}

/**
 * The lowercased ticket ID in `branch` for the config's `ticketPrefix`, or
 * null. A generic `<letters>-<digits>` match would also hit slug fragments
 * like `pr-896` in an unrelated branch name.
 *
 * @param {string} branch
 * @param {string} prefix
 * @returns {string | null}
 */
function readTicketId(branch, prefix) {
	const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	const match = new RegExp(
		`(?:^|[^a-z0-9])(${escaped}-\\d+)(?![0-9])`,
		"i"
	).exec(branch);

	return match ? match[1].toLowerCase() : null;
}

/** @param {string | null} planFolder */
function readPlanText(planFolder) {
	const file = planFolder ? path.join(planFolder, "plan.md") : null;
	if (!file || !existsSync(file)) return null;

	return readFileSync(file, "utf8");
}

/**
 * True when the plan holds a `behavior change:` line outside every HTML
 * comment, since the small plan template's own example sits in one.
 *
 * @param {string | null} planText
 */
function recordsBehaviorChange(planText) {
	return (
		planText !== null &&
		BEHAVIOR_CHANGE_LINE.test(planText.replace(/<!--[\s\S]*?-->/g, ""))
	);
}

/**
 * @param {string} repoRoot
 * @param {WouldBeIndex} index
 * @returns {string[]}
 */
function readChangedPaths(repoRoot, index) {
	const output = runGit(
		repoRoot,
		["diff", "--cached", "--name-only", "--no-renames", "-z", "HEAD"],
		{ env: { GIT_INDEX_FILE: index.indexFile }, trim: false }
	);

	return output.split("\0").filter(Boolean);
}

// --- Helpers ---

/**
 * @param {{ subject: ReturnType<typeof parseSubject>, tasks: Task[] | null }} context
 * @returns {Task[]}
 */
function findNamedTasks({ subject, tasks }) {
	if (subject?.kind !== "task" && subject?.kind !== "fix") return [];

	return subject.ids
		.map((id) => (tasks ?? []).find((task) => task.id === id))
		.filter((task) => task !== undefined);
}
