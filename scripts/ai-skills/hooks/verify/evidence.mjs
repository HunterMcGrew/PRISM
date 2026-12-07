// @prism-hook-runtime — PRISM delivers this file into a consumer's `.claude/hooks/`.
// A copy carrying this line is PRISM's own and is replaced in place; one without it
// is the consumer's own file and is backed up to `.bak` before being replaced.
/**
 * Reads a plan folder's acceptance criteria and writes and reads its
 * `evidence.md`, the record of which proof backs each machine criterion.
 *
 * This module is imported, not run, and has no command-line entry. This
 * header is the one home of the `evidence.md` format.
 *
 * The file. A comment line, a `head:` line holding the verify run's head, a
 * blank line, then a table:
 *
 *     | criterion | kind | artifact | head | result | note |
 *
 * - `criterion` is the criterion's ID, such as `AC-3` or `AC-RC-5`. One row
 *   per ID, in the criteria's file order.
 * - `kind` is `test`, `measurement`, `capture`, `log`, or `none`, taken from
 *   the criterion's machine Evidence line and never from the report. A legacy
 *   bare `Evidence (machine):` line is kind `none`. `invalid` marks a row the
 *   writer filled for a criterion it could not read.
 * - `artifact` is a repo-relative path, an `https` URL, or `none`. A file in
 *   the plan folder is written `.prism/plans/<folder>/<file>`. An absolute
 *   path, a `..` segment, and any backslash are refused, so a temp-directory
 *   log can't be recorded and Windows can't resolve `..\x` outside the repo.
 *   A path on a `pass`, `fail`, or `weak` row must name a regular file under
 *   the repo root when the file is written, with symlinks resolved, so a
 *   link in the repo can't stand in for a file outside it. Every segment of
 *   the path from the real root to the file's real path is checked, and one
 *   that reads `.git` in any case is refused, at any depth and through a
 *   symlink, because git never commits that directory, so no reviewer could
 *   open the file. The root is the
 *   first directory above the plan folder holding `.git`, as a file or a
 *   directory, because a worktree's `.git` is a file. With no `.git` above
 *   the plan folder, composing throws only when a path needs that check. A
 *   URL is not checked.
 * - `head` is the commit the row's proof ran at, which differs from the
 *   `head:` line for a carried record. A row the writer fills takes the
 *   report's head. Every sha matches 7 to 40 lower-case hex characters once
 *   trimmed and is written as the trimmed value given, never shortened,
 *   because review calls the file stale when its head differs from the one
 *   under `## Verification`.
 * - `result` is `pass`, `fail`, `weak`, or `missing`. A row reads `missing`
 *   exactly when its artifact is `none`, a kind-`none` row is never `weak`,
 *   and an `invalid` row is always `missing`.
 * - `note` is one line of at most 200 characters, often empty, or `carried`
 *   on a record kept from an earlier run.
 * - No cell holds `|`, a line break, a section sign (U+00A7) anywhere, code
 *   spans included, or the decision marker `see Decision:` in any case,
 *   because the plan-folder citation lint fails the build on either.
 *
 * Which criteria get a row. Each machine criterion gets one, filled from the
 * report or as `missing` with artifact `none` when the report skips it. A
 * criterion with a problem gets one `invalid` / `none` / `missing` row whose
 * note is the problem's fixed text, and a record naming it is ignored, so the
 * row stands and the verify run isn't stopped. The problems, in precedence
 * order when more than one applies:
 *
 * 1. `repeated criterion ID` — more than one criterion carries the ID.
 * 2. `malformed Evidence tag` — an Evidence line's tag is not one of
 *    `machine, <kind>`, `human, capture`, a bare `machine`, or a bare `human`,
 *    compared exactly, case and spacing included.
 * 3. `more than one machine Evidence line`.
 *
 * A well-formed human criterion and a criterion with no Evidence line get no
 * row. When no criterion gets a row, the file still holds the `head:` line
 * and the header-only table, because review grades a folder without
 * `evidence.md` the old way.
 *
 * The carry rule, a contract for the caller. The writer rewrites the whole
 * file from the report and never reads the old one, so a caller that keeps a
 * record from an earlier run reads the old file through `parseEvidence` and
 * passes the record on with note `carried`. A carried record stays only when
 * its old row's kind equals the criterion's current kind. An Evidence-line
 * edit is a plan-only commit, which carries every record, and the writer
 * labels a row with the current line's kind, so without the rule an old proof
 * would be labelled with the new kind.
 *
 * The grading rule, for review, which reads the table directly. A criterion is
 * met only on a `pass` row whose artifact isn't `none`. Kind `invalid` marks a
 * defect in the criterion itself, so review grades it ungradeable, and
 * `prism-intent` owns the fix. The list of criteria awaiting a person reads
 * each criterion's `humanEvidence`, never its top-level kind and evidence.
 */
import { existsSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

import { sectionBody } from "../plan/frontmatter.mjs";

const SHA_PATTERN = /^[0-9a-f]{7,40}$/;

const MACHINE_KINDS = ["test", "measurement", "capture", "log"];

const ROW_KINDS = [...MACHINE_KINDS, "none", "invalid"];

const RESULTS = ["pass", "fail", "weak", "missing"];

export const NOTE_LIMIT = 200;

const REPEATED_ID = "repeated criterion ID";

const MALFORMED_TAG = "malformed Evidence tag";

const MANY_MACHINE_LINES = "more than one machine Evidence line";

/** @type {Map<string, { evidenceClass: "machine" | "human", kind: EvidenceKind }>} */
const TAGS = new Map([
	["machine, test", { evidenceClass: "machine", kind: "test" }],
	["machine, measurement", { evidenceClass: "machine", kind: "measurement" }],
	["machine, capture", { evidenceClass: "machine", kind: "capture" }],
	["machine, log", { evidenceClass: "machine", kind: "log" }],
	["human, capture", { evidenceClass: "human", kind: "capture" }],
	["machine", { evidenceClass: "machine", kind: "none" }],
	["human", { evidenceClass: "human", kind: "none" }],
]);

const CRITERION_LINE = /^- \[[ xX]\] \*\*(AC-[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*)/;

const TOP_LEVEL_ITEM = /^(?:[-*+]|\d+[.)])\s/;

const HEADING_LINE = /^#{1,6}\s/;

const SUB_BULLET = /^\s+[-*+]\s+(.*)$/;

const FENCE_LINE = /^\s*(```|~~~)/;

const EVIDENCE_OPEN = "Evidence (";

const CRITERION_ID = /^AC-[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/;

const COMMENT = "<!-- Written by verify/evidence.mjs. Its header comment holds this format. -->";

const COLUMNS = ["criterion", "kind", "artifact", "head", "result", "note"];

const SEPARATOR_CELL = /^:?-{3,}:?$/;

const URL_SCHEME = /^[A-Za-z][A-Za-z0-9+.-]*:/;

export const HTTPS_URL = /^https:\/\/\S+$/;

/**
 * @typedef {"test" | "measurement" | "capture" | "log" | "none"} EvidenceKind
 * @typedef {{ evidenceClass: "machine" | "human", kind: EvidenceKind, evidence: string }} EvidenceLine
 * @typedef {{
 *   id: string,
 *   evidenceClass: "machine" | "human" | null,
 *   kind: EvidenceKind | null,
 *   evidence: string | null,
 *   humanEvidence: { kind: EvidenceKind, evidence: string }[],
 *   problem: string | null,
 * }} Criterion
 * @typedef {Criterion & { evidenceClass: "machine", kind: EvidenceKind, evidence: string }} MachineCriterion
 * @typedef {{
 *   criterion: string,
 *   kind: EvidenceKind | "invalid",
 *   artifact: string,
 *   head: string,
 *   result: "pass" | "fail" | "weak" | "missing",
 *   note: string,
 * }} EvidenceRow
 */

/** Raised for a report or an `evidence.md` that breaks the format above. */
export class EvidenceShapeError extends Error {}

/**
 * Reads a criteria section's text and returns each criterion in file order.
 *
 * A criterion's scope runs to the next top-level list item or heading, so a
 * withdrawn item with no checkbox ends the criterion above it. Lines inside a
 * code fence are skipped. `kind` and `evidence` come from the machine line, or
 * from the first human line on a human criterion. A criterion with a malformed
 * line or more than one machine line has a null class, kind, and evidence.
 *
 * @param {string} text
 * @returns {Criterion[]}
 */
export function parseCriteria(text) {
	/** @type {{ id: string, lines: string[] }[]} */
	const blocks = [];
	/** @type {{ id: string, lines: string[] } | null} */
	let current = null;
	let inFence = false;

	for (const line of text.replace(/\r\n/g, "\n").split("\n")) {
		if (FENCE_LINE.test(line)) {
			inFence = !inFence;
			continue;
		}

		if (inFence) continue;

		if (HEADING_LINE.test(line) || TOP_LEVEL_ITEM.test(line)) {
			const match = CRITERION_LINE.exec(line);
			current = match ? { id: /** @type {string} */ (match[1]), lines: [] } : null;

			if (current) blocks.push(current);

			continue;
		}

		const text = SUB_BULLET.exec(line)?.[1];

		if (current && text?.startsWith("Evidence")) current.lines.push(text);
	}

	const criteria = blocks.map(readCriterion);
	/** @type {Map<string, number>} */
	const idCounts = new Map();

	for (const criterion of criteria) {
		idCounts.set(criterion.id, (idCounts.get(criterion.id) ?? 0) + 1);
	}

	for (const criterion of criteria) {
		if ((idCounts.get(criterion.id) ?? 0) > 1) criterion.problem = REPEATED_ID;
	}

	return criteria;
}

/**
 * Reads the criteria of a plan folder: `intent.md`'s `## Acceptance criteria`,
 * or `plan.md`'s `## Acceptance Criteria` when the folder holds no
 * `intent.md`, as an epic child's doesn't. A missing section reads as no
 * criteria.
 *
 * @param {string} planFolder
 * @returns {Criterion[]}
 */
export function readCriteria(planFolder) {
	const intentPath = path.join(planFolder, "intent.md");
	const body = existsSync(intentPath)
		? sectionBody(readFileSync(intentPath, "utf8"), "Acceptance criteria")
		: sectionBody(readFileSync(path.join(planFolder, "plan.md"), "utf8"), "Acceptance Criteria");

	return body === null ? [] : parseCriteria(body);
}

/**
 * Validates a report against the criteria and returns the `evidence.md` text.
 *
 * The report is `{ head, records }`, each record `{ criterion, artifact,
 * head, result, note? }`, with other fields ignored. A record naming a
 * criterion with a problem is dropped first. Of the rest, a record that names
 * no well-formed machine criterion, or names one twice, is refused. The text
 * is read back through `parseEvidence` and returned only when the two agree,
 * so a caller can validate before writing anything.
 *
 * @param {string} planFolder
 * @param {Criterion[]} criteria
 * @param {unknown} report
 * @returns {string}
 */
export function composeEvidence(planFolder, criteria, report) {
	requireObject(report, "the report");

	const head = requireSha(report.head, "the report head");

	if (!Array.isArray(report.records)) {
		throw new EvidenceShapeError("the report's records is not an array.");
	}

	for (const criterion of criteria) {
		if (criterion.problem === null && criterion.evidenceClass === "machine" && !isMachineCriterion(criterion)) {
			throw new EvidenceShapeError(`${criterion.id} is a machine criterion with no kind or no Evidence text.`);
		}
	}

	const problemIds = new Set(criteria.filter((criterion) => criterion.problem !== null).map((criterion) => criterion.id));
	/** @type {Map<string, MachineCriterion>} */
	const machineCriteria = new Map(criteria.filter(isMachineCriterion).map((criterion) => [criterion.id, criterion]));
	/** @type {Map<string, EvidenceRow>} */
	const recorded = new Map();
	const repo = { root: /** @type {string | null | undefined} */ (undefined) };

	for (const record of report.records) {
		requireObject(record, "a record");

		if (typeof record.criterion === "string" && problemIds.has(record.criterion)) continue;

		const row = readRecord(record, machineCriteria, planFolder, repo);

		if (recorded.has(row.criterion)) {
			throw new EvidenceShapeError(`the report names ${row.criterion} more than once.`);
		}

		recorded.set(row.criterion, row);
	}

	/** @type {EvidenceRow[]} */
	const rows = [];
	const written = new Set();

	for (const criterion of criteria) {
		if (written.has(criterion.id)) continue;

		if (criterion.problem !== null) {
			rows.push({ criterion: criterion.id, kind: "invalid", artifact: "none", head, result: "missing", note: criterion.problem });
		} else if (isMachineCriterion(criterion)) {
			rows.push(
				recorded.get(criterion.id) ?? {
					criterion: criterion.id,
					kind: criterion.kind,
					artifact: "none",
					head,
					result: "missing",
					note: "",
				}
			);
		} else {
			continue;
		}

		written.add(criterion.id);
	}

	const text = [
		COMMENT,
		`head: ${head}`,
		"",
		formatRow(COLUMNS),
		formatRow(COLUMNS.map(() => "---")),
		...rows.map((row) => formatRow([row.criterion, row.kind, row.artifact, row.head, row.result, row.note])),
		"",
	].join("\n");
	const readBack = parseEvidence(text);

	if (readBack.head !== head || JSON.stringify(readBack.rows) !== JSON.stringify(rows)) {
		throw new EvidenceShapeError("the composed evidence.md does not read back as the rows it was built from.");
	}

	return text;
}

/**
 * Reads `evidence.md` text into its `head:` value and its rows.
 *
 * The comment, blank lines, and the table's header and separator rows are
 * skipped. It throws on a second `head:` line or none, a line that is not a
 * six-cell row, and a criterion with more than one row. A row throws when its
 * criterion is not an ID, its kind, result, or head is malformed, its artifact
 * is empty, or it breaks the `missing`, `invalid`, or kind-`none` rule. Notes
 * and artifact paths are not checked here, because composing checks them
 * before the file is written.
 *
 * @param {string} text
 * @returns {{ head: string, rows: EvidenceRow[] }}
 */
export function parseEvidence(text) {
	/** @type {string | null} */
	let head = null;
	/** @type {EvidenceRow[]} */
	const rows = [];

	for (const raw of text.replace(/\r\n/g, "\n").split("\n")) {
		const line = raw.trim();

		if (line === "" || (line.startsWith("<!--") && line.endsWith("-->"))) continue;

		if (line.startsWith("head:")) {
			if (head !== null) throw new EvidenceShapeError("evidence.md holds more than one head: line.");

			head = requireSha(line.slice("head:".length), "the head: line");
			continue;
		}

		if (!line.startsWith("|") || !line.endsWith("|")) {
			throw new EvidenceShapeError(`evidence.md line ${JSON.stringify(line)} is not a table row.`);
		}

		const cells = line
			.slice(1, -1)
			.split("|")
			.map((cell) => cell.trim());

		if (cells.length !== COLUMNS.length) {
			throw new EvidenceShapeError(`evidence.md row ${JSON.stringify(line)} has ${cells.length} cells, not ${COLUMNS.length}.`);
		}

		if (cells.join("|") === COLUMNS.join("|") || cells.every((cell) => SEPARATOR_CELL.test(cell))) continue;

		const row = readRow(/** @type {[string, string, string, string, string, string]} */ (cells));

		if (rows.some((earlier) => earlier.criterion === row.criterion)) {
			throw new EvidenceShapeError(`evidence.md holds more than one row for ${row.criterion}.`);
		}

		rows.push(row);
	}

	if (head === null) throw new EvidenceShapeError("evidence.md has no head: line.");

	return { head, rows };
}

/**
 * Reads the folder's criteria, composes `evidence.md` from the report, and
 * writes it to `<planFolder>/evidence.md`. A refused report throws
 * `EvidenceShapeError` and writes nothing.
 *
 * @param {string} planFolder
 * @param {unknown} report
 * @returns {string}
 */
export function writeEvidence(planFolder, report) {
	const text = composeEvidence(planFolder, readCriteria(planFolder), report);
	writeFileSync(path.join(planFolder, "evidence.md"), text);

	return text;
}

/**
 * @param {{ id: string, lines: string[] }} block
 * @returns {Criterion}
 */
function readCriterion({ id, lines }) {
	/** @type {EvidenceLine[]} */
	const machine = [];
	/** @type {Criterion["humanEvidence"]} */
	const humanEvidence = [];
	let malformed = false;

	for (const line of lines) {
		const read = readEvidenceLine(line);

		if (!read) malformed = true;
		else if (read.evidenceClass === "machine") machine.push(read);
		else humanEvidence.push({ kind: read.kind, evidence: read.evidence });
	}

	/** @type {Criterion} */
	const criterion = { id, evidenceClass: null, kind: null, evidence: null, humanEvidence, problem: null };
	const [machineLine] = machine;
	const [firstHuman] = humanEvidence;

	if (malformed) {
		criterion.problem = MALFORMED_TAG;
	} else if (machine.length > 1) {
		criterion.problem = MANY_MACHINE_LINES;
	} else if (machineLine) {
		Object.assign(criterion, machineLine);
	} else if (firstHuman) {
		Object.assign(criterion, { evidenceClass: "human", ...firstHuman });
	}

	return criterion;
}

/**
 * Returns the line's class, kind, and text, or null when its tag is malformed.
 *
 * @param {string} line
 * @returns {EvidenceLine | null}
 */
function readEvidenceLine(line) {
	if (!line.startsWith(EVIDENCE_OPEN)) return null;

	const close = line.indexOf("):", EVIDENCE_OPEN.length);
	const tag = close === -1 ? undefined : TAGS.get(line.slice(EVIDENCE_OPEN.length, close));

	return tag ? { ...tag, evidence: line.slice(close + 2).trim() } : null;
}

/**
 * Checks one report record and returns its row, with the kind taken from the
 * criterion.
 *
 * @param {Record<string, unknown>} record
 * @param {Map<string, MachineCriterion>} machineCriteria
 * @param {string} planFolder
 * @param {{ root: string | null | undefined }} repo
 * @returns {EvidenceRow}
 */
function readRecord(record, machineCriteria, planFolder, repo) {
	const id = record.criterion;
	const criterion = typeof id === "string" ? machineCriteria.get(id) : undefined;

	if (!criterion) {
		throw new EvidenceShapeError(`a record names ${JSON.stringify(id)}, which is not a well-formed machine criterion of this folder.`);
	}

	const result = record.result;

	if (typeof result !== "string" || !RESULTS.includes(result)) {
		throw new EvidenceShapeError(`${criterion.id} result is ${JSON.stringify(result)}; it must be pass, fail, weak, or missing.`);
	}

	const artifact = requireCell(record.artifact, `${criterion.id} artifact`);

	if (artifact === "") throw new EvidenceShapeError(`${criterion.id} artifact is empty; write none for no artifact.`);

	if ((result === "missing") !== (artifact === "none")) {
		throw new EvidenceShapeError(
			result === "missing"
				? `${criterion.id} is missing but its artifact is ${artifact}; a missing row's artifact is none.`
				: `${criterion.id} is ${result} with artifact none; only a missing row has no artifact.`
		);
	}

	if (result === "weak" && criterion.kind === "none") {
		throw new EvidenceShapeError(`${criterion.id} is kind none, so it can't be weak.`);
	}

	if (artifact !== "none") checkArtifact(artifact, criterion.id, planFolder, repo);

	const note = record.note === undefined ? "" : requireCell(record.note, `${criterion.id} note`);

	if (note.length > NOTE_LIMIT) {
		throw new EvidenceShapeError(`${criterion.id} note is ${note.length} characters; a note is at most ${NOTE_LIMIT}.`);
	}

	return {
		criterion: criterion.id,
		kind: criterion.kind,
		artifact,
		head: requireSha(record.head, `${criterion.id} head`),
		result: /** @type {EvidenceRow["result"]} */ (result),
		note,
	};
}

/**
 * Refuses an artifact that is not an `https` URL or a safe repo-relative
 * path, and a path that names no regular file under the repo root.
 *
 * @param {string} artifact
 * @param {string} id
 * @param {string} planFolder
 * @param {{ root: string | null | undefined }} repo
 */
function checkArtifact(artifact, id, planFolder, repo) {
	if (HTTPS_URL.test(artifact)) return;

	if (artifact.includes("\\")) {
		throw new EvidenceShapeError(`${id} artifact ${artifact} holds a backslash; write the path with forward slashes.`);
	}

	if (artifact.startsWith("/") || path.isAbsolute(artifact) || path.win32.isAbsolute(artifact)) {
		throw new EvidenceShapeError(`${id} artifact ${artifact} is an absolute path; write it relative to the repo root.`);
	}

	if (URL_SCHEME.test(artifact)) {
		throw new EvidenceShapeError(`${id} artifact ${artifact} is neither an https URL nor a repo-relative path.`);
	}

	if (artifact.split("/").includes("..")) {
		throw new EvidenceShapeError(`${id} artifact ${artifact} has a .. segment; write it relative to the repo root.`);
	}

	if (repo.root === undefined) repo.root = findRepoRoot(planFolder);

	if (repo.root === null) {
		throw new EvidenceShapeError(
			`the plan folder ${planFolder} has no .git above it, so ${id}'s path artifact ${artifact} can't be checked against the repo root.`
		);
	}

	const target = path.join(repo.root, ...artifact.split("/"));

	if (!existsSync(target)) throw new EvidenceShapeError(`${id} artifact ${artifact} names no file.`);

	// One relative path from the real root to the real target serves both
	// checks, so a symlink can't hide a `.git` segment or an escape from either.
	const relative = path.relative(realpathSync(repo.root), realpathSync(target));

	if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
		throw new EvidenceShapeError(`${id} artifact ${artifact} resolves outside the repo root through a symlink.`);
	}

	if (relative.split(path.sep).some((segment) => segment.toLowerCase() === ".git")) {
		throw new EvidenceShapeError(`${id} artifact ${artifact} sits inside .git, which git never commits.`);
	}

	if (!statSync(target).isFile()) throw new EvidenceShapeError(`${id} artifact ${artifact} is not a regular file.`);
}

/**
 * @param {[string, string, string, string, string, string]} cells
 * @returns {EvidenceRow}
 */
function readRow([criterion, kind, artifact, head, result, note]) {
	if (!CRITERION_ID.test(criterion)) {
		throw new EvidenceShapeError(`evidence.md row criterion ${JSON.stringify(criterion)} is not a criterion ID.`);
	}

	if (!ROW_KINDS.includes(kind)) {
		throw new EvidenceShapeError(`${criterion} kind ${JSON.stringify(kind)} is not one of ${ROW_KINDS.join(", ")}.`);
	}

	if (!RESULTS.includes(result)) {
		throw new EvidenceShapeError(`${criterion} result ${JSON.stringify(result)} is not one of ${RESULTS.join(", ")}.`);
	}

	if (artifact === "") throw new EvidenceShapeError(`${criterion} has an empty artifact.`);

	if ((result === "missing") !== (artifact === "none")) {
		throw new EvidenceShapeError(`${criterion} reads ${result} with artifact ${artifact}; a row is missing exactly when its artifact is none.`);
	}

	if (kind === "invalid" && result !== "missing") {
		throw new EvidenceShapeError(`${criterion} is invalid but reads ${result}; an invalid row is always missing.`);
	}

	if (kind === "none" && result === "weak") {
		throw new EvidenceShapeError(`${criterion} is kind none, so it can't be weak.`);
	}

	return {
		criterion,
		kind: /** @type {EvidenceRow["kind"]} */ (kind),
		artifact,
		head: requireSha(head, `${criterion} head`),
		result: /** @type {EvidenceRow["result"]} */ (result),
		note,
	};
}

/**
 * Whether a criterion is graded by machine and names both a kind and its
 * Evidence text, the criteria `evidence.md` holds a proof row for.
 *
 * @param {Criterion} criterion
 * @returns {criterion is MachineCriterion}
 */
export function isMachineCriterion(criterion) {
	return criterion.evidenceClass === "machine" && criterion.kind !== null && criterion.evidence !== null;
}

/** @param {string[]} cells */
function formatRow(cells) {
	return `| ${cells.join(" | ")} |`;
}

/**
 * Returns the value trimmed, refusing a non-string and a value no table cell
 * may hold.
 *
 * @param {unknown} value
 * @param {string} field
 * @returns {string}
 */
function requireCell(value, field) {
	if (typeof value !== "string") {
		throw new EvidenceShapeError(`${field} is ${JSON.stringify(value)}; it must be a string.`);
	}

	if (value.includes("|")) throw new EvidenceShapeError(`${field} ${JSON.stringify(value)} holds a |.`);

	if (/[\r\n]/.test(value)) throw new EvidenceShapeError(`${field} ${JSON.stringify(value)} holds a line break.`);

	if (value.includes("§")) {
		throw new EvidenceShapeError(`${field} ${JSON.stringify(value)} holds a section sign.`);
	}

	if (/see decision:/i.test(value)) {
		throw new EvidenceShapeError(`${field} ${JSON.stringify(value)} holds a decision marker.`);
	}

	return value.trim();
}

/**
 * @param {unknown} value
 * @param {string} field
 * @returns {string}
 */
function requireSha(value, field) {
	if (typeof value !== "string" || !SHA_PATTERN.test(value.trim())) {
		throw new EvidenceShapeError(`${field} is ${JSON.stringify(value)}; it must be 7 to 40 lower-case hex characters.`);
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
		throw new EvidenceShapeError(`${field} ${JSON.stringify(value)} is not an object.`);
	}
}

/**
 * Walks up from `start` to the first directory holding `.git`, as a file or
 * a directory, or returns null at the filesystem root.
 *
 * @param {string} start
 * @returns {string | null}
 */
function findRepoRoot(start) {
	let dir = path.resolve(start);

	while (!existsSync(path.join(dir, ".git"))) {
		const parent = path.dirname(dir);

		if (parent === dir) return null;

		dir = parent;
	}

	return dir;
}
