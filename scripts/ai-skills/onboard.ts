#!/usr/bin/env -S npx tsx
/**
 * `prism onboard` — the config write, rule generation, and resume state Atlas
 * needs, as commands a consumer can run.
 *
 * In a consumer repo PRISM's `scripts/ai-skills/lib/` is bundled into
 * `dist/cli.js` rather than shipped as importable files, so the onboarding
 * skill calls these actions instead of `writeOnboardingConfig`,
 * `RULE_GENERATORS`, and the state functions. `write-config` and
 * `generate-rules` read one answers file the agent writes, and every action
 * writes only under the resolved consumer root: `.ai-skills/`,
 * `.ai-skills/registry/`, `.prism/rules/`, and `.prism/review/stack/`.
 */
import fs from "node:fs/promises";
import path from "node:path";

import { isDirectCliEntry } from "./lib/cli-entry";
import type { GitHooksConfig, HooksConfig } from "./lib/config-defaults";
import { assertInsideGitRepo, resolveConsumerRoot } from "./lib/consumer-root";
import { buildConfigDefaults } from "./lib/detect-git-hooks";
import {
	writeOnboardingConfig,
	type WriteOnboardingConfigOptions,
} from "./lib/onboarding-config";
import { RULE_GENERATORS, type RuleGenerationEntry } from "./lib/onboarding-run";
import {
	initialState,
	loadState,
	markStepComplete,
	nextIncompleteStep,
	saveState,
} from "./lib/onboarding-state";
import type {
	DocumentationConfig,
	OnboardingConfig,
	OnboardingState,
} from "./lib/onboarding-types";
import type { GenerateOptions, RuleGenerator } from "./lib/rule-generators/types";
import type { DetectedFramework, DetectedLanguage } from "./lib/stack-detect";
import { resolveSelfPrismSource } from "./update";

export const USAGE = `prism onboard — Atlas's config write, rule generation, and resume state

Usage:
  prism onboard write-config --answers <file>
  prism onboard generate-rules --answers <file> [--force]
  prism onboard state
  prism onboard state mark <step>... [--mode <mode>]

Pass --consumer <path> to target a specific consumer repo.`;

const STATE_FILE = path.join(".ai-skills", "registry", "onboarding-state.json");

const MODES: ReadonlyArray<OnboardingState["mode"]> = [
	"first-install",
	"init-bootstrapped",
	"reconfigure",
	"first-contact",
	"dogfood-self",
];

const CONFIDENCE_LEVELS: ReadonlyArray<DetectedLanguage["confidence"]> = ["high", "medium", "low"];

/**
 * Every language name the rule generators handle, `unknown` included because
 * they skip it. Typed as a record so a name added to `DetectedLanguage` fails
 * the type check until it lands here too.
 */
const KNOWN_LANGUAGES: Readonly<Record<DetectedLanguage["name"], true>> = {
	typescript: true,
	javascript: true,
	php: true,
	python: true,
	go: true,
	rust: true,
	ruby: true,
	elixir: true,
	java: true,
	unknown: true,
};

/** An answers file read and checked: the flow config and the writer's options. */
export interface OnboardAnswers {
	config: OnboardingConfig;
	options: WriteOnboardingConfigOptions;
}

/** One generated, skipped, or failed rule file. A generator that threw has `path: null` and an `error:` reason. */
export interface OnboardRuleEntry {
	generator: RuleGenerationEntry["generator"];
	path: string | null;
	written: boolean;
	reason: string;
}

export interface OnboardStateReport<S = OnboardingState | null> {
	state: S;
	next: string | null;
}

type OnboardGenerator = { name: RuleGenerationEntry["generator"]; run: RuleGenerator };

/**
 * Reads and checks an answers file.
 *
 * Checks the types of the required `OnboardingConfig` keys, the `techStack`
 * arrays and language names, `commands`, `hooks`, and `gitHooks`, throwing on
 * the first bad field.
 * Everything else, such as the ticket prefix pattern, is left to the writer's
 * validator, the same one every config write runs.
 */
export async function readOnboardAnswers(answersPath: string): Promise<OnboardAnswers> {
	let parsed: unknown;

	try {
		parsed = JSON.parse(await fs.readFile(answersPath, "utf8"));
	} catch (error) {
		throw new Error(`prism onboard: could not read answers file ${answersPath}: ${describeError(error)}`);
	}

	if (!isPlainObject(parsed)) {
		throw new Error(`prism onboard: answers file ${answersPath} must hold a JSON object`);
	}

	for (const key of ["project", "ticketPrefix", "githubOwner", "githubRepo", "linearTeam", "productDomain"]) {
		requireType(typeof parsed[key] === "string", key, "a string");
	}

	requireType(
		Array.isArray(parsed.existingStandards) &&
			parsed.existingStandards.every((item) => typeof item === "string"),
		"existingStandards",
		"an array of strings"
	);

	const techStack = parsed.techStack;
	requireType(isPlainObject(techStack), "techStack", "an object with languages and frameworks arrays");
	const stack = techStack as Record<string, unknown>;
	const languages = readStackEntries(stack.languages, "techStack.languages") as DetectedLanguage[];
	const unknownLanguage = languages.find((language) => !Object.hasOwn(KNOWN_LANGUAGES, language.name));
	requireType(
		unknownLanguage === undefined,
		"techStack.languages",
		`names the rule generators know (${Object.keys(KNOWN_LANGUAGES).join(", ")}), not ${JSON.stringify(unknownLanguage?.name)}`
	);
	const frameworks = readStackEntries(stack.frameworks, "techStack.frameworks") as DetectedFramework[];

	const config: OnboardingConfig = {
		project: parsed.project as string,
		ticketPrefix: parsed.ticketPrefix as string,
		githubOwner: parsed.githubOwner as string,
		githubRepo: parsed.githubRepo as string,
		linearTeam: parsed.linearTeam as string,
		productDomain: parsed.productDomain as string,
		existingStandards: parsed.existingStandards as string[],
		techStack: { languages, frameworks },
	};

	if (parsed.documentation !== undefined) {
		config.documentation = readDocumentation(parsed.documentation);
	}

	if (parsed.commands !== undefined) {
		config.commands = readCommands(parsed.commands);
	}

	if (parsed.hooks !== undefined) {
		config.hooks = readHooks(parsed.hooks);
	}

	if (parsed.gitHooks !== undefined) {
		config.gitHooks = readGitHooks(parsed.gitHooks);
	}

	const options: WriteOnboardingConfigOptions = {};
	for (const key of ["org", "defaultBranch", "slackChannel", "linearWorkspace"] as const) {
		if (parsed[key] !== undefined) {
			requireType(typeof parsed[key] === "string", key, "a string");
			options[key] = parsed[key] as string;
		}
	}

	return { config, options };
}

/**
 * Writes `.ai-skills/config.json` from the answers.
 *
 * A `hooks` or `gitHooks` key still absent after the answers and the on-disk
 * carry-over is filled from the defaults, so a new config with no `hooks`
 * answer gets both gates on.
 */
export async function runOnboardWriteConfig(
	consumerRepoRoot: string,
	answers: OnboardAnswers
): Promise<{ path: string }> {
	const result = await writeOnboardingConfig(consumerRepoRoot, answers.config, {
		...answers.options,
		defaults: await buildConfigDefaults(consumerRepoRoot),
	});

	return { path: result.path };
}

/**
 * Runs each rule generator against the answers' stack, never re-detecting,
 * because a stack the person corrected has to reach the generators.
 *
 * Each generator runs in its own try/catch, so one that throws is reported
 * with its error while the rest still write. `runRuleGenerators` lets one
 * throw stop the rest, and a consumer can't call the generators one at a time.
 */
export async function runOnboardGenerateRules(
	consumerRepoRoot: string,
	answers: OnboardAnswers,
	options: GenerateOptions & { generators?: ReadonlyArray<OnboardGenerator> } = {}
): Promise<{ entries: OnboardRuleEntry[]; failed: boolean }> {
	const { generators = RULE_GENERATORS, ...generateOptions } = options;
	const entries: OnboardRuleEntry[] = [];
	let failed = false;

	for (const { name, run } of generators) {
		try {
			for (const result of await run(answers.config, consumerRepoRoot, generateOptions)) {
				entries.push({ generator: name, path: result.path, written: result.written, reason: result.reason });
			}
		} catch (error) {
			failed = true;
			entries.push({ generator: name, path: null, written: false, reason: `error: ${describeError(error)}` });
		}
	}

	return { entries, failed };
}

/** Reads the onboarding state and its next incomplete step. */
export async function runOnboardState(consumerRepoRoot: string): Promise<OnboardStateReport> {
	const state = await readState(consumerRepoRoot);

	return { state, next: state === null ? null : nextIncompleteStep(state) };
}

/**
 * Marks each named step complete and saves the state once.
 *
 * Builds a fresh state in `mode` when none exists. An existing state keeps
 * its own mode. An unknown step throws before anything is saved.
 */
export async function runOnboardStateMark(
	consumerRepoRoot: string,
	steps: string[],
	mode: OnboardingState["mode"] = "first-install"
): Promise<OnboardStateReport<OnboardingState>> {
	let state = (await readState(consumerRepoRoot)) ?? initialState(mode);

	for (const step of steps) {
		state = markStepComplete(state, step);
	}

	await saveState(consumerRepoRoot, state);

	return { state, next: nextIncompleteStep(state) };
}

/** Parses `prism onboard` arguments, runs the action, prints its JSON, and returns the exit code. */
export async function runOnboardCli(argv: string[]): Promise<number> {
	try {
		const { positional, answers, mode, consumer, force } = parseArgs(argv);
		const consumerRepoRoot = resolveConsumerRoot({
			explicitConsumer: consumer,
			cwd: process.cwd(),
			selfPrismRoot: resolveSelfPrismSource(),
		});
		assertInsideGitRepo(consumerRepoRoot);
		const [action, ...rest] = positional;

		if (action === "write-config" && rest.length === 0) {
			printJson(await runOnboardWriteConfig(consumerRepoRoot, await readOnboardAnswers(requireAnswers(answers))));

			return 0;
		}

		if (action === "generate-rules" && rest.length === 0) {
			const result = await runOnboardGenerateRules(
				consumerRepoRoot,
				await readOnboardAnswers(requireAnswers(answers)),
				{ force }
			);
			printJson({ entries: result.entries });

			return result.failed ? 1 : 0;
		}

		if (action === "state" && rest.length === 0) {
			printJson(await runOnboardState(consumerRepoRoot));

			return 0;
		}

		if (action === "state" && rest[0] === "mark" && rest.length > 1) {
			printJson(await runOnboardStateMark(consumerRepoRoot, rest.slice(1), readMode(mode)));

			return 0;
		}

		throw new Error(USAGE);
	} catch (error) {
		console.error(describeError(error));

		return 1;
	}
}

async function readState(consumerRepoRoot: string): Promise<OnboardingState | null> {
	let state: unknown;

	try {
		state = await loadState(consumerRepoRoot);
	} catch (error) {
		throw unreadableState(consumerRepoRoot, describeError(error));
	}

	if (state !== null && !(isPlainObject(state) && Array.isArray(state.steps))) {
		throw unreadableState(consumerRepoRoot, "it holds no steps array");
	}

	return state as OnboardingState | null;
}

/** A state file that won't parse is never overwritten, because the skill asks the person before restarting state. */
function unreadableState(consumerRepoRoot: string, detail: string): Error {
	return new Error(
		`prism onboard: ${path.join(consumerRepoRoot, STATE_FILE)} could not be read (${detail}). Fix or remove it, then run again.`
	);
}

function parseArgs(argv: string[]): {
	positional: string[];
	answers: string | null;
	mode: string | null;
	consumer: string | null;
	force: boolean;
} {
	const values: Record<string, string | null> = { answers: null, mode: null, consumer: null };
	const positional: string[] = [];
	let force = false;

	for (let index = 0; index < argv.length; index += 1) {
		const arg = argv[index];

		if (arg === "--force") {
			force = true;
			continue;
		}

		if (!arg.startsWith("--")) {
			positional.push(arg);
			continue;
		}

		const [flag, inline] = arg.slice(2).split(/=(.*)/s, 2);
		if (!(flag in values)) {
			throw new Error(`prism onboard: unknown flag --${flag}\n\n${USAGE}`);
		}

		let value = inline;
		if (value === undefined) {
			index += 1;
			value = argv[index];
		}

		if (value === undefined || value.length === 0) {
			throw new Error(`prism onboard: --${flag} needs a value\n\n${USAGE}`);
		}

		values[flag] = value;
	}

	return { positional, answers: values.answers, mode: values.mode, consumer: values.consumer, force };
}

function requireAnswers(answers: string | null): string {
	if (answers === null) {
		throw new Error(`prism onboard: --answers <file> is required\n\n${USAGE}`);
	}

	return path.resolve(process.cwd(), answers);
}

function readMode(mode: string | null): OnboardingState["mode"] | undefined {
	if (mode === null) {
		return undefined;
	}

	if (!(MODES as readonly string[]).includes(mode)) {
		throw new Error(`prism onboard: --mode must be one of ${MODES.join(", ")} (got ${JSON.stringify(mode)})`);
	}

	return mode as OnboardingState["mode"];
}

function readStackEntries(value: unknown, field: string): Array<DetectedLanguage | DetectedFramework> {
	requireType(
		Array.isArray(value) && value.every((entry) => isPlainObject(entry) && typeof entry.name === "string"),
		field,
		"an array of objects with a string name"
	);

	return (value as Array<Record<string, unknown>>).map((entry) => ({
		name: entry.name as DetectedLanguage["name"],
		confidence: CONFIDENCE_LEVELS.includes(entry.confidence as DetectedLanguage["confidence"])
			? (entry.confidence as DetectedLanguage["confidence"])
			: "high",
		evidence: Array.isArray(entry.evidence) ? entry.evidence.filter((item) => typeof item === "string") : [],
	}));
}

/**
 * Checks `commands` is a plain object of strings.
 *
 * The writer spreads the block into the config, so `null` would write `{}`
 * over the team's block and a string or array would write index-keyed slots.
 */
function readCommands(value: unknown): Record<string, string> {
	requireType(isPlainObject(value), "commands", "an object of command strings");

	for (const [slot, command] of Object.entries(value as Record<string, unknown>)) {
		requireType(typeof command === "string", `commands.${slot}`, "a string");
	}

	return { ...(value as Record<string, string>) };
}

/**
 * Checks `hooks` is a plain object holding only the keys the gates read, with
 * boolean gate keys and a whole-millisecond timeout of at least 1000, the
 * schema's minimum. A misspelled key is rejected, because the fill would add
 * the real key beside it switched on.
 */
function readHooks(value: unknown): HooksConfig {
	requireType(isPlainObject(value), "hooks", "an object");
	const hooks = value as Record<string, unknown>;
	requireKnownKeys(hooks, "hooks", ["commitCleanupPass", "pushVerification", "pushVerificationTimeoutMs"]);

	for (const key of ["commitCleanupPass", "pushVerification"]) {
		requireType(hooks[key] === undefined || typeof hooks[key] === "boolean", `hooks.${key}`, "a boolean");
	}

	const timeout = hooks.pushVerificationTimeoutMs;
	requireType(
		timeout === undefined || (Number.isInteger(timeout) && (timeout as number) >= 1000),
		"hooks.pushVerificationTimeoutMs",
		"an integer of at least 1000"
	);

	return { ...hooks } as HooksConfig;
}

/**
 * Checks `gitHooks` holds only the `preCommit` and `prePush` slots, and each
 * entry only its schema fields: a string `command`, a non-empty string `globs`
 * list, and, for `preCommit`, a string `fix` when one is given. A misspelled
 * slot is rejected, because the fill would add the detected entry beside it.
 *
 * An entry whose `command` is `""` needs no `globs`, because that is the
 * documented off switch.
 */
function readGitHooks(value: unknown): GitHooksConfig {
	requireType(isPlainObject(value), "gitHooks", "an object");
	const gitHooks = value as Record<string, unknown>;
	requireKnownKeys(gitHooks, "gitHooks", ["preCommit", "prePush"]);

	for (const slot of ["preCommit", "prePush"]) {
		const entry = gitHooks[slot];
		if (entry === undefined) {
			continue;
		}

		requireType(isPlainObject(entry), `gitHooks.${slot}`, "an object");
		const fields = entry as Record<string, unknown>;
		const known = slot === "preCommit" ? ["command", "globs", "fix"] : ["command", "globs"];
		requireKnownKeys(fields, `gitHooks.${slot}`, known);
		requireType(typeof fields.command === "string", `gitHooks.${slot}.command`, "a string");
		requireType(
			(fields.command === "" && fields.globs === undefined) ||
				(Array.isArray(fields.globs) &&
					fields.globs.length > 0 &&
					fields.globs.every((glob) => typeof glob === "string")),
			`gitHooks.${slot}.globs`,
			"a non-empty array of glob strings"
		);

		if (slot === "preCommit") {
			requireType(fields.fix === undefined || typeof fields.fix === "string", "gitHooks.preCommit.fix", "a string");
		}
	}

	return structuredClone(gitHooks) as GitHooksConfig;
}

function readDocumentation(value: unknown): DocumentationConfig {
	requireType(isPlainObject(value), "documentation", "an object");
	const documentation = value as Record<string, unknown>;

	for (const key of ["location", "audience", "format"]) {
		requireType(typeof documentation[key] === "string", `documentation.${key}`, "a string");
	}

	requireType(typeof documentation.keepsDevDocs === "boolean", "documentation.keepsDevDocs", "a boolean");

	return {
		location: documentation.location as string,
		audience: documentation.audience as string,
		keepsDevDocs: documentation.keepsDevDocs as boolean,
		format: documentation.format as string,
	};
}

function requireKnownKeys(block: Record<string, unknown>, field: string, known: string[]): void {
	const unknown = Object.keys(block).find((key) => !known.includes(key));
	requireType(unknown === undefined, `${field}.${unknown}`, `absent: ${field} holds only ${known.join(", ")}`);
}

function requireType(ok: boolean, field: string, expected: string): void {
	if (!ok) {
		throw new Error(`prism onboard: answers field ${field} must be ${expected}`);
	}
}

function printJson(value: unknown): void {
	console.log(JSON.stringify(value, null, 2));
}

function describeError(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

if (isDirectCliEntry("onboard")) {
	runOnboardCli(process.argv.slice(2)).then((code) => {
		process.exitCode = code;
	});
}
