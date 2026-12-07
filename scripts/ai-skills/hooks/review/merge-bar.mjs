// @prism-hook-runtime — PRISM delivers this file into a consumer's `.claude/hooks/`.
// A copy carrying this line is PRISM's own and is replaced in place; one without it
// is the consumer's own file and is backed up to `.bak` before being replaced.
/**
 * `merge-bar.mjs <plan.md> [--head <ref>]` checks that a plan's last review
 * record line still holds at the head about to merge, and that the retro's
 * close step filled the plan's `Retro:` line.
 *
 * The bar holds when that line reads a bare `clean`, the `Retro:` line under
 * `## PR Readiness` is filled (unless the line marks a stack part before the
 * last), its sha is the head or an ancestor of it, and every commit after the
 * sha is exempt: it is already on `origin/<defaultBranch>`, its subject begins
 * `retro:`, every file it changes sits under the plan's folder, or it changes
 * no files. A merge commit after the sha is exempt only when it has two
 * parents, the second is on `origin/<defaultBranch>`, and
 * `git show --remerge-diff` prints nothing for it, which means git's automatic
 * merge was committed with no hand edit. A conflict resolved by hand, an
 * octopus merge, or a merge of any other branch, fails. `defaultBranch` comes from `.ai-skills/config.json` as committed at
 * the reviewed sha, or is `main`.
 *
 * A line that is not a bare `clean` still passes when the architect's merge
 * ruling, read through `readMergeRuling`, follows it and counts: a valid
 * `merge` ruling with its quote, no escalation after the same line, a last
 * line that is not a non-clean round 1, and a ruling sha that descends from
 * the reviewed sha and that the head can reach. The walk then starts at the
 * ruling sha, so a source commit after the ruling still fails, while
 * `defaultBranch` is still read at the reviewed sha.
 * Exits 0 when the bar holds, 1 printing one reason per failure, and 2 on a
 * usage error, an unreadable plan or config, an unknown `--head`, no repo, or
 * a git call that fails.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { sectionBody } from "../plan/frontmatter.mjs";
import { readMergeRuling, readReviewLines } from "./lines.mjs";

const SHORT_SHA_LENGTH = 8;

const RERUN = "run another review round";

const RERULE = `ask prism-architect for a new ruling or ${RERUN}`;

const DEFAULT_BRANCH_FALLBACK = "main";

const CONFIG_PATH = ".ai-skills/config.json";

const RETRO_LINE = /^>?\s*Retro:/;

/** Raised for a plan, ref, or repo the check cannot read; the CLI exits 2. */
export class MergeBarError extends Error {}

/**
 * Returns every reason the merge bar fails for the plan at `head`, or an
 * empty list when it holds.
 *
 * @param {string} planPath
 * @param {string} [head]
 * @returns {string[]}
 */
export function checkMergeBar(planPath, head = "HEAD") {
	/** @type {string} */
	let text;
	try {
		text = readFileSync(planPath, "utf8");
	} catch (error) {
		throw new MergeBarError(
			`cannot read ${planPath}: ${error instanceof Error ? error.message : String(error)}`
		);
	}

	const planDir = realpathSync(path.dirname(path.resolve(planPath)));
	const repoRoot = findRepoRoot(planDir);
	if (repoRoot === null) {
		throw new MergeBarError(`no git repo holds ${planPath}.`);
	}

	const git = (/** @type {string[]} */ ...args) => runGit(repoRoot, args);

	const headSha = git("rev-parse", "--verify", "--quiet", `${head}^{commit}`);
	if (headSha === null) {
		throw new MergeBarError(`--head ${head} names no commit.`);
	}

	const last = readReviewLines(text).at(-1);
	if (last === undefined) {
		return [`no review record line under ## Review; ${RERUN}.`];
	}

	/** @type {string[]} */
	const reasons = [];

	const verdictReason =
		last.verdict === "clean" ? null : `the last review line reads "${last.line}", not a bare clean.`;
	if (verdictReason !== null) reasons.push(verdictReason);

	// The retro runs only on a stack's last part, so an earlier part merges without one.
	const isEarlierPart = last.part !== null && last.part.k < last.part.m;
	if (!isEarlierPart && retroValue(text) === "") {
		reasons.push("the Retro: line under ## PR Readiness is empty or absent; run the retro's close step.");
	}

	const reviewedSha = git("rev-parse", "--verify", "--quiet", `${last.sha}^{commit}`);
	if (reviewedSha === null) {
		reasons.push(`reviewed sha ${last.sha} names no commit in this repo; ${RERUN}.`);
		return reasons;
	}

	if (!isAncestor(repoRoot, reviewedSha, headSha)) {
		reasons.push(`reviewed sha ${last.sha} is not reachable from ${head}; ${RERUN}.`);
		return reasons;
	}

	// A counted ruling replaces the verdict reason and moves the walk's start to its sha.
	let start = reviewedSha;
	let after = "the reviewed sha";
	let remedy = RERUN;
	const ruling = readMergeRuling(text);
	if (ruling !== null) {
		const judged = judgeRuling(repoRoot, ruling, last, reviewedSha, headSha, head);
		if (typeof judged === "string") {
			reasons.push(judged);
		} else {
			if (verdictReason !== null) reasons.splice(reasons.indexOf(verdictReason), 1);
			start = judged.sha;
			after = "the ruling's sha";
			remedy = RERULE;
		}
	}

	const planFolder = `${path.relative(repoRoot, planDir).replace(/\\/g, "/")}/`;
	const log = git("log", "--reverse", "--format=%H%x00%P%x00%s", `${start}..${headSha}`);
	if (log === null) {
		throw new MergeBarError(`git log ${short(start)}..${short(headSha)} failed.`);
	}

	const entries = log.split("\n").filter(Boolean);
	if (entries.length === 0) return reasons;

	const defaultRef = `origin/${readDefaultBranch(repoRoot, reviewedSha)}`;
	const defaultSha = git("rev-parse", "--verify", "--quiet", `${defaultRef}^{commit}`);
	const isOnDefault = (/** @type {string} */ sha) =>
		defaultSha !== null && isAncestor(repoRoot, sha, defaultSha);

	for (const entry of entries) {
		const [sha = "", parents = "", subject = ""] = entry.split("\0");
		const shortSha = short(sha);

		// A commit already on the default branch reached it through its own PR.
		if (isOnDefault(sha)) continue;

		const mergedIn = parents.trim().split(/\s+/).slice(1);
		if (mergedIn.length > 0) {
			// git computes no remerge-diff for an octopus merge, so its result can't be checked.
			if (mergedIn.length > 1) {
				reasons.push(
					`merge commit ${shortSha} "${subject}" merges ${mergedIn.length} branches; only a two-parent merge of ${defaultRef} is exempt; ${remedy}.`
				);
				continue;
			}

			if (!mergedIn.every(isOnDefault)) {
				reasons.push(
					`merge commit ${shortSha} "${subject}" follows ${after} and is not a merge of ${defaultRef}; ${remedy}.`
				);
				continue;
			}

			const handEdits = git("show", "--remerge-diff", "--format=", sha);
			if (handEdits === null) {
				throw new MergeBarError(`git show --remerge-diff failed for commit ${shortSha} "${subject}".`);
			}

			if (handEdits !== "") {
				reasons.push(
					`merge commit ${shortSha} "${subject}" differs from git's automatic merge of ${defaultRef}; ${remedy}.`
				);
			}

			continue;
		}

		if (subject.startsWith("retro:")) continue;

		const changed = git("diff-tree", "--no-commit-id", "--name-only", "-r", "-z", sha);
		if (changed === null) {
			throw new MergeBarError(`git diff-tree failed for commit ${shortSha} "${subject}".`);
		}

		const files = changed.split("\0").filter(Boolean);

		if (files.every((file) => file.startsWith(planFolder))) continue;

		reasons.push(
			`commit ${shortSha} "${subject}" changes files outside ${planFolder} after ${after}; ${remedy}.`
		);
	}

	return reasons;
}

/**
 * Returns the resolved ruling sha when the architect's ruling counts, or the
 * one reason it doesn't. A ruling after a non-clean round 1 never counts,
 * because `REVIEW.md` owes a round 2 there and a ruling must not skip it.
 *
 * @param {string} repoRoot
 * @param {import("./lines.mjs").MergeRuling} ruling
 * @param {import("./lines.mjs").ReviewLine} last
 * @param {string} reviewedSha
 * @param {string} headSha
 * @param {string} head
 * @returns {{ sha: string } | string}
 */
function judgeRuling(repoRoot, ruling, last, reviewedSha, headSha, head) {
	// A malformed escalation still holds, so its reason sends it to the person and never back for a ruling.
	if (ruling.verdict === "escalate") {
		const named = ruling.sha === null ? `"${ruling.line}"` : `at ${ruling.sha}`;
		return `the ruling ${named} escalates to the person; a person merges, or ${RERUN}.`;
	}

	if (ruling.problem !== null || ruling.sha === null) {
		return `${ruling.problem ?? `the ruling "${ruling.line}" names no sha`}; ${RERULE}.`;
	}

	if (last.kind === "round" && last.round === 1 && !/^clean(?:, \d+ decisions?)?$/.test(last.verdict)) {
		return `a ruling needs the final review round, and "${last.line}" owes a round 2; ${RERUN}.`;
	}

	const rulingSha = runGit(repoRoot, ["rev-parse", "--verify", "--quiet", `${ruling.sha}^{commit}`]);
	if (rulingSha === null) {
		return `ruling sha ${ruling.sha} names no commit in this repo; ${RERULE}.`;
	}

	if (!isAncestor(repoRoot, reviewedSha, rulingSha)) {
		return `ruling sha ${ruling.sha} does not descend from reviewed sha ${last.sha}; ${RERULE}.`;
	}

	if (!isAncestor(repoRoot, rulingSha, headSha)) {
		return `ruling sha ${ruling.sha} is not reachable from ${head}; ${RERULE}.`;
	}

	return { sha: rulingSha };
}

/**
 * Returns the text after the colon of the last `Retro:` line under
 * `## PR Readiness`, trimmed, or an empty string when there is none.
 *
 * @param {string} text
 * @returns {string}
 */
function retroValue(text) {
	const last = (sectionBody(text, "PR Readiness") ?? "")
		.split("\n")
		.filter((line) => RETRO_LINE.test(line))
		.at(-1);

	return last === undefined ? "" : last.replace(RETRO_LINE, "").trim();
}

/**
 * Returns `defaultBranch` from `.ai-skills/config.json` as it stood at the
 * reviewed sha, or `main` when the file or the key is absent there. The branch
 * controls its working tree, so a later commit could otherwise name its own
 * branch and have every commit after the review skipped. A config that exists
 * but does not parse throws, as review/record.mjs does, where the pre-push
 * hook would read `main`.
 *
 * @param {string} repoRoot
 * @param {string} reviewedSha
 * @returns {string}
 */
function readDefaultBranch(repoRoot, reviewedSha) {
	const spec = `${reviewedSha}:${CONFIG_PATH}`;
	if (runGit(repoRoot, ["cat-file", "-e", spec]) === null) return DEFAULT_BRANCH_FALLBACK;

	const text = runGit(repoRoot, ["show", spec]);
	if (text === null) {
		throw new MergeBarError(`git show ${short(reviewedSha)}:${CONFIG_PATH} failed.`);
	}

	try {
		const branch = JSON.parse(text)?.defaultBranch;

		return typeof branch === "string" && branch ? branch : DEFAULT_BRANCH_FALLBACK;
	} catch (error) {
		throw new MergeBarError(
			`cannot read ${CONFIG_PATH} at ${short(reviewedSha)}: ${error instanceof Error ? error.message : String(error)}`
		);
	}
}

/**
 * @param {string} sha
 * @returns {string}
 */
function short(sha) {
	return sha.slice(0, SHORT_SHA_LENGTH);
}

/**
 * Runs git with no shell and returns its trimmed stdout, or null on a
 * non-zero exit.
 *
 * @param {string} cwd
 * @param {string[]} args
 * @returns {string | null}
 */
function runGit(cwd, args) {
	const result = spawnSync("git", args, { cwd, encoding: "utf8" });

	if (result.error) {
		throw new MergeBarError(`cannot run git: ${result.error.message}`);
	}

	return result.status === 0 ? result.stdout.trim() : null;
}

/**
 * @param {string} cwd
 * @param {string} ancestor
 * @param {string} descendant
 * @returns {boolean}
 */
function isAncestor(cwd, ancestor, descendant) {
	return (
		spawnSync("git", ["merge-base", "--is-ancestor", ancestor, descendant], { cwd }).status === 0
	);
}

/**
 * @param {string} start
 * @returns {string | null}
 */
function findRepoRoot(start) {
	let dir = start;

	while (!existsSync(path.join(dir, ".git"))) {
		const parent = path.dirname(dir);

		if (parent === dir) return null;

		dir = parent;
	}

	return dir;
}

/**
 * @param {string[]} argv
 */
function runCli(argv) {
	/** @type {string | undefined} */
	let planPath;
	let head = "HEAD";

	for (let index = 0; index < argv.length; index += 1) {
		const arg = argv[index];

		if (arg === "--head" && argv[index + 1] !== undefined) {
			head = /** @type {string} */ (argv[index + 1]);
			index += 1;
		} else if (planPath === undefined && arg !== undefined && !arg.startsWith("--")) {
			planPath = arg;
		} else {
			planPath = undefined;
			break;
		}
	}

	if (planPath === undefined) {
		process.stderr.write("Usage: merge-bar.mjs <plan.md> [--head <ref>]\n");
		process.exitCode = 2;
		return;
	}

	/** @type {string[]} */
	let reasons;
	try {
		reasons = checkMergeBar(planPath, head);
	} catch (error) {
		process.stderr.write(
			`merge-bar.mjs: ${(error instanceof Error ? error.message : String(error)).trim()}\n`
		);
		process.exitCode = 2;
		return;
	}

	for (const reason of reasons) process.stdout.write(`${reason}\n`);
	process.exitCode = reasons.length === 0 ? 0 : 1;
}

const isEntryModule =
	process.argv[1] !== undefined &&
	realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntryModule) runCli(process.argv.slice(2));
