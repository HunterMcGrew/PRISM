// @prism-hook-runtime — PRISM delivers this file into a consumer's `.claude/hooks/`.
// A copy carrying this line is PRISM's own and is replaced in place; one without it
// is the consumer's own file and is backed up to `.bak` before being replaced.
/**
 * Reads the `## Tasks` section of a folder plan and reports which tasks are
 * done, judged by the commit subjects between a base ref and HEAD.
 *
 * Usage: tasks.mjs <plan.md> [--base <ref>] [--json]
 *
 * With `--base`, the range is `<ref>..HEAD` and also follows first parents only,
 * so refreshing a branch from its parent by merge never counts the parent's
 * later `T<n>:` commits.
 *
 * Without `--base`, the range starts at the commit that first added the plan
 * folder's `intent.md`, or its `spec.md` for an epic child, whose folder holds
 * no intent. No task can finish before its plan existed, and the
 * range follows first parents only. A branch stacked on another plan's
 * branch then never counts the parent's `T<n>:` commits, including ones a
 * merge of the parent brings in. A folder whose anchor file isn't committed
 * yet has no task done, and a plan with neither file beside it reads from
 * `origin/<defaultBranch>`, where `defaultBranch` comes from
 * `.ai-skills/config.json` and falls back to `main`.
 *
 * A task is done when a `T<n>:`, `T<a>-T<b>:`, or `T<a>,T<b>:` subject names
 * it. A `T<n> fix:` subject names a task without completing it, so a fix on a
 * finished task can't mark an unfinished one done by accident.
 *
 * A plan cut into a stack of PRs lists its parts as `Part <k> of <m>: <ids>`
 * lines above its first task. A part's tasks are also done once
 * `origin/<defaultBranch>` holds a subject opening with the plan folder's name
 * and a colon and ending `(part <k> of <m>)`, because a squash-merge leaves no
 * `T<n>:` subject behind.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { readRepoConfig } from "../lib/command.mjs";

/**
 * @typedef {object} Part
 * @property {number} k
 * @property {number} m
 * @property {string[]} ids
 */

/**
 * @typedef {object} Task
 * @property {string} id
 * @property {string} summary
 * @property {string[]} files
 * @property {string | null} proof
 * @property {boolean} proofFailsOnMain
 * @property {boolean} preservesBehavior
 * @property {string[]} dependsOn
 * @property {string | null} behaviorChange
 * @property {{ path: string, why: string }[]} amended
 * @property {string | null} newDependency
 */

const TASK_HEADING = /^### (T\d+): (\S.*)$/;
const TASK_ID = /^T\d+$/;
const FIELD_LINE = /^- ([A-Za-z][A-Za-z ]*):\s*(.*)$/;
/** @type {Record<string, (task: Task, value: string) => void>} */
const FIELD_SETTERS = {
	files: (task, value) => {
		task.files = parseFiles(task.id, value);
	},
	proof: (task, value) => {
		task.proof = value;
	},
	"proof fails on main": (task, value) => {
		task.proofFailsOnMain = value === "yes";
	},
	"preserves behavior": (task, value) => {
		task.preservesBehavior = value === "yes";
	},
	"depends on": (task, value) => {
		task.dependsOn = parseDependsOn(task.id, value);
	},
	"behavior change": (task, value) => {
		task.behaviorChange = value;
	},
	amended: (task, value) => {
		task.amended.push(parseAmended(task.id, value));
	},
	"new dependency": (task, value) => {
		task.newDependency = value;
	},
};
const REPEATABLE_KEYS = new Set(["amended"]);
const GLOB_CHARS = /[*?{]/;
const FALLBACK_BRANCH = "main";
const PART_OPENING = /^Part \d+ of \d+/;
const DECORATED_PART = /^(?:[^A-Za-z0-9\s]+|\d+[.)])\s*Part \d+ of \d+/;
const PART_LINE = /^Part (\d+) of (\d+): (\S.*)$/;
const PART_ENTRY = /^T(\d+)(?:-T(\d+))?$/;

/**
 * Parses every `### T<n>: <summary>` task under `## Tasks`.
 *
 * HTML comments are stripped first, because the plan template carries a
 * commented example task that must not parse as a real one. Throws on a
 * malformed `###` heading, a duplicate task ID, a malformed `depends on`,
 * `amended`, or `files` field, a `depends on` ID that names no task, a field
 * other than `amended` given twice in one task, a miscased field key anywhere
 * in a task, an unknown field key in the field list that opens a task, and a
 * task marked both `preserves behavior: yes` and `proof fails on main: yes`,
 * because one test file can't both fail and pass on the base commit.
 * Prose below that list may use any bullets.
 *
 * @param {string} text
 * @returns {Task[]}
 */
export function parseTasks(text) {
	const lines = text.replace(/<!--[\s\S]*?-->/g, "").split("\n");
	/** @type {Task[]} */
	const tasks = [];
	const seen = new Set();
	let inTasks = false;
	/** @type {Task | null} */
	let current = null;
	let currentKeys = new Set();
	let inFieldList = false;

	for (const line of lines) {
		if (/^## /.test(line)) {
			inTasks = line.trim() === "## Tasks";
			current = null;
			continue;
		}

		if (!inTasks) continue;

		if (/^### /.test(line)) {
			const heading = TASK_HEADING.exec(line.trim());

			if (!heading) {
				throw new Error(`Unparseable task heading: ${line.trim()}`);
			}

			const [, id = "", summary = ""] = heading;

			if (seen.has(id)) {
				throw new Error(`Duplicate task ID ${id}`);
			}

			seen.add(id);
			currentKeys = new Set();
			inFieldList = true;
			current = {
				id,
				summary,
				files: [],
				proof: null,
				proofFailsOnMain: false,
				preservesBehavior: false,
				dependsOn: [],
				behaviorChange: null,
				amended: [],
				newDependency: null,
			};
			tasks.push(current);
			continue;
		}

		if (!current) continue;

		const field = FIELD_LINE.exec(line);

		if (field) {
			const key = /** @type {string} */ (field[1]);

			if (Object.hasOwn(FIELD_SETTERS, key)) {
				if (currentKeys.has(key) && !REPEATABLE_KEYS.has(key)) {
					throw new Error(`${current.id}: repeated field "${key}"`);
				}

				currentKeys.add(key);
				FIELD_SETTERS[key]?.(current, (field[2] ?? "").trim());
			} else if (
				Object.hasOwn(FIELD_SETTERS, key.toLowerCase()) ||
				inFieldList
			) {
				throw new Error(`${current.id}: unknown field "${key}"`);
			}
		} else if (line.trim() !== "") {
			inFieldList = false;
		}
	}

	for (const task of tasks) {
		if (task.preservesBehavior && task.proofFailsOnMain) {
			throw new Error(
				`${task.id}: preserves behavior and proof fails on main can't both be yes`
			);
		}

		for (const id of task.dependsOn) {
			if (!seen.has(id)) {
				throw new Error(`${task.id}: depends on ${id}, which names no task`);
			}
		}
	}

	return tasks;
}

/**
 * Parses the `Part <k> of <m>: <ids>` lines that sit under `## Tasks` above
 * the first task, and returns them in part order. A plan with none returns
 * an empty list and reads as one part.
 *
 * HTML comments are stripped first, so the template's commented example is
 * no part. A leading dash and the whitespace after it are dropped, because a
 * planner reaches for the list bullet by habit. A line opening `Part <n> of
 * <n>` in any other shape throws, and so does one behind other decoration such
 * as bold or a number, because a skipped Part line turns the stack off. Prose
 * that opens `Part` some other way is skipped. Also throws when the lines
 * disagree on the stack size or skip a part, on a task in two parts, on an ID
 * that names no task, on a task in no part, and on a task that depends on a
 * task in a later part, which could never be offered.
 *
 * @param {string} text
 * @param {Task[]} [tasks] the plan's parsed tasks, when the caller has them
 * @returns {Part[]}
 */
export function parseParts(text, tasks = parseTasks(text)) {
	const lines = text.replace(/<!--[\s\S]*?-->/g, "").split("\n");
	/** @type {Part[]} */
	const parts = [];
	let inTasks = false;

	for (const line of lines) {
		if (/^## /.test(line)) {
			inTasks = line.trim() === "## Tasks";
			continue;
		}

		if (!inTasks) continue;

		if (/^### /.test(line)) break;

		const trimmed = line.trim().replace(/^-\s+/, "");

		if (DECORATED_PART.test(trimmed)) {
			throw new Error(
				`Malformed Part line "${trimmed}"; write "Part <k> of <m>: <task IDs>", optionally after "- "`
			);
		}

		if (!PART_OPENING.test(trimmed)) continue;

		const match = PART_LINE.exec(trimmed);

		if (!match) {
			throw new Error(
				`Malformed Part line "${trimmed}"; write "Part <k> of <m>: <task IDs>"`
			);
		}

		parts.push({
			k: Number(match[1]),
			m: Number(match[2]),
			ids: parsePartIds(trimmed, match[3] ?? ""),
		});
	}

	if (parts.length === 0) return parts;

	parts.sort((a, b) => a.k - b.k);
	const m = parts[0]?.m ?? 0;

	parts.forEach((part, index) => {
		if (part.m !== m || part.k !== index + 1) {
			throw new Error(
				`Part line "Part ${part.k} of ${part.m}" doesn't fit a stack of ${m}; list parts 1 to ${m} once each`
			);
		}
	});

	if (parts.length !== m) {
		throw new Error(
			`Part lines list ${parts.length} parts of a stack of ${m}; list parts 1 to ${m} once each`
		);
	}

	const taskIds = new Set(tasks.map((task) => task.id));
	/** @type {Map<string, number>} */
	const owner = new Map();

	for (const part of parts) {
		for (const id of part.ids) {
			if (!taskIds.has(id)) {
				throw new Error(`Part ${part.k} lists ${id}, which names no task`);
			}

			const earlier = owner.get(id);

			if (earlier !== undefined) {
				throw new Error(`${id} is listed in part ${earlier} and part ${part.k}`);
			}

			owner.set(id, part.k);
		}
	}

	for (const task of tasks) {
		if (!owner.has(task.id)) {
			throw new Error(`${task.id} is in no part; add it to a Part line`);
		}

		const part = owner.get(task.id) ?? 0;

		for (const id of task.dependsOn) {
			const later = owner.get(id) ?? 0;

			if (later > part) {
				throw new Error(
					`${task.id} in part ${part} depends on ${id} in part ${later}; move one so no part waits on a later one`
				);
			}
		}
	}

	return parts;
}

/**
 * Returns the parts whose squash-merge subject is on the default branch: one
 * that opens with `ticket` and a colon, without regard to case, and ends
 * `(part <k> of <m>)`, optionally followed by GitHub's ` (#<n>)`. Anchoring
 * the ticket at the start keeps another ticket's subject that mentions this
 * one from counting.
 *
 * @param {string[]} subjects
 * @param {string} ticket
 * @param {Part[]} parts
 * @returns {Set<number>}
 */
export function mergedParts(subjects, ticket, parts) {
	const escaped = ticket.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	const pattern = new RegExp(
		`^${escaped}(?![a-z0-9]):.*\\(part (\\d+) of (\\d+)\\)(?: \\(#\\d+\\))?$`,
		"i"
	);
	/** @type {Set<number>} */
	const merged = new Set();

	for (const subject of subjects) {
		const match = pattern.exec(subject);

		if (!match) continue;

		const k = Number(match[1]);
		const m = Number(match[2]);

		if (parts.some((part) => part.k === k && part.m === m)) merged.add(k);
	}

	return merged;
}

/**
 * Classifies a commit subject by the plan's subject grammar, or returns null
 * for a subject the grammar doesn't cover.
 *
 * The ticket form is built from `ticketPrefix`, the escaped prefix followed by
 * `-<digits>: `, matched without regard to case. With no prefix, no subject
 * reads as a ticket subject.
 *
 * @param {string} subject
 * @param {string | null} [ticketPrefix]
 * @returns {{ kind: "task" | "fix", ids: string[] } | { kind: "plan" | "retro" | "ticket" } | null}
 */
export function parseSubject(subject, ticketPrefix = null) {
	const range = /^T(\d+)-T(\d+): \S/.exec(subject);

	if (range) {
		const low = Number(range[1]);
		const high = Number(range[2]);

		if (low > high) return null;

		/** @type {string[]} */
		const ids = [];

		for (let n = low; n <= high; n += 1) ids.push(`T${n}`);

		return { kind: "task", ids };
	}

	const list = /^(T\d+(?:,T\d+)*): \S/.exec(subject);

	if (list) return { kind: "task", ids: (list[1] ?? "").split(",") };

	const fix = /^(T\d+) fix: \S/.exec(subject);

	if (fix) return { kind: "fix", ids: [fix[1] ?? ""] };

	if (/^plan: \S/.test(subject)) return { kind: "plan" };

	if (/^retro: \S/.test(subject)) return { kind: "retro" };

	if (ticketPrefix) {
		const escaped = ticketPrefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		if (new RegExp(`^${escaped}-\\d+: \\S`, "i").test(subject))
			return { kind: "ticket" };
	}

	return null;
}

/**
 * Returns the set of task IDs that `task` subjects name. `fix` subjects add
 * nothing, because fixing a task says nothing about whether it was finished.
 *
 * @param {string[]} subjects
 * @param {string | null} [ticketPrefix]
 * @returns {Set<string>}
 */
export function doneTasks(subjects, ticketPrefix = null) {
	/** @type {Set<string>} */
	const done = new Set();

	for (const subject of subjects) {
		const parsed = parseSubject(subject, ticketPrefix);

		if (parsed?.kind === "task") {
			for (const id of parsed.ids) done.add(id);
		}
	}

	return done;
}

/**
 * Parses the shared CLI shape of `tasks.mjs` and `bundles.mjs`, or returns
 * null when the arguments don't fit it.
 *
 * `base` stays null when `--base` is absent, so a caller can tell a build run
 * from a read-only one. `loadPlanState` then picks the default range.
 *
 * @param {string[]} argv
 * @returns {{ planPath: string, base: string | null, json: boolean } | null}
 */
export function parseCliArgs(argv) {
	/** @type {{ planPath: string | null, base: string | null, json: boolean }} */
	const args = { planPath: null, base: null, json: false };

	for (let i = 0; i < argv.length; i += 1) {
		const arg = /** @type {string} */ (argv[i]);

		if (arg === "--json") {
			args.json = true;
		} else if (arg === "--base") {
			const base = argv[i + 1];

			if (!base || base.startsWith("-")) return null;

			args.base = base;
			i += 1;
		} else if (!args.planPath && !arg.startsWith("-")) {
			args.planPath = arg;
		} else {
			return null;
		}
	}

	return args.planPath
		? { planPath: args.planPath, base: args.base, json: args.json }
		: null;
}

/** Raised when `.ai-skills/config.json` exists but cannot be read as a JSON object. */
export class PlanConfigError extends Error {}

/**
 * The repo's parsed config, or null when the file is absent.
 *
 * `readRepoConfig` also returns null for a file it cannot parse, and a null
 * config resolves to the default stop paths. A typo in a config that sets
 * `stopPaths` would then approve a plan the configured paths should stop, so
 * a file that exists but yields null throws instead.
 *
 * `tasks.mjs` and `bundles.mjs` read through this too, and fail closed for
 * their own reasons. A dropped `importAliases` loses the import edges that keep
 * two dependent tasks from running side by side, and a dropped `defaultBranch`
 * reads the wrong commit range for a plan with no anchor file, which can mark a
 * task done that isn't.
 *
 * @param {string} repoRoot
 * @returns {Record<string, unknown> | null}
 */
export function readPlanConfig(repoRoot) {
	const config = readRepoConfig(repoRoot);

	if (
		config === null &&
		existsSync(path.join(repoRoot, ".ai-skills", "config.json"))
	) {
		throw new PlanConfigError(
			".ai-skills/config.json exists but is not a readable JSON object."
		);
	}

	return config;
}

/**
 * Reads the plan and the commit subjects in `<base>..HEAD`, with git run from
 * the plan's directory so the CLI works from any working directory. With no
 * `base`, the range is the one the header describes. The repo's config, read
 * once, supplies the default branch for that range and the ticket prefix for
 * the subject grammar. The default branch and the ticket, the plan folder's
 * name, are returned so a caller reports the merged-part rule as it was read.
 *
 * On a plan with Part lines, the default branch is read in its own `git log`
 * for merged parts, because a squash-merged part sits outside the task range.
 * A repo with no `origin/<defaultBranch>` ref reads as no part merged.
 *
 * @param {string} planPath
 * @param {string | null} base
 * @returns {{ tasks: Task[], done: Set<string>, parts: Part[], merged: Set<number>, defaultBranch: string, ticket: string }}
 */
export function loadPlanState(planPath, base) {
	const text = readFileSync(planPath, "utf8");
	const dir = path.dirname(path.resolve(planPath));
	/** @param {string[]} args */
	const git = (args) =>
		execFileSync("git", args, {
			cwd: dir,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "pipe"],
		});

	const config = readPlanConfig(git(["rev-parse", "--show-toplevel"]).trim());
	const defaultBranch =
		typeof config?.["defaultBranch"] === "string" && config["defaultBranch"]
			? config["defaultBranch"]
			: FALLBACK_BRANCH;
	const ticketPrefix =
		typeof config?.["ticketPrefix"] === "string" ? config["ticketPrefix"] : null;

	const anchor = ["intent.md", "spec.md"].find((name) =>
		existsSync(path.join(dir, name))
	);

	/** @type {string} */
	let log;
	if (base || !anchor) {
		log = git([
			"log",
			...(base ? ["--first-parent"] : []),
			"--format=%s",
			`${base ?? `origin/${defaultBranch}`}..HEAD`,
		]);
	} else {
		const added = git([
			"log",
			"--diff-filter=A",
			"--format=%H",
			"--",
			anchor,
		])
			.trim()
			.split("\n")
			.at(-1);
		log = added
			? git(["log", "--first-parent", "--format=%s", `${added}..HEAD`]) +
				git(["log", "-1", "--format=%s", added])
			: "";
	}

	const subjects = log.split("\n").filter(Boolean);
	const done = doneTasks(subjects, ticketPrefix);
	const tasks = parseTasks(text);
	const parts = parseParts(text, tasks);
	const ticket = path.basename(dir);
	/** @type {Set<number>} */
	let merged = new Set();

	if (parts.length > 0 && hasRef(git, `refs/remotes/origin/${defaultBranch}`)) {
		const mainSubjects = git(["log", "--format=%s", `origin/${defaultBranch}`])
			.split("\n")
			.filter(Boolean);
		merged = mergedParts(mainSubjects, ticket, parts);

		for (const part of parts) {
			if (merged.has(part.k)) for (const id of part.ids) done.add(id);
		}
	}

	return { tasks, done, parts, merged, defaultBranch, ticket };
}

/**
 * @param {(args: string[]) => string} git
 * @param {string} ref
 * @returns {boolean}
 */
function hasRef(git, ref) {
	try {
		git(["rev-parse", "--verify", "--quiet", ref]);
		return true;
	} catch {
		return false;
	}
}

/**
 * Backticks, quotes, and a leading `./` are stripped, so stop-path and import
 * checks see the bare path.
 *
 * @param {string} taskId
 * @param {string} value
 * @returns {string[]}
 */
function parseFiles(taskId, value) {
	return value
		.split(",")
		.map((entry) =>
			entry
				.trim()
				.replace(/^[`"']+|[`"']+$/g, "")
				.replace(/^\.\//, "")
		)
		.filter(Boolean)
		.map((file) => {
			if (/\s/.test(file) || GLOB_CHARS.test(file)) {
				throw new Error(
					`${taskId}: files entry "${file}" must be one path with no spaces or glob characters`
				);
			}

			if (file.includes("\\")) {
				throw new Error(
					`${taskId}: files entry "${file}" uses a backslash; write the path with forward slashes`
				);
			}

			if (file.endsWith("/")) {
				throw new Error(
					`${taskId}: files entry "${file}" names a directory; list the files, not the directory`
				);
			}

			if (file === ".") {
				throw new Error(
					`${taskId}: files entry "${file}" names the repo root, not a file`
				);
			}

			return file;
		});
}

/**
 * @param {string} line
 * @param {string} value
 * @returns {string[]}
 */
function parsePartIds(line, value) {
	/** @type {string[]} */
	const ids = [];

	for (const entry of value.split(",").map((item) => item.trim())) {
		const match = PART_ENTRY.exec(entry);
		const low = Number(match?.[1]);
		const high = match?.[2] === undefined ? low : Number(match[2]);

		if (!match || low > high) {
			throw new Error(
				`Malformed Part line "${line}": "${entry}" is not a task ID or T<a>-T<b> range`
			);
		}

		for (let n = low; n <= high; n += 1) ids.push(`T${n}`);
	}

	return ids;
}

/**
 * @param {string} taskId
 * @param {string} value
 * @returns {string[]}
 */
function parseDependsOn(taskId, value) {
	if (value === "" || value.startsWith("none")) return [];

	const ids = value.split(",").map((id) => id.trim());

	for (const id of ids) {
		if (!TASK_ID.test(id)) {
			throw new Error(`${taskId}: unparseable depends on entry "${id}"`);
		}
	}

	return ids;
}

/**
 * @param {string} taskId
 * @param {string} value
 * @returns {{ path: string, why: string }}
 */
function parseAmended(taskId, value) {
	const match = /^(\S+): (\S.*)$/.exec(value);

	if (!match) {
		throw new Error(`${taskId}: amended must read "<path>: <why>"`);
	}

	return { path: match[1] ?? "", why: match[2] ?? "" };
}

/** @param {string[]} argv */
function runCli(argv) {
	const args = parseCliArgs(argv);

	if (!args) {
		process.stderr.write(
			"Usage: tasks.mjs <plan.md> [--base <ref>] [--json]\n"
		);
		process.exitCode = 2;
		return;
	}

	/** @type {ReturnType<typeof loadPlanState>} */
	let state;

	try {
		state = loadPlanState(args.planPath, args.base);
	} catch (error) {
		process.stderr.write(
			`tasks.mjs: ${(error instanceof Error ? error.message : String(error)).trim()}\n`
		);
		process.exitCode = error instanceof PlanConfigError ? 2 : 1;
		return;
	}

	const rows = state.tasks.map((task) => ({
		id: task.id,
		summary: task.summary,
		status: state.done.has(task.id) ? "done" : "open",
	}));

	if (args.json) {
		process.stdout.write(`${JSON.stringify(rows, null, 2)}\n`);
		return;
	}

	for (const row of rows) {
		process.stdout.write(`${row.id}  ${row.status}  ${row.summary}\n`);
	}
}

const isEntryModule =
	process.argv[1] !== undefined &&
	realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntryModule) runCli(process.argv.slice(2));
