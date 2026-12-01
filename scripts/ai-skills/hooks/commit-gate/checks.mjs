// @prism-hook-runtime — PRISM delivers this file into a consumer's `.claude/hooks/`.
// A copy carrying this line is PRISM's own and is replaced in place; one without it
// is the consumer's own file and is backed up to `.bak` before being replaced.
/**
 * The commit gate's config, size, and stops checks, and the context every
 * check reads.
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
 * `origin/<defaultBranch>` to that tree through `plan/size.mjs`. The entry
 * point runs config, size, weakened tests, and stops in that order.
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

export const CONFIG_CHECK = { name: "config", run: checkConfig };
export const SIZE_CHECK = { name: "size", run: checkSize };
export const STOPS_CHECK = { name: "stops", run: checkStops };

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
