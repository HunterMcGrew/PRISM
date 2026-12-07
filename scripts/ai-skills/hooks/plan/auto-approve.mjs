// @prism-hook-runtime — PRISM delivers this file into a consumer's `.claude/hooks/`.
// A copy carrying this line is PRISM's own and is replaced in place; one without it
// is the consumer's own file and is backed up to `.bak` before being replaced.
/**
 * Approves a folder plan without a person when every condition holds:
 * `node auto-approve.mjs <plan-folder> [--check]`.
 *
 * The conditions are checked by script so approval is never the planner's
 * self-assessment: an approved intent behind the plan, a passing fit review
 * of the spec, at least one task,
 * every task listing at least one file inside the repo, every listed file inside the spec's Affected systems
 * globs, challenge rounds 1 and 2 with the highest-numbered one not blocking,
 * and no listed file on a stop path from `stop-paths.mjs`.
 *
 * The fit review is the `## Fit review` round lines in the folder's own
 * `spec.md`. A bare `proceed` passes only through round 3, because the review
 * stops there: a later line is the architect's one ruling, written
 * `proceed by architect`, or the person's, written `proceed by person`, and
 * either passes at any round. The reader fails on a `round` line it can't read
 * instead of skipping it, because a skipped failing line could leave an
 * earlier `proceed` as the highest round.
 *
 * A listed file on a stop path passes when a line of the Affected systems
 * fence equals its path after `path.posix.normalize`, compared
 * case-sensitively. The exemption takes the narrowest match because it lets a
 * file through: a glob would clear a whole tree from one spec line, and a
 * case-insensitive match would clear a differently cased file the approved
 * intent never named. `matchStopPath` itself stays case-insensitive, because
 * the commit gate and `size.mjs` import it.
 *
 * A `carried` line approves, because it means the confirm round's leftover
 * findings change neither the intent nor the foundation and go to the PR as
 * open items. Only a confirm round may write one.
 *
 * The intent is the folder's own `intent.md`, or for an epic child, which
 * holds no intent, the epic's: its `spec.md` names the epic folder on an
 * `epic:` line, because approving an epic approves its children.
 *
 * Task count has no upper limit, because a cap sends a sound plan to a person
 * for its size alone and pushes the planner to fold tasks together to fit.
 *
 * It writes through the filesystem rather than an agent edit, so the approval
 * guard's frontmatter arm never sees it, and the guard's execution arm only
 * matches `approve.mjs` itself. Exit 0 means approved (or, with `--check`,
 * approvable), 1 means a condition failed and nothing was written, and 2 is
 * a usage error.
 */
import {
	existsSync,
	readFileSync,
	realpathSync,
	statSync,
	writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { compileMatcher } from "../lib/match.mjs";
import {
	approvalLines,
	formatLocalDate,
	readFrontmatter,
	sectionBody,
	stampApproval,
} from "./frontmatter.mjs";
import { matchStopPath, resolveStopPaths } from "./stop-paths.mjs";
import { parseTasks, readPlanConfig } from "./tasks.mjs";

/**
 * @typedef {import("./stop-paths.mjs").StopPaths} StopPaths
 * @typedef {import("./tasks.mjs").Task} Task
 * @typedef {[condition: string, detail: string][]} Failures
 * @typedef {{ code: number, message: string }} AutoApproveResult
 * @typedef {{ number: number, line: string, kind: string }} ChallengeRound
 */

export const ROUND_LINE =
	/^round (\d+): (clean|resolved \d+|carried \d+|blocking \d+)$/;
// Rounds 1 to 3 are the fix loop, so the first confirm round is round 4.
const FIRST_CONFIRM_ROUND = 4;
const FIT_REVIEW_LINE =
	/^round (\d+): (proceed|proceed with changes|don't proceed|proceed by architect|proceed by person)$/;
// An unindented line whose first letters are `round` and a number is meant as
// a round line, whatever bullet, number, or markup precedes it, so one that
// misses the grammar fails rather than leaving an earlier proceed as the last.
const FIT_REVIEW_ATTEMPT = /^(?!\s)\P{L}*round\s*\d/iu;
// The two rulings pass at any round, the architect's one ruling and the person's.
const RULING_VERDICTS = ["proceed by architect", "proceed by person"];
// The review runs at most 3 rounds, so a later bare `proceed` had no ruling.
const LAST_FIT_REVIEW_ROUND = 3;
const USAGE = "Usage: auto-approve.mjs <plan-folder> [--check]";

/**
 * Checks every condition, then writes the approval lines unless `check` is
 * set. Returns `{ code, message }`, where `code` is the exit code. `today` is
 * the `approved_at` value, passed in so tests can pin it, and `stopPaths`
 * defaults to the built-in dependency files with no contract paths.
 *
 * @param {{ folder: string, check?: boolean, today: string, stopPaths?: StopPaths }} input
 * @returns {AutoApproveResult}
 */
export function autoApprove({
	folder,
	check = false,
	today,
	stopPaths = resolveStopPaths(null),
}) {
	const planPath = path.join(folder, "plan.md");
	if (!existsSync(planPath)) {
		return { code: 2, message: `auto-approve: ${folder} holds no plan.md.` };
	}

	const text = readFileSync(planPath, "utf8");
	const { status, approved_by: approvedBy } = approvalLines(text);
	if (status === null) {
		return fail([["frontmatter", "plan.md has no status line"]]);
	}

	/** @type {Task[]} */
	let tasks;
	try {
		tasks = parseTasks(text);
	} catch (error) {
		return fail([
			["tasks", error instanceof Error ? error.message : String(error)],
		]);
	}

	const specPath = path.join(folder, "spec.md");
	const spec = existsSync(specPath) ? readFileSync(specPath, "utf8") : null;
	const fence = spec === null ? null : affectedSystemsGlobs(spec);
	const failures = [
		...checkIntent(folder),
		...checkFitReview(spec ?? ""),
		...checkTaskCount(tasks),
		...checkTaskFiles(tasks, findRepoRoot(folder)),
		...checkAffectedSystems(tasks, fence),
		...checkChallenge(text),
		...checkStopPaths(tasks, stopPaths, fence ?? []),
	];
	if (failures.length > 0) return fail(failures);

	if (check) {
		return {
			code: 0,
			message: "auto-approve: every condition holds. --check wrote nothing.",
		};
	}

	if (status === "approved") {
		return {
			code: 0,
			message: `auto-approve: every condition holds, and plan.md is already approved by ${approvedBy}. Nothing written.`,
		};
	}

	if (status !== "draft") {
		return fail([
			["frontmatter", 'plan.md needs exactly one "status: draft" line'],
		]);
	}

	const stamped = stampApproval(text, "auto", today);

	if (stamped === text) {
		return fail([
			[
				"frontmatter",
				'the status line is not a plain "status: draft", so nothing was stamped',
			],
		]);
	}

	writeFileSync(planPath, stamped);

	return { code: 0, message: `auto-approve: approved ${planPath}.` };
}

/**
 * @param {Failures} failures
 * @returns {AutoApproveResult}
 */
function fail(failures) {
	return {
		code: 1,
		message: failures
			.map(
				([condition, detail]) => `auto-approve: ${condition} failed: ${detail}`
			)
			.join("\n"),
	};
}

/**
 * Passes when the folder's `intent.md` is approved, or when there is none and
 * `spec.md`'s `epic:` line names a sibling folder whose `intent.md` is, and
 * reads `size: epic`, and whose `spec.md` lists the `child:` value as the
 * first cell of a `## Children` row, so a child can't borrow another ticket's
 * approval.
 * The value must be a bare folder name, so it can't point outside `plans/`.
 *
 * @param {string} folder
 * @returns {Failures}
 */
function checkIntent(folder) {
	const intentPath = path.join(folder, "intent.md");
	if (existsSync(intentPath)) return checkApproved(intentPath);

	const specPath = path.join(folder, "spec.md");
	const fields = existsSync(specPath)
		? readFrontmatter(readFileSync(specPath, "utf8"))?.fields
		: undefined;
	const epic = fields?.["epic"];
	if (!epic) {
		return [
			[
				"intent",
				`${folder} holds no intent.md, and ${specPath} has no epic: line`,
			],
		];
	}

	if (/[/\\]|\.\./.test(epic)) {
		return [
			[
				"intent",
				`${specPath} names epic "${epic}", which is not a plan folder name`,
			],
		];
	}

	const epicIntent = path.join(
		path.dirname(path.resolve(folder)),
		epic,
		"intent.md"
	);
	if (!existsSync(epicIntent)) {
		return [
			[
				"intent",
				`${specPath} names epic "${epic}", and ${epicIntent} does not exist`,
			],
		];
	}

	const size = readFrontmatter(readFileSync(epicIntent, "utf8"))?.fields["size"];
	if (size !== "epic") {
		return [
			[
				"intent",
				`${specPath} names epic "${epic}", but ${epicIntent} reads ${size ? `size: ${size}` : "no size"}, not size: epic`,
			],
		];
	}

	const child = fields?.["child"];
	const epicSpec = path.join(path.dirname(epicIntent), "spec.md");
	const children = existsSync(epicSpec)
		? sectionBody(readFileSync(epicSpec, "utf8"), "Children")
		: null;
	if (!child || !listsChild(children ?? "", child)) {
		return [
			[
				"intent",
				`${specPath} names child "${child ?? ""}", which no row of ## Children in ${epicSpec} names in its first column`,
			],
		];
	}

	return checkApproved(epicIntent);
}

/**
 * True when a table row in `children` has `child` as its first cell, with
 * backticks ignored.
 *
 * @param {string} children
 * @param {string} child
 * @returns {boolean}
 */
function listsChild(children, child) {
	return children.split("\n").some((line) => {
		const cells = line.trim().split("|");
		return (
			line.trim().startsWith("|") &&
			(cells[1] ?? "").replaceAll("`", "").trim() === child.trim()
		);
	});
}

/**
 * @param {string} intentPath
 * @returns {Failures}
 */
function checkApproved(intentPath) {
	const { status } = approvalLines(readFileSync(intentPath, "utf8"));
	if (status === "approved") return [];

	return [
		[
			"intent",
			`${intentPath} reads ${status === null ? "no status" : `status: ${status}`}, not status: approved`,
		],
	];
}

/**
 * Passes when the highest-numbered `## Fit review` round line is
 * `proceed by architect` or `proceed by person`, or `proceed` at round 3 or
 * below.
 *
 * `sectionBody` trims the section, so its first line is read with any
 * indentation removed, and every later indented line is a sub-bullet and is
 * skipped, as is prose. An unindented line whose leading run of characters
 * that are not letters is followed by `round` and a number, in any case, must
 * match the grammar after one optional `- `, or the condition fails.
 *
 * @param {string} specText
 * @returns {Failures}
 */
function checkFitReview(specText) {
	/** @type {{ number: number, line: string, verdict: string }[]} */
	const rounds = [];
	for (const raw of (sectionBody(specText, "Fit review") ?? "").split("\n")) {
		const trimmed = raw.trimEnd();
		if (!FIT_REVIEW_ATTEMPT.test(trimmed)) continue;

		const line = trimmed.replace(/^- /, "");

		const match = FIT_REVIEW_LINE.exec(line);
		if (!match) {
			return [
				[
					"fit review",
					`"${line}" under ## Fit review doesn't read as round <n>: <verdict>`,
				],
			];
		}

		rounds.push({ number: Number(match[1]), line, verdict: match[2] ?? "" });
	}

	if (rounds.length === 0) {
		return [["fit review", "spec.md has no round line under ## Fit review"]];
	}

	const numbers = rounds.map((round) => round.number);
	if (new Set(numbers).size !== numbers.length) {
		return [["fit review", "## Fit review repeats a round number"]];
	}

	const last = rounds.reduce((high, round) =>
		round.number > high.number ? round : high
	);
	if (RULING_VERDICTS.includes(last.verdict)) return [];

	if (last.verdict !== "proceed") {
		return [["fit review", `the last round line reads "${last.line}"`]];
	}

	if (last.number > LAST_FIT_REVIEW_ROUND) {
		return [
			[
				"fit review",
				`the last round line reads "${last.line}", and after round ${LAST_FIT_REVIEW_ROUND} only "proceed by architect" or "proceed by person" passes`,
			],
		];
	}

	return [];
}

/**
 * @param {Task[]} tasks
 * @returns {Failures}
 */
function checkTaskCount(tasks) {
	if (tasks.length === 0) return [["task count", "plan.md has no tasks"]];

	return [];
}

/**
 * A directory entry fails because the stop-path `**` globs only match files,
 * so a bare `admin` would hide `admin/package.json`.
 *
 * @param {Task[]} tasks
 * @param {string | null} repoRoot
 * @returns {Failures}
 */
function checkTaskFiles(tasks, repoRoot) {
	if (repoRoot === null) {
		return [
			["files", "no git checkout above the plan folder to check paths in"],
		];
	}

	/** @type {Failures} */
	const failures = [];
	for (const task of tasks) {
		if (task.files.length === 0) {
			failures.push(["files", `${task.id} lists no files`]);
			continue;
		}

		for (const file of task.files) {
			const normalized = path.posix.normalize(file);
			if (normalized.startsWith("/") || normalized.split("/")[0] === "..") {
				failures.push([
					"files",
					`${task.id} lists ${file}, which is outside the repo`,
				]);
			} else if (
				normalized === "." ||
				statSync(path.join(repoRoot, normalized), {
					throwIfNoEntry: false,
				})?.isDirectory()
			) {
				failures.push([
					"files",
					`${task.id} lists ${file}, which is a directory, not a file`,
				]);
			}
		}
	}

	return failures;
}

/**
 * Walks up to the nearest directory holding `.git`, which is a file in a
 * worktree and a directory elsewhere.
 *
 * @param {string} folder
 * @returns {string | null}
 */
function findRepoRoot(folder) {
	let dir = path.resolve(folder);

	while (!existsSync(path.join(dir, ".git"))) {
		const parent = path.dirname(dir);

		if (parent === dir) return null;

		dir = parent;
	}

	return dir;
}

/**
 * @param {Task[]} tasks
 * @param {string[] | null} globs the Affected systems fence lines
 * @returns {Failures}
 */
function checkAffectedSystems(tasks, globs) {
	if (!globs || globs.length === 0) {
		return [
			[
				"affected systems",
				"spec.md has no fenced glob block under ## Affected systems",
			],
		];
	}

	// compileMatcher escapes `[`, so a glob naming the `[...slug]` catch-all
	// route matches it literally.
	const matchers = globs.map((glob) => compileMatcher(glob));
	/** @type {Failures} */
	const failures = [];
	for (const task of tasks) {
		for (const file of task.files) {
			const normalized = path.posix.normalize(file);
			if (!matchers.some((matches) => matches(normalized))) {
				failures.push([
					"affected systems",
					`${task.id} lists ${file}, which no Affected systems glob matches`,
				]);
			}
		}
	}

	return failures;
}

/**
 * Returns every `## Challenge` round line that matches `ROUND_LINE`, in file
 * order, with `line` holding the text after any leading `- `.
 *
 * Planners write round lines bare or as list items, and both mean the same
 * round, so every reader of the section strips the dash here.
 *
 * @param {string} text
 * @returns {ChallengeRound[]}
 */
export function readChallengeRounds(text) {
	return (sectionBody(text, "Challenge") ?? "")
		.split("\n")
		.map((line) => ROUND_LINE.exec(line.trimEnd().replace(/^- /, "")))
		.filter((match) => match !== null)
		.map((match) => ({
			number: Number(match[1]),
			line: match[0],
			kind: match[2] ?? "",
		}));
}

/**
 * @param {string} text
 * @returns {Failures}
 */
function checkChallenge(text) {
	const rounds = readChallengeRounds(text);
	const numbers = rounds.map((round) => round.number);

	if (new Set(numbers).size !== numbers.length) {
		return [["challenge", "## Challenge repeats a round number"]];
	}

	if (!numbers.includes(1) || !numbers.includes(2)) {
		return [
			[
				"challenge",
				`## Challenge holds rounds ${numbers.join(", ") || "none"}, and rounds 1 and 2 are needed`,
			],
		];
	}

	const early = rounds.find(
		(round) =>
			round.number < FIRST_CONFIRM_ROUND && round.line.includes(": carried ")
	);
	if (early) {
		return [
			[
				"challenge",
				`"${early.line}" carries findings before round ${FIRST_CONFIRM_ROUND}, and only a confirm round may`,
			],
		];
	}

	const last = rounds.reduce((high, round) =>
		round.number > high.number ? round : high
	);
	if (last.kind.startsWith("blocking")) {
		return [["challenge", `the last round line reads "${last.line}"`]];
	}

	return [];
}

/**
 * Skips a file whose normalized path equals a fence line exactly, case
 * included.
 *
 * @param {Task[]} tasks
 * @param {StopPaths} stopPaths
 * @param {string[]} fence the Affected systems fence lines
 * @returns {Failures}
 */
function checkStopPaths(tasks, stopPaths, fence) {
	const exactLines = new Set(fence);
	/** @type {Failures} */
	const failures = [];
	for (const task of tasks) {
		for (const file of task.files) {
			if (exactLines.has(path.posix.normalize(file))) continue;

			const stop = matchStopPath(file, stopPaths);
			if (stop) {
				failures.push([
					"stop paths",
					`${task.id} lists ${file}, a ${stop.kind} path (${stop.glob})`,
				]);
			}
		}
	}

	return failures;
}

/**
 * Returns the lines of the first fenced block under `## Affected systems`,
 * blank lines dropped, or null when the section or its fence is missing.
 *
 * @param {string} specText
 * @returns {string[] | null}
 */
function affectedSystemsGlobs(specText) {
	const lines = (sectionBody(specText, "Affected systems") ?? "").split("\n");
	const open = lines.findIndex((line) => line.startsWith("```"));
	if (open === -1) return null;

	const rest = lines.slice(open + 1);
	const close = rest.findIndex((line) => line.startsWith("```"));
	if (close === -1) return null;

	return rest
		.slice(0, close)
		.map((line) => line.trim())
		.filter(Boolean);
}

// --- CLI ---

/** @param {string[]} args */
function runCli(args) {
	const check = args.includes("--check");
	const rest = args.filter((arg) => arg !== "--check");
	const folder = rest[0];

	if (rest.length !== 1 || folder === undefined || folder.startsWith("-")) {
		process.stderr.write(`${USAGE}\n`);
		process.exitCode = 2;

		return;
	}

	const repoRoot = findRepoRoot(folder);
	/** @type {StopPaths} */
	let stopPaths;
	try {
		stopPaths = resolveStopPaths(repoRoot ? readPlanConfig(repoRoot) : null);
	} catch (error) {
		// A config that cannot be read approves nothing, and is not a held condition.
		process.stderr.write(
			`auto-approve: ${error instanceof Error ? error.message : String(error)}\n`
		);
		process.exitCode = 2;

		return;
	}

	const result = autoApprove({
		folder,
		check,
		today: formatLocalDate(new Date()),
		stopPaths,
	});
	(result.code === 0 ? process.stdout : process.stderr).write(
		`${result.message}\n`
	);
	process.exitCode = result.code;
}

if (
	process.argv[1] &&
	realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)
) {
	runCli(process.argv.slice(2));
}
