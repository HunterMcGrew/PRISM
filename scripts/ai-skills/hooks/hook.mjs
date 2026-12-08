#!/usr/bin/env node
// @prism-hook-runtime — PRISM delivers this file into a consumer's `.claude/hooks/`.
// A copy carrying this line is PRISM's own and is replaced in place; one without it
// is the consumer's own file and is backed up to `.bak` before being replaced.
/**
 * Multi-host entry point for the architect-context read hook (ADR-0071),
 * dispatching over `HARNESSES` on the `--tool=` argv flag.
 *
 * Reads the hook's stdin JSON, looks up the harness named by the `--tool=`
 * argv flag, extracts the read paths and session id through that harness's
 * own accessors, decides per path whether the observed call earns read
 * credit (`resolveTargets`), calls the host-agnostic resolver in
 * `architect-route.mjs`,
 * and writes that harness's own envelope shape to stdout when it returns an
 * announcement. An unrecognized `--tool` value, a payload missing its file
 * path or session id, a payload that belongs to a different host's
 * registration (see `isForeignPayload`), or any caught failure all write
 * nothing and exit 0 — a `PostToolUse` hook must never block or fail the
 * tool call it observed.
 *
 * `PostToolUse` announces and never blocks. `PreToolUse` is the arm that
 * blocks: a path a manifest route matches is denied until the route's docs
 * have been read, and the message names the literal `cat` command that clears
 * it (ADR-0072). The remedy is performable because the announce arm's credit
 * channel observes exactly those reads — which is why the two arms live in one
 * file and share one state format.
 *
 * One rule governs both a file-edit tool and a `Bash` call, because no parser
 * short of a real shell can say what an arbitrary command does to a path it
 * names. The shell branch adds one narrowing on top of the shared rule: a
 * command that can be *proven* to only read its operands is exempt
 * (`parseUnprovenShellPaths`), because denying a flagless `cat` would deny the
 * remedy itself. Everything the proof does not cover is judged exactly as a
 * write is — deletes and moves included, with no list of delete verbs to keep
 * current.
 *
 * Every safety check lives in this script, never in a host's registration
 * matcher — a matcher-less harness would otherwise silently inherit nothing.
 */
import { readFileSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
	ARCHITECT_DIR_PREFIX,
	findRepoRoot,
	MAX_EMISSION_BYTES,
	filterRoutedPaths,
	resolveArchitectNag,
	resolveRouteStateDir,
	resolveUmbrellaSpeedBump,
	resolveUnreadDocs,
	toRepoRelativePath,
} from "./architect-route.mjs";
import { runPreCompactArm, runSessionStartArm } from "./compact-handoff.mjs";
import { runSessionStartInstall } from "./git-hooks/install.mjs";
import {
	HARNESSES,
	readShellCall,
	resolveListedToolKind,
	resolveToolKind,
} from "./harnesses.mjs";
import { containsSubstitution, resolveDir, walkSegments } from "./lib/segments.mjs";
import { REDIRECTS, tokenize } from "./lib/tokenize.mjs";
import {
	findWorktreeCopy,
	isUnionChild,
	judgeWorktreeCopy,
	readChildAnnouncement,
	runWorktreeCopy,
	UNTIMED_GATE_DEADLINE_MS,
} from "./lib/worktree-union.mjs";

const SELF = fileURLToPath(import.meta.url);
// The events whose output comes from the worktree's copy when one exists,
// because the summary template, the post-compact note, and the git hooks
// installer describe the branch's own state. Main's own reset still runs after
// a `PostCompact`, because the read credit it clears is main's state too.
const HAND_OFF_EVENTS = new Set(["PreCompact", "PostCompact", "SessionStart"]);

/**
 * The characters a whole command may contain and still be considered for read
 * credit: letters, digits, `_ . / - @ + = , : ~`, both quote characters (so
 * `walkSegments` can read a quoted word), space and tab, and `;` and line breaks as the only
 * command separators. A command carrying anything else parses to zero targets,
 * in its entirety.
 *
 * The direction matters more than the contents. This was a deny-list of shell
 * metacharacters, and the enumeration escaped twice inside the single PR that
 * wrote it. An allow-list fails the other way: a miss on a deny-list marks an
 * unread document read and opens the write gate on it; a miss on an allow-list
 * costs one re-read. Every other credit judgment in this channel already
 * resolves that direction — `{ credit: false }` by default, only `cat`
 * credits, a flagged `cat` does not.
 *
 * The test runs over the whole command rather than per segment, and that is
 * the load it carries. A construct this class does not model can change what
 * the *following* lines mean: a heredoc introducer turns every line up to its
 * delimiter into data, so a body line reading `cat <doc>` is text being
 * written, not a document being read. Judging segments independently credited
 * exactly that. Refusing the whole command whenever any part of it is outside
 * the class is the only rule that cannot be fooled by a construct nobody
 * enumerated, and its cost is one re-read.
 *
 * What the class refuses, none of it individually enumerated: `$VAR` and
 * `${…}`, backslash escapes, globs, brace expansion, `!` history expansion,
 * `#`, every pipeline, redirect, and heredoc form, `&&`, `||`, and `&`. What
 * it costs: a path carrying a space, a `%`, or a non-ASCII character stops
 * crediting, and one unparseable clause costs the whole command rather than
 * itself.
 *
 * `;` and line breaks are in the class because `walkSegments` cuts on
 * them and the commands they separate each run unconditionally, printing to
 * the same transcript. A multi-line remedy is several commands, not one
 * unparseable one.
 *
 * `&&` is admitted outside this class, by the two checks below, because
 * `cd <dir> && cat <doc>` is how an agent in another directory reads a doc. A
 * lone `&` stays out, because it backgrounds a command whose output may never
 * reach the transcript.
 *
 * The write gate's proof runs the class over a copy with `|;&<>()` blanked
 * inside quotes (`blankQuotedSeparators`), because a quoted separator reaches
 * its program as text and splits nothing. Read credit keeps the raw class, so
 * a quoted separator earns no credit.
 *
 * @type {RegExp}
 */
const SHELL_READ_SAFE_CHARACTERS = /^[\w./@+=,:~"' \t;\r\n-]*$/;

/** The deny message's closing line; `formatDenyMessage` says why it is there. @type {string} */
export const DENY_CREDIT_NOTE =
	"Only a whole-file read counts: each `cat` above as its own command (a `cd <dir> &&` before it is fine), or the Read tool with no offset or limit. A redirected or piped `cat`, a flag, `head`, or a ranged Read counts as nothing.";

/**
 * The closing line of a deny on a PowerShell call, which earns no read credit
 * (`resolveTargets`), so the only remedy is the Read tool.
 *
 * @type {string}
 */
export const POWERSHELL_DENY_CREDIT_NOTE =
	"Only the Read tool with no offset or limit counts here: a PowerShell command earns no read credit, so `cat` or `Get-Content` of a doc counts as nothing.";

/**
 * True when a command may earn read credit: inside the read-safe class, with
 * each `&&` directly after a `cd`.
 *
 * Only a `cd` may sit on the left of `&&`. `cat a.md && cat b.md` never runs
 * the second `cat` when the first fails, so crediting it would credit a doc
 * nobody saw. A `cd` that fails leaves the shell where it was, while the read
 * arm resolves the next operand inside the directory that was not entered, so
 * the credit lands on a path that is not the doc and the miss is an
 * under-credit.
 *
 * @param {string} command
 * @returns {boolean}
 */
function checkShellReadSafe(command) {
	const clauses = command.split("&&");
	for (const clause of clauses.slice(0, -1)) {
		const lastCommand = clause.split(/[;\r\n]/).pop() ?? "";
		if (lastCommand.trim().split(/[ \t]+/)[0] !== "cd") {
			return false;
		}
	}

	return SHELL_READ_SAFE_CHARACTERS.test(clauses.join(";"));
}

/**
 * True when a command is inside the read-safe class once each `&&` is read as
 * a separator and each quoted separator is blanked. The proof asks only
 * whether any segment could write, never whether a segment ran, so `&&` needs
 * no further condition here.
 *
 * A quoted `|;&<>()` passes because the shell hands it to the program as part
 * of one word, and `walkCommand` still reads the original command, so the
 * word reaches the head and flag checks unchanged. `$` and backtick stay in
 * the copy, so an expansion inside double quotes still fails the class.
 *
 * @param {string} command
 * @returns {boolean}
 */
function checkShellProofSafe(command) {
	return SHELL_READ_SAFE_CHARACTERS.test(
		blankQuotedSeparators(command).replace(/&&/g, ";")
	);
}

/**
 * The command with each `|;&<>()` inside single or double quotes replaced by a
 * space, or the command unchanged when its quotes don't balance.
 *
 * Inside one quote kind the other kind is literal, as in the shell, so
 * `echo "'" > f "'"` keeps its `>`. A backslash is never blanked and is
 * outside the class, so an escaped quote this scan misreads still fails the
 * class test.
 *
 * @param {string} command
 * @returns {string}
 */
function blankQuotedSeparators(command) {
	let quote = "";
	let blanked = "";
	for (const character of command) {
		if (quote === "" && (character === '"' || character === "'")) {
			quote = character;
		} else if (character === quote) {
			quote = "";
		} else if (quote !== "" && "|;&<>()".includes(character)) {
			blanked += " ";
			continue;
		}

		blanked += character;
	}

	return quote === "" ? blanked : command;
}

/** Flags `cd` accepts that change how it resolves a symlink, never where it goes. @type {Set<string>} */
const CD_INERT_FLAGS = new Set(["-L", "-P"]);

/**
 * PowerShell's directory-change commands, lowercased, because PowerShell
 * matches a command name without regard to case.
 *
 * @type {Set<string>}
 */
const POWERSHELL_CD_HEADS = new Set([
	"cd",
	"chdir",
	"sl",
	"set-location",
	"pushd",
	"push-location",
]);

/** Words that can stand before a `cd` without changing where it goes. @type {Set<string>} */
const CD_PREFIX_WORDS = new Set(["{", "(", "builtin", "command"]);

/**
 * A segment's words with any leading `(`, `{`, `builtin`, or `command`
 * removed, because each still lets the `cd` after it move the commands that
 * follow.
 *
 * @param {string[]} tokens
 * @returns {string[]}
 */
function stripCdPrefixWords(tokens) {
	const words = [...tokens];
	words[0] = words[0]?.replace(/^[({]+/, "") ?? "";
	while (words[0] === "" || CD_PREFIX_WORDS.has(words[0])) {
		words.shift();
	}

	return words;
}

/**
 * True when a `cd` target names a directory the hook can know: not a `~`
 * path, not a flag, and nothing the shell expands at run time.
 *
 * @param {string} target
 * @param {string[]} substitutions
 * @returns {boolean}
 */
function checkCdTargetKnowable(target, substitutions) {
	return !(
		target.startsWith("~") ||
		target.startsWith("-") ||
		target.includes("$") ||
		target.includes("`") ||
		containsSubstitution(target, substitutions)
	);
}

/**
 * The directory a `cd` segment moves to, `null` when the segment is not a
 * `cd`, or `undefined` when it is one whose target the hook cannot know: a
 * bare `cd`, `cd -`, a `~` path, a flag outside `-L`/`-P`, or more than one
 * operand, or a target the walk joined from a substitution (`cd "$(pwd)"`),
 * which the tokenizer flattens so the `$` is no longer in the word.
 *
 * `pushd` counts as a `cd`, and a leading `(`, `{`, `builtin`, or `command`
 * is looked through, because each still moves the commands after it. One
 * `--` that ends the options is not an operand, and neither is a last `}`
 * when the segment opened with `{`, because zsh closes `{ cd <dir> }` with no
 * `;`. The readers that place a move pass a segment's
 * `wordsWithoutRedirects`, so a redirect is already gone.
 * `checkSegmentWritesNoFile` passes its `words`, so a `cd` with a redirect,
 * which can write, is never proven read-only.
 *
 * @param {string[]} tokens
 * @param {string[]} [substitutions] The segment's `substitutions`.
 * @returns {string | null | undefined}
 */
function resolveCdTarget(tokens, substitutions = []) {
	const [name, ...args] = stripCdPrefixWords(tokens);
	if (name !== "cd" && name !== "pushd") {
		return null;
	}

	let operands = args.filter((arg) => !CD_INERT_FLAGS.has(arg));
	if (operands[0] === "--") {
		operands = operands.slice(1);
	}

	if (tokens[0]?.startsWith("{") && operands.at(-1) === "}") {
		operands = operands.slice(0, -1);
	}

	if (operands.length !== 1 || !checkCdTargetKnowable(operands[0], substitutions)) {
		return undefined;
	}

	return operands[0];
}

/**
 * The directories a PowerShell directory change's arguments could name.
 *
 * PowerShell binds a parameter by any unambiguous prefix or alias (`-Pat`,
 * `-LP`, `-PSPath`), accepts its value after a colon (`-Path:src`), and lets
 * a switch such as `-PassThru` sit anywhere, so no fixed list of parameter
 * names can say which word is the target. So every dash word is dropped,
 * a `-<name>:<value>` word gives its value, and every other word is a
 * possible target. Any of those words can still be the value of a parameter
 * that names no directory, as `saved` is in `Push-Location -StackName saved`,
 * so every PowerShell move is `ambiguous`: the caller adds its targets to the
 * directories from before the move and never replaces them, because a
 * replaced directory could place a write where no route sees it.
 *
 * @param {string[]} args The words after the command name.
 * @param {string[]} substitutions
 * @returns {{ targets: string[], ambiguous: boolean }}
 */
function readPowerShellCdArguments(args, substitutions) {
	const operands = args
		.map((arg) => {
			if (!arg.startsWith("-")) {
				return arg;
			}

			const colon = arg.indexOf(":");

			return colon > 0 ? arg.slice(colon + 1) : "";
		})
		.filter((operand) => operand !== "");

	return {
		targets: operands.filter((operand) => checkCdTargetKnowable(operand, substitutions)),
		ambiguous: true,
	};
}

/**
 * The most directories a move set may hold. Each PowerShell move and each
 * `cd` on one side of a pipeline can double the set, so without a limit a
 * command of a few dozen moves would outlast the hook's timeout, and a hook
 * that times out denies nothing.
 *
 * @type {number}
 */
const MAX_CD_DIRECTORIES = 256;

/**
 * The most paths the directory-value bases may add: each base times each
 * placed argument. Each path costs a root lookup on disk, and 65,536 took
 * about 0.9 s on a 2026-12-07 measurement, while 255 bases from a heredoc
 * naming one directory per line took 1.7 s. A command past it gets the same
 * deny as a move set past `MAX_CD_DIRECTORIES`, because dropping paths
 * silently would let a write through.
 *
 * @type {number}
 */
const MAX_VALUE_PATHS = 65_536;

/**
 * The most directory values the walk reads: each value a segment names times
 * each directory placed when it is read. Each segment's count is checked
 * before its values are resolved, and every probe waits for the walk's end,
 * because piped moves place up to `MAX_CD_DIRECTORIES` directories
 * and a long shell-fed heredoc names thousands of values: eight piped `cd`s
 * before a 400-line heredoc gave 1.2 million readings and 0.76 s of walking
 * before any probe, rising with each line. A command past it gets the same overflow deny. On a 2026-12-07 measurement a reading
 * cost about 0.7 µs to resolve and probe, so the cap spends about 0.2 s, and a
 * shell-fed heredoc with no moves, at about 12 readings a line, reaches it
 * only past 20,000 lines.
 *
 * @type {number}
 */
const MAX_VALUE_READINGS = 262_144;

/**
 * The deny reason for a command whose moves pass `MAX_CD_DIRECTORIES` or
 * whose directory values pass `MAX_VALUE_READINGS` or `MAX_VALUE_PATHS`.
 * Past a limit the hook can no longer say where the command's paths land, so
 * it denies rather than guess, the same direction the heredoc rule takes.
 * Splitting the command is the remedy, because it fits a command with no
 * moves as well as one with many.
 *
 * @type {string}
 */
const OVERFLOW_DENY_REASON =
	"too many directory changes in one command to place its paths, or too many directory values; split the command across calls with fewer of each in every call.";

/**
 * The directories a shell may be in after an ambiguous move: every one it may
 * have been in before, plus each target resolved under each of them, so a
 * wrong guess about which word is the target adds a doc read and never hides
 * a write. When the full set would pass `MAX_CD_DIRECTORIES`, the result is
 * `overflow` and its `directories` are incomplete, so the caller denies
 * instead of placing paths.
 *
 * @param {Iterable<string>} directories
 * @param {string[]} targets
 * @returns {{ directories: Set<string>, overflow: boolean }}
 */
function addCdTargets(directories, targets) {
	const before = [...directories];
	const next = new Set(before);
	for (const base of before) {
		for (const target of targets) {
			const moved = path.resolve(base, target);
			if (!next.has(moved) && next.size >= MAX_CD_DIRECTORIES) {
				return { directories: next, overflow: true };
			}

			next.add(moved);
		}
	}

	return { directories: next, overflow: false };
}

/**
 * Where a segment moves the shell: `null` when it is not a directory
 * change, otherwise the directories it may move to (`targets`, empty when
 * none can be known) and whether they are alternatives the hook could not
 * choose between (`ambiguous`).
 *
 * In the PowerShell dialect the name matches `POWERSHELL_CD_HEADS` in any
 * case, because PowerShell matches a command name without regard to case.
 *
 * @param {string[]} tokens
 * @param {string[]} substitutions
 * @param {"posix" | "powershell"} dialect
 * @returns {{ targets: string[], ambiguous: boolean } | null}
 */
function readCdMove(tokens, substitutions, dialect) {
	if (dialect === "powershell") {
		const [name, ...args] = stripCdPrefixWords(tokens);

		return POWERSHELL_CD_HEADS.has(name?.toLowerCase())
			? readPowerShellCdArguments(args, substitutions)
			: null;
	}

	const target = resolveCdTarget(tokens, substitutions);
	if (target === null) {
		return null;
	}

	return { targets: target === undefined ? [] : [target], ambiguous: false };
}

/**
 * True when a directory the read arm reached by `cd` enters a name and then
 * leaves it with `..`, as in `missing/..`. The shell fails the `cd` into a
 * name that does not exist and runs nothing after `&&`, while `path.resolve`
 * collapses the pair and would credit the doc a later `cat` names. The caller
 * passes the directory composed from every `cd` so far, so `cd missing && cd
 * ..` is caught as well as `cd missing/..`. Leading `..` segments are fine,
 * because `cd ..` cannot fail on a missing name.
 *
 * @param {string} directory
 * @returns {boolean}
 */
function checkStepsBackOutOfName(directory) {
	const withoutLeadingSteps = directory.replace(/^(\.(\/|$))+/, "").replace(/^(\.\.(\/|$))+/, "");
	return /(^|\/)\.\.(\/|$)/.test(withoutLeadingSteps);
}

/**
 * Joins a `cd` target onto the directory before it, both spelled with `/`.
 * An absolute target, POSIX or drive-lettered, replaces the base.
 *
 * @param {string} base
 * @param {string} target
 * @returns {string}
 */
function joinShellPath(base, target) {
	return /^([A-Za-z]:)?\//.test(target) ? target : `${base}/${target}`;
}

/** Shell commands whose bare form reads a file. `cat` is the only one that reads the whole of it.
 * @type {Set<string>}
 */
const SHELL_READ_COMMANDS = new Set(["cat", "head", "tail", "sed", "less", "more"]);

/**
 * Rewrites Windows path separators to `/` in shell-command text, leaving
 * POSIX escape sequences alone.
 *
 * A `\` is a separator to Windows and an escape character to a POSIX shell,
 * and each arm of this channel reads it the other way. `SHELL_READ_SAFE_CHARACTERS`
 * refuses `\`, so a Windows-spelled command credits nothing and the gate
 * over-denies; `scanPathShapedTokens` deletes it, so `src\index.ts` glues into
 * `srcindex.ts`, matches no route, and the gate under-denies. Normalizing
 * before either one runs is what lets both read the same path.
 *
 * The lookahead is what separates the two readings. A separator backslash is
 * always followed by a path character; a POSIX escape is followed by a space,
 * a quote, a `$`, or a line break. `cat foo\ bar.md` keeps its backslash,
 * keeps failing the class, and keeps yielding zero targets. The one case that
 * reads wrong is a no-op escape of a word character — `cat foo\bar.md` becomes
 * `foo/bar.md`, and if a routed doc sits there the read arm announces it. It
 * costs a nag line rather than a credit, because `parseShellReadTargets`
 * withholds credit from any command this rewrite changed. The alternative of
 * stripping every `\` is what produced the bypass above.
 *
 * A `\` before `+` or `-` stays when it starts a word or follows a quote,
 * because the shell drops it and the program sees `+v` or `--pre`, and an
 * empty `""` or `''` before it still leaves it first in the word. Rewritten
 * to `/+v`, the word would slip past the pager and flag checks, while kept
 * it fails the class and the command gates. No path starts a word with `\+`
 * or `\-`, and a quote before one only costs a doc read.
 *
 * Nothing here keys on `path.sep`. Node reports `\` on Windows whatever shell
 * is in front of it, so a platform branch would mis-parse Git Bash — where the
 * escape reading is the right one — and would be a branch only the Windows CI
 * leg could ever execute. Running one code path on every platform is what lets
 * a macOS test prove the Windows behavior.
 *
 * @param {string} command
 * @returns {string}
 */
function normalizeShellSeparators(command) {
	return command.replace(/(^|[\s"'])?\\(?=([\w.@~+-]))/g, (match, before, next) =>
		before !== undefined && (next === "+" || next === "-")
			? match
			: match.replace("\\", "/")
	);
}

/** @type {{ text: string, walk: ReturnType<typeof walkSegments> } | null} */
let lastWalk = null;

/**
 * `walkSegments` over a command whose `\r` and `\r\n` line endings read as the
 * line breaks they are on Windows, so a CRLF-joined remedy is several
 * commands and no word carries a trailing `\r`.
 *
 * The last command walked is kept, so every reader of the same command shares
 * one walk. That matters most for a command the tokenizer cannot read, which
 * takes another traced scan to find its readable lines (`readablePrefix` in
 * `lib/segments.mjs`).
 *
 * @param {string} command
 * @returns {ReturnType<typeof walkSegments>}
 */
export function walkCommand(command) {
	const text = command.replace(/\r\n?/g, "\n");
	if (lastWalk?.text !== text) {
		lastWalk = { text, walk: walkSegments(text) };
	}

	return lastWalk.walk;
}

/**
 * Extracts the paths a shell read command names, and whether reading them
 * that way delivered the whole file.
 *
 * Only `cat` with no flags credits. `head`, `tail`, `sed -n`, `less`, and
 * `more` each announce the path but never credit it, because each of them
 * can hand back an arbitrary slice of a document the model then treats as
 * the whole thing. `cat` carrying any flag (`-n`, `-A`) is treated the same
 * way — the flag does not truncate, but under-crediting costs one re-read
 * while over-crediting silently defeats the write gate this channel feeds.
 *
 * Deliberate parsing gaps, all of which yield zero targets rather than a
 * guess: every command carrying a character outside
 * `SHELL_READ_SAFE_CHARACTERS`, which covers pipelines, redirects,
 * substitution, heredocs, globs, and variable expansion in one rule; `xargs`
 * and any other command that names its files indirectly; and unquoted paths
 * containing spaces.
 *
 * The class is tested once, over the whole command with its separators
 * normalized, and a failure costs every segment rather than the offending one.
 * Segment-independent judgment is what
 * let a heredoc body credit the documents its own text named — see the class's
 * own JSDoc for why the whole-command form is the only one that holds.
 *
 * A command the separator rewrite changed announces its targets and credits
 * none of them. Credit banks on the observed call rather than on the delivered
 * bytes, so a Windows-spelled `cat .prism\architect\x.md` would otherwise
 * credit a doc that a POSIX shell — macOS, Linux, Git Bash — never opens: it
 * reads the glued `.prismarchitectx.md`, fails, and delivers nothing. Nothing
 * is lost by refusing, because the remedy this channel exists to serve is
 * spelled with forward slashes on every platform (`formatDenyMessage` composes
 * `ARCHITECT_DIR_PREFIX` with a manifest doc name, both `/`-joined), so a
 * Windows reader re-cats the spelling the deny message printed and pays one
 * extra read. The suppression is whole-command for the same reason the class
 * test above it is: a rewrite is a property of the command text rather than
 * of any one operand, so only a whole-command test sees a `\` sitting outside
 * the operand being credited. `cat <doc> other\x.md` is the shortest example,
 * and every separator `walkSegments` cuts on puts the same `\` a whole
 * segment away.
 *
 * @param {string | undefined} command
 * @returns {{filePath: string, credit: boolean}[]}
 */
export function parseShellReadTargets(command) {
	if (typeof command !== "string" || command.trim().length === 0) {
		return [];
	}

	const normalized = normalizeShellSeparators(command);
	if (!checkShellReadSafe(normalized)) {
		return [];
	}

	// A `cd` moves every later operand. A target the hook cannot know ends
	// crediting for the rest of the command, because a path resolved against
	// the wrong directory is a doc credited that the shell never opened.
	/** @type {string | undefined} */
	let directory = ".";
	const targets = [];
	const walk = walkCommand(normalized);
	// A command the walk cannot read is doubt, and doubt credits nothing.
	if (walk.unreadable.length > 0) {
		return [];
	}

	for (const segment of walk.segments) {
		// A command inside `bash -c` or a substitution is not the read the
		// agent's own shell ran at the top level, so it credits nothing.
		if (segment.depth > 0) {
			continue;
		}

		const tokens = segment.words;
		const cdTarget = resolveCdTarget(segment.wordsWithoutRedirects, segment.substitutions);
		if (cdTarget !== null) {
			/** @type {string | undefined} */
			const next =
				cdTarget === undefined || directory === undefined
					? undefined
					: joinShellPath(directory, cdTarget);
			directory = next === undefined || checkStepsBackOutOfName(next) ? undefined : next;
			continue;
		}

		if (directory === undefined) {
			break;
		}

		// An operand that climbs out of a `cd` target, as in `cd missing && cat
		// ../doc.md`, collapses back to a real doc only on paper. The shell
		// skips the `cat` when the `cd` fails, and through a symlinked target
		// the `..` lands somewhere else entirely.
		const base = directory;
		for (const target of parseSegmentReadTargets(tokens)) {
			if (base === ".") {
				targets.push(target);
				continue;
			}

			const filePath = joinShellPath(base, target.filePath);
			if (!checkStepsBackOutOfName(filePath)) {
				targets.push({ ...target, filePath });
			}
		}
	}

	const rewritten = normalized !== command;

	return targets.map((target) => ({
		...target,
		credit: target.credit && !rewritten,
	}));
}

/**
 * One command segment's read targets, or an empty array when the segment
 * names a command that does not read a file. The caller has already tested
 * the whole command against `SHELL_READ_SAFE_CHARACTERS`, so a segment
 * reaching here carries nothing outside that class.
 *
 * @param {string[]} tokens
 * @returns {{filePath: string, credit: boolean}[]}
 */
function parseSegmentReadTargets(tokens) {
	const [name, ...args] = tokens;
	if (!SHELL_READ_COMMANDS.has(name)) {
		return [];
	}

	const operands = [];
	for (const arg of args) {
		if (arg.startsWith("-") && arg !== "-") {
			continue;
		}

		operands.push(arg);
	}

	// Only `cat` credits, and only unflagged. Everything else — a `head`
	// count operand, a `sed` script operand — is a non-path token that can
	// at worst cost one route lookup that finds nothing, since a manifest
	// route never matches a bare number or a `1,5p` script.
	const credit = name === "cat" && !args.some((arg) => arg.startsWith("-"));

	return operands.map((filePath) => ({ filePath, credit }));
}

/**
 * Flags the `grep` family accepts that select, format, or filter matches —
 * none of them names an output file or hands control to another program.
 *
 * @type {string}
 */
const GREP_INERT_FLAGS =
	"-# -i -v -n -H -h -c -l -L -w -x -F -E -G -P -o -q -s -r -R -a -I -m -A -B -C -e -f -z " +
	"--ignore-case --invert-match --line-number --count --files-with-matches --files-without-match " +
	"--word-regexp --line-regexp --fixed-strings --extended-regexp --perl-regexp --only-matching " +
	"--quiet --no-messages --recursive --max-count --after-context --before-context --context " +
	"--regexp --file --color --colour --with-filename --no-filename --include --exclude --exclude-dir";

/**
 * Head tokens whose operands a shell command reads rather than writes, each
 * mapped to the flags that command is known not to write or execute through.
 *
 * This is the whole of what the shell arm claims to model. Everything else —
 * `tee`, `cp`, `dd`, `python`, a binary nobody has heard of, any command
 * behind a `sudo`/`nohup`/`VAR=value` prefix — is treated as a write, so the
 * arm never has to enumerate the ways a command can write a file. Three
 * earlier rounds tried the other direction, each one shipping a new missed
 * write behind a green suite, because a list of write forms is wrong the
 * moment the shell grows a form nobody listed.
 *
 * The flag sets carry the same inversion one level down, and they are here
 * because the command-only form leaked: `sort -o <path> in.md` was certified
 * a read and wrote the path, as were `git diff --output <path>` and
 * `rg --pre <program>`. A read-only command's own write mode arrives as a
 * flag value, so a proof that skips every `-`-prefixed token cannot see it.
 * An unlisted flag now costs the whole segment its proof.
 *
 * The two directions are what makes this safe. A command or flag missing
 * from here costs one doc read on a command that only read —
 * recoverable, and only when the command also names a routed path. A command
 * or flag wrongly present costs a silently missed write. So membership asks
 * two questions: is this command read-only on plain operands, and is every
 * flag listed beside it incapable of naming an output file or running
 * another program? If either answer needs a "usually", it stays out.
 *
 * Membership is checked on two axes, and only one of them is executable.
 * `hook-gate.test.ts` runs every command on this list in a spelling that
 * reaches the command's own work, requires it to exit 0, and asserts the
 * scratch file is unmodified — so a command that writes through a plain
 * operand cannot be added silently. That check is what `patch` would have
 * failed, and a derived test row asserting the arm agrees with the list would
 * have passed.
 *
 * What it does not cover is a write reached through a flag. The probe runs
 * one spelling per command and no flag beyond what that spelling needs, so
 * `sort` would pass it clean on plain operands while `sort -o <path>` — the
 * escape that put `sort` on the absent list — never runs. Its other limit is
 * a command the test machine does not have, which the failure message names.
 *
 * The flag sets have no such check. An assertion over a flag can only claim
 * the flag is inert, which blesses whatever was just added, so the second
 * reading for a flag happens here, when the entry is written.
 *
 * Absent on purpose, each for the reason beside it: `sort`, `uniq`, and `xxd`
 * write through an output operand indistinguishable from an input by position
 * (`uniq in out`); `sed` is an editor whose `w` script command writes an
 * arbitrary path from inside a data operand, with no `-` prefix to catch —
 * `jq` is listed despite the same shape, a whole program in an unprefixed
 * data operand, because its language has no write or exec builtin and so
 * supplies nothing `sed`'s `w` does;
 * `git` reads or writes depending on its subcommand and is decided per call
 * by `checkSegmentWritesNoFile`.
 *
 * @type {Map<string, Set<string>>}
 */
export const SHELL_INSPECTION_COMMANDS = new Map(
	Object.entries({
		cat: "-n -b -s -v -e -t -E -T -A",
		head: "-# -n -c -q -v",
		tail: "-# -n -c -q -v -f",
		less: "-# -N -S -R -F -X",
		more: "-# -s",
		nl: "-b -n -w",
		od: "-# -A -t -N -j -c -x -b",
		grep: GREP_INERT_FLAGS,
		egrep: GREP_INERT_FLAGS,
		fgrep: GREP_INERT_FLAGS,
		ag: GREP_INERT_FLAGS,
		rg:
			`${GREP_INERT_FLAGS} -S -u -g -t -T -p -N ` +
			"--smart-case --case-sensitive --glob --type --hidden --no-ignore " +
			"--no-heading --json --stats --files --sort",
		wc: "-l -w -c -m -L",
		diff: "-# -u -U -r -q -w -b -B -i -N -a -c -y",
		ls: "-# -l -a -A -h -R -t -r -S -d -F -i -n -p",
		stat: "-c -f -L -t",
		file: "-b -i -L -h -z",
		cut: "-d -f -c -b -s",
		tr: "-d -s -c",
		jq: "-r -n -c -e -s -S -a -j -M -C",
		echo: "-n -e -E",
		basename: "-z -a -s",
		dirname: "-z",
		which: "-a",
		pwd: "-L -P",
		true: "",
		false: "",
	}).map(([name, flags]) => [name, new Set(flags.split(/\s+/).filter(Boolean))])
);

/** `git` subcommands that only read the working tree.
 * @type {Set<string>}
 */
export const GIT_INSPECTION_SUBCOMMANDS = new Set([
	"diff",
	"log",
	"show",
	"status",
	"blame",
	"grep",
	"ls-files",
	"cat-file",
	"rev-parse",
]);

/**
 * Flags a read-only `git` subcommand accepts without writing a file.
 *
 * `--output` and `-o` are absent because `git diff|log|show --output <path>`
 * writes the diff to that path while the subcommand still reads as read-only;
 * `-O` is absent because `git grep -O <cmd>` opens matches in an arbitrary
 * pager command; `-C` is absent because it means two different things at the
 * two positions git accepts it — a working-directory change before the
 * subcommand, copy detection after it — and the arm resolves paths against
 * neither. `-p` is absent for the same positional reason: after the
 * subcommand it selects patch output, but `git -p log <path>` reads it as
 * `--paginate` and runs the program `core.pager` names. `--patch` stays,
 * because it means the diff format at either position.
 *
 * @type {Set<string>}
 */
const GIT_INERT_FLAGS = new Set(
	(
		"-# -n -l -w -b -s -q -z -L -i -E -F -v " +
		"--oneline --stat --numstat --shortstat --name-only --name-status --patch --no-patch " +
		"--graph --pretty --format --abbrev-commit --date --since --until --author --grep " +
		"--follow --cached --staged --word-diff --color --no-color --unified --reverse " +
		"--first-parent --merges --no-merges --all --decorate --summary --raw"
	).split(/\s+/)
);

/**
 * `git` subcommands that write only inside `.git/`, never a working-tree file.
 *
 * Separate from `GIT_INSPECTION_SUBCOMMANDS` because these are not reads —
 * they write the index, a ref, or a remote. What they share with a read is
 * the only property this arm needs: no spelling of them writes a working-tree
 * file *of its own*, so every path-shaped token they name is safe to drop.
 *
 * "Of its own" is the whole qualification, and `git commit` is why it is
 * there. A `pre-commit` hook is arbitrary repo-configured code — husky plus
 * lint-staged running a formatter over the repo's markdown is an ordinary
 * consumer setup — so a commit can write a routed path without the set being
 * wrong about `commit` itself. `core.editor` sits in the same place and
 * arrives by the same admission: `git commit` with no message launches it, no
 * flag required. Membership does not create that exposure and dropping
 * `commit` would not remove it, because a commit whose text names no routed
 * path is outside a token scan either way.
 *
 * The arm needs the distinction because `git commit -m "…"` carries its
 * message as a plain operand, and `scanPathShapedTokens` cannot tell a
 * filename mentioned in prose from a path the command operates on. Without
 * this set, naming a routed doc in a commit subject would cost a doc read
 * before a command that writes no working-tree file could run.
 *
 * Every subcommand that writes the working tree is absent — `rm`, `mv`,
 * `reset`, `clean`, and `rebase` as much as `checkout` or `merge`. Six of
 * them — `checkout`, `restore`, `apply`, `stash`, `clone`, `merge` — have
 * that absence checked rather than asserted: `hook-gate.test.ts` runs each in
 * a spelling that reaches its write and requires the probe to see the tree
 * change, so the probe that reports this set clean is shown to be capable of
 * reporting a writer dirty. Six is enough for that job, which is proving the
 * machinery can see a write, not enumerating the writers.
 *
 * @type {Set<string>}
 */
export const GIT_TREE_SAFE_SUBCOMMANDS = new Set([
	"commit",
	"add",
	"push",
	"fetch",
	"tag",
	"remote",
]);

/**
 * Flags the tree-safe subcommands accept without naming an output file or
 * reaching a program the subcommand does not already reach without them.
 *
 * The second half is worded that way because one program is reachable with no
 * flag at all: `git commit` with no message launches `core.editor`, and so
 * does `git tag --annotate` with none. Excluding `-e`/`--edit` does not close
 * that route, and no flag list can — it belongs with the `pre-commit` hook
 * exposure `GIT_TREE_SAFE_SUBCOMMANDS` admits, for the same reason and at the
 * same place. What the exclusions below do close is `gpg`: no spelling of
 * these six subcommands runs `gpg.program` unless a flag asks it to, so
 * dropping the flags that ask removes the route rather than narrowing it.
 *
 * Absent on purpose: `--upload-pack`, `--receive-pack`, and `--exec` each
 * name a program git runs across a transport; `-c` sets arbitrary config
 * before the subcommand, `core.pager` included; `-p` is `--paginate` at that
 * same position, the two-position ambiguity `GIT_INERT_FLAGS` documents for
 * `-C`; `-t`/`--template` names a path git hands to the editor; `-S` is
 * `--gpg-sign` on `commit` and `tag`; `-e` is `--edit`, which launches
 * `core.editor` on `commit`, `tag`, and `add`; `--patch` is absent because
 * `git add --patch` is interactive and its `e` action spawns the editor on
 * the hunk.
 *
 * Four short flags are absent for one shared reason — the same spelling means
 * different things to different subcommands, and `checkFlagsAreInert`
 * partitions by neither, so admitting the inert meaning admits the other one.
 * `git add -n`, `git push -n`, and `git tag -n` read `-n` as `--dry-run`;
 * `git commit -n` reads it as `--no-verify`. `git commit -s` is `--signoff`,
 * `git tag -s` is `--sign` and runs `gpg`. `git commit -v` and `git push -v`
 * are `--verbose`, `git tag -v` is `--verify` and runs `gpg`. `git add -u` is
 * `--update` and `git push -u` is `--set-upstream`, `git tag -u` is
 * `--local-user` and runs `gpg`. Each inert meaning is carried by its long
 * form instead — `--dry-run`, `--signoff`, `--verbose`, `--update`,
 * `--set-upstream` — because a long form means one thing everywhere.
 * `--no-verify` is absent for its own reason: `.prism/rules/git-conventions.md`
 * forbids it, so listing it would widen the proof for a spelling nothing
 * should use.
 *
 * @type {Set<string>}
 */
const GIT_TREE_SAFE_FLAGS = new Set(
	(
		"-# -m -F -a -q -f -d " +
		"--message --file --all --quiet --verbose --dry-run --force --amend " +
		"--no-edit --allow-empty --allow-empty-message --set-upstream --delete " +
		"--annotate --signoff --porcelain --tags --update --intent-to-add"
	).split(/\s+/)
);

const PATH_SHAPED_RUN = /[\w./@~+:-]+/g;

/**
 * Commands that treat a heredoc on their stdin as data: they send it, print
 * it, or write it to a file named on their own command line. None of them
 * runs it.
 *
 * Absent on purpose: every shell and interpreter (`bash`, `sh`, `python`,
 * `node`), `git apply`, and `patch`, because each writes the paths its stdin
 * names. A reader missing from this list keeps its body in the scan, which
 * costs a doc read. A reader wrongly on it lets a write through unseen.
 *
 * @type {Set<string>}
 */
const DATA_STDIN_READERS = new Set(["gh", "cat", "tee", "jq"]);

/**
 * Every path-shaped token a command names, anywhere in its text, with quote
 * and backslash characters removed first.
 *
 * Stripping those two before scanning is what makes the scan see through the
 * spellings a token-level parser gets wrong: `tee ".prism/x"/y.md`,
 * `tee .prism/'x'/y.md`, an unterminated quote, and a backslash-newline
 * continuation all still contain the literal path once the punctuation is
 * gone. The scan runs over the raw command rather than over parsed tokens
 * precisely so that no parsing mistake can hide a path from it.
 *
 * Junk tokens ride along — `tee`, `-i`, a `sed` script. They cost one route
 * lookup each and match nothing, which is cheaper than teaching the scanner
 * which words are paths and being wrong about it.
 *
 * @param {string | undefined} command
 * @returns {string[]}
 */
function scanPathShapedTokens(command) {
	if (typeof command !== "string" || command.trim().length === 0) {
		return [];
	}

	const stripped = command.replace(/["'\\]/g, "");
	const tokens = new Set();
	for (const run of stripped.match(PATH_SHAPED_RUN) ?? []) {
		tokens.add(run);

		// `:` is in the run so a Windows absolute path stays one token —
		// `C:/repo/x.ts` resolves to the drive it names, while `/repo/x.ts`
		// alone would be re-qualified with whatever drive the process is on
		// and resolve elsewhere. Keeping it also glues a path to whatever
		// shares its run: an expansion operand (`OUT:-src/x.ts`), a `sed -i`
		// backup suffix (`a.md:orig`), or a second path.
		//
		// So each colon is read both ways, from every boundary. Read as a
		// separator it ends the path at the next colon — the piece. Read as a
		// character inside the path it carries through to the end of the run —
		// the tail. Both readings reach a route, because `compileMatcher`
		// turns `*` into `[^/]*` and `**` into `.*` and each of those matches
		// `:`, so a colon-named POSIX file is as routable as the Windows drive
		// prefix. Pieces alone lose `${OUT:-src/a:b.ts}`, whose pieces are
		// `OUT`, `src/a`, and `b.ts` — none of them the path a route matches.
		// A leading `-`/`+` comes off both readings because `-` belongs inside
		// a path (`context-reuse.md`) but not at its front, where it is a flag
		// marker or the tail of `${OUT:-…}`.
		//
		// What the two readings miss is a colon-spanning path that another
		// colon-separated field follows: `src/a:b.ts:orig` yields `src/a` and
		// `b.ts:orig`, never `src/a:b.ts`. Recovering it means every span
		// between two boundaries, quadratic in a run's colon count, for a
		// shape that needs a colon inside the filename and a second colon
		// after it.
		let offset = 0;
		for (const piece of run.split(":")) {
			const tail = run.slice(offset);
			offset += piece.length + 1;

			for (const reading of [piece, tail]) {
				const unprefixed = reading.replace(/^[-+]+/, "");
				if (unprefixed.length > 0) {
					tokens.add(unprefixed);
				}
			}
		}
	}

	return [...tokens];
}

/**
 * True when the command word that reads a heredoc stands before its `<<`
 * introducer on the line that opens the body. `<<'EOF' cat` opens its
 * segment with the introducer, and its body stays in the scan like any body
 * with no reader named.
 *
 * @param {string} command
 * @param {number} bodyStart Index of the body's first character.
 * @param {string} reader
 * @returns {boolean}
 */
function checkReaderPrecedesIntroducer(command, bodyStart, reader) {
	const lineStart = command.lastIndexOf("\n", bodyStart - 2) + 1;
	const header = command.slice(lineStart, bodyStart - 1);
	const readerAt = header.indexOf(reader);
	return readerAt !== -1 && readerAt < header.search(/<<-?/);
}

/**
 * Where each heredoc body of `segment` sits in `text`, or `null` when they
 * cannot be placed with certainty.
 *
 * The walk reports a body's text and no offset, so the first body is found
 * by its text and then checked against what the walk knows. It is placed only
 * when its text is a line of its own exactly once in the command, because a
 * repeated line could be a command and not the body. The line above it, walked
 * alone, must open as many heredocs as the segment carries with the same
 * words, so a `# <<` in a comment or a quote cannot pose as the introducer.
 * Each later body starts on the line after the previous body's delimiter, so
 * it is read at that offset and never searched for. A here-string, whose text
 * is also a word of the segment, is never placed.
 *
 * @param {string} text Line breaks already normalized to `\n`.
 * @param {import("./lib/segments.mjs").Segment} segment
 * @returns {{ start: number, end: number }[] | null} Each range runs from the
 *   body's first character to the end of its delimiter line.
 */
function locateHeredocBodies(text, segment) {
	const bodies = segment.stdinTexts;
	if (bodies.length === 0) {
		return [];
	}

	if (bodies.some((body) => segment.words.includes(body))) {
		return null;
	}

	if (bodies[0].length === 0) {
		return bodies.length === 1 ? [] : null;
	}

	const needle = `\n${bodies[0]}\n`;
	const at = text.indexOf(needle);
	if (at < 1 || text.indexOf(needle, at + 1) !== -1) {
		return null;
	}

	const header = text.slice(text.lastIndexOf("\n", at - 1) + 1, at);
	const wordsKey = segment.words.join("\0");
	const opensBodies = walkSegments(header).segments.some(
		(opener) =>
			opener.words.join("\0") === wordsKey &&
			opener.stdinTexts.length === bodies.length
	);
	if (!opensBodies) {
		return null;
	}

	const located = [];
	let start = at + 1;
	for (const body of bodies) {
		if (!text.startsWith(`${body}\n`, start)) {
			return null;
		}

		const delimiterEnd = text.indexOf("\n", start + body.length + 1);
		const end = delimiterEnd === -1 ? text.length : delimiterEnd;
		located.push({ start, end });
		start = end + 1;
	}

	return located;
}

/**
 * The command, with line breaks normalized to `\n`, and every heredoc body
 * cut out whose text only a data reader sees, so the words in a PR comment or
 * a JSON payload are not read as paths.
 *
 * A body stays when any of these holds, because each one lets the text reach
 * something that acts on it:
 *
 * - Its reader is not on `DATA_STDIN_READERS`, or the introducer opened the
 *   segment so there is no reader to name.
 * - Its reader pipes onward. `cat <<'EOF' | sh` has a data reader and still
 *   runs the body.
 * - It carries `$(` or a backtick. An unquoted heredoc runs those while the
 *   shell expands the body, before the reader ever sees it.
 *
 * Every body stays when the command holds a process substitution, or when any
 * segment's head is outside `DATA_STDIN_READERS`, the read-only commands, and
 * `cd`. `tee <<'EOF' >(bash)` hands the body to a shell through its own
 * command line, and `cat > x.sh <<'EOF'` followed by `sh x.sh` runs it a line
 * later. Neither shows in the reader or the pipe.
 *
 * Every body also stays when any of them cannot be placed
 * (`locateHeredocBodies`): leaving text in the scan costs a doc read, and
 * cutting the wrong text lets a write through unseen.
 *
 * Paths on the command line itself are never cut, so `tee <path> <<'EOF'` and
 * `cat > <path> <<'EOF'` still gate on `<path>`.
 *
 * @param {string} command
 * @returns {string}
 */
function removeDataHeredocBodies(command) {
	const text = command.replace(/\r\n?/g, "\n");
	if (/[<>]\(/.test(text)) {
		return text;
	}

	const { segments, unreadable } = walkCommand(text);
	if (unreadable.length > 0) {
		return text;
	}

	const runsOnlyKnownHeads = segments.every(
		({ words: [head] }) =>
			head === "cd" ||
			DATA_STDIN_READERS.has(head) ||
			SHELL_INSPECTION_COMMANDS.has(head)
	);
	if (!runsOnlyKnownHeads) {
		return text;
	}

	/** @type {{ start: number, end: number }[]} */
	const cuts = [];
	for (const segment of segments) {
		const located = locateHeredocBodies(text, segment);
		if (located === null) {
			return text;
		}

		if (located.length === 0) {
			continue;
		}

		const [reader] = segment.words;
		const pipesOnward = segments.some((other) => other.pipedFrom === segment);
		const readerFirst =
			DATA_STDIN_READERS.has(reader) &&
			!pipesOnward &&
			checkReaderPrecedesIntroducer(text, located[0].start, reader);
		for (const [index, range] of located.entries()) {
			if (readerFirst && !/\$\(|`/.test(segment.stdinTexts[index])) {
				cuts.push(range);
			}
		}
	}

	cuts.sort((a, b) => a.start - b.start);
	let kept = "";
	let cursor = 0;
	for (const cut of cuts) {
		if (cut.start < cursor) {
			return text;
		}

		kept += text.slice(cursor, cut.start);
		cursor = cut.end;
	}

	return kept + text.slice(cursor);
}

/**
 * The arguments of every segment after a literal `cd`, resolved against the
 * directory that `cd` moved to. This is the gate's second reading of a
 * command, beside the whole-command scan resolved against `cwd`. After a
 * leading `cd <dir> &&` it replaces the `cwd` reading, unless a later step
 * can go back to `cwd` (`resolveLeadingCdBase`).
 *
 * Only arguments, and only past the first `cd`. A command word is never the
 * file a segment writes, and resolved inside a routed directory every bare
 * word would match the route and fill the deny with paths like `src/tee`. A
 * flag contributes only the value after its `=`. A `cd` the hook cannot
 * resolve (`readCdMove`) leaves the last known directory in place, which
 * keeps this reading over-wide rather than empty. Redirect targets count as
 * arguments, because one can precede the command word: `>src/x.ts printf x`.
 *
 * Only a `cd` at the top level moves the directory. One inside a
 * substitution or a nested shell string runs in a shell of its own. One on
 * either side of a pipeline (`checkSegmentInPipeline`) adds its target to
 * the directories before it, as a PowerShell move does, because bash runs it
 * in a subshell and zsh runs the last side in the current shell.
 *
 * This reading leans on `walkSegments` to place each argument, which the
 * whole-command scan does not. A mis-split moves an argument to the wrong
 * directory here, and the `cwd` reading, where there is one, still has it. A command the walk
 * cannot read is not placed at all: every path it names resolves under every
 * directory a `cd` in its text names (`resolveArgumentsUnderEveryCd`).
 *
 * A PowerShell command passes `dialect: "powershell"`, so `Set-Location`,
 * `sl`, `chdir`, `Push-Location`, and an uppercase `CD` move the directory
 * too (`readCdMove`). Without that, `Set-Location src; Set-Content
 * index.ts x` resolves its target to `index.ts`, which no route matches.
 * A PowerShell move is always ambiguous, so the arguments after it resolve
 * under every directory it could name and under the ones before it too.
 *
 * @param {string} command
 * @param {string} cwd
 * @param {"posix" | "powershell"} [dialect]
 * @returns {string[]}
 */
export function resolveArgumentsAfterCd(command, cwd, dialect = "posix") {
	return readArgumentsAfterCd(command, cwd, dialect).paths;
}

/**
 * `resolveArgumentsAfterCd` with the overflow flag the write gate needs:
 * `overflow` is true when a command's moves pass `MAX_CD_DIRECTORIES`, and
 * its `paths` are then incomplete.
 *
 * With `readValues`, the same walk also gathers directory-value bases: each
 * existing directory a segment's words or assignments name, resolved against
 * `cwd` and every directory a move has placed so far. Every segment's
 * arguments then resolve under each base too, not only the segment holding
 * the value, because `export GIT_WORK_TREE=src; git checkout -- index.ts`
 * sets the value in one segment and writes in the next. Values come from
 * segments at any depth, so a `bash -c` string and a heredoc fed to a shell
 * count, and never from stdin text the walk does not parse or a redirect
 * target, because neither moves the command's own arguments. A `cd` segment
 * adds none, because its target is already placed and `cd src && make` must
 * not gate on `src/make`. The values read against placed directories are
 * capped at `MAX_VALUE_READINGS`, checked per segment before its values are
 * resolved, and the paths the bases add at `MAX_VALUE_PATHS`. `overflow` is true past
 * either.
 *
 * @param {string} command
 * @param {string} cwd
 * @param {"posix" | "powershell"} dialect
 * @param {boolean} [readValues]
 * @returns {{ paths: string[], overflow: boolean }}
 */
function readArgumentsAfterCd(command, cwd, dialect, readValues = false) {
	const walk = walkCommand(command);
	if (walk.unreadable.length > 0) {
		return resolveArgumentsUnderEveryCd(command, cwd, dialect);
	}

	const resolved = [];
	let overflow = false;
	/** @type {string[] | null} */
	let current = null;
	const placed = new Set([cwd]);
	const valueSpellings = new Set();
	let valueReadings = 0;
	const valueTokens = new Set();
	for (const segment of walk.segments) {
		const { depth, substitutions } = segment;
		const move = readCdMove(segment.wordsWithoutRedirects, substitutions, dialect);
		if (move !== null) {
			if (move.targets.length > 0 && depth === 0) {
				if (move.ambiguous || checkSegmentInPipeline(segment, walk.segments)) {
					const added = addCdTargets(current ?? [cwd], move.targets);
					overflow ||= added.overflow;
					current = [...added.directories];
				} else {
					current = (current ?? [cwd]).flatMap((base) =>
						move.targets.map((target) => path.resolve(base, target))
					);
				}
			}

			for (const directory of current ?? []) {
				placed.add(directory);
			}
			continue;
		}

		const tokens = listPlacedTokens(segment);
		if (readValues) {
			// `FOO=1 cd <dir>` and `command -p cd <dir>` keep the `cwd` reading,
			// but a value after them can still sit under `<dir>`.
			const unplacedMove = depth === 0 ? readCdMove(segment.argv, substitutions, dialect) : null;
			for (const target of unplacedMove?.targets ?? []) {
				for (const directory of current ?? [cwd]) {
					placed.add(path.resolve(directory, target));
				}
			}

			const values = readValueCandidates([...segment.wordsWithoutRedirects, ...segment.assignments]);
			valueReadings += values.length * placed.size;
			if (valueReadings > MAX_VALUE_READINGS) {
				return { paths: resolved, overflow: true };
			}

			for (const value of values) {
				for (const directory of placed) {
					const spelled = resolveDir(value, directory);
					if (spelled !== null) {
						valueSpellings.add(spelled);
					}
				}
			}

			for (const token of tokens) {
				valueTokens.add(token);
			}
		}

		for (const run of tokens) {
			for (const directory of current ?? []) {
				resolved.push(path.resolve(directory, run));
			}
		}
	}

	const valueDirectories = valueSpellings.size === 0 ? [] : readValueDirectories(valueSpellings, cwd);
	if (valueDirectories.length * valueTokens.size > MAX_VALUE_PATHS) {
		return { paths: resolved, overflow: true };
	}

	for (const directory of valueDirectories) {
		for (const token of valueTokens) {
			resolved.push(path.resolve(directory, token));
		}
	}

	return { paths: resolved, overflow };
}

/**
 * The directory-value bases among `spellings`: each one that is an existing
 * directory and is not `cwd`, with duplicates removed.
 *
 * A directory a move placed still becomes a base, because a later move can
 * leave it: in `cd src; cd ..; git -C src checkout -- index.ts` the arguments
 * sit in `cwd`, and only the base places them under `src`.
 *
 * Realpaths are used only to compare and remove duplicates, so a base keeps
 * the spelling it was written in. Under a `cwd` reached through a symlink,
 * that is the spelling the session root has, and a realpath would land
 * outside it. A base whose realpath differs, a symlinked value, is also
 * spelled through the nearest ancestor of `cwd` that holds its target
 * (`spellThroughCwd`), so a link into the session checkout gates under the
 * session checkout's routes.
 *
 * @param {Set<string>} spellings
 * @param {string} cwd
 * @returns {string[]}
 */
function readValueDirectories(spellings, cwd) {
	const seen = new Set([readExistingRealpath(cwd) ?? cwd]);
	const ancestors = listRealAncestors(cwd);
	const bases = [];
	for (const spelled of spellings) {
		if (!checkDirectoryExists(spelled)) {
			continue;
		}

		const real = readExistingRealpath(spelled) ?? spelled;
		if (seen.has(real)) {
			continue;
		}

		seen.add(real);
		bases.push(spelled);
		const respelled = spellThroughCwd(real, ancestors);
		if (respelled !== spelled) {
			bases.push(respelled);
		}
	}

	return bases;
}

/**
 * True when a directory exists at `target`. Any error reads as false, because
 * this runs inside the deny arm, whose catch allows the call: a word too long
 * to stat (ENAMETOOLONG) or a symlink loop (ELOOP) would otherwise let a
 * routed write through.
 *
 * @param {string} target
 * @returns {boolean}
 */
function checkDirectoryExists(target) {
	try {
		return statSync(target, { throwIfNoEntry: false })?.isDirectory() ?? false;
	} catch {
		return false;
	}
}

/**
 * `cwd` and each directory above it, paired with its realpath.
 *
 * @param {string} cwd
 * @returns {{ spelled: string, real: string }[]}
 */
function listRealAncestors(cwd) {
	const ancestors = [];
	for (let directory = path.resolve(cwd); ; directory = path.dirname(directory)) {
		ancestors.push({ spelled: directory, real: readExistingRealpath(directory) ?? directory });
		if (path.dirname(directory) === directory) {
			return ancestors;
		}
	}
}

/**
 * `real` spelled through the nearest of `ancestors` whose realpath holds it,
 * so it reads in the spelling the session's paths have.
 *
 * @param {string} real
 * @param {{ spelled: string, real: string }[]} ancestors
 * @returns {string}
 */
function spellThroughCwd(real, ancestors) {
	for (const ancestor of ancestors) {
		const relative = path.relative(ancestor.real, real);
		if (relative.split(path.sep)[0] !== ".." && !path.isAbsolute(relative)) {
			return path.join(ancestor.spelled, relative);
		}
	}

	return real;
}

/**
 * The path-shaped tokens of a segment's arguments and redirect targets, the
 * ones a directory the segment runs in places under it.
 *
 * The command word is skipped, found by what the shell runs (`argv[0]`) and
 * not by position, so `FOO=1 make` and `env make` don't place `make` either:
 * resolved inside a routed directory, a command name matches a route like any
 * path. A dash word gives only its value after `=`, because a flag name is
 * not a file. An absolute value is skipped, because it resolves to itself
 * under any directory and the command-wide scan already judges it, while its
 * colon pieces (`C` from `C:/repo/src`) would resolve under the directory as
 * relative names.
 *
 * @param {import("./lib/segments.mjs").Segment} segment
 * @returns {string[]}
 */
function listPlacedTokens(segment) {
	const { words, argv, redirects } = segment;
	const commandIndex = Math.max(words.indexOf(argv[0]), 0);
	const args = words.filter((_, i) => i !== commandIndex);

	return [...args, ...redirects.map((redirect) => redirect.target)]
		.map((arg) => (arg.startsWith("-") ? arg.split("=").slice(1).join("=") : arg))
		.filter((value) => !path.win32.isAbsolute(value))
		.flatMap((value) => scanPathShapedTokens(value));
}

/**
 * Every path-shaped token of a command the walk cannot read, resolved under
 * each directory a `cd` in its text names: each one from `cwd`, and each one
 * chained from the one before it. The text is scanned for `cd <word>` and
 * nothing else, so the result is wide on purpose, and the write gate takes
 * the extra reads over a write it could not place. The PowerShell dialect
 * scans for every name in `POWERSHELL_CD_HEADS`, in any case, reads the rest
 * of its segment's text the way `readPowerShellCdArguments` reads a walked
 * segment, and adds each move's targets to every directory before it
 * (`addCdTargets`), as the walked reading does.
 *
 * @param {string} command
 * @param {string} cwd
 * @param {"posix" | "powershell"} dialect
 * @returns {{ paths: string[], overflow: boolean }}
 */
function resolveArgumentsUnderEveryCd(command, cwd, dialect) {
	/** @type {Set<string>} */
	let directories = new Set();
	let overflow = false;
	if (dialect === "powershell") {
		directories.add(cwd);
		const moves = command.matchAll(
			/(?<![\w-])(?:cd|chdir|sl|set-location|pushd|push-location)(?=\s)([^;&|()\n]*)/gi
		);
		for (const [, rest] of moves) {
			const { targets } = readPowerShellCdArguments(
				rest.replace(/["']/g, "").trim().split(/\s+/),
				[]
			);
			const added = addCdTargets(directories, targets);
			overflow ||= added.overflow;
			directories = added.directories;
		}
	} else {
		let chained = cwd;
		for (const [, target] of command.matchAll(/\bcd\s+(?:--\s+)?["']?([^\s;&|()"'`$]+)/g)) {
			chained = path.resolve(chained, target);
			directories.add(chained);
			directories.add(path.resolve(cwd, target));
		}
	}

	const paths = scanPathShapedTokens(command).flatMap((run) =>
		[...directories].map((directory) => path.resolve(directory, run))
	);

	return { paths, overflow };
}

/**
 * True when a segment names a command that cannot write a working-tree file,
 * carrying only flags that command cannot write or execute through.
 *
 * Both halves are required. The command test alone certified `sort -o <path>`
 * and `git diff --output <path>` as safe, because the write mode lived in a
 * flag the proof skipped rather than in the head token.
 *
 * Most of the surface is read-only commands, where "writes no file" and
 * "only reads" are the same claim. `git` is the exception, and it is decided
 * here rather than by list membership because it does three different things
 * depending on its subcommand: `git diff` reads, `git commit` writes `.git/`
 * only, and `git checkout` overwrites working-tree files. The first two are
 * safe for opposite reasons and the third is the write this arm exists to
 * catch. A `git` whose subcommand is not stated (only flags) is not provable.
 *
 * @param {string[]} tokens
 * @returns {boolean}
 */
function checkSegmentWritesNoFile(tokens) {
	const [name, ...args] = tokens;

	// A `cd` writes nothing, and the gate resolves later operands against its
	// target (`resolveArgumentsAfterCd`), so its own operand is safe to drop.
	if (name === "cd") {
		return resolveCdTarget(tokens) !== undefined;
	}

	if (name === "git") {
		const subcommand = args.find((arg) => !arg.startsWith("-"));
		if (subcommand === undefined) {
			return false;
		}

		if (GIT_INSPECTION_SUBCOMMANDS.has(subcommand)) {
			return checkFlagsAreInert(args, GIT_INERT_FLAGS);
		}

		return (
			GIT_TREE_SAFE_SUBCOMMANDS.has(subcommand) &&
			checkFlagsAreInert(args, GIT_TREE_SAFE_FLAGS)
		);
	}

	// less runs a `+` operand as a command, and `more` is less on some systems.
	// `+v` opens an editor and `+|` pipes to a shell, so it counts as an
	// unlisted flag.
	if (
		(name === "less" || name === "more") &&
		args.some((arg) => arg.startsWith("+"))
	) {
		return false;
	}

	const inertFlags = SHELL_INSPECTION_COMMANDS.get(name);
	return inertFlags !== undefined && checkFlagsAreInert(args, inertFlags);
}

/**
 * The flag names one token states — `--color=always` names `--color`, and a
 * short cluster `-rn` names `-r` and `-n` separately, because a cluster is
 * exactly as dangerous as its most dangerous letter.
 *
 * Digits collapse to `-#` so a count spelled as a flag (`head -20`, `git
 * log -5`) is one thing to allow rather than ten.
 *
 * @param {string} token
 * @returns {string[]}
 */
function resolveFlagNames(token) {
	if (token.startsWith("--")) {
		return [token.split("=")[0]];
	}

	const names = new Set();
	for (const character of token.slice(1)) {
		names.add(/\d/.test(character) ? "-#" : `-${character}`);
	}

	return [...names];
}

/**
 * True when every flag in a segment's arguments is on that command's inert
 * list. An unrecognized flag returns false, which costs the whole command its
 * proof — the direction this arm fails in everywhere else.
 *
 * `-` is a stdin operand and `--` ends option parsing; neither names a flag.
 *
 * @param {string[]} args
 * @param {Set<string>} inertFlags
 * @returns {boolean}
 */
function checkFlagsAreInert(args, inertFlags) {
	for (const arg of args) {
		if (!arg.startsWith("-") || arg === "-" || arg === "--") {
			continue;
		}

		for (const flag of resolveFlagNames(arg)) {
			if (!inertFlags.has(flag)) {
				return false;
			}
		}
	}

	return true;
}

/**
 * The paths a command names that it cannot be proven to only read — the
 * shell arm's whole judgment, and the inverse of what earlier rounds tried
 * to compute.
 *
 * Two steps. First, every path-shaped token in the raw command is a
 * candidate, whatever position it sits in, except the text of a heredoc only
 * a data reader sees (`removeDataHeredocBodies`). Second, when the command is
 * *provably* a set of segments that write no working-tree file, every
 * candidate is dropped. Otherwise all of them stay, and the caller gates any a
 * manifest route matches.
 *
 * The proof reuses the read arm's own `SHELL_READ_SAFE_CHARACTERS` class and
 * `walkSegments`, and it is all-or-nothing over the whole command: one
 * character outside the class, or one segment whose head is not a known
 * read-only command, and nothing is proven. That is what makes the five
 * shapes this arm used to miss unreachable rather than handled — an
 * interpreter write, a `cp`, a process substitution, an `exec` redirect, and
 * an expansion carrying a separator each fail the class test or the head-token
 * test, so none of them can produce a proof. The class test runs after
 * `|;&<>()` inside quotes is blanked, so `grep "a|b" <path>` proves while an
 * unquoted `| head` and a `$` or backtick inside double quotes do not.
 *
 * Two gaps survive. A write whose target path never appears in the command
 * text — assembled from a variable, or reached through a `cd` whose target is
 * not literal — is invisible to any scan over the command, and no parser short of a shell closes it. The
 * second is narrower than it used to be: a *command* wrongly admitted to a
 * read-only list is caught by the executable probe in `hook-gate.test.ts`,
 * which runs each listed command and looks at the disk, but a *flag* wrongly
 * admitted stays a human judgment and a silent write. See
 * `SHELL_INSPECTION_COMMANDS` for the questions membership has to answer.
 *
 * @param {string | undefined} command
 * @returns {string[]}
 */
export function parseUnprovenShellPaths(command) {
	if (typeof command !== "string") {
		return [];
	}

	const normalized = normalizeShellSeparators(command);

	const candidates = scanPathShapedTokens(removeDataHeredocBodies(normalized));
	if (candidates.length === 0) {
		return [];
	}

	// A proven command writes nothing, so none of its tokens is a target. Its
	// command words and flag letters are not operands either, and resolved
	// inside a routed directory a bare `cat` matches the route like any path.
	return checkCommandWritesNoFile(normalized) ? [] : candidates;
}

/**
 * True when a command is proven to consist only of segments that write no
 * working-tree file, each carrying only flags its command cannot write or
 * execute through.
 *
 * Distinct from `parseShellReadTargets`, which answers a different question
 * for the announce arm — which paths were read, and whether the read
 * delivered the whole file. This one asks only whether a mention is safe to
 * ignore, and grades no operand. That is why a `git commit` message body
 * clears here and earns no read credit anywhere: safe to ignore is not the
 * same claim as read.
 *
 * @param {string} command
 * @returns {boolean}
 */
function checkCommandWritesNoFile(command) {
	if (!checkShellProofSafe(command)) {
		return false;
	}

	const { segments, unreadable } = walkCommand(command);

	// A command the walk cannot read is doubt, and doubt resolves as a write.
	if (unreadable.length > 0) {
		return false;
	}

	return segments.every(({ words }) => checkSegmentWritesNoFile(words));
}

/**
 * Resolves one payload into the paths to route and whether each one earns
 * read credit — the single place the credit judgment is made, so every
 * channel answers it the same way.
 *
 * - `read`: credits only when the payload carries neither `offset` nor
 *   `limit`. A `Read(limit: 1)` names the doc and delivers one line of it,
 *   which is exactly the over-credit that would make a write gate
 *   satisfiable without reading anything.
 * - `shell`: whatever `parseShellReadTargets` recovers from the command
 *   `readShellCall` reads, on its own terms, with each operand resolved
 *   against the command's own working directory. A PowerShell command
 *   credits nothing, because the parser's command and flag lists are POSIX.
 * - Everything else, `search` included: announce, never credit. A `Grep`
 *   whose results quote a routed doc has not delivered that doc.
 *
 * @param {string} tool
 * @param {import("./harnesses.mjs").HarnessSpec} spec
 * @param {import("./harnesses.mjs").HookPayload} payload
 * @returns {{filePath: string, credit: boolean}[]}
 */
export function resolveTargets(tool, spec, payload) {
	const kind = resolveToolKind(spec, payload.tool_name);

	if (kind === "shell") {
		const call = readShellCall(tool, payload);
		if (call === null || call.dialect === "powershell") {
			return [];
		}

		// A shell operand is relative to the command's own working directory,
		// unlike every other channel's path, which arrives absolute. Resolving
		// it here rather than downstream against the repo root is what keeps a
		// repo-root-relative `cat` issued from a subdirectory — a command that
		// fails — from crediting the doc it names.
		const cwd = payload.cwd ?? process.cwd();
		return parseShellReadTargets(call.command).map(
			(target) => ({ ...target, filePath: path.resolve(cwd, target.filePath) })
		);
	}

	const isFullRead =
		kind === "read" &&
		payload.tool_input?.offset === undefined &&
		payload.tool_input?.limit === undefined;

	return spec
		.filePaths(payload)
		.map((filePath) => ({ filePath, credit: isFullRead }));
}

/**
 * Cursor's own hook-config event keys — camelCase, unlike Claude Code and
 * Codex's PascalCase. Cursor also executes `.claude/settings.json`'s hooks
 * behind a per-user "include third-party configs" setting, so without this
 * guard every Cursor tool call would run this hook twice: once through
 * `.cursor/hooks.json`'s own registration and once through Claude's,
 * crediting into two different state files.
 *
 * @type {Set<string>}
 */
const CURSOR_EVENT_NAMES = new Set([
	"preToolUse",
	"postToolUse",
	"sessionStart",
	"sessionEnd",
]);

/**
 * True when a payload fired through the `claude` registration but carries a
 * Cursor event name — the signature of Cursor's third-party-config import
 * re-running this hook through `.claude/settings.json` on top of its own
 * `.cursor/hooks.json` registration. Any other `--tool` value proceeds
 * normally; only the `claude` row can receive a foreign payload this way.
 *
 * @param {string} tool
 * @param {import("./harnesses.mjs").HookPayload} payload
 * @returns {boolean}
 */
export function isForeignPayload(tool, payload) {
	return (
		tool === "claude" &&
		typeof payload.hook_event_name === "string" &&
		CURSOR_EVENT_NAMES.has(payload.hook_event_name)
	);
}

/**
 * Resolves a harness's own "nothing to report" output — `null` for Claude
 * and Codex (write nothing), or Cursor's explicit empty envelope, whose
 * runtime is expected to want a response even on a no-op (see
 * `HARNESSES.cursor.emitNone`).
 *
 * @param {import("./harnesses.mjs").HarnessSpec} spec
 * @returns {string | null}
 */
function emitNoneOutput(spec) {
	const none = spec.emitNone();
	return none === null ? null : JSON.stringify(none);
}

/**
 * Computes one harness's `PostToolUse` result for an already-read stdin
 * payload — the JSON string to write to stdout, or `null` when nothing
 * should be written (kill switch active, a foreign payload, a missing file
 * path or session id, no manifest match, or a caught failure, logged to
 * stderr as a side effect).
 *
 * Deliberately does no process-level I/O beyond that stderr log: no
 * `process.stdout.write`, no `process.exitCode`. `main()` below is the only
 * caller that touches either, which is what makes this function safe to
 * call directly from a test — no global mutable process state to restore
 * around the call.
 *
 * @param {string} tool
 * @param {import("./harnesses.mjs").HarnessSpec} spec
 * @param {string} rawStdin
 * @returns {Promise<string | null>}
 */
export async function runPostToolUseArm(tool, spec, rawStdin) {
	if (process.env.PRISM_HOOK_DISABLE === "1") {
		return null;
	}

	try {
		const payload = JSON.parse(rawStdin);

		if (isForeignPayload(tool, payload)) {
			return null;
		}

		const scopeId = spec.scopeId(payload);
		const targets = resolveTargets(tool, spec, payload);
		if (!scopeId || targets.length === 0) {
			return emitNoneOutput(spec);
		}

		const cwd = payload.cwd ?? process.cwd();
		const cwdRoot = await findRepoRoot(cwd);

		// Every path the payload names, not just the first. `resolveTargets`
		// returns an array because one Codex `apply_patch` blob can carry several
		// `*** Update File:` headers, and routing only the first would leave
		// the architect context for every other file in that patch unnamed.
		//
		// The budget check runs before resolving the next path rather than
		// before emitting the one just resolved: `resolveArchitectNag` marks a
		// doc announced as it names it, so discarding an already-resolved
		// announcement would silence those docs for the session without ever
		// naming them. The emission can therefore overshoot by at most one
		// announcement — the same never-emit-what-you-marked exception
		// `formatNag` makes for a single over-length entry.
		const announcements = [];
		let remainingBytes = MAX_EMISSION_BYTES;
		for (const { filePath, credit } of targets) {
			if (remainingBytes <= 0) {
				break;
			}

			// Judged against the root the path sits in as well, so a doc a
			// `cat` reaches inside a nested worktree credits that worktree's
			// state (`resolveGateRoots`).
			for (const root of await resolveGateRoots(cwdRoot, cwd, filePath)) {
				// A union child still marks what it announces, but only main's
				// copy grants credit, so a branch that loosened its credit rule
				// can't clear main's write gate.
				const nag = await judgeRoot(root, cwdRoot, null, () =>
					resolveArchitectNag(root, filePath, scopeId, {
						credit: credit && !isUnionChild(),
					})
				);
				if (nag === null) {
					continue;
				}

				announcements.push(nag);
				remainingBytes -= Buffer.byteLength(nag, "utf8") + 1;
			}
		}

		if (announcements.length === 0) {
			return emitNoneOutput(spec);
		}

		return JSON.stringify(spec.emitNag(announcements.join("\n")));
	} catch (error) {
		process.stderr.write(
			`architect-route hook failed: ${error instanceof Error ? error.message : String(error)}\n`
		);
		return null;
	}
}

/**
 * Builds the deny message for a routed path whose docs this scope has not
 * read. Both arms render it, so the opening clause names no verb — the call
 * being gated may be a write, a delete, a move, or a read the shell arm could
 * not prove.
 *
 * The literal `cat` command is the message's whole job. A gate whose remedy
 * has to be inferred is a gate the model cannot reliably clear, and the
 * credit channel only credits a flagless `cat` or a rangeless `Read` — so
 * naming the doc without naming how to read it in full is the unsatisfiable
 * shape this wording exists to avoid. One line per unread doc, because the
 * model performs them one at a time.
 *
 * The remedy is reachable from inside whichever tool the caller is already
 * using: a flagless `cat` is exempt on the shell arm, and a rangeless `Read`
 * is not a gated kind on the write arm. That is what keeps the gate from
 * prescribing a tool, and a gate that prescribed one would loop against a
 * host reminder prescribing the other. A PowerShell call is the exception: it
 * gets no read-only proof and earns no credit, so a `cat` run through it is
 * gated like any other command. Its deny names a `Read` per doc and closes
 * with `POWERSHELL_DENY_CREDIT_NOTE` instead.
 *
 * The closing line names what counts, because the near misses look like
 * reads to the model. A redirected or piped `cat` delivers nothing to the
 * transcript, and agents reached for `cat <doc> > /dev/null` to clear the gate
 * when no message said it would not.
 *
 * @param {string} relativePath
 * @param {string[]} unreadDocs
 * @param {string} [docPrefix] the architect directory each doc is joined to,
 *   ending in `/`. The gate passes the doc root's absolute directory; the
 *   default is the repo-relative `ARCHITECT_DIR_PREFIX`
 * @param {"posix" | "powershell"} [dialect] the denied call's shell dialect;
 *   a file-edit call passes the default
 * @returns {string}
 */
export function formatDenyMessage(
	relativePath,
	unreadDocs,
	docPrefix = ARCHITECT_DIR_PREFIX,
	dialect = "posix"
) {
	const isPowerShell = dialect === "powershell";
	const remedies = unreadDocs
		.map((doc) =>
			isPowerShell
				? `Read ${docPrefix}${doc}`
				: `cat ${quoteShellWord(`${docPrefix}${doc}`)}`
		)
		.join("\n");
	const note = isPowerShell ? POWERSHELL_DENY_CREDIT_NOTE : DENY_CREDIT_NOTE;
	return `You're working on \`${relativePath}\`. Read its governing docs in full first, then retry:\n${remedies}\n${note}`;
}

/**
 * Single-quotes a remedy operand that would otherwise split into several
 * shell words, such as an absolute path through a directory with a space.
 *
 * A word already made of path characters stays bare, so the common remedy
 * reads as it always has. A word holding a `'` stays bare too, because it
 * cannot be single-quoted without a backslash, and a backslash is outside the
 * read-safe class, so no spelling of it earns credit.
 *
 * @param {string} word
 * @returns {string}
 */
function quoteShellWord(word) {
	return /^[\w./@+=,:~-]+$/.test(word) || word.includes("'") ? word : `'${word}'`;
}

/**
 * `PreToolUse` arm — denies a call that touches a routed path whose governing
 * docs this scope has not read. Returns the JSON string to write to stdout, or
 * `null` when the call proceeds.
 *
 * The five conditions below govern both arms. They differ only in how the
 * candidate paths are produced: a file-edit tool states its target, while a
 * shell command's candidates are every path-shaped token it names minus the
 * ones a proof of read-only-ness clears. So a shell call carries a sixth
 * condition — the path is one the command cannot be proven to only read.
 *
 * Five conditions all hold before a call is denied, and each one is
 * required:
 *
 * 1. Neither `PRISM_HOOK_DISABLE=1` nor `PRISM_HOOK_DENY_DISABLE=1` is set.
 * 2. The payload carries a scope id. No id, no deny — the gate has no state
 *    to judge against and would block every gated call in a session it cannot
 *    identify.
 * 3. `resolveListedToolKind` returns a kind the harness's table actually
 *    states. The unlisted-name fallback is right for announce and wrong here
 *    (see `harnesses.mjs`).
 * 4. A manifest route matches the path. A route existing is the opt-in; an
 *    unrouted path is never denied, which is what keeps a consumer's first
 *    edit to their own application code from being blocked.
 * 5. A doc that route names is absent from this scope's `read` array and
 *    still exists on disk.
 *
 * A write that clears all five then meets the umbrella speed bump
 * (`resolveUmbrellaSpeedBump`), which stops it once if it adds a heading to
 * a doc or rule file on the manifest's `umbrellas` list. The speed bump runs
 * second so a writer who has not read the placement guide gets that deny
 * first, and it reads only file-edit tools, because a shell command carries
 * no edit text to find a heading in.
 *
 * The read-credit deny writes no state. A denied call must be able to produce
 * the same message again after the model's remedy fails, and appending to
 * `announced` would silence the very doc the deny is asking for. The speed
 * bump does write: it saves its acknowledgement before it denies, which is
 * what lets the retry through.
 *
 * @param {string} tool
 * @param {import("./harnesses.mjs").HarnessSpec} spec
 * @param {string} rawStdin
 * @returns {Promise<string | null>}
 */
export async function runPreToolUseArm(tool, spec, rawStdin) {
	if (
		process.env.PRISM_HOOK_DISABLE === "1" ||
		process.env.PRISM_HOOK_DENY_DISABLE === "1"
	) {
		return null;
	}

	try {
		const payload = JSON.parse(rawStdin);

		if (isForeignPayload(tool, payload)) {
			return null;
		}

		const scopeId = spec.scopeId(payload);
		if (!scopeId) {
			return null;
		}

		const kind = resolveListedToolKind(spec, payload.tool_name);
		if (kind !== "write" && kind !== "shell") {
			return null;
		}

		const cwd = payload.cwd ?? process.cwd();
		const cwdRoot = await findRepoRoot(cwd);

		const call = kind === "shell" ? readShellCall(tool, payload) : null;
		const shellCandidates =
			kind === "shell" ? resolveShellCandidatePaths(cwd, call) : null;
		if (shellCandidates?.overflow) {
			const envelope = spec.emitDeny(OVERFLOW_DENY_REASON);
			return envelope === null ? null : JSON.stringify(envelope);
		}

		const candidatePaths = shellCandidates?.paths ?? spec.filePaths(payload);
		const gateTargets = await resolveGateTargets(cwdRoot, cwd, candidatePaths);
		const routedTargets =
			kind === "shell"
				? await filterRoutedTargets(cwdRoot, gateTargets)
				: gateTargets;

		const reason =
			(await resolveDenyReason(
				cwdRoot,
				scopeId,
				routedTargets,
				call?.dialect ?? "posix"
			)) ??
			(kind === "write"
				? await resolveSpeedBumpPerRoot(
						cwdRoot,
						scopeId,
						routedTargets,
						(filePath) => spec.editContent(payload, filePath)
					)
				: null);
		if (reason === null) {
			return null;
		}

		const envelope = spec.emitDeny(reason);
		return envelope === null ? null : JSON.stringify(envelope);
	} catch (error) {
		process.stderr.write(
			`architect-route deny arm failed: ${error instanceof Error ? error.message : String(error)}\n`
		);
		return null;
	}
}

/**
 * The repo roots a path is judged against: the root the session's working
 * directory sits in, and the root the path itself sits in when that differs.
 *
 * A worktree nested under `.claude/worktrees/<name>/` carries its own
 * manifest, and from the outer checkout its paths relativize to
 * `.claude/worktrees/<name>/...`, which no route matches. Judging the path
 * against its own root as well gates it the same as from inside the worktree,
 * and credits a doc read there to the worktree's state. The working
 * directory's root stays in the list so a nested manifest can only add gates,
 * never remove one the outer manifest already applies.
 *
 * @param {string | null} cwdRoot
 * @param {string} cwd
 * @param {string} filePath
 * @returns {Promise<string[]>}
 */
async function resolveGateRoots(cwdRoot, cwd, filePath) {
	const ownRoot = await findRepoRoot(
		path.dirname(path.resolve(cwdRoot ?? cwd, filePath))
	);

	return [...new Set([cwdRoot, ownRoot])].filter((root) => root !== null);
}

/**
 * Runs `judge` against one root, returning `skipped` when a root other than
 * the session's throws, such as on a nested manifest that is not valid JSON.
 *
 * A throw from any root reaches the arm's catch, which allows the whole call,
 * so one broken nested manifest would cancel the session root's deny on every
 * other path in the same command. The session's own root still throws,
 * because that is the behavior every gate had before nested roots existed.
 *
 * @template T
 * @param {string} root
 * @param {string | null} cwdRoot
 * @param {T} skipped
 * @param {() => Promise<T>} judge
 * @returns {Promise<T>}
 */
async function judgeRoot(root, cwdRoot, skipped, judge) {
	if (root === cwdRoot) {
		return judge();
	}

	try {
		return await judge();
	} catch {
		return skipped;
	}
}

/**
 * Pairs each candidate path with every root it is judged against
 * (`resolveGateRoots`), in input order.
 *
 * @param {string | null} cwdRoot
 * @param {string} cwd
 * @param {string[]} filePaths
 * @returns {Promise<{root: string, filePath: string}[]>}
 */
async function resolveGateTargets(cwdRoot, cwd, filePaths) {
	const targets = [];
	for (const filePath of filePaths) {
		for (const root of await resolveGateRoots(cwdRoot, cwd, filePath)) {
			targets.push({ root, filePath });
		}
	}

	return targets;
}

/**
 * Narrows gate targets to the ones a route in their own root's manifest
 * matches. Batched per root, because the shell arm asks about every
 * path-shaped token in a command and a per-token check would re-read the
 * manifest once per token.
 *
 * @param {string | null} cwdRoot
 * @param {{root: string, filePath: string}[]} targets
 * @returns {Promise<{root: string, filePath: string}[]>}
 */
async function filterRoutedTargets(cwdRoot, targets) {
	const routed = [];
	for (const root of new Set(targets.map((target) => target.root))) {
		const rootPaths = targets
			.filter((target) => target.root === root)
			.map((target) => target.filePath);
		const routedPaths = await judgeRoot(root, cwdRoot, [], () =>
			filterRoutedPaths(root, rootPaths)
		);
		for (const filePath of routedPaths) {
			routed.push({ root, filePath });
		}
	}

	return routed;
}

/**
 * The deny reason for a list of gate targets, or `null` when every one of
 * them is clear. This is the one rule both arms run; they differ only in how
 * their candidate list is produced.
 *
 * Only the first gated path is reported: the model retries the same call after
 * reading, so naming one path's docs is what it can act on, and a multi-path
 * call surfaces its next gate on the next attempt.
 *
 * Every doc is spelled absolute, because a relative operand resolves against
 * whatever directory the remedy runs in. A remedy run after a `cd` into a
 * nested worktree, or from a shell whose directory differs from the payload's
 * `cwd`, would read another root's copy and credit that root instead. An
 * absolute operand credits the root it sits under from any directory.
 *
 * @param {string | null} cwdRoot
 * @param {string} scopeId
 * @param {{root: string, filePath: string}[]} targets
 * @param {"posix" | "powershell"} dialect
 * @returns {Promise<string | null>}
 */
async function resolveDenyReason(cwdRoot, scopeId, targets, dialect) {
	for (const { root, filePath } of targets) {
		const unreadDocs = await judgeRoot(root, cwdRoot, [], () =>
			resolveUnreadDocs(root, filePath, scopeId)
		);
		if (unreadDocs.length === 0) {
			continue;
		}

		const relativePath =
			toRepoRelativePath(cwdRoot ?? root, filePath) ?? filePath;
		return formatDenyMessage(
			relativePath,
			unreadDocs,
			spellDocPrefix(root),
			dialect
		);
	}

	return null;
}

/**
 * The absolute architect directory of `root`, `/`-joined and ending in `/`.
 *
 * @param {string} root
 * @returns {string}
 */
function spellDocPrefix(root) {
	return `${path.resolve(root, ARCHITECT_DIR_PREFIX).split(path.sep).join("/")}/`;
}

/**
 * Runs the umbrella speed bump once per root, each against its own manifest
 * and state, returning the first stop.
 *
 * @param {string | null} cwdRoot
 * @param {string} scopeId
 * @param {{root: string, filePath: string}[]} targets
 * @param {(filePath: string) => string} readEditText
 * @returns {Promise<string | null>}
 */
async function resolveSpeedBumpPerRoot(cwdRoot, scopeId, targets, readEditText) {
	for (const root of new Set(targets.map((target) => target.root))) {
		const edits = targets
			.filter((target) => target.root === root)
			.map(({ filePath }) => ({ filePath, editText: readEditText(filePath) }));
		const reason = await judgeRoot(root, cwdRoot, null, () =>
			resolveUmbrellaSpeedBump(root, scopeId, edits)
		);
		if (reason !== null) {
			return reason;
		}
	}

	return null;
}

/**
 * The directory a POSIX command's whole text runs under, when it opens with
 * `cd <dir> &&` and nothing after it can run unless that `cd` succeeded.
 * Returns null otherwise, and the caller keeps resolving against `cwd`.
 *
 * `keepCwd` is true for a later step that can run a write back in `cwd`; the
 * Write gate section of `hook-runtime.md` lists them. The text after the
 * leading `cd` still runs under `base` first, so the caller reads both. It is
 * also true when the `cd` itself redirects to a file, because the shell opens
 * that file in `cwd` before the move. `/dev/null` and an fd duplicate
 * (`2>&1`, `>&-`) open nothing there.
 *
 * @param {string} command
 * @param {string} cwd
 * @returns {{ base: string, keepCwd: boolean } | null}
 */
function resolveLeadingCdBase(command, cwd) {
	const walk = walkCommand(command);
	if (walk.unreadable.length > 0) {
		return null;
	}

	const { tokens, operators } = tokenize(command.replace(/\r\n?/g, "\n"));
	const end = tokens.findIndex((text, i) => operators.has(i) && !REDIRECTS.has(text));
	if (tokens[0] !== "cd" || end < 0 || tokens[end] !== "&&") {
		return null;
	}

	// A `;` or newline with nothing after it, such as the one that ends a
	// heredoc's opening line, runs nothing without the `cd`.
	let last = tokens.length - 1;
	while (last > end && operators.has(last) && [";", "\n"].includes(tokens[last])) {
		last -= 1;
	}

	const opening = walk.segments.find((segment) => segment.depth === 0);
	const target =
		opening === undefined ? undefined : resolveCdTarget(opening.wordsWithoutRedirects, opening.substitutions);
	const chained = tokens.every(
		(text, i) =>
			i <= end || i > last || !operators.has(i) || REDIRECTS.has(text) || ["&&", "|", "|&"].includes(text)
	);
	if (opening === undefined || typeof target !== "string" || !chained) {
		return null;
	}

	const base = path.resolve(cwd, target);
	// Values are tried against every placed directory, not only the last,
	// because a false match costs one extra read and a miss lets a write by.
	const bases = [base];
	let keepCwd = opening.redirects.some(
		({ op, target: file }) => file !== "/dev/null" && !(["<&", ">&"].includes(op) && /^(\d+|-)$/.test(file))
	);
	// `argv` is what the shell runs, so it catches moves `readCdMove` cannot
	// place: `FOO=1 cd <dir>`, `command -p cd`, and a sourced script.
	for (const segment of walk.segments.filter((segment) => segment !== opening)) {
		const move = readCdMove(segment.wordsWithoutRedirects, segment.substitutions, "posix");
		const head = path.basename(segment.argv[0] ?? "");
		const changesDirectory =
			move !== null || ["cd", "pushd", "popd", ".", "source"].includes(head) || segment.words.includes("popd");
		const placed =
			move !== null &&
			segment.depth === 0 &&
			move.targets.length === 1 &&
			!checkSegmentInPipeline(segment, walk.segments);
		keepCwd ||= (changesDirectory && !placed) || checkStepCanReachCwd(segment, bases, cwd);
		if (placed) {
			bases.push(path.resolve(bases[bases.length - 1], move.targets[0]));
		}
	}

	return { base, keepCwd };
}

/**
 * True when `segment` is one side of a pipeline (`|` or `|&`).
 *
 * A `cd` there is a move the hook cannot place: bash runs every side of a
 * pipeline in a subshell, while zsh runs the last side in the current shell,
 * so whether the directory changed depends on the shell and the position.
 *
 * @param {{ pipedFrom: unknown }} segment
 * @param {{ pipedFrom: unknown }[]} segments
 * @returns {boolean}
 */
function checkSegmentInPipeline(segment, segments) {
	return segment.pipedFrom !== null || segments.some((other) => other.pipedFrom === segment);
}

/**
 * True when a step after a leading `cd <base> &&` can run in `cwd`, or a
 * directory above it, by a route other than a shell `cd` the walk places.
 *
 * Each check stands for a way back the walk does not follow: an expansion
 * (`"$OLDPWD"`, `${X:-cd} -`) or a brace or glob command word (`{cd,-}`),
 * which the shell rewrites before it runs; a `trap`, whose action runs later
 * in the same shell; inline code that moves itself or a child it starts
 * (`node -e`, `python -c`, an interpreter's heredoc), found by the words such
 * a move needs; and a directory value (`env -C`, `git -C`, `--work-tree=`,
 * `GIT_WORK_TREE=`, or a path inside inline code), found by where it resolves
 * from any of `bases`, the leading `cd` target and each placed `cd` after it.
 * A value that exists is compared by realpath, so a symlink to `cwd` or above
 * it counts. One that doesn't exist is compared as spelled.
 *
 * @param {{ words: string[], argv: string[], assignments: string[], stdinTexts: string[] }} segment
 * @param {string[]} bases
 * @param {string} cwd
 * @returns {boolean}
 */
function checkStepCanReachCwd(segment, bases, cwd) {
	const heads = [segment.words[0] ?? "", segment.argv[0] ?? ""];
	const args = segment.words.slice(1);
	const texts = [...args, ...segment.stdinTexts];
	if (
		[...heads, ...texts].some((text) => /[$`]/.test(text)) ||
		heads.some((word) => /[{*?[]/.test(word) && !["{", "[", "[["].includes(word)) ||
		heads.some((word) => path.basename(word) === "trap") ||
		texts.some((text) => /\b(?:cd|pushd|popd|f?chdir|cwd|OLDPWD)\b/i.test(text))
	) {
		return true;
	}

	const realCwd = readExistingRealpath(cwd) ?? cwd;
	const values = readValueCandidates([...segment.words, ...segment.assignments, ...segment.stdinTexts]);

	return values.some((value) =>
		bases.some((base) => {
			// `resolveDir` reads `~user` as null, and the shell expands it to a
			// home the gate can't place, which can hold the session checkout.
			const resolved = resolveDir(value, base);
			if (resolved === null) {
				return value.startsWith("~");
			}

			const real = readExistingRealpath(resolved);
			const relative = real === null ? path.relative(resolved, cwd) : path.relative(real, realCwd);
			return relative.split(path.sep)[0] !== ".." && !path.isAbsolute(relative);
		})
	);
}

/**
 * Every value a list of words or texts could name a directory by: each text,
 * each piece of it between quotes, whitespace, and punctuation, and each
 * reading `readDirectoryValues` gives of those. Inline code names a directory
 * inside a string or a list, as in `execFileSync("git", ["-C", "../A"])`, so
 * the pieces count as well as the whole.
 *
 * @param {string[]} texts
 * @returns {string[]}
 */
function readValueCandidates(texts) {
	return texts
		.flatMap((text) => [text, ...text.split(/[\s"'`,;()[\]{}]+/)])
		.flatMap((piece) => readDirectoryValues(piece));
}

/**
 * The realpath of `target`, or `null` when nothing exists there.
 *
 * @param {string} target
 * @returns {string | null}
 */
function readExistingRealpath(target) {
	try {
		return realpathSync.native(target);
	} catch {
		return null;
	}
}

/**
 * Every reading of a word that could name a directory: the word itself, the
 * value after its first `=`, and the tail after each letter of a short-flag
 * word, because `-C<dir>` and `-xzC<dir>` attach the value. Values come back as written,
 * for `resolveDir` to read.
 *
 * @param {string} word
 * @returns {string[]}
 */
function readDirectoryValues(word) {
	const values = [word];
	if (word.includes("=")) {
		values.push(word.slice(word.indexOf("=") + 1));
	}

	if (/^-[^-]/.test(word)) {
		for (let i = 1; i < word.length && /[A-Za-z]/.test(word[i]); i += 1) {
			values.push(word.slice(i + 1));
		}
	}

	return values.filter((value) => value.length > 0);
}

/**
 * The tokens of `unproven` that `readArgumentsAfterCd` does not place:
 * heredoc and here-string text, and the substitutions the walk lists before
 * the first top-level segment. Command words stay out, as they do there.
 *
 * @param {string} command
 * @param {string[]} unproven
 * @returns {string[]}
 */
function listUnplacedTokens(command, unproven) {
	const { segments } = walkCommand(command);
	const opening = segments.findIndex((segment) => segment.depth === 0);
	const texts = segments.flatMap(({ stdinTexts, words, redirects }, i) => [
		...stdinTexts,
		...(i < opening ? [...words.slice(1), ...redirects.map((redirect) => redirect.target)] : []),
	]);
	const unplaced = new Set(texts.flatMap((text) => scanPathShapedTokens(text)));

	return unproven.filter((token) => unplaced.has(token));
}

/**
 * A shell command's candidate paths: every path-shaped token it names that a
 * proof of read-only-ness does not clear. Tokens resolve against the command's
 * own working directory, the same way `resolveTargets` resolves a shell read.
 * Arguments after a literal `cd` also resolve against the directory it moved
 * to (`resolveArgumentsAfterCd`). Without that, `cd scripts && tee
 * hooks/x.mjs` resolves its target to `hooks/x.mjs`, which no route matches.
 *
 * A command that opens with `cd <dir> &&` and can run nothing without it reads
 * only under `<dir>` (`resolveLeadingCdBase`), so `cd <worktree> && tee x`
 * names that worktree's doc copies, not the session checkout's.
 * A later step that can go back to `cwd` adds the `cwd` reading beside it.
 * Each existing directory the command names as a value is one more base
 * (`readValueDirectories`), and every segment's arguments also resolve under
 * it, so `git -C src checkout -- index.ts` gates on `src/index.ts`, with or
 * without a leading `cd`.
 *
 * A PowerShell command skips the proof and the heredoc cut, both of which
 * read POSIX syntax, so every path-shaped token it names is a candidate. The
 * `cd` additions, read in the call's dialect, only add candidates, so they
 * can never clear one. `overflow` is true when a command's moves pass
 * `MAX_CD_DIRECTORIES` or its directory values pass `MAX_VALUE_READINGS` or
 * `MAX_VALUE_PATHS`, and the caller denies on it.
 *
 * @param {string} cwd
 * @param {{ command: string, dialect: "posix" | "powershell" } | null} call
 * @returns {{ paths: string[], overflow: boolean }}
 */
function resolveShellCandidatePaths(cwd, call) {
	if (call === null) {
		return { paths: [], overflow: false };
	}

	const normalized = normalizeShellSeparators(call.command);
	const unproven =
		call.dialect === "powershell"
			? scanPathShapedTokens(normalized)
			: parseUnprovenShellPaths(call.command);
	if (unproven.length === 0) {
		return { paths: [], overflow: false };
	}

	// The separator rewrite turns `\cd` into `/cd` and `c\d` into `c/d`, both
	// of which the shell runs as `cd`, so a command holding a `\` is not placed.
	const placeable = call.dialect === "posix" && !call.command.includes("\\");
	const afterCd = readArgumentsAfterCd(normalized, cwd, call.dialect, placeable);
	const leading = placeable ? resolveLeadingCdBase(normalized, cwd) : null;
	const cwdPaths = leading === null || leading.keepCwd ? unproven.map((target) => path.resolve(cwd, target)) : [];
	const basePaths =
		leading === null
			? []
			: listUnplacedTokens(normalized, unproven).map((target) => path.resolve(leading.base, target));
	const ownPaths = [...cwdPaths, ...basePaths];

	return {
		paths: [...new Set([...ownPaths, ...afterCd.paths])],
		overflow: afterCd.overflow,
	};
}

/**
 * `PostCompact` arm — deletes the session's state file so docs re-announce
 * and re-gate after compaction. The file sits in the state directory
 * `resolveRouteStateDir` names, the git common dir every worktree of the
 * repo shares, so one reset clears the session's credit in all of them.
 * The sweep also covers `<root>/.prism`, where a hook process whose git
 * lookup failed kept its state, so credit a fallback process saved does not
 * outlive the reset. A reset whose own lookup fails sees only `.prism`, and
 * leaves the common-dir file to the 24-hour sweep.
 * Compaction can drop the conversation
 * history that made a doc "read"; leaving the state intact would silence
 * that doc permanently. Fires on `PostCompact`, not `PreCompact` — before
 * the drop, the tail of the pre-compaction conversation can still re-credit
 * what is about to be deleted, so acting before the drop would erase state
 * a moment before the conversation re-populates it.
 *
 * With no session id in the payload: a no-op, one stderr line, exit 0.
 * There is deliberately no age sweep here — `saveRouteState` in
 * `architect-route.mjs` owns orphan-state hygiene, and a
 * second age constant in a second file would be a second source of truth
 * for the same concern.
 *
 * @param {string} rawStdin
 * @returns {Promise<void>}
 */
export async function runPostCompactArm(rawStdin) {
	if (process.env.PRISM_HOOK_DISABLE === "1") {
		return;
	}

	try {
		const payload = JSON.parse(rawStdin);
		const sessionId = payload.session_id ?? payload.conversation_id ?? null;
		if (!sessionId) {
			process.stderr.write("architect-route: PostCompact with no session id — no-op\n");
			return;
		}

		const cwd = payload.cwd ?? process.cwd();
		const repoRoot = (await findRepoRoot(cwd)) ?? cwd;

		const fs = await import("node:fs/promises");
		const safeSessionId = sessionId.replace(/[^a-zA-Z0-9._-]/g, "_");
		const stateDirs = [
			...new Set([await resolveRouteStateDir(repoRoot), path.join(repoRoot, ".prism")]),
		];

		// Subagents of this session hold their own state files, named with the
		// session id as prefix and their agent id after it, so the reset that
		// follows a compaction has to sweep the whole prefix rather than the
		// one exact name — a child file left behind would keep suppressing
		// announcements the compacted context no longer holds.
		//
		// The trailing dot is what keeps the sweep inside this session: a bare
		// prefix test also matches a sibling whose id merely starts with this
		// one, and resetting a live unrelated session re-announces every doc
		// it had already delivered. Both `<session>.json` and
		// `<session>.<agent>.json` clear the dotted form.
		const prefix = `architect-route-state.${safeSessionId}.`;
		for (const stateDir of stateDirs) {
			const entries = await fs.readdir(stateDir).catch(() => []);
			await Promise.all(
				entries
					.filter((name) => name.startsWith(prefix) && name.endsWith(".json"))
					.map((name) => fs.rm(path.join(stateDir, name), { force: true }))
			);
		}
	} catch (error) {
		process.stderr.write(
			`architect-route PostCompact reset failed: ${error instanceof Error ? error.message : String(error)}\n`
		);
	}
}

/** Parses the `--tool=<name>` argv flag naming which `HARNESSES` row this process runs as.
 * @param {string[]} argv
 * @returns {string | undefined}
 */
function parseToolFlag(argv) {
	for (const arg of argv) {
		const match = /^--tool=(.+)$/.exec(arg);
		if (match) {
			return match[1];
		}
	}
	return undefined;
}

/**
 * Resolves argv's `--tool=<name>` flag to a `HARNESSES` row, or `null` when
 * the flag is absent or names a row that doesn't exist — the fail-open case
 * `main()` below exits 0 on without calling either arm at all. Separated
 * out from `main()` so this resolution is directly testable without
 * spawning a process or feeding it real stdin.
 *
 * @param {string[]} argv
 * @returns {{tool: string, spec: import("./harnesses.mjs").HarnessSpec} | null}
 */
export function resolveHarnessFromArgv(argv) {
	const tool = parseToolFlag(argv);
	const spec = tool ? HARNESSES[tool] : undefined;
	return tool && spec ? { tool, spec } : null;
}

/**
 * The kill switch checked before stdin is even parsed — the first statement
 * in this module's entry path. `PRISM_HOOK_DISABLE=1` makes the hook stay
 * registered and fire, but produce no output and exit 0.
 *
 * Every path sets `process.exitCode` rather than calling `process.exit()`
 * directly and returns — `process.exit()` does not guarantee pending
 * asynchronous `stdout` writes are flushed before the process tears down.
 * Setting `exitCode` and returning lets Node drain the write queue before
 * exiting on its own.
 */
async function main() {
	if (process.env.PRISM_HOOK_DISABLE === "1") {
		process.exitCode = 0;
		return;
	}

	const resolved = resolveHarnessFromArgv(process.argv.slice(2));
	if (resolved === null) {
		process.exitCode = 0;
		return;
	}
	const { tool, spec } = resolved;

	let rawStdin = "";
	try {
		rawStdin = await readStdin();
	} catch {
		process.exitCode = 0;
		return;
	}

	const argv = process.argv.slice(2);
	const eventName = parseEventFlag(argv);
	if (eventName !== undefined && HAND_OFF_EVENTS.has(eventName)) {
		const handed = handOffToWorktreeCopy(argv, rawStdin);
		if (handed !== null) {
			process.stdout.write(handed);
			// Main's reset also runs, because a branch copy from before route
			// state moved to the git common dir resets only its own `.prism/`,
			// which would leave main's read credit standing. The reset prints
			// nothing, so the child's output still stands alone.
			if (eventName === "PostCompact") {
				await runPostCompactArm(rawStdin);
			}
			process.exitCode = 0;
			return;
		}
	}

	if (eventName === "PostCompact") {
		await runPostCompactArm(rawStdin);
		process.exitCode = 0;
		return;
	}

	let output;

	if (eventName === "PreCompact") {
		output = await runPreCompactArm(rawStdin);
	} else if (eventName === "SessionStart") {
		const sessionStartTexts = [
			await runSessionStartArm(rawStdin),
			runSessionStartInstall(rawStdin),
		].filter((text) => text !== null);
		output = sessionStartTexts.length > 0 ? sessionStartTexts.join("\n") : null;
	} else if (eventName === "PreToolUse") {
		output = await runPreToolUseArm(tool, spec, rawStdin);
		if (output === null) {
			const reason = judgeWorktreeCopy({
				self: SELF,
				cwd: readPayloadCwd(rawStdin),
				argv,
				stdin: rawStdin,
				deadlineMs: UNTIMED_GATE_DEADLINE_MS,
			});
			const envelope = reason === null ? null : spec.emitDeny(reason);
			if (envelope !== null) {
				output = JSON.stringify(envelope);
			}
		}
	} else {
		// The worktree's copy runs first: main's arm marks every doc it names
		// as announced in the state both copies share, so run second, the
		// child would find nothing left to say.
		const childText = readWorktreeAnnouncement(argv, rawStdin);
		output = await runPostToolUseArm(tool, spec, rawStdin);
		if (childText !== null) {
			output = JSON.stringify(spec.emitNag(childText));
		}
	}
	if (output !== null) {
		process.stdout.write(output);
	}
	process.exitCode = 0;
}

/**
 * Runs the worktree's copy alone on a compaction or session-start event and
 * returns its stdout, or null when there is no copy or it did not run
 * cleanly.
 *
 * Null sends the event to this copy's own arm, so a broken branch copy still
 * gets the compaction note and the git hooks installer. On `PostCompact` the
 * caller runs this copy's silent reset after a hand-off too.
 *
 * @param {string[]} argv
 * @param {string} rawStdin
 * @returns {string | null}
 */
function handOffToWorktreeCopy(argv, rawStdin) {
	if (isUnionChild()) {
		return null;
	}

	const copy = findWorktreeCopy(SELF, readPayloadCwd(rawStdin));
	if (copy === null) {
		return null;
	}

	const result = runWorktreeCopy(copy, {
		self: SELF,
		argv,
		stdin: rawStdin,
		deadlineMs: UNTIMED_GATE_DEADLINE_MS,
	});
	if (!result.ok) {
		return null;
	}
	if (result.status !== 0) {
		process.stderr.write(
			`worktree union: ${copy}: exited ${result.status}, so this copy's own arm answered\n`
		);
		return null;
	}

	return result.stdout;
}

/**
 * Returns the worktree copy's `PostToolUse` announcement text, or null.
 *
 * A copy whose text never names the union module predates the child flag, so
 * as a child it would save read credit by its own rules into the state main's
 * write gate reads. It is skipped, and main's own announcement stands.
 *
 * @param {string[]} argv
 * @param {string} rawStdin
 * @returns {string | null}
 */
function readWorktreeAnnouncement(argv, rawStdin) {
	if (isUnionChild()) {
		return null;
	}

	const copy = findWorktreeCopy(SELF, readPayloadCwd(rawStdin));
	if (copy === null || !namesUnionModule(copy)) {
		return null;
	}

	const result = runWorktreeCopy(copy, {
		self: SELF,
		argv,
		stdin: rawStdin,
		deadlineMs: UNTIMED_GATE_DEADLINE_MS,
	});
	if (!result.ok) {
		return null;
	}

	const text = readChildAnnouncement(result.stdout);
	if (text === null && (result.stdout.trim() !== "" || result.status !== 0)) {
		const what =
			result.status === 0
				? "printed output that is not an announcement, so it was dropped"
				: `exited ${result.status} without an announcement`;
		process.stderr.write(`worktree union: ${copy}: ${what}\n`);
	}

	return text;
}

/**
 * @param {string} copy
 * @returns {boolean}
 */
function namesUnionModule(copy) {
	try {
		return readFileSync(copy, "utf8").includes("lib/worktree-union.mjs");
	} catch {
		return false;
	}
}

/**
 * The directory a payload names, read the way the arms read it: its `cwd`,
 * or this process's own directory when the payload names none.
 *
 * @param {string} rawStdin
 * @returns {string | undefined}
 */
function readPayloadCwd(rawStdin) {
	try {
		const payload = JSON.parse(rawStdin);
		return typeof payload?.cwd === "string" ? payload.cwd : process.cwd();
	} catch {
		return undefined;
	}
}

/** Parses an optional `--event=<name>` argv flag selecting the arm; absent means `PostToolUse`.
 * @param {string[]} argv
 * @returns {string | undefined}
 */
export function parseEventFlag(argv) {
	for (const arg of argv) {
		const match = /^--event=(.+)$/.exec(arg);
		if (match) {
			return match[1];
		}
	}
	return undefined;
}

/** Reads the whole of `process.stdin` as UTF-8 text.
 * @returns {Promise<string>}
 */
export function readStdin() {
	return new Promise((resolve, reject) => {
		let data = "";
		process.stdin.setEncoding("utf8");
		process.stdin.on("data", (chunk) => {
			data += chunk;
		});
		process.stdin.on("end", () => resolve(data));
		process.stdin.on("error", reject);
	});
}

/**
 * Only runs `main()` — which blocks on stdin — when this file is the process
 * entry point. Without this guard, `hook-gate.test.ts` importing
 * `runPostToolUseArm`/`runPostCompactArm` from this module also runs
 * `main()` at import time, which waits on a `process.stdin` that never ends
 * in a test process — hanging the whole suite rather than failing a single
 * test.
 *
 * Node loads the module from its realpath, so `argv[1]` is resolved through
 * symlinks too. Compared as spelled, a hook started through a symlinked
 * directory, such as macOS's `/var` → `/private/var`, would skip `main()` and
 * allow every call.
 */
const isEntryPoint =
	process.argv[1] !== undefined &&
	fileURLToPath(import.meta.url) === realpathSync(process.argv[1]);

if (isEntryPoint) {
	// The file's own contract is that every failure writes nothing and exits 0.
	// `main` awaits `process.stdout.write`, which rejects on a closed pipe, and
	// an unhandled rejection would exit 1 with a stack trace instead.
	main().catch(() => {
		process.exitCode = 0;
	});
}
