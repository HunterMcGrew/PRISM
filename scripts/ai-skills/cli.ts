#!/usr/bin/env -S npx tsx
/**
 * Consumer-facing `prism` command — the single entry point a consumer repo
 * uses after linking PRISM globally (`pnpm link --global` from the PRISM
 * clone). Dispatches `prism adopt` and `prism update` to the existing
 * adopt/update mains without duplicating their logic. The PRISM source is
 * auto-derived from this script's own location (see `resolveSelfPrismSource`
 * in update.ts), so no `--prism-source` argument is needed; an explicit
 * `--prism-source` flag still overrides.
 *
 * The shebang runs `npx tsx` rather than bare `tsx` so the runtime resolves
 * from PRISM's own node_modules (this file's real path is inside the PRISM
 * clone even when invoked via a global symlink), not the consumer's PATH.
 */
import { runAdoptCli } from "./adopt";
import { runDetectCli } from "./detect";
import { runDoctorCli } from "./doctor";
import { runEjectCli } from "./eject";
import { runHooksCli, USAGE as HOOKS_USAGE } from "./hooks-cli";
import { runInitCli } from "./init";
import { runOnboardCli, USAGE as ONBOARD_USAGE } from "./onboard";
import { runUpdateCli } from "./update";

const USAGE = `prism — PRISM consumer CLI

Usage:
  prism init     Write .ai-skills/config.json so this repo can adopt PRISM (run before adopt)
  prism adopt    Seed .prism/ and project the persona roster into this repo (first run)
  prism detect   Report the detected tech stack, doc layout, and proposed commands as JSON (read-only)
  prism onboard  Write the config, generate team rules, and record onboarding state (Atlas runs it)
  prism update   Pull PRISM's latest canonical content into this repo (steady-state)
  prism doctor   Report install health — config, git repo, sync state, version
  prism hooks install   Point git at PRISM's .githooks (leaves another hooks setup alone)
  prism eject    Remove PRISM from this repo (requires --yes; --dry-run to preview)

Run from your consumer repo root. PRISM source is auto-derived from the linked
PRISM checkout; pass --prism-source <path> to override.

Pass --consumer <path> to target a specific consumer repo (defaults to the
current repo, or — when run from inside a vendored PRISM — the repo that
contains PRISM).`;

const TARGET_FLAGS = "[--consumer <path>] [--prism-source <path>]";

/** Each subcommand's help, opening with its `Usage: prism <subcommand>` line. */
const SUBCOMMAND_USAGE: Record<string, string> = {
	init: `Usage: prism init [--project <name>] [--ticket-prefix <prefix>] [--ticket-system linear|github-issues] [--github-owner <owner>] [--github-repo <repo>] [--linear-team <key>] [--linear-workspace <slug>] [--org <org>] [--default-branch <branch>] [--slack-channel <channel>]

Write .ai-skills/config.json so this repo can adopt PRISM. Prompts for each
missing value on a terminal, and fails naming the flag when there is none.`,
	adopt: `Usage: prism adopt [--dry-run] [--seed-agents-md] ${TARGET_FLAGS}

Seed .prism/ and project the persona roster into this repo, the first time.
--dry-run previews the run and writes nothing. --seed-agents-md writes a
minimal AGENTS.md when the repo has none.`,
	detect: `Usage: prism detect [--consumer <path>]

Print the detected tech stack, doc layout, and proposed commands as JSON.
Writes nothing.`,
	onboard: `Usage: prism onboard <write-config|generate-rules|state> [options]

${ONBOARD_USAGE}`,
	update: `Usage: prism update [--dry-run] ${TARGET_FLAGS}

Pull PRISM's latest content into this repo. --dry-run previews the run and
writes nothing.`,
	doctor: `Usage: prism doctor ${TARGET_FLAGS}

Report install health: config, git repo, sync state, and version.`,
	hooks: HOOKS_USAGE,
	eject: `Usage: prism eject [--yes] [--dry-run] [--consumer <path>]

Remove PRISM from this repo. Without --yes it previews what it would remove.`,
};

/**
 * Flags whose next word is their value, across every subcommand, so a value
 * such as `--mode -h` is never read as a help request.
 */
const VALUE_FLAGS = new Set([
	"--answers",
	"--consumer",
	"--default-branch",
	"--github-owner",
	"--github-repo",
	"--linear-team",
	"--linear-workspace",
	"--mode",
	"--org",
	"--prism-source",
	"--project",
	"--slack-channel",
	"--ticket-prefix",
	"--ticket-system",
]);

/**
 * Whether the words after the subcommand ask for help: `--help` or `-h` in
 * flag position, before any `--`.
 */
function checkWantsHelp(args: string[]): boolean {
	for (let index = 0; index < args.length; index += 1) {
		const arg = args[index];
		if (arg === "--") {
			return false;
		}
		if (arg === "--help" || arg === "-h") {
			return true;
		}
		if (VALUE_FLAGS.has(arg)) {
			index += 1;
		}
	}

	return false;
}

async function main(): Promise<void> {
	const subcommand = process.argv[2];

	// Runs before dispatch so no subcommand can write before its help prints.
	if (
		subcommand !== undefined &&
		Object.hasOwn(SUBCOMMAND_USAGE, subcommand) &&
		checkWantsHelp(process.argv.slice(3))
	) {
		console.log(SUBCOMMAND_USAGE[subcommand]);

		return;
	}

	switch (subcommand) {
		case "init":
			await runInitCli();
			break;
		case "adopt":
			await runAdoptCli();
			break;
		case "detect":
			await runDetectCli();
			break;
		case "onboard":
			process.exitCode = await runOnboardCli(process.argv.slice(3));
			break;
		case "update":
			await runUpdateCli();
			break;
		case "doctor":
			await runDoctorCli();
			break;
		case "hooks":
			await runHooksCli(process.argv.slice(3));
			break;
		case "eject":
			await runEjectCli();
			break;
		case "--help":
		case "-h":
		case undefined:
			console.log(USAGE);
			break;
		default:
			console.error(`prism: unknown subcommand "${subcommand}"\n`);
			console.error(USAGE);
			process.exit(1);
	}
}

main().catch((error: unknown) => {
	console.error(error instanceof Error ? error.message : String(error));
	process.exit(1);
});
