// @prism-hook-runtime — PRISM delivers this file into a consumer's `.claude/hooks/`.
// A copy carrying this line is PRISM's own and is replaced in place; one without it
// is the consumer's own file and is backed up to `.bak` before being replaced.
/**
 * Reads the review record lines under a plan's `## Review` section.
 *
 * `record.mjs` writes `- review round <n> at <sha>[ (part <k> of <m>)]: <verdict>`,
 * and older plans also hold `self-review` and `pr-review` lines and `confirm`
 * lines in the same shape, per `REVIEW.md`. This module is the one reader of
 * that grammar, so every script that judges a review sees the same lines.
 *
 * It also reads the architect's merge ruling, `- architect ruling at <sha>:
 * merge|escalate` with a `- prism-architect: "<quote>"` sub-bullet, written by
 * the session after the last record line. A ruling is never a record line, so
 * `readReviewLines` skips it and the retro still sees the round it rules on.
 */
import { sectionBody } from "../plan/frontmatter.mjs";

const RECORD_LINE =
	/^\s*-\s*((?:self-|pr-)?review (?:round (\d+)|confirm) at ([^\s:]+)(?: \(part (\d+) of (\d+)\))?:\s*(.*?))\s*$/;

const RULING_ATTEMPT = /^\s*\P{L}*architect ruling/iu;
const ESCALATE_WORD = /\bescalate\b/i;
const RULING_LINE = /^\s*-\s*(architect ruling at ([0-9a-f]{7,40}): (merge|escalate))\s*$/;
const RULING_QUOTE = /^\s+-\s*prism-architect:\s*"(.*)"\s*$/;

/**
 * @typedef {{
 *   kind: "round" | "confirm",
 *   round: number | null,
 *   sha: string,
 *   part: { k: number, m: number } | null,
 *   verdict: string,
 *   line: string,
 * }} ReviewLine
 */

/**
 * Returns every record line under `## Review`, in file order.
 *
 * A line that does not match the grammar is skipped rather than reported, so
 * prose or notes in the section never break a reader. `round` is null on a
 * `confirm` line, and `line` is the record text without its leading dash.
 *
 * @param {string} text
 * @returns {ReviewLine[]}
 */
export function readReviewLines(text) {
	const body = sectionBody(text, "Review");
	if (body === null) return [];

	/** @type {ReviewLine[]} */
	const entries = [];
	for (const raw of body.split("\n")) {
		const match = RECORD_LINE.exec(raw);
		if (!match) continue;

		const [, line, round, sha, k, m, verdict] = match;
		entries.push({
			kind: round === undefined ? "confirm" : "round",
			round: round === undefined ? null : Number(round),
			sha: /** @type {string} */ (sha),
			part: k === undefined || m === undefined ? null : { k: Number(k), m: Number(m) },
			verdict: /** @type {string} */ (verdict),
			line: /** @type {string} */ (line),
		});
	}

	return entries;
}

/**
 * @typedef {{
 *   sha: string | null,
 *   verdict: "merge" | "escalate" | null,
 *   line: string,
 *   problem: string | null,
 * }} MergeRuling
 */

/**
 * Returns the architect's merge ruling after the last record line under
 * `## Review`, or null when there is none.
 *
 * A line there whose text, after any run of characters that are not letters,
 * opens with `architect ruling` in any case is a ruling attempt. The first
 * attempt naming `escalate` anywhere in its text wins with verdict
 * `escalate`, even when its grammar fails, because an escalation hands the call
 * to the person and a later `merge` in the same position must not take it
 * back; otherwise the last attempt wins. `problem` is null for a valid ruling
 * and otherwise names the grammar failure or the missing quote. `sha` is null
 * when the grammar failed, and so is `verdict` unless the attempt escalates.
 * A ruling above the last record line is never
 * returned, because a later round replaced the review it ruled on, and with no
 * record line there is no review to rule on.
 *
 * @param {string} text
 * @returns {MergeRuling | null}
 */
export function readMergeRuling(text) {
	const body = sectionBody(text, "Review");
	if (body === null) return null;

	const rows = body.split("\n");
	let lastRecord = -1;
	rows.forEach((raw, index) => {
		if (RECORD_LINE.test(raw)) lastRecord = index;
	});
	if (lastRecord === -1) return null;

	/** @type {MergeRuling | null} */
	let chosen = null;
	for (let index = lastRecord + 1; index < rows.length; index += 1) {
		const raw = /** @type {string} */ (rows[index]);
		if (!RULING_ATTEMPT.test(raw)) continue;

		const ruling = readRuling(raw, rows[index + 1]);
		if (isEscalation(raw)) return { ...ruling, verdict: "escalate" };
		chosen = ruling;
	}

	return chosen;
}

/**
 * Reads any attempt naming `escalate` anywhere in its text as an escalation,
 * whatever the case or the text around it, so a malformed escalation, one with
 * no colon included, still hands the call to the person instead of letting a
 * later `merge` win.
 *
 * The whole line is searched because the `architect ruling at` prefix and a
 * hex sha can never hold the word, so only a verdict or stray text can.
 *
 * @param {string} raw
 * @returns {boolean}
 */
function isEscalation(raw) {
	return ESCALATE_WORD.test(raw);
}

/**
 * @param {string} raw
 * @param {string | undefined} next
 * @returns {MergeRuling}
 */
function readRuling(raw, next) {
	const match = RULING_LINE.exec(raw);
	if (!match) {
		const line = raw.trim().replace(/^-\s*/, "");
		return {
			sha: null,
			verdict: null,
			line,
			problem: `the ruling "${line}" is not "- architect ruling at <sha>: merge" or "- architect ruling at <sha>: escalate"`,
		};
	}

	const [, line, sha, verdict] = match;
	const quote = next === undefined ? null : RULING_QUOTE.exec(next);
	const quoted = quote !== null && /** @type {string} */ (quote[1]).trim() !== "";
	return {
		sha: /** @type {string} */ (sha),
		verdict: /** @type {"merge" | "escalate"} */ (verdict),
		line: /** @type {string} */ (line),
		problem: quoted
			? null
			: `the ruling at ${sha} has no indented "- prism-architect: \"<quote>\"" sub-bullet under it`,
	};
}
