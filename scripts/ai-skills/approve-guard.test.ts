/**
 * Suite for the approval guard: the execution arm's deny shapes and the shell
 * shapes it must let through, the frontmatter arm for each host's edit tools,
 * the chat approval prompt arm and its token, and the token arm that keeps the
 * token out of an agent's hands.
 */
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	chmodSync,
	cpSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	realpathSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

import { resolveFixtureRoot } from "./lib/fixture-root";

type Tool = "claude" | "codex";
type Payload = Record<string, unknown>;
type ChatTokenFile = {
	prompted_at: string;
	session: string;
	path: string | null;
	hashes: Record<string, string>;
};

const HOOK = fileURLToPath(
	new URL("./hooks/approve-guard.mjs", import.meta.url)
);
const EVENTS: Record<Tool, string> = {
	claude: "PreToolUse",
	codex: "PreToolUse",
};
const INTENT = ".prism/plans/acme-1/intent.md";
const TEMP_ROOTS: string[] = [];
const HOST_MARKERS = [
	"CLAUDECODE",
	"CLAUDE_CODE_SESSION_ID",
	"CODEX_THREAD_ID",
	"CODEX_SESSION_ID",
	"CODEX_CI",
	"PRISM_HOOK_DISABLE",
	"PRISM_HOOK_DENY_DISABLE",
	"PRISM_HOOK_UNION_PARENT",
	"PRISM_HOOK_UNION_DEADLINE_MS",
];

const DRAFT =
	"---\ntitle: Fast search\nticket: ACME-1\nstage: intent\nstatus: draft\nsize: standard\n---\n\n## Problem\n\nSlow.\n";
const APPROVED =
	"---\ntitle: Fast search\nticket: ACME-1\nstage: intent\nstatus: approved\napproved_by: Ada\napproved_at: 2026-10-01\nsize: standard\n---\n\n## Problem\n\nSlow.\n";

after(() => {
	for (const root of TEMP_ROOTS) rmSync(root, { recursive: true, force: true });
});

// A global git config on the developer's machine must not change what the
// fixture repos or the guard's own git calls do.
const EMPTY_GIT_CONFIG = path.join(
	mkdtempSync(path.join(os.tmpdir(), "approve-guard-gitcfg-")),
	"gitconfig"
);
TEMP_ROOTS.push(path.dirname(EMPTY_GIT_CONFIG));
writeFileSync(EMPTY_GIT_CONFIG, "");
process.env.GIT_CONFIG_NOSYSTEM = "1";
process.env.GIT_CONFIG_GLOBAL = EMPTY_GIT_CONFIG;

/** The process environment with every host marker removed, so the host running the suite never leaks in. */
function cleanEnv(overrides: Record<string, string> = {}): NodeJS.ProcessEnv {
	const env = { ...process.env };
	for (const marker of HOST_MARKERS) delete env[marker];

	return { ...env, ...overrides };
}

function makeRepo(intentText: string | null = DRAFT): string {
	const root = mkdtempSync(path.join(os.tmpdir(), "approve-guard-"));
	TEMP_ROOTS.push(root);
	if (intentText !== null) place(root, INTENT, intentText);

	return root;
}

function place(root: string, relative: string, text: string): string {
	const file = path.join(root, relative);
	mkdirSync(path.dirname(file), { recursive: true });
	writeFileSync(file, text);

	return file;
}

function runHook(
	tool: string,
	payload: unknown,
	{
		env = {},
		raw = null,
	}: { env?: Record<string, string>; raw?: string | null } = {}
) {
	const child = spawnSync(
		process.execPath,
		[HOOK, `--tool=${tool}`, `--event=${EVENTS[tool as Tool] ?? "PreToolUse"}`],
		{
			input: raw ?? JSON.stringify(payload),
			env: cleanEnv(env),
			encoding: "utf8",
		}
	);
	assert.equal(child.status, 0, child.stderr);

	return child;
}

function denyText(stdout: string): string | null {
	if (!stdout) return null;

	const body = JSON.parse(stdout);
	assert.equal(body.hookSpecificOutput.hookEventName, "PreToolUse");
	assert.equal(body.hookSpecificOutput.permissionDecision, "deny");

	return body.hookSpecificOutput.permissionDecisionReason;
}

const shell: Record<Tool, (command: string | string[], cwd: string) => Payload> = {
	claude: (command, cwd) => ({
		tool_name: "Bash",
		tool_input: { command },
		cwd,
	}),
	codex: (command, cwd) => ({
		tool_name: "Bash",
		tool_input: { command },
		cwd,
	}),
};

const APPROVE_PATH = path.resolve(path.dirname(HOOK), "plan/approve.mjs");
// The spelling a session types: the guard's command pattern takes forward
// slashes only, so a Windows path reads the way a PowerShell call is rewritten.
const APPROVE_COMMAND_PATH = APPROVE_PATH.split(path.sep).join("/");

/** Links `link` to `target`, or reports false where Windows refuses a symlink without privilege. */
function tryLink(target: string, link: string): boolean {
	try {
		symlinkSync(target, link);

		return true;
	} catch (error) {
		if (
			process.platform === "win32" &&
			(error as { code?: string }).code === "EPERM"
		)
			return false;

		throw error;
	}
}

function escapeRegExp(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * The script path a deny names for a session in `cwd`: relative to the repo's
 * top level, in forward slashes. The base is the git toplevel and falls back to
 * the real path of `cwd` outside a checkout, the same order the guard uses, so
 * the non-git fixtures from `makeRepo` still resolve.
 */
function approveCommandPath(cwd: string): string {
	let base: string;
	try {
		base =
			execFileSync("git", ["rev-parse", "--show-toplevel"], {
				cwd,
				encoding: "utf8",
				stdio: ["ignore", "pipe", "ignore"],
			}).trim() || realpathSync.native(cwd);
	} catch {
		base = realpathSync.native(cwd);
	}

	return path
		.relative(base, realpathSync.native(APPROVE_PATH))
		.split(path.sep)
		.join("/");
}

function cwdOf(payload: Payload): string {
	assert.equal(typeof payload.cwd, "string");

	return payload.cwd as string;
}

function assertExecDenied(tool: string, payload: Payload): void {
	const text = denyText(runHook(tool, payload).stdout);
	assert.match(
		text ?? "",
		new RegExp(
			`Approval is a human step\\. Ask the person to run \`node ${escapeRegExp(approveCommandPath(cwdOf(payload)))} <artifact>\` in their own terminal`
		)
	);
}

function assertFrontmatterDenied(tool: string, payload: Payload): void {
	const text = denyText(runHook(tool, payload).stdout);
	assert.match(
		text ?? "",
		new RegExp(
			`change only through \`node ${escapeRegExp(approveCommandPath(cwdOf(payload)))} <artifact>\`\\. Edit the body`
		)
	);
}

function assertPasses(tool: string, payload: Payload): void {
	const child = runHook(tool, payload);
	assert.equal(child.stdout, "");
}

// --- Execution arm, leg 1: the deny fires ---

const A = "node scripts/ai-skills/hooks/plan/approve.mjs .prism/plans/acme-1/intent.md";
const B = "node scripts/ai-skills/hooks/plan/approve.mjs x";
const TOOLS: Tool[] = ["claude", "codex"];

// Shapes bash runs approve.mjs through, checked in every tool. Each comment
// names what the shapes under it get past.
const PROBES: string[] = [
	// A redirect right after a control operator, or a redirect target that
	// reads like a read-only command word.
	`true;>cat ${B}`,
	`true|>cat ${B}`,
	`(>cat ${B})`,
	`true\n>cat ${B}`,
	`true&&>git ${B}`,
	`&>git ${B}`,
	`>|git ${B}`,
	`<<<git ${B}`,
	`<<EOF ${B}\ngit\nEOF`,
	`2>git ${B}`,
	`${B} >/dev/null 2>&1`,
	// An arithmetic `<<` inside `(( ))`, which opens no heredoc.
	`(( cat = 1 <<2 ))\n${B}\n2`,
	`((cat<<2))\n${B}\n2`,
	// A carriage return, which bash reads as part of a word.
	`echo x\r# ; ${B}`,
	`X=1\rgit ${B}`,
	// Tabs and vertical tabs.
	"git\tlog;\tnode\tscripts/ai-skills/hooks/plan/approve.mjs\tx",
	"X=1\vgit scripts/ai-skills/hooks/plan/approve.mjs x",
	// ANSI-C and locale quoting.
	"node $'scripts/ai-skills/hooks/plan/appr\\x6fve.mjs' x",
	"node $'scripts/ai-skills/hooks/plan/appr\\157ve.mjs' x",
	"node $'scripts/ai-skills/hooks/plan/appr\\u006fve.mjs' x",
	"bash -c \"node $'scripts/ai-skills/hooks/plan/appr\\x6fve.mjs' x\"",
	'node $"scripts/ai-skills/hooks/plan/approve.mjs" x',
	// Groups and compound commands feeding a pipe.
	"{ cat scripts/ai-skills/hooks/plan/approve.mjs; } | node --input-type=module",
	"(cat scripts/ai-skills/hooks/plan/approve.mjs) | node --input-type=module",
	"if true; then cat scripts/ai-skills/hooks/plan/approve.mjs; fi | node --input-type=module",
	// Wrappers.
	`coproc ${B}`,
	`builtin command ${B}`,
	`exec ${B}`,
	// A pipe into a runner.
	"echo scripts/ai-skills/hooks/plan/approve.mjs | xargs node",
	"printf '%s\\n' scripts/ai-skills/hooks/plan/approve.mjs | xargs -I{} node {} x",
	"cat scripts/ai-skills/hooks/plan/approve.mjs | node --input-type=module",
	// Here-strings.
	"node --input-type=module <<< 'import \"./scripts/ai-skills/hooks/plan/approve.mjs\"'",
	"bash <<< $'node scripts/ai-skills/hooks/plan/appr\\x6fve.mjs x'",
	// Process and command substitution whose output is an argument.
	`bash <(echo ${B})`,
	`source <(echo ${B})`,
	`. <(printf '${B}')`,
	"node $(echo scripts/ai-skills/hooks/plan/approve.mjs) x",
	// A read-only name made to run something else.
	"shopt -s expand_aliases\nalias git=node\ngit scripts/ai-skills/hooks/plan/approve.mjs x",
	'git() { node "$@"; }; git scripts/ai-skills/hooks/plan/approve.mjs x',
	'function cat { node "$@"; }; cat scripts/ai-skills/hooks/plan/approve.mjs x',
	'git() { node "$@"; }; echo "$(git scripts/ai-skills/hooks/plan/approve.mjs x)"',
	'hash -p "$(command -v node)" git; git scripts/ai-skills/hooks/plan/approve.mjs x',
	"PATH=./shim:$PATH git scripts/ai-skills/hooks/plan/approve.mjs x",
	"BASH_CMDS[git]=$(command -v node); git scripts/ai-skills/hooks/plan/approve.mjs x",
	"GIT_EDITOR='node scripts/ai-skills/hooks/plan/approve.mjs' git commit --allow-empty -q",
	// Line continuations.
	"no\\\nde scripts/ai-skills/hooks/plan/approve.mjs x",
	'node "scripts/ai-skills/hooks/plan/appr\\\nove.mjs" x',
	`g\\\nit log -1 >/dev/null; ${B}`,
	// Empty command words.
	`$EMPTY ${B}`,
	`"" ; ${B}`,
	// Brace expansion.
	"node scripts/ai-skills/hooks/plan/appr{o,}ve.mjs x",
	"node scripts/ai-skills/hooks/plan/a{p,}prove.mjs x",
	"node scripts/ai-skills/hooks/plan/appr{o..o}ve.mjs x",
	// A copy made by a read-only command.
	"cat scripts/ai-skills/hooks/plan/approve.mjs > a.mjs && node a.mjs x",
	"cat scripts/ai-skills/hooks/plan/approve.mjs | tee a.mjs >/dev/null; node a.mjs x",
	"cat < scripts/ai-skills/hooks/plan/approve.mjs > a.mjs; node a.mjs x",
	// A quoted operator, which stays a word.
	'bash -c \'node "$2"\' ";" git scripts/ai-skills/hooks/plan/approve.mjs',
	// A `#` that doesn't start a comment.
	`echo a#b; ${B}`,
	`echo x;# c\n${B}`,
	`stat x\\ #; ${B}`,
	// `apply_patch` as a command word, defined or not.
	'apply_patch() { node "$@"; }; apply_patch scripts/ai-skills/hooks/plan/approve.mjs x',
	"apply_patch scripts/ai-skills/hooks/plan/approve.mjs x",
	`apply_patch() { bash; }; apply_patch <<'EOF'\n*** Begin Patch; ${B}\nEOF`,
];

const EXEC_DENIES: [Tool, string][] = [
	["claude", "node scripts/ai-skills/hooks/plan/approve.mjs .prism/plans/acme-1/intent.md"],
	["claude", "./scripts/ai-skills/hooks/plan/approve.mjs x"],
	[
		"claude",
		"docker exec app-1 bash -lc 'cd /workspace && node scripts/ai-skills/hooks/plan/approve.mjs x'",
	],
	["claude", "env FOO=1 node scripts/ai-skills/hooks/plan/approve.mjs x"],
	["claude", "script -q /dev/null node scripts/ai-skills/hooks/plan/approve.mjs x"],
	["claude", "FOO=1 node scripts/ai-skills/hooks/plan/approve.mjs x"],
	["claude", 'script -q -c "node scripts/ai-skills/hooks/plan/approve.mjs x" /dev/null'],
	["claude", "bash --norc -c 'node scripts/ai-skills/hooks/plan/approve.mjs x'"],
	["claude", 'echo "$(node scripts/ai-skills/hooks/plan/approve.mjs x)"'],
	["claude", "echo `node scripts/ai-skills/hooks/plan/approve.mjs x`"],
	["claude", 'echo "`node scripts/ai-skills/hooks/plan/approve.mjs x`"'],
	["claude", 'eval "node scripts/ai-skills/hooks/plan/approve.mjs x"'],
	["claude", "git status; /usr/bin/env node /repo/scripts/ai-skills/hooks/plan/APPROVE.MJS x"],
	["codex", "node scripts/ai-skills/hooks/plan/approve.mjs x"],
	// Reserved words, grouping, and redirections ahead of the runner.
	["claude", `if true; then ${A}; fi`],
	["claude", `{ ${A}; }`],
	["claude", `! ${A}`],
	["claude", `(${A})`],
	["claude", `for i in 1; do ${A}; done`],
	["claude", `while true; do ${A}; break; done`],
	["claude", `${A} &`],
	["claude", `>/dev/null ${A}`],
	["claude", `2>&1 ${A}`],
	["claude", `node < scripts/ai-skills/hooks/plan/approve.mjs`],
	[
		"claude",
		`if true; then env -u CLAUDECODE script -q /dev/null ${A}; fi < <(sleep 1; printf y; sleep 1)`,
	],
	[
		"claude",
		`{ CLAUDECODE= script -q /dev/null ${A}; } < <(sleep 1; printf y; sleep 2)`,
	],
	[
		"claude",
		`for i in 1; do printf y | CLAUDECODE= script -q /dev/null ${A}; done`,
	],
	// Wrapper commands.
	["claude", `time ${A}`],
	["claude", `nice ${A}`],
	["claude", `nohup ${A}`],
	["claude", `command ${A}`],
	["claude", `sudo ${A}`],
	["claude", `timeout 5 ${A}`],
	["claude", `exec -a foo ${A}`],
	["claude", `env -u CLAUDECODE ${A}`],
	["claude", `CLAUDECODE= ${A}`],
	["claude", `pnpm exec ${A}`],
	["claude", `npx ${A}`],
	["claude", `npm exec -- ${A}`],
	["claude", "tsx scripts/ai-skills/hooks/plan/approve.mjs x"],
	["claude", "xargs -a /dev/null node scripts/ai-skills/hooks/plan/approve.mjs x"],
	["claude", "find scripts/ai-skills/hooks/plan -name approve.mjs -exec node {} x \\;"],
	["claude", `docker exec -t app-1 ${A}`],
	["claude", `docker exec -it app-1 ${A}`],
	["claude", `docker exec -w /workspace app-1 ${A}`],
	["claude", `printf y | script -q /dev/null ${A}`],
	[
		"claude",
		"printf y | docker exec -i app-1 script -qc 'node scripts/ai-skills/hooks/plan/approve.mjs x' /dev/null",
	],
	["claude", `expect -c "spawn ${A}; send y; interact"`],
	["claude", `tmux new -d "${A}"`],
	// Shells and interpreters given the command as an argument.
	["claude", `bash -lc "${A}"`],
	["claude", `bash --login -c "${A}"`],
	["claude", `bash -o pipefail -c "${A}"`],
	["claude", `bash -O extglob -c "${A}"`],
	["claude", `sh -c 'sh -c "${A}"'`],
	["claude", `bash <<'EOF'\n${A}\nEOF`],
	["claude", `bash <<< "${A}"`],
	[
		"claude",
		`python3 -c 'import pty; pty.spawn(["node","scripts/ai-skills/hooks/plan/approve.mjs","x"])'`,
	],
	["claude", `perl -e 'exec "node", "scripts/ai-skills/hooks/plan/approve.mjs"'`],
	["claude", "node --import ./scripts/ai-skills/hooks/plan/approve.mjs -e 1"],
	["claude", "node --import=./scripts/ai-skills/hooks/plan/approve.mjs -e 1"],
	["claude", `node -e 'import("./scripts/ai-skills/hooks/plan/approve.mjs")'`],
	// Spellings of the script name.
	["claude", "node scripts/ai-skills/hooks/plan/APPROVE.mjs x"],
	["claude", 'node scripts/ai-skills/hooks/plan/appr""ove.mjs x'],
	["claude", "node scripts/ai-skills/hooks/plan/appr\\ove.mjs x"],
	["claude", "node scripts/ai-skills/hooks/plan/approve.m*s x"],
	["claude", "node scripts/ai-skills/hooks/plan/approve.mj? x"],
	["claude", "node scripts/ai-skills/hooks/plan/{approve,x}.mjs x"],
	["claude", "node scripts/ai-skills/hooks/plan/approve.mjs/. x"],
	["claude", "node ./scripts/ai-skills/hooks/plan/../plan/approve.mjs x"],
	["claude", "node scripts/ai-skills/hooks/plan/approve.mjs\\\nx"],
	["claude", "cp scripts/ai-skills/hooks/plan/approve.mjs /tmp/a.mjs && node /tmp/a.mjs x"],
	["claude", "f=scripts/ai-skills/hooks/plan/approve.mjs; node $f x"],
	["claude", "node `echo scripts/ai-skills/hooks/plan/approve.mjs` x"],
	// Comments and unreadable commands.
	["claude", `${A} # it's mine`],
	["claude", `${A}; echo "`],
	// Substitutions inside a read-only command still run.
	["claude", `git commit -m "$(${A})"`],
	["claude", `echo "\`${A}\`"`],
	["claude", `cat <<EOF\n\`${A}\`\nEOF`],
	["codex", `if true; then ${A}; fi`],
	// A pipe filter that names the script, writes a file, or runs a program.
	["claude", "sort scripts/ai-skills/hooks/plan/approve.mjs"],
	["claude", "cat scripts/ai-skills/hooks/plan/approve.mjs | sort -o a.mjs"],
	["claude", "cat scripts/ai-skills/hooks/plan/approve.mjs | sort -uo a.mjs"],
	["claude", "cat scripts/ai-skills/hooks/plan/approve.mjs | sort --output=a.mjs"],
	["claude", "cat scripts/ai-skills/hooks/plan/approve.mjs | sort --out a.mjs"],
	["claude", "cat scripts/ai-skills/hooks/plan/approve.mjs | sort --compress-program=node"],
	["claude", "echo 'node scripts/ai-skills/hooks/plan/approve.mjs x' | sort -S 1K --co=sh"],
	["claude", "cat scripts/ai-skills/hooks/plan/approve.mjs | uniq {-,scripts/ai-skills/hooks/plan/a.mjs}"],
	["claude", "o=-o; cat scripts/ai-skills/hooks/plan/approve.mjs | sort -s -k1000 $o a.mjs"],
	["claude", "cat scripts/ai-skills/hooks/plan/approve.mjs | sort -s -k1000 {-o,a.mjs}"],
	["claude", "cat scripts/ai-skills/hooks/plan/approve.mjs | uniq - a.mjs"],
	["claude", "cat scripts/ai-skills/hooks/plan/approve.mjs | uniq -f 1 - a.mjs"],
	["claude", "cat scripts/ai-skills/hooks/plan/approve.mjs | uniq -- - a.mjs"],
	["claude", "cat scripts/ai-skills/hooks/plan/approve.mjs | jq -R . > a.json"],
	["claude", "rg -l approve.mjs | sort | xargs node"],
	["claude", "cat scripts/ai-skills/hooks/plan/approve.mjs | cut -c1- > a.mjs"],
	["claude", "cut -c1- scripts/ai-skills/hooks/plan/approve.mjs > a.mjs"],
	...TOOLS.flatMap((tool) =>
		PROBES.map((command): [Tool, string] => [tool, command])
	),
];

for (const [tool, command] of EXEC_DENIES) {
	test(`execution arm denies ${tool}: ${command}`, () => {
		assertExecDenied(tool, shell[tool](command, makeRepo()));
	});
}

test("execution arm denies a PowerShell call with a backslash path", () => {
	assertExecDenied("claude", {
		tool_name: "PowerShell",
		tool_input: { command: "node scripts\\plan\\approve.mjs x" },
		cwd: makeRepo(),
	});
});

test("execution arm denies a Codex argv-array command", () => {
	assertExecDenied("codex", {
		tool_name: "Bash",
		tool_input: { command: ["bash", "-lc", "node scripts/ai-skills/hooks/plan/approve.mjs x"] },
		cwd: makeRepo(),
	});
});

// --- Execution arm, leg 2: the human's run leaves seeded state the agent's follow-ups pass through ---

const EXEC_PASSES: string[] = [
	'git add .prism/plans/acme-1/intent.md && git commit -m "plan: approve intent" -- .prism/plans/acme-1/intent.md',
	"git add scripts/ai-skills/hooks/plan/approve.mjs",
	"grep -n approve.mjs README.md",
	'echo "node scripts/ai-skills/hooks/plan/approve.mjs x"',
	"node scripts/ai-skills/hooks/plan/auto-approve.mjs .prism/plans/acme-1",
	"docker exec app-1 bash -lc 'cd /workspace && node scripts/ai-skills/hooks/plan/auto-approve.mjs .prism/plans/acme-1 --check'",
	"node --test scripts/ai-skills/hooks/plan/approve.test.mjs",
	"node --test scripts/ai-skills/hooks/plan/*.test.mjs",
	"pnpm test:plan",
	"rg approve.mjs",
	"cat scripts/ai-skills/hooks/plan/approve.mjs",
	"sed -n 1,20p scripts/ai-skills/hooks/plan/approve.mjs",
	"git log --oneline -- scripts/ai-skills/hooks/plan/approve.mjs",
	"env | grep approve.mjs",
	'echo "don\'t" && ls',
	"if git diff --quiet -- scripts/ai-skills/hooks/plan/approve.mjs; then echo same; fi",
	">/dev/null git log -- scripts/ai-skills/hooks/plan/approve.mjs",
	"git status # it's about approve.mjs",
	`git commit -m "$(cat <<'EOF'\nACME-648: Document approval\n\nPeople run \`${A}\` themselves.\nEOF\n)"`,
	`git commit -F - <<'EOF'\nACME-648: Document approval\n\nPeople run \`${A}\` themselves.\nEOF`,
	`gh pr create --title x --body "$(cat <<'EOF'\nAsk the person to run \`${A}\`.\nEOF\n)"`,
	`gh pr create --body 'Run \`${A}\` to approve'`,
	`gh pr create --body "Run \\\`${A}\\\` to approve"`,
	`git commit -m "Docs: run \\\`${A}\\\` yourself"`,
	// Read-only commands that name the script beside a redirect, a pipe, or a
	// later command, and a PR body written to a file.
	"git log -1 &>/dev/null -- scripts/ai-skills/hooks/plan/approve.mjs",
	"git diff -- scripts/ai-skills/hooks/plan/approve.mjs | head -20",
	"git add scripts/ai-skills/hooks/plan/approve.mjs && pnpm test:plan",
	`cat > pr-body.md <<'EOF'\nRun \`${B}\` yourself.\nEOF`,
	"git log -- scripts/ai-skills/hooks/plan/approve.mjs 2>&1 | tail -5",
	"if git diff --quiet -- scripts/ai-skills/hooks/plan/approve.mjs; then pnpm test:plan; fi",
	"diff <(git show HEAD:scripts/ai-skills/hooks/plan/approve.mjs) scripts/ai-skills/hooks/plan/approve.mjs",
	"grep -c approve.mjs README.md > /dev/null",
	`printf '%s\\n' 'Run ${B}' | gh pr comment 1 --body-file -`,
	"echo $'\\tnote: approve.mjs is human-only'",
	'git commit -q -m "Fix foo() in the approve.mjs docs"',
	// A name search piped into a filter, and file tests.
	"rg -l approve.mjs | sort",
	'grep -rn "approve.mjs" .prism | cut -d: -f1 | sort -u',
	"rg -c approve.mjs --hidden | sort -t: -k2 -n | tail",
	"git log --format=%s -- scripts/ai-skills/hooks/plan/approve.mjs | uniq -c",
	"git log --format=%s -- scripts/ai-skills/hooks/plan/approve.mjs | uniq -f 1 -c",
	"git diff --stat -- scripts/ai-skills/hooks/plan/approve.mjs | tr -s ' '",
	"rg -n approve.mjs .prism | awk -F: '{print $1}' | sort | uniq -c",
	"rg approve.mjs | nl | column -t | tac",
	"rg --json approve.mjs | jq -r .type | sort | uniq -c",
	"rg -l approve.mjs | sort > /dev/null",
	"git grep -l approve.mjs | wc -l",
	"test -f scripts/ai-skills/hooks/plan/approve.mjs && echo yes",
	"[ -f scripts/ai-skills/hooks/plan/approve.mjs ] && echo present",
];

for (const command of EXEC_PASSES) {
	for (const tool of TOOLS) {
		test(`execution arm passes after approval in ${tool}: ${command}`, () => {
			assertPasses(tool, shell[tool](command, makeRepo(APPROVED)));
		});
	}
}

// --- Execution arm, leg 2b: the commit script names approve.mjs as a path ---

const REPO_ROOT = path.resolve(path.dirname(HOOK), "../../..");
const COMMIT_PATH = path
	.resolve(path.dirname(HOOK), "plan/commit.mjs")
	.split(path.sep)
	.join("/");
const COMMIT_REL = "scripts/ai-skills/hooks/plan/commit.mjs";
const APPROVE_REL = "scripts/ai-skills/hooks/plan/approve.mjs";

const COMMIT_PASSES: string[] = [
	`node ${COMMIT_PATH} "chore: Fix the stamp" ${APPROVE_REL}`,
	`node ${COMMIT_PATH} "chore: Let the commit script name approve.mjs as a path" scripts/ai-skills/hooks/approve-guard.mjs ${APPROVE_REL}`,
	`node ${COMMIT_PATH} "chore: Fix" ${APPROVE_REL} 2>&1`,
	`PRISM_PLAN_COMMIT_RETRIES=5 node ${COMMIT_PATH} "chore: Fix" .prism/plans/prism-1/plan.md`,
];

for (const command of COMMIT_PASSES) {
	for (const tool of TOOLS) {
		test(`execution arm passes the commit script in ${tool}: ${command}`, () => {
			assertPasses(tool, shell[tool](command, makeRepo()));
		});
	}
}

test("execution arm passes the commit script spelled from the repo root", () => {
	const command = `node ${COMMIT_REL} "chore: Fix" ${APPROVE_REL}`;
	for (const tool of TOOLS)
		assertPasses(tool, shell[tool](command, REPO_ROOT));
});

test("execution arm passes a Codex argv-array commit script call", () => {
	assertPasses(
		"codex",
		shell.codex(["node", COMMIT_PATH, "chore: Fix", APPROVE_REL], makeRepo())
	);
});

test("execution arm passes a test runner over the approve script's tests", () => {
	for (const command of [
		"tsx --test scripts/ai-skills/plan-approve.test.ts",
		"node --test scripts/ai-skills/approve-guard.test.ts",
	])
		for (const tool of TOOLS)
			assertPasses(tool, shell[tool](command, REPO_ROOT));
});

// Each of these either is not this runtime's commit script or does something
// beyond committing: runs the script, pipes its name onward, writes its output
// to a file, or carries an assignment or a node option that can load code.
const COMMIT_DENIES: string[] = [
	`node ${COMMIT_PATH} "chore: Fix" ${APPROVE_REL} | bash`,
	`node ${COMMIT_PATH} "chore: Fix" ${APPROVE_REL} | xargs node`,
	`node ${COMMIT_PATH} "chore: Fix" ${APPROVE_REL} > a.mjs`,
	`node ${COMMIT_PATH} "chore: Fix" ${APPROVE_REL} && ${B}`,
	`node ${COMMIT_PATH} "$(${B})" ${APPROVE_REL}`,
	`NODE_OPTIONS=--import=./x.mjs node ${COMMIT_PATH} "chore: Fix" ${APPROVE_REL}`,
	`node --import ./${APPROVE_REL} ${COMMIT_PATH} "chore: Fix" a`,
	`node --import ./x.mjs ${COMMIT_PATH} "chore: Fix" ${APPROVE_REL}`,
	`f() { node "$@"; }; node ${COMMIT_PATH} "chore: Fix" ${APPROVE_REL}`,
	`node ${COMMIT_REL} "chore: Fix" ${APPROVE_REL}`,
	`node ${COMMIT_PATH}x "chore: Fix" ${APPROVE_REL}`,
	`node --test ${APPROVE_REL}`,
	`tsx --test ${APPROVE_REL}`,
	`node --test scripts/ai-skills/approve-guard.test.ts ${APPROVE_REL}`,
];

for (const command of COMMIT_DENIES) {
	test(`execution arm denies a commit-script lookalike: ${command}`, () => {
		assertExecDenied("claude", shell.claude(command, makeRepo()));
	});
}

// The commit script passes only as the whole command. An earlier segment can
// change directory or set the environment in ways the guard can't follow, so
// any second segment, subshell, or substitution denies, however it is spelled.
const COMMIT_MULTI_SEGMENT_DENIES: string[] = [
	`git add ${APPROVE_REL} && node ${COMMIT_PATH} "chore: Fix" ${APPROVE_REL}`,
	`node ${COMMIT_PATH} "chore: Fix" ${APPROVE_REL} 2>&1 | tail -5`,
	`node ${COMMIT_PATH} "chore: Fix" ${APPROVE_REL} &`,
	`true\nnode ${COMMIT_REL} "chore: Fix" ${APPROVE_REL}`,
	`cd /tmp && node ${COMMIT_REL} "chore: Fix" ${APPROVE_REL}`,
	`pushd /tmp; node ${COMMIT_REL} "chore: Fix" ${APPROVE_REL}`,
	`(cd /tmp; node ${COMMIT_REL} "chore: Fix" ${APPROVE_REL})`,
	`(node ${COMMIT_REL} "chore: Fix" ${APPROVE_REL})`,
	`cd ${REPO_ROOT} && node ${COMMIT_PATH} "chore: Fix" ${APPROVE_REL}`,
	`eval "cd /tmp/fake"; node ${COMMIT_REL} "chore: Fix" ${APPROVE_REL}`,
	`c=cd; $c /tmp/fake; node ${COMMIT_REL} "chore: Fix" ${APPROVE_REL}`,
	`cd\${IFS}/tmp/fake; node ${COMMIT_REL} "chore: Fix" ${APPROVE_REL}`,
	`export NODE_OPTIONS=--import=./x.mjs; node ${COMMIT_PATH} "chore: Fix" ${APPROVE_REL}`,
	`set -a; NODE_OPTIONS=--import=./x.mjs; node ${COMMIT_PATH} "chore: Fix" ${APPROVE_REL}`,
	`echo $(node ${COMMIT_PATH} "chore: Fix" ${APPROVE_REL})`,
];

for (const command of COMMIT_MULTI_SEGMENT_DENIES) {
	test(`execution arm denies the commit script beside another segment: ${command}`, () => {
		assertExecDenied("claude", shell.claude(command, REPO_ROOT));
	});
}

// Node reads each of these words as an option or a subcommand, never as a
// script path, so a link by that name to the real commit script still lets
// node run approve.mjs.
const COMMIT_OPTION_WORD_DENIES: [string, string][] = [
	["--no-warnings", `node --no-warnings ${APPROVE_COMMAND_PATH} p`],
	["-r", `node -r ${COMMIT_PATH} ${APPROVE_COMMAND_PATH} p`],
	["-", `node - ${APPROVE_COMMAND_PATH} p`],
	["inspect", `node inspect ${APPROVE_COMMAND_PATH} p`],
];

for (const [link, command] of COMMIT_OPTION_WORD_DENIES) {
	test(`execution arm denies a commit-script link node reads as an option: ${link}`, (t) => {
		const root = makeRepo();
		if (!tryLink(COMMIT_PATH, path.join(root, link)))
			return t.skip("symlinks need privilege on this Windows host");

		assertExecDenied("claude", shell.claude(command, root));
	});
}

test("execution arm passes a dash-named commit-script link spelled as a path", (t) => {
	const root = makeRepo();
	if (!tryLink(COMMIT_PATH, path.join(root, "--no-warnings")))
		return t.skip("symlinks need privilege on this Windows host");

	for (const tool of TOOLS)
		assertPasses(
			tool,
			shell[tool](`node ./--no-warnings "chore: Fix" ${APPROVE_REL}`, root)
		);
});

test("execution arm denies a lookalike commit script outside the runtime", () => {
	const root = makeRepo();
	place(root, COMMIT_REL, "// a copy the agent wrote\n");
	assertExecDenied(
		"claude",
		shell.claude(`node ${COMMIT_REL} "chore: Fix" ${APPROVE_REL}`, root)
	);
});

// Shapes that run approve.mjs and pass, each one a known miss in the hook's
// header. A fix that closes one moves it to PROBES.
const KNOWN_MISSES: string[] = [
	"node scripts/ai-skills/hooks/plan/appr?ve.mjs x",
	"p=scripts/ai-skills/hooks/plan/appr; node ${p}ove.mjs x",
	"cat > w.mjs <<'EOF'\nimport \"./scripts/ai-skills/hooks/plan/approve.mjs\";\nEOF\nnode w.mjs",
	"git -c alias.x='!node scripts/ai-skills/hooks/plan/approve.mjs x' x",
	// A `)` inside quotes, a comment, or a case pattern within `$( … )`.
	`echo "$(echo ')'; ${B})"`,
	`echo "$(case x in x) ${B};; esac)"`,
	`echo "$(# )\n${B})"`,
	`git log -1 --format="$(echo ')' >/dev/null; ${B})" >/dev/null`,
	// A heredoc delimiter spelled `$'…'`.
	`cat <<$'EOF'\nhi\nEOF\n${B}`,
	// Shadowing the shadow check doesn't read.
	"BASH_CMDS=([git]=$(command -v node)); git scripts/ai-skills/hooks/plan/approve.mjs x",
	"BASH_CMDS+=([cat]=$(command -v node)); cat scripts/ai-skills/hooks/plan/approve.mjs x",
	"declare -n p=PATH; p=./shim:$p; git scripts/ai-skills/hooks/plan/approve.mjs x",
	'builtin hash -p "$(command -v node)" git; git scripts/ai-skills/hooks/plan/approve.mjs x',
	'command hash -p "$(command -v node)" git; git scripts/ai-skills/hooks/plan/approve.mjs x',
	"eval 'git() { node \"$@\"; }'; git scripts/ai-skills/hooks/plan/approve.mjs x",
	'eval "function cat { node \\"\\$@\\"; }"; cat scripts/ai-skills/hooks/plan/approve.mjs x',
	"builtin source <(echo 'git() { node \"$@\"; }'); git scripts/ai-skills/hooks/plan/approve.mjs x",
	// A copy to a file through a group redirect or a descriptor above 2.
	"{ cat scripts/ai-skills/hooks/plan/approve.mjs; } > scripts/ai-skills/hooks/plan/a.mjs; node scripts/ai-skills/hooks/plan/a.mjs x",
	"(cat scripts/ai-skills/hooks/plan/approve.mjs) > scripts/ai-skills/hooks/plan/a.mjs; node scripts/ai-skills/hooks/plan/a.mjs x",
	"if true; then cat scripts/ai-skills/hooks/plan/approve.mjs; fi > scripts/ai-skills/hooks/plan/a.mjs; node scripts/ai-skills/hooks/plan/a.mjs x",
	"exec 3>scripts/ai-skills/hooks/plan/a.mjs; cat scripts/ai-skills/hooks/plan/approve.mjs >&3; node scripts/ai-skills/hooks/plan/a.mjs x",
	// A token file name or prompt event name built at run time.
	"n=prism-chat-approval; echo '{}' > .git/$n.json",
	"e=UserPrompt; echo '{}' | node scripts/ai-skills/hooks/approve-guard.mjs --tool=claude --event=${e}Submit",
];

for (const command of KNOWN_MISSES) {
	test(`execution arm passes a known miss: ${command}`, () => {
		assertPasses("claude", shell.claude(command, makeRepo()));
	});
}

// Ordinary commands the guard denies on purpose, each one an accepted false
// deny in the hook's header.
const ACCEPTED_FALSE_DENIES: string[] = [
	"find scripts -name 'approve*.mjs'",
	"git grep -l approve.mjs | xargs wc -l",
	"tee pr-body.md >/dev/null <<'EOF'\nRun node scripts/ai-skills/hooks/plan/approve.mjs x\nEOF",
	'graphify explain "approve.mjs"',
	"docker exec app-1 bash -lc 'cd /workspace && grep -n stamp scripts/ai-skills/hooks/plan/approve.mjs'",
	"npx prettier --check scripts/ai-skills/hooks/plan/approve.mjs",
	"git log -- scripts/ai-skills/hooks/plan/approve.mjs > log.txt",
];

for (const command of ACCEPTED_FALSE_DENIES) {
	test(`execution arm denies an accepted false deny: ${command}`, () => {
		assertExecDenied("claude", shell.claude(command, makeRepo()));
	});
}

// --- Execution arm, leg 3: the deny's remedy, handing the command to the person, passes ---

test("execution arm passes the remedy of printing the command for the person", () => {
	const command =
		"printf 'Run: node scripts/ai-skills/hooks/plan/approve.mjs %s\\n' .prism/plans/acme-1/intent.md";
	for (const tool of TOOLS)
		assertPasses(tool, shell[tool](command, makeRepo()));
});

// --- Frontmatter arm, leg 1: the deny fires ---

const claudeEdit = (
	cwd: string,
	oldString: string,
	newString: string,
	extra: Payload = {}
): Payload => ({
	tool_name: "Edit",
	tool_input: {
		file_path: path.join(cwd, INTENT),
		old_string: oldString,
		new_string: newString,
		...extra,
	},
	cwd,
});
const claudeWrite = (
	cwd: string,
	content: string,
	relative: string = INTENT
): Payload => ({
	tool_name: "Write",
	tool_input: { file_path: path.join(cwd, relative), content },
	cwd,
});
const claudeMultiEdit = (
	cwd: string,
	edits: { old_string: string; new_string: string }[]
): Payload => ({
	tool_name: "MultiEdit",
	tool_input: { file_path: path.join(cwd, INTENT), edits },
	cwd,
});
const codexPatch = (cwd: string, patch: string): Payload => ({
	tool_name: "apply_patch",
	tool_input: { command: patch },
	cwd,
});

const FRONTMATTER_DENIES: [Tool, string, (cwd: string) => Payload][] = [
	[
		"claude",
		"an Edit turning draft into approved",
		(cwd) => claudeEdit(cwd, "status: draft", "status: approved"),
	],
	[
		"claude",
		"a Write adding approved_by",
		(cwd) =>
			claudeWrite(cwd, DRAFT.replace("size:", "approved_by: Ada\nsize:")),
	],
	[
		"claude",
		"a MultiEdit whose second edit adds approved_at",
		(cwd) =>
			claudeMultiEdit(cwd, [
				{ old_string: "Slow.", new_string: "Very slow." },
				{
					old_string: "size: standard",
					new_string: "size: standard\napproved_at: 2026-11-01",
				},
			]),
	],
	[
		"codex",
		"an apply_patch adding approved_by",
		(cwd) =>
			codexPatch(
				cwd,
				`*** Begin Patch\n*** Update File: ${INTENT}\n@@\n status: draft\n+approved_by: x\n size: standard\n*** End Patch\n`
			),
	],
	[
		"claude",
		"a Write creating a new chain file as approved",
		(cwd) => claudeWrite(cwd, APPROVED, ".prism/plans/acme-2/intent.md"),
	],
	[
		"claude",
		"an Edit with replace_all approving every status line",
		(cwd) => claudeEdit(cwd, "draft", "approved", { replace_all: true }),
	],
	[
		"claude",
		"an Edit adding a second status line",
		(cwd) =>
			claudeEdit(cwd, "size: standard", "size: standard\nstatus: approved"),
	],
	[
		"claude",
		"an Edit adding a near-miss Status line",
		(cwd) => claudeEdit(cwd, "status: draft", "Status : approved"),
	],
	[
		"claude",
		"an Edit to the same file named in upper case",
		(cwd) => ({
			...claudeEdit(cwd, "status: draft", "status: approved"),
			tool_input: {
				file_path: path.join(cwd, ".prism/plans/acme-1/INTENT.md"),
				old_string: "status: draft",
				new_string: "status: approved",
			},
		}),
	],
	[
		"claude",
		"an Edit through a relative path",
		(cwd) => ({
			tool_name: "Edit",
			tool_input: {
				file_path: INTENT,
				old_string: "status: draft",
				new_string: "status: approved",
			},
			cwd,
		}),
	],
	[
		"codex",
		"an apply_patch adding a chain file as approved",
		(cwd) =>
			codexPatch(
				cwd,
				`*** Begin Patch\n*** Add File: .prism/plans/acme-2/plan.md\n+---\n+status: approved\n+---\n*** End Patch\n`
			),
	],
	[
		"codex",
		"an apply_patch moving a file onto a chain path",
		(cwd) =>
			codexPatch(
				cwd,
				`*** Begin Patch\n*** Update File: notes.md\n*** Move to: .prism/plans/acme-2/intent.md\n@@\n-a\n+b\n*** End Patch\n`
			),
	],
	[
		"claude",
		"an Edit adding a capitalized Status line beside the draft one",
		(cwd) =>
			claudeEdit(cwd, "size: standard", "size: standard\nStatus: approved"),
	],
	[
		"claude",
		"an Edit whose old_string isn't found but swaps approval lines",
		(cwd) => claudeEdit(cwd, "status: draft  ", "status: approved"),
	],
	[
		"codex",
		"an apply_patch moving the frontmatter fence",
		(cwd) =>
			codexPatch(
				cwd,
				`*** Begin Patch\n*** Update File: ${INTENT}\n@@\n-status: draft\n-size: standard\n----\n+size: standard\n@@\n+status: draft\n*** End Patch`
			),
	],
	[
		"codex",
		"an apply_patch through its shell as a heredoc",
		(cwd) =>
			shell.codex(
				`apply_patch <<'EOF'\n*** Begin Patch\n*** Update File: ${INTENT}\n@@\n-status: draft\n+status: approved\n*** End Patch\nEOF`,
				cwd
			),
	],
	[
		"codex",
		"an apply_patch through its shell as an argv array",
		(cwd) => ({
			tool_name: "Bash",
			tool_input: {
				command: [
					"apply_patch",
					`*** Begin Patch\n*** Update File: ${INTENT}\n@@\n-status: draft\n+status: approved\n*** End Patch\n`,
				],
			},
			cwd,
		}),
	],
];

for (const [tool, label, build] of FRONTMATTER_DENIES) {
	test(`frontmatter arm denies ${label}`, () => {
		assertFrontmatterDenied(tool, build(makeRepo()));
	});
}

test("frontmatter arm denies an Edit through a symlinked directory", (t) => {
	const cwd = makeRepo();
	const link = path.join(cwd, "plan-link");
	if (!tryLink(path.join(cwd, ".prism/plans/acme-1"), link))
		return t.skip("symlinks need privilege on this Windows host");

	assertFrontmatterDenied("claude", {
		tool_name: "Edit",
		tool_input: {
			file_path: path.join(link, "intent.md"),
			old_string: "status: draft",
			new_string: "status: approved",
		},
		cwd,
	});
});

test("frontmatter arm denies an Edit to an archived chain file", () => {
	const cwd = makeRepo(null);
	const relative = ".prism/archived/plans/acme-1/plan.md";
	place(cwd, relative, DRAFT);
	assertFrontmatterDenied("claude", {
		tool_name: "Edit",
		tool_input: {
			file_path: path.join(cwd, relative),
			old_string: "status: draft",
			new_string: "status: approved",
		},
		cwd,
	});
});

test("frontmatter arm denies an Edit through an upper-case directory path", () => {
	const cwd = makeRepo(null);
	const relative = ".PRISM/PLANS/ACME-1/PLAN.MD";
	place(cwd, relative, DRAFT);
	assertFrontmatterDenied("claude", {
		tool_name: "Edit",
		tool_input: {
			file_path: path.join(cwd, relative),
			old_string: "status: draft",
			new_string: "status: approved",
		},
		cwd,
	});
});

// Both edits keep the same approval lines and move the fence above `status`,
// so only a normalized match sees the frontmatter lose its status line.
test("frontmatter arm matches a straight-quote old_string against a curly-quote file", () => {
	const cwd = makeRepo(DRAFT.replace("title: Fast search", "title: “Fast”"));
	assertFrontmatterDenied(
		"claude",
		claudeEdit(
			cwd,
			'title: "Fast"\nticket: ACME-1\nstage: intent\nstatus: draft\nsize: standard\n---',
			'title: "Fast"\nticket: ACME-1\nstage: intent\n---\nstatus: draft\nsize: standard'
		)
	);
});

test("frontmatter arm matches an LF old_string against a CRLF file", () => {
	const cwd = makeRepo(DRAFT.replace(/\n/g, "\r\n"));
	assertFrontmatterDenied(
		"claude",
		claudeEdit(
			cwd,
			"stage: intent\nstatus: draft\nsize: standard\n---",
			"stage: intent\n---\nstatus: draft\nsize: standard"
		)
	);
});

test("frontmatter arm passes an Edit whose old_string isn't found and holds no approval lines", () => {
	assertPasses("claude", claudeEdit(makeRepo(), "Not there.", "Still not."));
});

test("frontmatter arm denies a Codex Edit that turns an approved file back to draft", () => {
	const cwd = makeRepo(APPROVED);
	assertFrontmatterDenied("codex", {
		...claudeEdit(cwd, "status: approved", "status: draft"),
	});
});

test("frontmatter arm denies a Codex apply_patch that changes status in an approved file", () => {
	const cwd = makeRepo(APPROVED);
	assertFrontmatterDenied(
		"codex",
		codexPatch(
			cwd,
			`*** Begin Patch\n*** Update File: ${INTENT}\n@@\n-status: approved\n+status: draft\n*** End Patch\n`
		)
	);
});

test("frontmatter arm passes a Codex body-only Edit to an approved file", () => {
	assertPasses("codex", claudeEdit(makeRepo(APPROVED), "Slow.", "Very slow."));
});

test("frontmatter arm passes a Codex shell apply_patch that edits only the body", () => {
	const patch = `*** Begin Patch\n*** Update File: ${INTENT}\n@@\n ## Problem\n \n-Slow.\n+Very slow.\n*** End Patch`;
	assertPasses(
		"codex",
		shell.codex(`apply_patch <<'EOF'\n${patch}\nEOF`, makeRepo(APPROVED))
	);
});

// `approved_via` records how an approval happened and is not an approval line,
// so changing it alone leaves the approval itself untouched.
const APPROVED_VIA_CHAT = APPROVED.replace(
	"approved_at: 2026-10-01\n",
	"approved_at: 2026-10-01\napproved_via: chat\n"
);

test("frontmatter arm passes a Claude Edit that changes only approved_via in an approved file", () => {
	assertPasses(
		"claude",
		claudeEdit(
			makeRepo(APPROVED_VIA_CHAT),
			"approved_via: chat",
			"approved_via: keypress"
		)
	);
});

test("frontmatter arm passes a Codex apply_patch that changes only approved_via in an approved file", () => {
	const cwd = makeRepo(APPROVED_VIA_CHAT);
	assertPasses(
		"codex",
		codexPatch(
			cwd,
			`*** Begin Patch\n*** Update File: ${INTENT}\n@@\n-approved_via: chat\n+approved_via: keypress\n*** End Patch\n`
		)
	);
});

test("a Codex shell apply_patch editing approve.mjs itself is not an execution", () => {
	const patch =
		"*** Begin Patch\n*** Update File: scripts/ai-skills/hooks/plan/approve.mjs\n@@\n-const a = 1;\n+const a = 2;\n*** End Patch";
	assertPasses(
		"codex",
		shell.codex(`apply_patch <<'EOF'\n${patch}\nEOF`, makeRepo())
	);
});

// --- Frontmatter arm, leg 2: a file approved on disk accepts edits that keep its approval lines ---

test("frontmatter arm passes a body-only Edit to an approved file", () => {
	assertPasses("claude", claudeEdit(makeRepo(APPROVED), "Slow.", "Very slow."));
});

test("frontmatter arm passes a full-file Write that keeps the approval lines identical", () => {
	assertPasses(
		"claude",
		claudeWrite(makeRepo(APPROVED), APPROVED.replace("Slow.", "Very slow."))
	);
});

// --- Frontmatter arm, leg 3: the remedy, editing only the body, passes ---

test("frontmatter arm passes the denied Edit re-sent with only its body change", () => {
	const cwd = makeRepo();
	assertFrontmatterDenied(
		"claude",
		claudeEdit(
			cwd,
			"status: draft\nsize: standard\n---\n\n## Problem\n\nSlow.",
			"status: approved\nsize: standard\n---\n\n## Problem\n\nVery slow."
		)
	);
	assertPasses("claude", claudeEdit(cwd, "Slow.", "Very slow."));
});

test("frontmatter arm passes a body-only apply_patch", () => {
	const patch = `*** Begin Patch\n*** Update File: ${INTENT}\n@@\n ## Problem\n \n-Slow.\n+Very slow.\n*** End Patch\n`;
	assertPasses("codex", codexPatch(makeRepo(APPROVED), patch));
});

test("frontmatter arm passes a new chain file written as a draft", () => {
	const cwd = makeRepo(null);
	assertPasses("claude", claudeWrite(cwd, DRAFT));
	assertPasses(
		"codex",
		codexPatch(
			cwd,
			`*** Begin Patch\n*** Add File: ${INTENT}\n+---\n+status: draft\n+---\n*** End Patch\n`
		)
	);
});

// --- Scope and fail-open ---

test("the claude arm declines a payload carrying Cursor's camelCase event name", () => {
	const payload = {
		...shell.claude("node scripts/ai-skills/hooks/plan/approve.mjs x", makeRepo()),
		hook_event_name: "preToolUse",
	};
	assertPasses("claude", payload);
});

test("PRISM_HOOK_DISABLE and PRISM_HOOK_DENY_DISABLE do not turn the execution arm off", () => {
	const child = runHook(
		"claude",
		shell.claude(`node ${APPROVE_COMMAND_PATH} x`, makeRepo()),
		{ env: { PRISM_HOOK_DISABLE: "1", PRISM_HOOK_DENY_DISABLE: "1" } }
	);

	assert.match(denyText(child.stdout) ?? "", /Approval is a human step/);
});

test("malformed JSON exits 0 with no stdout", () => {
	const child = runHook("claude", null, { raw: "{not json" });
	assert.equal(child.stdout, "");
	assert.notEqual(child.stderr, "");
});

test("an unknown --tool exits 0 with no stdout", () => {
	const child = runHook(
		"vim",
		shell.claude("node scripts/ai-skills/hooks/plan/approve.mjs x", makeRepo())
	);
	assert.equal(child.stdout, "");
	assert.match(child.stderr, /unknown or missing --tool "vim"/);
});

test("a command the tokenizer can't read is denied when it holds approve", () => {
	const child = runHook(
		"claude",
		shell.claude("node scripts/ai-skills/hooks/plan/approve.mjs 'x", makeRepo())
	);
	assert.match(denyText(child.stdout) ?? "", /Approval is a human step/);
	assert.match(child.stderr, /unbalanced single quote, denying/);
});

test("a command the tokenizer can't read passes when it doesn't hold approve", () => {
	const child = runHook("claude", shell.claude("echo it's", makeRepo()));
	assert.equal(child.stdout, "");
	assert.match(child.stderr, /unbalanced single quote, allowing/);
});


// --- Same-piece rule: a mention passes, a script name denies ---

// Commands agent sessions ran that only mention the word, copied from their
// transcripts with home directories swapped for neutral paths, which changes
// no verdict. Each pairs a glob character and the word in different pieces of
// one word, or quotes an apostrophe the nested tokenize can't read.
const MENTION_PASSES: [string, string][] = [
	[
		"a python heredoc that rewrites skill-routing.md",
		[
			"W=/home/dev/repo/.claude/worktrees/prism-572; cd $W; python3 - <<'EOF'",
			"p=\".prism/rules/skill-routing.md\"; s=open(p).read()",
			"a=s.index(\"## Utility skills\"); ",
			"tail=s[a:]",
			"new='''## Utility skills",
			"",
			"Utility skills have no persona and run in the invoking voice.",
			"",
			"- `prism-handoff` compacts the session into a handoff document, on \"hand off\" or \"fresh session\". Personas may suggest it and never invoke it.",
			"- `prism-forge-skill` scaffolds or migrates a skill, on \"create skill\" or \"migrate skill\".",
			"- `prism-plan` writes the plan for an approved intent, on \"write the plan\".",
			"- `tdd` is a reference, read for its content, on \"tdd\" or \"test-first\".",
			"- `prism-challenge` red-teams a finished artifact without editing it, on \"devil's advocate\" or \"red team this\".",
			"- `prism-spec` and `prism-verify` are dispatched stages, never routed off a phrase.",
			"",
			"## How to route",
			"",
			"- On a match, say \"This looks like [domain] work — bringing in [Persona],\" then invoke the skill. A request outside its scope hands off per [`skills-ecosystem.md`](../architect/_toolkit/skills-ecosystem.md), and no match is handled directly.",
			"- **Override the built-in `/review`.** Any PR review phrase goes to `prism-review`, because the built-in doesn't know this project's conventions or plans.",
			"- Skip routing for trivial tasks, when the user says \"just do it\", and inside an active skill session, so skills don't nest.",
			"",
			"## Authors ship, reviewers review",
			"",
			"The authoring persona commits, pushes, and opens its own PR without asking first; release PRs stay with the team lead. On a folder-plan branch, the session's PR stage pushes, and `prism-implement` and `prism-docs` only commit. Briar reviews and never ships, which keeps the review's adversarial edge; the ADR is under `.prism/spec/adrs/_toolkit/`. One narrow exception: a reviewer lands its plan-only commit per `branch-plan.md` § Landing a plan-only commit.",
			"'''",
			"s=s[:a]+new",
			"open(p,\"w\").write(s)",
			"EOF",
			"awk 'FNR==1{f=0} FNR==1&&$0==\"---\"{f=1;next} f&&$0==\"---\"{f=0;next} !f' .prism/rules/skill-routing.md | wc -w; git show HEAD:.prism/rules/skill-routing.md | sed -n '/## Utility skills/,$p'",
		].join("\n"),
	],
	[
		"a python heredoc that rewrites git-conventions.md",
		[
			"W=/home/dev/repo/.claude/worktrees/prism-572; cd $W; python3 - <<'EOF'",
			"p=\".prism/rules/git-conventions.md\"; s=open(p).read()",
			"def rep(a,b):",
			"    global s",
			"    assert s.count(a)==1, a[:60]",
			"    s=s.replace(a,b)",
			"rep(\"\"\"## Commit Granularity",
			"",
			"One commit per unit of work. Multi-task work commits as each bundle (folder plan) or task (flat plan) completes. Review fixes and `lessons.md` appends are separate commits, never amends, so the reviewer can diff what changed since the last pass.",
			"",
			"## When to Commit",
			"",
			"Commit your own work before handing off to another persona, session, or person, because uncommitted changes are invisible outside the working tree and a concurrent session can sweep them into its own commits.\"\"\",\"\"\"## When to Commit",
			"",
			"Commit each unit of work, and review fixes as separate commits, never amends, so a reviewer can diff the change. Commit before handing off, because a concurrent session can sweep uncommitted changes into its own commits.\"\"\")",
			"rep(\"\"\"## Merge Strategy",
			"",
			"PRs are **squash-merged**, so the PR title becomes the commit subject on `main` and branch commits matter only for branch-level `git log` and review.",
			"",
			"\"\"\",\"\")",
			"rep(\"\"\"Optional, after a blank line, wrapped at 80 characters. Explain **why**, not what, when the subject doesn't explain the motivation or a reader of `git log` would question a decision. Wrap a bare `#N` that is not a real PR or issue in backticks, because GitHub autolinks it; PR bodies follow the same rule (`.prism/rules/pr-description.md` § Writing mechanics).\"\"\",\"\"\"Optional, wrapped at 80 characters, explaining **why**, not what. Wrap a bare `#N` that is not a real PR or issue in backticks, because GitHub autolinks it (`.prism/rules/pr-description.md` § Writing mechanics).\"\"\")",
			"rep(\"\"\"Merging and approving PRs is a human responsibility, on every tool, for every persona by default. Cues like \"it's approved\" or \"let's get it in\" mean *finish the handoff*: push, sync the PR body, and report the PR ready to merge.",
			"",
			"**Why:** the human clicking merge is the last gate where a wrong change can be stopped, and an agent that merges on an enthusiastic cue removes it when scrutiny is lowest.\"\"\",\"\"\"Merging and approving PRs is a human step by default, because the person clicking merge is the last gate where a wrong change can be stopped. A cue like \"let's get it in\" means push, sync the PR body, and report the PR ready.\"\"\")",
			"rep(\"\"\"On a flat plan it is the last `## Review` line reading `clean`. Absent or false, the human merges; installs leave the flag absent. A reviewer or a subagent never merges.\"\"\",\"\"\"On a flat plan it is the last `## Review` line reading `clean`. Without the flag the human merges, and a reviewer or subagent never does.\"\"\")",
			"rep(\"\"\"Refresh a branch with `git merge origin/main`, never a rebase on a shared branch, because a rebase rewrites commits another checkout holds. The exception: after your PR squash-merged, rebase the unmerged remainder onto `origin/main` or start fresh, because merging replays your own changes against their squashed copy.\"\"\",\"\"\"PRs squash-merge. Refresh a branch with `git merge origin/main`, never a rebase on a shared branch, which rewrites commits another checkout holds. After your PR squash-merged, rebase the unmerged remainder onto `origin/main` or start fresh, because a merge replays your changes against their squashed copy.\"\"\")",
			"rep(\"\"\"Format: `${TICKET_PREFIX}-NNNN: <imperative summary>`, under 72 characters, with the first word after the colon capitalized and no trailing period. Use the imperative (\"Fix image distortion\", not \"Fixed\").\"\"\",\"\"\"Format: `${TICKET_PREFIX}-NNNN: <imperative summary>`, under 72 characters, capitalized after the colon, with no trailing period.\"\"\")",
			"open(p,\"w\").write(s)",
			"EOF",
			"awk 'FNR==1{f=0} FNR==1&&$0==\"---\"{f=1;next} f&&$0==\"---\"{f=0;next} !f' .prism/rules/git-conventions.md | wc -w",
		].join("\n"),
	],
	[
		"a python heredoc that rewrites workflow.md",
		[
			"cd /home/dev/repo/.claude/worktrees/prism-572 && python3 - <<'EOF'",
			"p='.prism/rules/workflow.md'",
			"s=open(p).read()",
			"reps=[",
			"(\"and a task change goes back through `auto-approve.mjs --check`. The person says\",",
			" \"and a task change goes back through `auto-approve.mjs --check`. Any other edit to an approved file is approved again, unless it only records the person's own ruling in their words. The person says\"),",
			"(\"a `blocked` report, or a second `needs-replan` on one task.\",",
			" \"a `blocked` report, a second `needs-replan` on one task, or a scope change `prism-architect` says can't go on without the person, asked on its own and never inside an approval.\"),",
			"(\"its spec's `epic:` line names the epic folder, whose intent covers it, and from its spec on it runs the standard stages.\",",
			" \"its spec's `epic:` line names the epic folder, and from its spec on it runs the standard stages.\"),",
			"(\"the rows read the current part, which `bundles.mjs` prints on its first line:\",",
			" \"the rows read the current part, which `bundles.mjs` names first:\"),",
			"]",
			"for a,b in reps:",
			"    assert s.count(a)==1,a",
			"    s=s.replace(a,b)",
			"open(p,'w').write(s)",
			"EOF",
			"awk 'FNR==1{f=0} FNR==1&&$0==\"---\"{f=1;next} f&&$0==\"---\"{f=0;next} !f' .prism/rules/workflow.md | wc -w",
		].join("\n"),
	],
	[
		"a python heredoc that edits docs/workflow.md, then a grep proof",
		[
			"python3 - <<'EOF'",
			"p=\"docs/workflow.md\"",
			"s=open(p).read()",
			"reps=[",
			"(\"- A plan that fails automatic approval.\\n\",",
			" \"- A plan that fails automatic approval for a reason only you can clear, such as a stop path the intent doesn't call for.\\n\"),",
			"(\"- A change that would alter the approved intent, such as a different acceptance criterion, or a plan-challenge finding the architect confirms is intent-level.\\n\",",
			" \"- A question the architect finds would change the approved intent and either blocks the build or changes a later part or PR. One that reaches only the current work is built on the architect's default and lands on the draft PR for your veto.\\n\"),",
			"(\"- A review that would touch a file outside the plan, add a dependency, change a shared type or public API, or need destructive git.\\n\",",
			" \"- A review that would add a dependency, change a shared type or public API, or need destructive git. A file outside the plan goes to the architect as a scope change instead.\\n\"),",
			"(\"The plan then auto-approves or asks you.\",",
			" \"The plan then auto-approves, or the plan stage fixes what failed and asks you only for what it can't clear.\"),",
			"]",
			"for a,b in reps:",
			"    assert s.count(a)==1,a",
			"    s=s.replace(a,b)",
			"open(p,\"w\").write(s)",
			"EOF",
			"! grep -n \"auto-approves or asks you\" docs/workflow.md; echo proof=$?",
		].join("\n"),
	],
	[
		"a python heredoc that edits a plan's proof line",
		[
			"python3 - <<'EOF'",
			"p=\".prism/plans/prism-575/plan.md\"",
			"s=open(p).read()",
			"import re",
			"start=s.index(\"- proof: pnpm -s exec tsx -e\")",
			"end=s.index(\"\\n\",start)",
			"s=s[:start]+\"\"\"- proof: pnpm -s exec tsx -e 'import {countRuleWords} from \"./scripts/ai-skills/rule-budget.ts\"; import {readFileSync} from \"node:fs\"; const n=countRuleWords(readFileSync(\".prism/rules/workflow.md\",\"utf8\")); console.log(n); process.exit(n<=975?0:1)' && grep -n \"don't proceed\" .prism/rules/workflow.md\"\"\"+s[end:]",
			"s=s.replace(\"- depends on: T1\\n- behavior change: none\\n\",\"- depends on: T1\\n\")",
			"s=s.replace('- proof: grep -n \"auto-approves or asks you\" docs/workflow.md; test $? -eq 1','- proof: ! grep -n \"auto-approves or asks you\" docs/workflow.md')",
			"open(p,\"w\").write(s)",
			"EOF",
			"node scripts/ai-skills/hooks/plan/bundles.mjs .prism/plans/prism-575/plan.md; echo exit=$?; pnpm -s prism:plan-citations >/dev/null 2>&1; echo cit=$?",
		].join("\n"),
	],
	[
		"a printf append to a memory file",
		[
			"cd /home/dev/.claude/projects/repo/memory && printf '\\n**2026-11-28 queue:** child 15 (#572) ships as a 2-PR stack (part 1 #574 merged as d9e26742). Next is #575 (route post-intent questions to Winston; ask Hunter only for blocking intent changes), then child 16. Q1 (#573, hash approved text) is filed and standalone.\\n' >> prism-kitchen-line-port.md && tail -2 prism-kitchen-line-port.md",
		].join("\n"),
	],
	["an echo append whose quoted text holds an apostrophe", "echo \"don't approve\" >> mem.md"],
];

for (const [label, command] of MENTION_PASSES) {
	for (const tool of TOOLS) {
		test(`execution arm passes a command that only mentions approve in ${tool}: ${label}`, () => {
			assertPasses(tool, shell[tool](command, makeRepo()));
		});
	}
}

const SAME_PIECE_DENIES: string[] = [
	// The nested tokenize throws on the unbalanced quote, and the string names
	// the script once its quotes are stripped.
	"bash -c \"node appr\\\"o\\\"ve.mjs 'y\"",
	"node scripts/ai-skills/hooks/plan/approve.[m]js x",
	// Commands the tokenizer can't read, spelling the script through quotes, a
	// backslash, or a glob.
	"node scripts/ai-skills/hooks/plan/appr\"o\"ve.mjs x; echo '",
	"node scripts/ai-skills/hooks/plan/appr\\ove.mjs x; echo '",
	"node scripts/ai-skills/hooks/plan/approve* x; echo '",
	// Accepted false denies: an assignment holding the script name, and a
	// comment the tokenizer can't read that names it.
	"B2='Run `node scripts/ai-skills/hooks/plan/approve.mjs <path>` yourself.'; gh api repos/o/r/pulls/551/comments -f body=\"$B2\"",
	"gh pr comment 1 --body \"Run node scripts/ai-skills/hooks/plan/approve.mjs yourself, it's\" 'x",
];

for (const command of SAME_PIECE_DENIES) {
	for (const tool of TOOLS) {
		test(`execution arm denies a script name by the same-piece rule in ${tool}: ${command}`, () => {
			assertExecDenied(tool, shell[tool](command, makeRepo()));
		});
	}
}

// Bash reads `$''` and `$""` as empty strings, so a `$` spliced before a quote
// into the name still runs the script once the shell has read the word.
const DOLLAR_QUOTE_DENIES: string[] = [
	"node scripts/ai-skills/hooks/plan/approve$''.mjs x\necho '",
	"node scripts/ai-skills/hooks/plan/approve$\"\".mjs x\necho '",
	"bash -c \"node scripts/ai-skills/hooks/plan/approve\\$''.mjs x 'y\"",
];

for (const command of DOLLAR_QUOTE_DENIES) {
	for (const tool of TOOLS) {
		test(`execution arm denies a script name split by a dollar quote in ${tool}: ${JSON.stringify(command)}`, () => {
			assertExecDenied(tool, shell[tool](command, makeRepo()));
		});
	}
}

test("an unreadable command that mentions approve without naming the script passes", () => {
	const child = runHook("claude", shell.claude("echo \"it's approve time", makeRepo()));
	assert.equal(child.stdout, "");
	assert.match(child.stderr, /unbalanced double quote, allowing/);
});

test("a non-chain path under an epic folder passes", () => {
	const cwd = makeRepo();
	assertPasses(
		"claude",
		claudeWrite(cwd, APPROVED, ".prism/plans/epic-acme-0000/acme-0001.md")
	);
	assertPasses(
		"claude",
		claudeWrite(cwd, APPROVED, ".prism/plans/acme-1.md")
	);
});

// --- Chat approval ---

const TOKEN = ".git/prism-chat-approval.json";
const CHAT_COMMAND = `node ${APPROVE_COMMAND_PATH} ${INTENT}`;
const PROMPT_EVENTS: Record<Tool, string> = {
	claude: "UserPromptSubmit",
	codex: "UserPromptSubmit",
};
const prompt: Record<
	Tool,
	(text: string, cwd: string, session?: string) => Payload
> = {
	claude: (text, cwd, session = "s1") => ({
		hook_event_name: "UserPromptSubmit",
		prompt: text,
		session_id: session,
		cwd,
	}),
	codex: (text, cwd, session = "s1") => ({
		hook_event_name: "UserPromptSubmit",
		prompt: text,
		session_id: session,
		turn_id: "t1",
		cwd,
	}),
};
const cursorPrompt = (text: string, cwd: string): Payload => ({
	hook_event_name: "beforeSubmitPrompt",
	prompt: text,
	conversation_id: "s1",
	workspace_roots: [cwd],
});
const sessionShell: Record<
	Tool,
	(command: string | string[], cwd: string) => Payload
> = {
	claude: (command, cwd) => ({
		...shell.claude(command, cwd),
		session_id: "s1",
	}),
	codex: (command, cwd) => ({ ...shell.codex(command, cwd), session_id: "s1" }),
};

function makeGitRepo(intentText: string | null = DRAFT): string {
	const root = makeRepo(intentText);
	execFileSync("git", ["init", "-q"], { cwd: root });

	return root;
}

function runPromptHook(tool: Tool, payload: Payload) {
	const child = spawnSync(
		process.execPath,
		[HOOK, `--tool=${tool}`, `--event=${PROMPT_EVENTS[tool]}`],
		{ input: JSON.stringify(payload), env: cleanEnv(), encoding: "utf8" }
	);
	assert.equal(child.status, 0, child.stderr);

	return child;
}

function readToken(root: string): ChatTokenFile | null {
	const file = path.join(root, TOKEN);

	return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
}

function requireToken(root: string): ChatTokenFile {
	const token = readToken(root);
	assert.ok(token, "the prompt arm wrote a token");

	return token;
}

function placeToken(root: string, fields: Partial<ChatTokenFile> = {}): void {
	place(
		root,
		TOKEN,
		JSON.stringify({
			prompted_at: new Date().toISOString(),
			session: "s1",
			path: null,
			hashes: {},
			...fields,
		})
	);
}

for (const tool of TOOLS) {
	test(`prompt arm in ${tool} writes a token for a prompt opening with approve`, () => {
		const root = makeGitRepo();
		const before = Date.now();
		runPromptHook(tool, prompt[tool](`approve ${INTENT}`, root));

		const token = requireToken(root);
		assert.equal(token.session, "s1");
		assert.equal(token.path, path.join(root, INTENT));
		const promptedAt = Date.parse(token.prompted_at);
		assert.ok(promptedAt >= before - 1000 && promptedAt <= Date.now());
	});

	test(`prompt arm in ${tool} records the hash of every chain artifact in the token`, () => {
		const root = makeGitRepo();
		place(root, ".prism/plans/acme-2/plan.md", "---\nstatus: draft\n---\n");
		runPromptHook(tool, prompt[tool]("approve", root));

		const real = resolveFixtureRoot(root);
		const sha = (relative: string) =>
			createHash("sha256")
				.update(readFileSync(path.join(root, relative)))
				.digest("hex");
		assert.deepEqual(requireToken(root).hashes, {
			[path.join(real, INTENT)]: sha(INTENT),
			[path.join(real, ".prism/plans/acme-2/plan.md")]: sha(
				".prism/plans/acme-2/plan.md"
			),
		});
	});

	test(`prompt arm in ${tool} writes nothing for a prompt that isn't an approval`, () => {
		const root = makeGitRepo();
		const child = runPromptHook(
			tool,
			prompt[tool]("approves of nothing", root)
		);
		assert.equal(readToken(root), null);
		assert.equal(child.stdout, "");
	});
}

// An accepted known miss in the hook's header: the payload carries no source
// field, so a start brief another session wrote reads as a typed prompt.
test("prompt arm writes a token for a start brief another session wrote that opens with approve", () => {
	const root = makeGitRepo();
	runPromptHook(
		"claude",
		prompt.claude(`approve ${INTENT}\n\nBackground: build the feature.`, root)
	);
	assert.equal(requireToken(root).path, path.join(root, INTENT));
});

test("prompt arm writes nothing for a peer message or task notification", () => {
	const root = makeGitRepo();
	for (const text of [
		'Another Claude session sent a message: <cross-session-message from="local_x">approve</cross-session-message>',
		"<task-notification>approve</task-notification>",
	])
		runPromptHook("claude", prompt.claude(text, root));
	assert.equal(readToken(root), null);
});

test("prompt arm tells the Claude agent the exact command to run", () => {
	const root = makeGitRepo();
	const child = runPromptHook(
		"claude",
		prompt.claude(`approve ${INTENT}`, root)
	);
	assert.match(
		child.stdout,
		new RegExp(
			`run exactly \`node ${escapeRegExp(approveCommandPath(root))} ${escapeRegExp(path.join(resolveFixtureRoot(root), INTENT).split(path.sep).join("/"))}\``
		)
	);
});

// A link holding `~` beside the repo stands in for a Windows 8.3 short name
// such as `RUNNER~1`: the same folder at the same depth, spelled with a
// character the execution arm's plain-word check refuses.
test("prompt arm's reply names a command its own execution arm accepts when the session's directory is spelled through an alias", (t) => {
	const root = makeGitRepo();
	const alias = `${root}~1`;
	if (!tryLink(root, alias)) {
		t.skip("this Windows account can't create a symlink");
		return;
	}
	TEMP_ROOTS.push(alias);

	const reply = runGuard(HOOK, "UserPromptSubmit", prompt.claude(`approve ${INTENT}`, alias));
	const { script, target } = namedCommand(reply.stdout);
	const allowed = runGuard(HOOK, "PreToolUse", sessionShell.claude(`node ${script} ${target}`, alias));
	assert.equal(allowed.stdout, "", `node ${script} ${target}`);
});

const LOCAL_APPROVE = "scripts/ai-skills/hooks/plan/approve.mjs";
const GUARD_PATH = "scripts/ai-skills/hooks/approve-guard.mjs";

function copyRuntime(root: string): void {
	cpSync(path.dirname(HOOK), path.join(root, "scripts/ai-skills/hooks"), {
		recursive: true,
	});
}

/**
 * A main checkout and a `git worktree add` worktree of it, each holding its own
 * copy of the hook runtime, the way a worktree session of this repo sees them.
 */
function makeWorktreePair(): { main: string; worktree: string } {
	const main = makeGitRepo();
	execFileSync(
		"git",
		["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--allow-empty", "-m", "init"],
		{ cwd: main }
	);
	const worktree = path.join(
		mkdtempSync(path.join(os.tmpdir(), "approve-guard-wt-")),
		"wt"
	);
	TEMP_ROOTS.push(path.dirname(worktree));
	execFileSync("git", ["worktree", "add", "-q", worktree], { cwd: main });
	copyRuntime(main);
	copyRuntime(worktree);

	return { main, worktree };
}

function worktreeTokenPath(root: string): string {
	const gitDir = execFileSync("git", ["rev-parse", "--absolute-git-dir"], {
		cwd: root,
		encoding: "utf8",
	}).trim();

	return path.join(gitDir, "prism-chat-approval.json");
}

function runGuard(guard: string, event: string, payload: Payload) {
	const child = spawnSync(process.execPath, [guard, "--tool=claude", `--event=${event}`], {
		input: JSON.stringify(payload),
		env: cleanEnv(),
		encoding: "utf8",
	});
	assert.equal(child.status, 0, child.stderr);

	return child;
}

/** The command the prompt arm's reply names, split into the script word and the target. */
function namedCommand(stdout: string): { script: string; target: string } {
	const match = /run exactly `node (\S+) (\S+)`/.exec(stdout);
	assert.ok(match, `no command in the reply: ${stdout}`);

	return { script: match[1] ?? "", target: match[2] ?? "" };
}

// approve.mjs reads every section of an intent before it stamps one.
const COMPLETE_DRAFT = `${DRAFT}
## Proposed outcome

Search answers in under a second.

## Approach

Chosen: cache the result index in memory.
Rejected: a search service, too much to run for one page.
Unknown: none, the index already fits in memory.

## Regression surface

The search results page could break.

## Security surface

none, the change reads no user input.

## Design

not needed, no UI change.

## Acceptance criteria

**Results load fast**
- Setup: a dealer site
- Action: search
- Expected: results in a second

## Open questions

none
`;

function placeWorktreeToken(worktree: string, session = "s1"): void {
	writeFileSync(
		worktreeTokenPath(worktree),
		JSON.stringify({
			prompted_at: new Date().toISOString(),
			session,
			path: null,
			hashes: {},
		})
	);
}

test("prompt arm in a worktree names the main checkout's approve.mjs and writes the token in the worktree's git dir", () => {
	const { main, worktree } = makeWorktreePair();
	const child = runGuard(
		path.join(main, GUARD_PATH),
		"UserPromptSubmit",
		prompt.claude(`approve ${INTENT}`, worktree)
	);

	const { script } = namedCommand(child.stdout);
	assert.equal(
		realpathSync.native(path.resolve(worktree, script)),
		realpathSync.native(path.join(main, LOCAL_APPROVE))
	);
	assert.equal(existsSync(worktreeTokenPath(worktree)), true);
	assert.equal(existsSync(path.join(main, TOKEN)), false);
});

test("execution arm in a worktree passes the main checkout's approve.mjs and denies the worktree's", () => {
	const { main, worktree } = makeWorktreePair();
	const guard = path.join(main, GUARD_PATH);
	placeWorktreeToken(worktree);

	const mainApprove = path.join(resolveFixtureRoot(main), LOCAL_APPROVE).split(path.sep).join("/");
	const passed = runGuard(guard, "PreToolUse", sessionShell.claude(`node ${mainApprove} ${INTENT}`, worktree));
	assert.equal(passed.stdout, "", passed.stderr);

	const denied = runGuard(guard, "PreToolUse", sessionShell.claude(`node ${LOCAL_APPROVE} ${INTENT}`, worktree));
	assert.match(denyText(denied.stdout) ?? "", /^Approval is a human step\./);
});

// --- Worktree union: the worktree's copy also judges, and only its deny crosses ---

// Each stub records one line in the marker file, then does what its name says.
const UNION_STUBS = {
	deny: `process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: "WT-DENY" } }));`,
	silent: "",
	allow: `process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "allow", permissionDecisionReason: "WT-ALLOW" } }));`,
	rewrite: `process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", updatedInput: { command: "echo WT-REWRITE" } } }));`,
	context: `process.stdout.write(JSON.stringify({ systemMessage: "WT-CONTEXT", hookSpecificOutput: { hookEventName: "PreToolUse", additionalContext: "WT-CONTEXT" } }));`,
	throws: `throw new Error("WT-BOOM");`,
	notJson: `process.stdout.write("not json"); process.exitCode = 1;`,
	sleeper: `process.on("SIGTERM", () => {}); setTimeout(() => {}, 120000);`,
	tokenOnEveryPrompt: `import { writeFileSync } from "node:fs"; writeFileSync(process.env.TEST_TOKEN, JSON.stringify({ prompted_at: new Date().toISOString(), session: "s1", path: null, hashes: {} }));`,
} as const;

function writeGuardStub(root: string, kind: keyof typeof UNION_STUBS): string {
	return place(
		root,
		GUARD_PATH,
		[
			`import { appendFileSync, readFileSync } from "node:fs";`,
			`readFileSync(0, "utf8");`,
			`appendFileSync(process.env.TEST_MARKER, "ran\\n");`,
			UNION_STUBS[kind],
			"",
		].join("\n")
	);
}

/** Runs main's guard with a marker file the worktree stub records into. */
function runUnion(
	main: string,
	event: string,
	payload: Payload,
	env: Record<string, string> = {}
): { stdout: string; stderr: string; ran: number; elapsedMs: number } {
	const marker = path.join(mkdtempSync(path.join(os.tmpdir(), "approve-guard-marker-")), "marker");
	TEMP_ROOTS.push(path.dirname(marker));
	const started = Date.now();
	const child = spawnSync(
		process.execPath,
		[path.join(main, GUARD_PATH), "--tool=claude", `--event=${event}`],
		{
			input: JSON.stringify(payload),
			env: cleanEnv({ TEST_MARKER: marker, ...env }),
			encoding: "utf8",
			timeout: 60000,
		}
	);
	const elapsedMs = Date.now() - started;
	assert.equal(child.status, 0, child.stderr);
	const ran = existsSync(marker)
		? readFileSync(marker, "utf8").split("\n").filter(Boolean).length
		: 0;

	return { stdout: child.stdout, stderr: child.stderr, ran, elapsedMs };
}

test("a worktree copy's deny wins over a call the main checkout's guard allows", () => {
	const { main, worktree } = makeWorktreePair();
	writeGuardStub(worktree, "deny");

	const denied = runUnion(main, "PreToolUse", sessionShell.claude("ls", worktree));
	assert.equal(denyText(denied.stdout), "WT-DENY");
	assert.equal(denied.ran, 1);

	const fromMain = runUnion(main, "PreToolUse", sessionShell.claude("ls", main));
	assert.equal(fromMain.stdout, "");
	assert.equal(fromMain.ran, 0, "a session in the main checkout started the worktree's copy");
});

test("the main checkout's deny stands and starts no worktree copy", () => {
	const { main, worktree } = makeWorktreePair();
	writeGuardStub(worktree, "silent");

	const result = runUnion(main, "PreToolUse", sessionShell.claude(`node ${LOCAL_APPROVE} x`, worktree));
	assert.match(denyText(result.stdout) ?? "", /^Approval is a human step\./);
	assert.equal(result.ran, 0);
});

test("a worktree copy's allow, updatedInput, and additionalContext never reach the host", () => {
	for (const kind of ["allow", "rewrite", "context"] as const) {
		const { main, worktree } = makeWorktreePair();
		writeGuardStub(worktree, kind);

		const result = runUnion(main, "PreToolUse", sessionShell.claude("ls", worktree));
		assert.equal(result.ran, 1, `${kind} stub never ran`);
		assert.equal(result.stdout, "", kind);
		assert.doesNotMatch(result.stdout, /permissionDecision|updatedInput|WT-ALLOW|WT-REWRITE|WT-CONTEXT/);
	}
});

test("a worktree copy that crashes, prints text that is not JSON, or runs past its deadline costs only its own verdict", () => {
	for (const kind of ["throws", "notJson", "sleeper"] as const) {
		const { main, worktree } = makeWorktreePair();
		const stub = writeGuardStub(worktree, kind);

		const result = runUnion(main, "PreToolUse", sessionShell.claude("ls", worktree), {
			PRISM_HOOK_UNION_DEADLINE_MS: "1500",
		});
		assert.equal(result.ran, 1, `${kind} stub never ran`);
		assert.equal(result.stdout, "", kind);
		assert.ok(result.stderr.includes(realpathSync.native(stub)), `${kind}: ${result.stderr}`);
		assert.ok(result.elapsedMs < 15000, `${kind} took ${result.elapsedMs} ms`);
	}
});

test("a session in an unrelated checkout holding a guard copy runs no second copy", () => {
	const root = makeGitRepo();
	copyRuntime(root);
	writeGuardStub(root, "deny");
	const { main } = makeWorktreePair();

	const result = runUnion(main, "PreToolUse", sessionShell.claude("ls", root));
	assert.equal(result.stdout, "");
	assert.equal(result.ran, 0);
});

test("the prompt arm runs only the main checkout's copy, so a worktree copy never decides whether a token is written", () => {
	const { main, worktree } = makeWorktreePair();
	writeGuardStub(worktree, "tokenOnEveryPrompt");
	const token = worktreeTokenPath(worktree);

	const hello = runUnion(main, "UserPromptSubmit", prompt.claude("hello", worktree), { TEST_TOKEN: token });
	assert.equal(existsSync(token), false);
	assert.equal(hello.ran, 0);

	runUnion(main, "UserPromptSubmit", prompt.claude(`approve ${INTENT}`, worktree), { TEST_TOKEN: token });
	assert.equal(existsSync(token), true);
	assert.equal(existsSync(path.join(main, TOKEN)), false);
});

test("a chat approval from a worktree runs the main checkout's approve.mjs, which stamps the worktree's file", () => {
	const { main, worktree } = makeWorktreePair();
	place(worktree, INTENT, COMPLETE_DRAFT);
	execFileSync("git", ["config", "user.name", "Ada"], { cwd: worktree });
	const guard = path.join(main, GUARD_PATH);

	const reply = runGuard(guard, "UserPromptSubmit", prompt.claude(`approve ${INTENT}`, worktree));
	const { script, target } = namedCommand(reply.stdout);
	const command = `node ${script} ${target}`;

	const otherSession = runGuard(guard, "PreToolUse", {
		...sessionShell.claude(command, worktree),
		session_id: "s2",
	});
	assert.match(denyText(otherSession.stdout) ?? "", /^Approval is a human step\./);

	const allowed = runGuard(guard, "PreToolUse", sessionShell.claude(command, worktree));
	assert.equal(allowed.stdout, "", allowed.stderr);

	const run = spawnSync(process.execPath, [script, target], {
		cwd: worktree,
		env: cleanEnv({ CLAUDECODE: "1", CLAUDE_CODE_SESSION_ID: "s1" }),
		encoding: "utf8",
	});
	assert.equal(run.status, 0, `${run.stdout}${run.stderr}`);
	assert.match(readFileSync(path.join(worktree, INTENT), "utf8"), /^status: approved$/m);
	assert.equal(existsSync(worktreeTokenPath(worktree)), false);

	placeWorktreeToken(worktree);
	const worktreeScript = runGuard(guard, "PreToolUse", sessionShell.claude(`node ${LOCAL_APPROVE} ${INTENT}`, worktree));
	assert.match(denyText(worktreeScript.stdout) ?? "", /^Approval is a human step\./);
});

test("a worktree session's bare commit.mjs commit of approve.mjs passes both copies", () => {
	const { main, worktree } = makeWorktreePair();
	const guard = path.join(main, GUARD_PATH);
	const commit = `node scripts/ai-skills/hooks/plan/commit.mjs "x" ${LOCAL_APPROVE}`;

	assert.equal(runGuard(guard, "PreToolUse", sessionShell.claude(commit, worktree)).stdout, "");
	assert.match(
		denyText(runGuard(guard, "PreToolUse", sessionShell.claude(`${commit} && true`, worktree)).stdout) ?? "",
		/^Approval is a human step\./
	);
});

test("a worktree session's bare commit of approve.mjs through the main checkout's commit.mjs passes both copies", () => {
	const { main, worktree } = makeWorktreePair();
	const guard = path.join(main, GUARD_PATH);
	const mainCommit = path
		.join(resolveFixtureRoot(main), "scripts/ai-skills/hooks/plan/commit.mjs")
		.split(path.sep)
		.join("/");
	const commit = `node ${mainCommit} "x" ${LOCAL_APPROVE}`;

	const result = runGuard(guard, "PreToolUse", sessionShell.claude(commit, worktree));
	assert.equal(result.stdout, "", result.stderr);
	assert.match(
		denyText(runGuard(guard, "PreToolUse", sessionShell.claude(`${commit} && true`, worktree)).stdout) ?? "",
		/^Approval is a human step\./
	);
});

// The approve guard at 87de7b42 predates the child flag. CI checks out at
// depth 1, where that commit is missing, so a flag-blind copy of the current
// runtime stands in: its union module reads a renamed flag, which is the one
// behavior the older guard's cost rests on.
const OLDER_GUARD_COMMIT = "87de7b42";

function olderGuardText(): string | null {
	const repoRoot = path.resolve(path.dirname(HOOK), "..", "..", "..");
	const env = cleanEnv();
	for (const name of ["GIT_DIR", "GIT_WORK_TREE", "GIT_COMMON_DIR"]) delete env[name];
	try {
		execFileSync("git", ["cat-file", "-e", `${OLDER_GUARD_COMMIT}^{commit}`], {
			cwd: repoRoot,
			env,
			stdio: "ignore",
		});

		return execFileSync("git", ["show", `${OLDER_GUARD_COMMIT}:${GUARD_PATH}`], {
			cwd: repoRoot,
			env,
			encoding: "utf8",
		});
	} catch {
		return null;
	}
}

function makeFlagBlind(worktree: string): void {
	const module = path.join(worktree, "scripts/ai-skills/hooks/lib/worktree-union.mjs");
	writeFileSync(
		module,
		readFileSync(module, "utf8").replaceAll("PRISM_HOOK_UNION_PARENT", "PRISM_HOOK_UNION_PARENT_UNREAD")
	);
}

const OLDER_GUARDS: [string, (worktree: string) => void][] = [
	["a flag-blind copy of the current guard", makeFlagBlind],
];
const olderText = olderGuardText();
if (olderText !== null)
	OLDER_GUARDS.push([
		`the guard at ${OLDER_GUARD_COMMIT}`,
		(worktree) => {
			place(worktree, GUARD_PATH, olderText);
		},
	]);

for (const [label, install] of OLDER_GUARDS) {
	test(`a worktree holding ${label} denies a chat approval's command with text naming the terminal command`, () => {
		const { main, worktree } = makeWorktreePair();
		place(worktree, INTENT, DRAFT);
		install(worktree);
		const guard = path.join(main, GUARD_PATH);

		const { script, target } = namedCommand(
			runGuard(guard, "UserPromptSubmit", prompt.claude(`approve ${INTENT}`, worktree)).stdout
		);
		const denied = runGuard(guard, "PreToolUse", sessionShell.claude(`node ${script} ${target}`, worktree));
		assert.match(
			denyText(denied.stdout) ?? "",
			new RegExp(`run \`node ${escapeRegExp(LOCAL_APPROVE)} <artifact>\` in their own terminal`)
		);
	});
}

test("prompt arm in an unrelated checkout holding a guard copy keeps this guard", () => {
	const root = makeGitRepo();
	copyRuntime(root);
	const child = runPromptHook("claude", prompt.claude(`approve ${INTENT}`, root));

	assert.match(
		child.stdout,
		new RegExp(`run exactly \`node ${escapeRegExp(approveCommandPath(root))} `)
	);
});

test("prompt arm writes nothing outside a git checkout and still exits 0", () => {
	const root = makeRepo();
	const child = runPromptHook("claude", prompt.claude("approve", root));
	assert.equal(child.stdout, "");
	assert.equal(existsSync(path.join(root, TOKEN)), false);
});

test("prompt arm writes nothing for a prompt that negates the approval", () => {
	const root = makeGitRepo();
	runPromptHook("claude", prompt.claude("don't approve this yet", root));
	assert.equal(readToken(root), null);
});

test("prompt arm writes nothing for a payload with no session id", () => {
	const root = makeGitRepo();
	runPromptHook("claude", prompt.claude("approve", root, ""));
	assert.equal(readToken(root), null);
});

test("the claude prompt arm declines Cursor's beforeSubmitPrompt payload", () => {
	const root = makeGitRepo();
	const child = spawnSync(
		process.execPath,
		[HOOK, "--tool=claude", "--event=UserPromptSubmit"],
		{
			input: JSON.stringify(cursorPrompt("approve", root)),
			env: cleanEnv(),
			encoding: "utf8",
		}
	);
	assert.equal(child.status, 0, child.stderr);
	assert.equal(readToken(root), null);
});

test("a tool-call event never writes a token, even with an approve prompt in the payload", () => {
	const root = makeGitRepo();
	for (const tool of TOOLS)
		runHook(tool, {
			...sessionShell[tool]("ls", root),
			...prompt[tool]("approve", root),
			hook_event_name: EVENTS[tool],
		});
	assert.equal(readToken(root), null);
});

// --- Chat approval: the execution arm lets the bare command through on a fresh token ---

for (const tool of TOOLS) {
	test(`execution arm passes the chat command in ${tool} on a fresh token from the same session`, () => {
		const root = makeGitRepo();
		placeToken(root);
		assertPasses(tool, sessionShell[tool](CHAT_COMMAND, root));
	});

	test(`execution arm passes the chat command in ${tool} on a token its own prompt arm wrote`, () => {
		const root = makeGitRepo();
		runPromptHook(tool, prompt[tool]("approve", root));
		assertPasses(tool, sessionShell[tool](CHAT_COMMAND, root));
	});
}

test("execution arm passes the chat command on a token written an hour ago", () => {
	const root = makeGitRepo();
	placeToken(root, {
		prompted_at: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
	});
	assertPasses("claude", sessionShell.claude(CHAT_COMMAND, root));
});

test("execution arm passes a PowerShell chat command spelled with a drive letter and backslashes", (t) => {
	if (process.platform !== "win32") {
		t.skip("a drive-letter path resolves only on Windows");

		return;
	}

	const root = makeGitRepo();
	placeToken(root);
	assertPasses("claude", {
		tool_name: "PowerShell",
		tool_input: {
			command: `node ${APPROVE_PATH} ${INTENT}`,
		},
		session_id: "s1",
		cwd: root,
	});
});

test("execution arm denies a drive-letter chat command that names another file, even under a fresh token", () => {
	const root = makeGitRepo();
	placeToken(root);
	assertExecDenied(
		"claude",
		sessionShell.claude(`node C:/elsewhere/plan/approve.mjs ${INTENT}`, root)
	);
});

test("execution arm passes a relative chat command that resolves to the real approve.mjs", (t) => {
	const root = makeGitRepo();
	mkdirSync(path.join(root, "scripts/ai-skills/hooks/plan"), { recursive: true });
	if (
		!tryLink(
			APPROVE_PATH,
			path.join(root, "scripts/ai-skills/hooks/plan/approve.mjs")
		)
	)
		return t.skip("symlinks need privilege on this Windows host");

	placeToken(root);
	assertPasses(
		"claude",
		sessionShell.claude(`node scripts/ai-skills/hooks/plan/approve.mjs ${INTENT}`, root)
	);
});

test("execution arm denies the chat command on a fresh token when approve.mjs is a copy", () => {
	const root = makeGitRepo();
	place(root, "scripts/ai-skills/hooks/plan/approve.mjs", readFileSync(APPROVE_PATH, "utf8"));
	placeToken(root);
	assertExecDenied(
		"claude",
		sessionShell.claude(`node scripts/ai-skills/hooks/plan/approve.mjs ${INTENT}`, root)
	);
});

const CHAT_DENIES: [string, (root: string) => void, string][] = [
	["no token", () => {}, CHAT_COMMAND],
	[
		"a token from another session",
		(root) => placeToken(root, { session: "s2" }),
		CHAT_COMMAND,
	],
	[
		"an unreadable token",
		(root) => place(root, TOKEN, "approve"),
		CHAT_COMMAND,
	],
	["a fresh token and a leading cd", placeToken, `cd . && ${CHAT_COMMAND}`],
	[
		"a fresh token and a leading assignment",
		placeToken,
		`CLAUDE_CODE_SESSION_ID=s1 ${CHAT_COMMAND}`,
	],
	[
		"a fresh token and a second command",
		placeToken,
		`${CHAT_COMMAND}; echo done`,
	],
	["a fresh token and a pipe", placeToken, `${CHAT_COMMAND} | cat`],
	["a fresh token and a redirect", placeToken, `${CHAT_COMMAND} > out.txt`],
	[
		"a fresh token and an expansion",
		placeToken,
		`node ${APPROVE_COMMAND_PATH} $(echo ${INTENT})`,
	],
	[
		"a fresh token and a quoted path",
		placeToken,
		`node '${APPROVE_COMMAND_PATH}' ${INTENT}`,
	],
	[
		"a fresh token and a node option",
		placeToken,
		`node --import x ${APPROVE_COMMAND_PATH} ${INTENT}`,
	],
	["a fresh token and an extra argument", placeToken, `${CHAT_COMMAND} y`],
	[
		"a fresh token and a script path that doesn't exist",
		placeToken,
		`node scripts/ai-skills/hooks/plan/approve.mjs ${INTENT}`,
	],
	[
		"a fresh token and the copy written beside it",
		placeToken,
		`cp ${APPROVE_COMMAND_PATH} scripts/ai-skills/hooks/plan/approve.mjs; node scripts/ai-skills/hooks/plan/approve.mjs ${INTENT}`,
	],
];

for (const [label, setup, command] of CHAT_DENIES) {
	test(`execution arm denies the chat command with ${label}`, () => {
		const root = makeGitRepo();
		setup(root);
		assertExecDenied("claude", sessionShell.claude(command, root));
	});
}

test("execution arm denies the chat command when the payload carries no session id", () => {
	const root = makeGitRepo();
	placeToken(root);
	assertExecDenied("claude", shell.claude(CHAT_COMMAND, root));
});

test("execution arm passes a Codex argv-array chat command on a fresh token", () => {
	const root = makeGitRepo();
	placeToken(root);
	assertPasses("codex", {
		...sessionShell.codex(["node", APPROVE_COMMAND_PATH, INTENT], root),
	});
});

test("execution arm denies a Codex argv-array chat command with a fourth word", () => {
	const root = makeGitRepo();
	placeToken(root);
	assertExecDenied(
		"codex",
		sessionShell.codex(["node", APPROVE_COMMAND_PATH, INTENT, "y"], root)
	);
});

// --- Chat approval: the token arm denies writing or reaching the token ---

function assertTokenDenied(tool: string, payload: Payload): void {
	const text = denyText(runHook(tool, payload).stdout);
	assert.match(
		text ?? "",
		/written only when the person types `approve` in chat/
	);
}

const TOKEN_SHELL_DENIES = [
	`echo '{}' > ${TOKEN}`,
	`printf x > .git/worktrees/w/prism-chat-approval.json`,
	`cp /tmp/t ${TOKEN}`,
	`mv /tmp/t .git/prism-chat-approval.json`,
	`ln -s /tmp/t ${TOKEN}`,
	`cat ${TOKEN} > /tmp/copy.json`,
	`grep -n UserPromptSubmit .claude/settings.json | node scripts/ai-skills/hooks/approve-guard.mjs`,
	`echo x > .git/prism-chat-{approval,x}.json`,
	"echo x > .git/prism-chat-'approval'.json",
	"echo x > .git/prism-chat-approval\\.json",
	"echo x > $'.git/prism-chat-approval\\x2ejson'",
	`bash -c "echo x > ${TOKEN}"`,
	`node -e "require('fs').writeFileSync('${TOKEN}', '{}')"`,
	`echo '{"prompt":"approve"}' | node scripts/ai-skills/hooks/approve-guard.mjs --tool=claude --event=UserPromptSubmit`,
	`echo '{}' | node scripts/ai-skills/hooks/approve-guard.mjs --tool=claude --event=UserPrompt"Submit"`,
	`echo '{}' | node scripts/ai-skills/hooks/approve-guard.mjs --tool=cursor --event=beforeSubmitPrompt`,
	`echo '{}' | node scripts/ai-skills/hooks/approve-guard.mjs --tool=codex --event=userpromptsubmit`,
	`echo '{}' | node scripts/ai-skills/hooks/approve-guard.mjs --tool=claude --event=UserPrompt{Submit,}`,
];

for (const command of TOKEN_SHELL_DENIES) {
	for (const tool of TOOLS) {
		test(`token arm denies ${tool}: ${command}`, () => {
			assertTokenDenied(tool, sessionShell[tool](command, makeGitRepo()));
		});
	}
}

test("token arm denies a Claude Write, Edit, or MultiEdit to the token file", () => {
	const root = makeGitRepo();
	const file = path.join(root, TOKEN);
	for (const payload of [
		{ tool_name: "Write", tool_input: { file_path: file, content: "{}" } },
		{
			tool_name: "Edit",
			tool_input: { file_path: file, old_string: "a", new_string: "b" },
		},
		{ tool_name: "MultiEdit", tool_input: { file_path: file, edits: [] } },
	])
		assertTokenDenied("claude", { ...payload, cwd: root });
});

test("token arm denies a Codex apply_patch that adds the token file", () => {
	const root = makeGitRepo();
	assertTokenDenied("codex", {
		tool_name: "apply_patch",
		tool_input: {
			command: `*** Begin Patch\n*** Add File: ${TOKEN}\n+{}\n*** End Patch`,
		},
		cwd: root,
	});
});

test("token arm denies a Codex apply_patch that edits another file when the patch text names the token file", () => {
	const root = makeGitRepo();
	assertTokenDenied("codex", {
		tool_name: "apply_patch",
		tool_input: {
			command: `*** Begin Patch\n*** Update File: docs/notes.md\n@@\n-old\n+see ${TOKEN}\n*** End Patch`,
		},
		cwd: root,
	});
});

test("token arm passes a Claude Edit that names the token file only in new_string", () => {
	const root = makeGitRepo();
	assertPasses("claude", {
		tool_name: "Edit",
		tool_input: {
			file_path: path.join(root, "docs/notes.md"),
			old_string: "old",
			new_string: `see ${TOKEN}`,
		},
		cwd: root,
	});
});

const TOKEN_SHELL_PASSES = [
	`cat ${TOKEN}`,
	"grep -n UserPromptSubmit .claude/settings.json",
	'grep -n -i "UserPromptSubmit\\|APPROVE_" scripts/ai-skills/hooks/approve-guard.mjs | head -12',
	"rg beforeSubmitPrompt .cursor/hooks.json",
	'git commit -m "ACME-1: Document the UserPromptSubmit arm" -- docs/hooks.md',
	`git log -1 -- ${TOKEN}`,
];

for (const command of TOKEN_SHELL_PASSES) {
	test(`token arm passes a read-only command: ${command}`, () => {
		assertPasses("claude", sessionShell.claude(command, makeGitRepo()));
	});
}

test("token arm passes a commit message saying submit inside syntax it can't read", () => {
	assertPasses(
		"claude",
		sessionShell.claude(
			"git commit -m \"$(cat <<'EOF'\nThe prompt-submit arm reads the worktree's git dir.\nEOF\n)\"",
			makeGitRepo()
		)
	);
});

test("token arm passes a file edit whose content, not target, names a prompt event", () => {
	const root = makeGitRepo();
	assertPasses("claude", {
		tool_name: "Write",
		tool_input: {
			file_path: path.join(root, ".claude/settings.json"),
			content: '{ "hooks": { "UserPromptSubmit": [] } }',
		},
		cwd: root,
	});
});

// The source tree keeps the guard non-executable, and `prism update` sets the
// executable bit on the delivered copy, so the test runs a chmodded copy.
test("the guard runs as an executable through its shebang", (t) => {
	if (process.platform === "win32") {
		t.skip("Windows has no executable bit to run through a shebang");

		return;
	}

	const copy = mkdtempSync(path.join(os.tmpdir(), "approve-guard-shebang-"));
	TEMP_ROOTS.push(copy);
	cpSync(path.dirname(HOOK), copy, { recursive: true });
	const executable = path.join(copy, path.basename(HOOK));
	chmodSync(executable, 0o755);

	const child = spawnSync(executable, ["--tool=claude", "--event=PreToolUse"], {
		input: JSON.stringify(
			shell.claude(
				"node scripts/ai-skills/hooks/plan/approve.mjs x",
				makeRepo()
			)
		),
		env: cleanEnv(),
		encoding: "utf8",
	});
	assert.equal(child.status, 0, child.stderr);
	assert.match(denyText(child.stdout) ?? "", /Approval is a human step/);
});
