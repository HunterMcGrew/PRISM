// @prism-hook-runtime — PRISM delivers this file into a consumer's `.claude/hooks/`.
// A copy carrying this line is PRISM's own and is replaced in place; one without it
// is the consumer's own file and is backed up to `.bak` before being replaced.
/**
 * Writes a plan's `## Verification` section and its folder's `evidence.md`
 * from a verify run's report.
 *
 * Usage: node <hook-runtime>/verify/record.mjs <plan.md> <report.json>
 *
 * It replaces the lines between the `## Verification` heading and the next
 * `## ` heading, or adds the heading at the end of a plan with none, and
 * touches no other byte. The section is composed in the shape
 * `check-report.mjs` parses and checked with its `checkReport` before the
 * write, so the writer cannot drift from the reader. `evidence.md` is
 * composed through `composeEvidence` in `evidence.mjs`, whose header holds
 * its format and the carry rule this script applies.
 *
 * The report's `catching` names the file `catching.mjs` printed, and this
 * script derives the `catching` row and each listed `test` record's result
 * from it. Without it, the report's rows hold a `catching` row carried from
 * the last run, accepted only when every path changed since the old
 * `evidence.md`'s `head:` sits in the plan folder, the plan's enforcement
 * markers are unchanged, and its result matches the `catching` row the plan's
 * current `## Verification` holds. The carry reads local git, and compares
 * the markers with the risk set and `testGlobs` of the repo's config, as
 * `catching.mjs` does. A catching file listing risk-path changes needs a
 * `test` row that ran or reads `n/a: blocked`.
 *
 * Both files are composed and checked before either is written, then
 * `evidence.md` is written first. Exits 0 when written, and 2 on a usage
 * error, an unreadable file, invalid JSON, a shape error, a refused record or
 * carry, a `checkReport` problem other than `verdict is blocked:`, or a file
 * it cannot write. Every refusal writes nothing. A failed `plan.md` write
 * leaves the `evidence.md` already written, and the next run rewrites both.
 * A `blocked` report is written, and `check-report.mjs` is what fails it.
 */
import { existsSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { resolveTestGlobs } from "../commit-gate/test-guard.mjs";
import { runGit } from "../commit-gate/tree.mjs";
import { resolveRiskPaths } from "../plan/stop-paths.mjs";
import { parseTasks, readPlanConfig } from "../plan/tasks.mjs";
import { readMarkers } from "./catching.mjs";
import {
	checkReport,
	extractVerificationSection,
	matchesHeaderOrSeparator,
	parseSection,
} from "./check-report.mjs";
import {
	HTTPS_URL,
	NOTE_LIMIT,
	composeEvidence,
	isMachineCriterion,
	parseEvidence,
	readCriteria,
} from "./evidence.mjs";

const SHA_PATTERN = /^[0-9a-f]{7,40}$/;

const VERDICTS = ["done", "blocked"];

const HEADING = "## Verification";

const BLOCKED_PROBLEM_PREFIX = "verdict is blocked:";

const CATCHING_CHECK = "catching";

const TEST_CHECK = "test";

/** The `test` row results that show the suite ran, or that a blocked verdict owns why it didn't. */
const RISK_TEST_RESULTS = new Set(["pass", "fail", "n/a: blocked"]);

/**
 * A listed `test` record's result by its catching outcome, for a file
 * enforced `preserve` and for any other file. `blocked` is handled apart,
 * because it also clears the artifact.
 *
 * @type {Record<string, { preserve: string, other: string }>}
 */
const TEST_RESULTS = {
	catches: { preserve: "fail", other: "pass" },
	"passes-on-base": { preserve: "pass", other: "weak" },
	"fails-at-head": { preserve: "fail", other: "fail" },
};

/**
 * @typedef {{ check: string, why: string }} BlockedEntry
 * @typedef {{ check: string, result: string, evidence: string }} VerifyRow
 * @typedef {{ check: string, file: string, line?: number }} VerifyFailure
 * @typedef {{ criterion: string, artifact?: unknown, result?: unknown, note?: unknown }} VerifyRecord
 * @typedef {{
 *   verdict: "done" | "blocked",
 *   base: string,
 *   head: string,
 *   blocked: BlockedEntry[],
 *   rows: VerifyRow[],
 *   failures: VerifyFailure[],
 *   records: VerifyRecord[],
 *   catching?: string,
 * }} VerifyReport
 * @typedef {{ file: string, enforce: string | null, outcome: string | null }} CatchingFile
 * @typedef {{ head: string, result?: unknown, why?: unknown, files?: unknown, error?: unknown, risk?: unknown }} CatchingFileOutput
 */

/** Raised for a report that does not hold the shape `prism-verify` writes. */
export class ReportShapeError extends Error {}

/**
 * Checks a parsed report against the shape and returns it typed, with `base`
 * and `head` trimmed.
 *
 * A cell holding `|` or a line break is rejected, because either would break
 * the table row or the line `check-report.mjs` reads it from.
 *
 * @param {unknown} value
 * @returns {VerifyReport}
 */
export function validateVerifyReport(value) {
	const report = readReportShape(value);

	if ((report.verdict === "blocked") !== (report.blocked.length > 0)) {
		throw new ReportShapeError(
			report.verdict === "blocked"
				? "verdict is blocked but blocked is empty; name each check that could not run."
				: "verdict is done but blocked has entries; a run with a blocked check is blocked."
		);
	}

	return report;
}

/**
 * Checks every field of a report except the verdict's agreement with
 * `blocked`, which the derived `catching` row can change.
 *
 * @param {unknown} value
 * @returns {VerifyReport}
 */
function readReportShape(value) {
	if (value === null || typeof value !== "object" || Array.isArray(value)) {
		throw new ReportShapeError("the report is not a JSON object.");
	}

	const report = /** @type {Record<string, unknown>} */ (value);

	if (typeof report.verdict !== "string" || !VERDICTS.includes(report.verdict)) {
		throw new ReportShapeError(
			`verdict is ${JSON.stringify(report.verdict)}; it must be "done" or "blocked".`
		);
	}

	const base = requireSha(report.base, "base");
	const head = requireSha(report.head, "head");

	if (!Array.isArray(report.rows)) {
		throw new ReportShapeError("rows is not an array.");
	}

	if (report.rows.length === 0) {
		throw new ReportShapeError("rows is empty; a run names every check it ran.");
	}

	for (const row of report.rows) {
		requireObject(row, "row");
		requireCell(row.check, "row check", { noWhitespace: true });

		if (matchesHeaderOrSeparator(/** @type {string} */ (row.check))) {
			throw new ReportShapeError(
				`row check ${JSON.stringify(row.check)} reads as the table's header or separator, so check-report.mjs would drop the row.`
			);
		}

		requireCell(row.result, `row ${row.check} result`);
		requireCell(row.evidence, `row ${row.check} evidence`);
	}

	if (!Array.isArray(report.blocked)) {
		throw new ReportShapeError("blocked is not an array.");
	}

	for (const entry of report.blocked) {
		requireObject(entry, "blocked entry");
		requireCell(entry.check, "blocked check");
		requireCell(entry.why, `blocked ${entry.check} why`);
	}

	if (!Array.isArray(report.failures)) {
		throw new ReportShapeError("failures is not an array.");
	}

	for (const failure of report.failures) {
		requireObject(failure, "failure");
		requireCell(failure.check, "failure check", { noWhitespace: true });
		requireCell(failure.file, `failure ${failure.check} file`, { noWhitespace: true });

		if (
			failure.line !== undefined &&
			(!Number.isSafeInteger(failure.line) || /** @type {number} */ (failure.line) < 1)
		) {
			throw new ReportShapeError(
				`failure ${failure.check} line is ${JSON.stringify(failure.line)}; it must be a positive integer.`
			);
		}
	}

	if (!Array.isArray(report.records)) {
		throw new ReportShapeError("records is not an array; a run lists each criterion it ran, or [] for none.");
	}

	for (const record of report.records) {
		requireObject(record, "record");

		if (typeof record.criterion !== "string") {
			throw new ReportShapeError(`record ${JSON.stringify(record)} names no criterion.`);
		}
	}

	if (report.catching !== undefined) requireCell(report.catching, "catching");

	const catchingRow = report.rows.some((row) => row.check === CATCHING_CHECK);

	if (report.catching !== undefined && catchingRow) {
		throw new ReportShapeError(
			"the report names a catching file and holds a catching row; the row comes from the file."
		);
	}

	if (report.catching === undefined && !catchingRow) {
		throw new ReportShapeError(
			"the report has neither a catching file nor a carried catching row; run catching.mjs and name its output as catching."
		);
	}

	return /** @type {VerifyReport} */ ({ ...report, base, head });
}

/**
 * Reads the file `catching.mjs` printed, or the `{ head, error }` a run that
 * exited 2 left, and refuses one from another head. The report's head may be
 * short and the file's is full, so the file's head must start with it.
 *
 * @param {string} text
 * @param {string} catchingPath
 * @param {string} reportHead
 * @returns {CatchingFileOutput}
 */
function readCatchingFile(text, catchingPath, reportHead) {
	/** @type {unknown} */
	let value;

	try {
		value = JSON.parse(text);
	} catch {
		throw new ReportShapeError(`the catching file ${catchingPath} is not valid JSON.`);
	}

	requireObject(value, `the catching file ${catchingPath}`);

	const head = typeof value.head === "string" ? value.head.trim() : "";

	if (!head.startsWith(reportHead)) {
		throw new ReportShapeError(
			`the catching file's head ${JSON.stringify(value.head)} is not the report's head ${reportHead}; run catching.mjs again at this head.`
		);
	}

	if (value.error === undefined && !Array.isArray(value.files)) {
		throw new ReportShapeError(`the catching file ${catchingPath} has no files list.`);
	}

	return /** @type {CatchingFileOutput} */ (value);
}

/**
 * The report with the `catching` row, its Failures lines, and its blocked
 * entry added from the catching output, and the `catching` field dropped.
 *
 * @param {VerifyReport} report
 * @param {CatchingFileOutput} output
 * @param {string} catchingPath
 * @returns {VerifyReport}
 */
function addCatchingRow(report, output, catchingPath) {
	const blocked = [...report.blocked];
	const failures = [...report.failures];
	/** @type {string} */
	let result;

	if (output.error !== undefined) {
		result = "n/a: blocked";
		blocked.push({ check: CATCHING_CHECK, why: toOneLine(output.error) });
	} else if (output.result === "blocked") {
		result = "n/a: blocked";
		blocked.push({ check: CATCHING_CHECK, why: toOneLine(output.why ?? "catching.mjs reported blocked") });
	} else if (output.result === "fail") {
		result = "fail";

		for (const file of readCatchingFiles(output)) {
			// A blocked or unrun file never failed, so it is no miss, matching catching.mjs's own misses.
			const ran = file.outcome !== null && file.outcome !== "blocked";
			const missed =
				ran &&
				((file.enforce === "catch" && file.outcome !== "catches") ||
					(file.enforce === "preserve" && file.outcome !== "passes-on-base"));

			if (!missed) continue;

			if (/[\s|]/.test(file.file)) {
				throw new ReportShapeError(
					`catching.mjs lists ${JSON.stringify(file.file)} as a missed file, and a Failures line can't hold a path with whitespace or a |; rename the test file and run catching.mjs again.`
				);
			}

			failures.push({ check: CATCHING_CHECK, file: file.file });
		}
	} else if (output.result === "pass" || (typeof output.result === "string" && /^n\/a: \S/.test(output.result))) {
		result = output.result;
	} else {
		throw new ReportShapeError(
			`the catching file's result ${JSON.stringify(output.result)} is not pass, fail, blocked, or n/a: <reason>.`
		);
	}

	const { catching: _catching, ...rest } = report;

	return {
		...rest,
		rows: [...report.rows, { check: CATCHING_CHECK, result, evidence: catchingPath }],
		blocked,
		failures,
	};
}

/**
 * Fills each `test` record whose artifact the catching output lists with an
 * outcome from the Test records table, and refuses a `result` given for one.
 * A `test` record with no such outcome keeps the caller's result, and `pass`
 * is refused there, because a head run alone can't show a test catches
 * anything.
 *
 * @param {VerifyRecord[]} records
 * @param {import("./evidence.mjs").Criterion[]} criteria
 * @param {CatchingFileOutput | null} output
 * @returns {VerifyRecord[]}
 */
function deriveTestRecords(records, criteria, output) {
	const testIds = new Set(
		criteria
			.filter((criterion) => criterion.problem === null && isMachineCriterion(criterion) && criterion.kind === "test")
			.map((criterion) => criterion.id)
	);
	/** @type {Map<unknown, CatchingFile>} */
	const listed = new Map();

	if (output !== null && output.error === undefined) {
		for (const file of readCatchingFiles(output)) {
			if (file.outcome !== null) listed.set(file.file, file);
		}
	}

	return records.map((record) => {
		if (!testIds.has(record.criterion)) return record;

		const file = listed.get(record.artifact);

		if (!file) {
			if (record.result === "pass") {
				throw new ReportShapeError(
					`${record.criterion} is a test record with no catching outcome, so it can't be pass; record weak for a head pass or fail for a head failure.`
				);
			}

			return record;
		}

		if (record.result !== undefined) {
			throw new ReportShapeError(
				`${record.criterion} gives a result, but catching.mjs's outcome for ${file.file} decides it; leave result out.`
			);
		}

		if (file.outcome === "blocked") {
			return { ...record, artifact: "none", result: "missing", note: toNote(output?.why ?? "blocked") };
		}

		const outcome = /** @type {string} */ (file.outcome);
		const results = Object.hasOwn(TEST_RESULTS, outcome) ? TEST_RESULTS[outcome] : undefined;

		if (!results) {
			throw new ReportShapeError(`the catching outcome ${JSON.stringify(file.outcome)} for ${file.file} is not one catching.mjs writes.`);
		}

		return {
			...record,
			result: file.enforce === "preserve" ? results.preserve : results.other,
			note: /** @type {string} */ (file.outcome),
		};
	});
}

/**
 * Reads what the old `evidence.md` carries into this run, per the carry rule
 * in the header of `evidence.mjs`.
 *
 * Nothing carries unless the old file parses and every path changed between
 * its `head:` and the report's head sits in the plan folder. A row then
 * carries, with note `carried` and its own head, when its criterion is still
 * a well-formed machine criterion of the same kind, it isn't `missing`, its
 * path artifact still names a file, and the report holds no record for it. A
 * `test` row carries only when the report names no catching file and the
 * plan's enforcement markers, and whether it has tasks, are unchanged,
 * because the catching output decides every test record. `refusal` says why
 * a carried `catching` row can't stand, and is null when it can.
 *
 * @param {string} planPath
 * @param {string} planText
 * @param {import("./evidence.mjs").Criterion[]} criteria
 * @param {VerifyReport} report
 * @returns {{ carried: (VerifyRecord & { head: string })[], refusal: string | null }}
 */
function readCarry(planPath, planText, criteria, report) {
	const planFolder = path.dirname(path.resolve(planPath));
	const evidencePath = path.join(planFolder, "evidence.md");
	/** @param {string} why @param {boolean} [warn] */
	const carryNothing = (why, warn = false) => {
		if (warn) process.stderr.write(`record: carrying nothing, because ${why}\n`);

		return { carried: [], refusal: why };
	};

	if (!existsSync(evidencePath)) return carryNothing("the folder has no evidence.md from an earlier run");

	/** @type {{ head: string, rows: import("./evidence.mjs").EvidenceRow[] }} */
	let old;

	try {
		old = parseEvidence(readFileSync(evidencePath, "utf8"));
	} catch (error) {
		return carryNothing(`the old evidence.md does not parse: ${errorMessage(error)}`, true);
	}

	const root = runGit(planFolder, ["rev-parse", "--show-toplevel"], { fallback: null });

	if (root === null) return carryNothing("the plan is in no git repo", true);

	const changed = runGit(root, ["diff", "--name-only", "--no-renames", "-z", old.head, report.head], {
		fallback: null,
		trim: false,
	});

	if (changed === null) return carryNothing(`git diff ${old.head} ${report.head} failed`, true);

	// The native realpath expands a Windows 8.3 short name such as `RUNNER~1`. Git prints the
	// long name, so the JS realpath of a plan path spelled short would sit outside `root`.
	const folder = `${path.relative(realpathSync.native(root), realpathSync.native(planFolder)).split(path.sep).join("/")}/`;
	const outside = changed.split("\0").filter((file) => file !== "" && !file.startsWith(folder));

	if (outside.length > 0) return carryNothing(`${outside[0]} changed since ${old.head}`);

	const oldPlan = runGit(root, ["show", `${old.head}:${folder}${path.basename(planPath)}`], {
		fallback: null,
		trim: false,
	});
	// Both reads judge risk paths by today's config, as catching.mjs does, so only the plan's edit can change them.
	const config = readPlanConfig(root);
	const markersChanged =
		oldPlan === null || !matchMarkers(oldPlan, planText, resolveRiskPaths(config), resolveTestGlobs(config));
	const carryTests = !markersChanged && report.catching === undefined;
	/** @type {Map<string, string>} */
	const kinds = new Map(
		criteria
			.filter((criterion) => criterion.problem === null && isMachineCriterion(criterion))
			.map((criterion) => [criterion.id, /** @type {string} */ (criterion.kind)])
	);
	const recorded = new Set(report.records.map((record) => record.criterion));
	/** @type {(VerifyRecord & { head: string })[]} */
	const carried = [];

	for (const row of old.rows) {
		const kind = kinds.get(row.criterion);

		if (kind === undefined || row.kind !== kind || row.result === "missing" || recorded.has(row.criterion)) continue;

		if (kind === "test" && !carryTests) continue;

		if (!HTTPS_URL.test(row.artifact) && !isRegularFile(path.join(root, ...row.artifact.split("/")))) continue;

		carried.push({ criterion: row.criterion, artifact: row.artifact, result: row.result, note: "carried", head: row.head });
	}

	return {
		carried,
		refusal: markersChanged ? `the plan's enforcement markers changed since ${old.head}` : null,
	};
}

/**
 * Composes the plan text and `evidence.md` from a parsed report, throwing on
 * any refusal before either file is written.
 *
 * @param {string} planPath
 * @param {string} planText
 * @param {unknown} value
 * @returns {{ report: VerifyReport, newText: string, evidenceText: string }}
 */
function composeRecord(planPath, planText, value) {
	const shaped = readReportShape(value);
	const planFolder = path.dirname(path.resolve(planPath));
	const criteria = readCriteria(planFolder);
	const catchingPath = shaped.catching;
	const output =
		catchingPath === undefined
			? null
			: readCatchingFile(readFileSync(catchingPath, "utf8"), catchingPath, shaped.head);

	if (output !== null) refuseUnrunTestRow(shaped, output);

	const carry = readCarry(planPath, planText, criteria, shaped);

	if (catchingPath === undefined) {
		const refusal = carry.refusal ?? refuseCarriedCatchingRow(planText, shaped);

		if (refusal !== null) {
			throw new ReportShapeError(
				`the report carries its catching row, but ${refusal}; run catching.mjs at this head and name its output as catching.`
			);
		}
	}

	const report = validateVerifyReport(
		output === null || catchingPath === undefined ? shaped : addCatchingRow(shaped, output, catchingPath)
	);
	const records = [
		...deriveTestRecords(shaped.records, criteria, output).map((record) => ({ ...record, head: report.head })),
		...carry.carried,
	];

	return {
		report,
		newText: replaceVerificationSection(planText, composeVerificationSection(report)),
		evidenceText: composeEvidence(planFolder, criteria, { head: report.head, records }),
	};
}

/**
 * Refuses a report whose `test` row is absent or reads anything but `pass`,
 * `fail`, or `n/a: blocked` while the catching output lists risk-path changes.
 *
 * A risk-path change is checked by the whole suite, so a run that never ran
 * it can't read as done. A catching file with no `risk`, an older one or an
 * `error` file, reads as an empty list.
 *
 * @param {VerifyReport} report
 * @param {CatchingFileOutput} output
 */
function refuseUnrunTestRow(report, output) {
	const risk = Array.isArray(output.risk) ? output.risk : [];

	if (risk.length === 0) return;

	const row = report.rows.find((entry) => entry.check === TEST_CHECK);

	if (row !== undefined && RISK_TEST_RESULTS.has(row.result)) return;

	throw new ReportShapeError(
		`the catching file lists risk-path changes (${risk.join(", ")}), and the report ${row === undefined ? "has no test row" : `reads the test row ${row.result}`}; record the test row n/a: blocked with a blocked: test: entry naming commands.test, and set the verdict to blocked.`
	);
}

/**
 * Why the report's carried `catching` row can't stand against the row the
 * plan's current `## Verification` holds, or null when the results match. The
 * carry rule says the proof is unchanged, so a different result is a row the
 * last run never wrote.
 *
 * @param {string} planText
 * @param {VerifyReport} report
 * @returns {string | null}
 */
function refuseCarriedCatchingRow(planText, report) {
	const carried = report.rows.find((row) => row.check === CATCHING_CHECK);
	const section = extractVerificationSection(planText);
	const recorded = section === null ? undefined : parseSection(section).rows.find((row) => row.check === CATCHING_CHECK);

	if (recorded === undefined) return "the plan's ## Verification holds no catching row to carry";

	if (carried?.result !== recorded.result) {
		return `its result ${JSON.stringify(carried?.result)} is not the catching row's ${JSON.stringify(recorded.result)} in the plan's ## Verification`;
	}

	return null;
}

/**
 * The section's lines after the heading, in the shape `check-report.mjs`
 * parses.
 *
 * @param {VerifyReport} report
 * @returns {string[]}
 */
export function composeVerificationSection(report) {
	const failureLines =
		report.failures.length === 0
			? ["- none"]
			: report.failures.map(
					(failure) =>
						`- ${failure.check}: ${failure.file}${failure.line === undefined ? "" : `:${failure.line}`}`
				);

	return [
		"",
		`verdict: ${report.verdict}`,
		`base: ${report.base}`,
		`head: ${report.head}`,
		...report.blocked.map((entry) => `blocked: ${entry.check}: ${entry.why}`),
		"",
		"| check | result | evidence |",
		"| --- | --- | --- |",
		...report.rows.map((row) => `| ${row.check} | ${row.result} | ${row.evidence} |`),
		"",
		"### Failures",
		"",
		...failureLines,
	];
}

/**
 * The plan text with the `## Verification` section's body replaced by
 * `sectionLines`, or with the heading and section appended when the plan has
 * none. Every byte outside the section is unchanged.
 *
 * @param {string} planText
 * @param {string[]} sectionLines
 * @returns {string}
 */
export function replaceVerificationSection(planText, sectionLines) {
	const lines = planText.split("\n");
	const heading = lines.findIndex((line) => line.trimEnd() === HEADING);

	if (heading === -1) {
		return `${planText.replace(/\n+$/, "")}\n\n${HEADING}\n${sectionLines.join("\n")}\n`;
	}

	const next = lines.findIndex(
		(line, index) => index > heading && line.startsWith("## ")
	);

	if (next === -1) {
		return `${[...lines.slice(0, heading + 1), ...sectionLines].join("\n")}\n`;
	}

	return [
		...lines.slice(0, heading + 1),
		...sectionLines,
		"",
		...lines.slice(next),
	].join("\n");
}

/**
 * @param {unknown} value
 * @param {string} field
 * @returns {string}
 */
function requireSha(value, field) {
	if (typeof value !== "string" || !SHA_PATTERN.test(value.trim())) {
		throw new ReportShapeError(
			`${field} is ${JSON.stringify(value)}; it must be 7 to 40 lower-case hex characters.`
		);
	}

	return value.trim();
}

/**
 * @param {unknown} value
 * @param {string} field
 * @returns {asserts value is Record<string, unknown>}
 */
function requireObject(value, field) {
	if (value === null || typeof value !== "object" || Array.isArray(value)) {
		throw new ReportShapeError(`${field} ${JSON.stringify(value)} is not an object.`);
	}
}

/**
 * @param {unknown} value
 * @param {string} field
 * @param {{ noWhitespace?: boolean }} [options]
 */
function requireCell(value, field, { noWhitespace = false } = {}) {
	if (typeof value !== "string" || value.trim() === "") {
		throw new ReportShapeError(`${field} is ${JSON.stringify(value)}; it must be a non-empty string.`);
	}

	if (/[|\n\r]/.test(value)) {
		throw new ReportShapeError(`${field} ${JSON.stringify(value)} holds a | or a line break.`);
	}

	if (noWhitespace && /\s/.test(value)) {
		throw new ReportShapeError(`${field} ${JSON.stringify(value)} holds whitespace.`);
	}
}

/**
 * @param {CatchingFileOutput} output
 * @returns {CatchingFile[]}
 */
function readCatchingFiles(output) {
	const files = Array.isArray(output.files) ? output.files : [];

	for (const file of files) {
		if (file === null || typeof file !== "object" || typeof file.file !== "string") {
			throw new ReportShapeError(`the catching file lists ${JSON.stringify(file)}, which names no file.`);
		}
	}

	return files;
}

/**
 * @param {string} oldPlan
 * @param {string} planText
 * @param {string[]} riskSet
 * @param {string[]} testGlobs
 */
function matchMarkers(oldPlan, planText, riskSet, testGlobs) {
	try {
		// catching.mjs adds `catch *` to a plan with no tasks when the diff changes a risk-path file,
		// so gaining or losing tasks changes enforcement even when the plan's own markers don't.
		return (
			parseTasks(oldPlan).length > 0 === parseTasks(planText).length > 0 &&
			JSON.stringify(readMarkers(oldPlan, riskSet, testGlobs)) ===
				JSON.stringify(readMarkers(planText, riskSet, testGlobs))
		);
	} catch {
		return false;
	}
}

/** @param {string} file */
function isRegularFile(file) {
	try {
		return statSync(file).isFile();
	} catch {
		return false;
	}
}

/**
 * The value as one line with no `|`, because the text lands in a table cell
 * or a `blocked:` line, where either would break what the readers parse.
 *
 * @param {unknown} value
 */
function toOneLine(value) {
	return String(value).replace(/\|/g, "/").replace(/\s+/g, " ").trim();
}

/** @param {unknown} value */
function toNote(value) {
	return toOneLine(value).slice(0, NOTE_LIMIT);
}

/** @param {unknown} error */
function errorMessage(error) {
	return (error instanceof Error ? error.message : String(error)).trim();
}

/** @param {string[]} args */
function runCli(args) {
	if (args.length !== 2) {
		process.stderr.write(
			"usage: node <hook-runtime>/verify/record.mjs <plan.md> <report.json>\n"
		);
		process.exitCode = 2;
		return;
	}

	const [planPath, reportPath] = /** @type {[string, string]} */ (args);
	/** @type {ReturnType<typeof composeRecord>} */
	let composed;

	try {
		composed = composeRecord(
			planPath,
			readFileSync(planPath, "utf8"),
			JSON.parse(readFileSync(reportPath, "utf8"))
		);
	} catch (error) {
		process.stderr.write(`record: ${errorMessage(error)}\n`);
		process.exitCode = 2;
		return;
	}

	const { report, newText, evidenceText } = composed;
	const problems = checkReport(newText).filter(
		(problem) => !problem.startsWith(BLOCKED_PROBLEM_PREFIX)
	);

	if (problems.length > 0) {
		for (const problem of problems) {
			process.stderr.write(`record: ${problem}\n`);
		}
		process.exitCode = 2;
		return;
	}

	const evidencePath = path.join(path.dirname(path.resolve(planPath)), "evidence.md");

	for (const [file, text] of [
		[evidencePath, evidenceText],
		[planPath, newText],
	]) {
		try {
			writeFileSync(file, text);
		} catch (error) {
			process.stderr.write(`record: cannot write ${file}: ${errorMessage(error)}\n`);
			process.exitCode = 2;
			return;
		}
	}

	process.stdout.write(`record: wrote ${HEADING} and evidence.md (${report.verdict})\n`);
}

const isEntryModule =
	process.argv[1] !== undefined &&
	realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntryModule) runCli(process.argv.slice(2));
