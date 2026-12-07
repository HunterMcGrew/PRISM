/**
 * Coverage for `prism onboard`: writing the config from an answers file,
 * generating the rules from the same file one generator at a time, and
 * reading and marking onboarding state, all in a repo with no
 * `scripts/ai-skills/` directory, as a consumer has.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import assert from "node:assert/strict";

import {
	readOnboardAnswers,
	runOnboardCli,
	runOnboardGenerateRules,
	runOnboardState,
	runOnboardStateMark,
	runOnboardWriteConfig,
} from "./onboard";
import { assertInsideGitRepo } from "./lib/consumer-root";
import { validateOnDiskConfig, type PrismOnDiskConfig } from "./lib/onboarding-config";
import { RULE_GENERATORS } from "./lib/onboarding-run";
import { REASONS } from "./lib/rule-generators/types";

const ANSWERS = {
	project: "Acme",
	ticketPrefix: "ACME",
	githubOwner: "acme",
	githubRepo: "app",
	linearTeam: "",
	productDomain: "A storefront for widgets.",
	existingStandards: [],
	techStack: {
		languages: [{ name: "typescript", confidence: "high", evidence: ["package.json"] }],
		frameworks: [{ name: "next", confidence: "high", evidence: ["package.json"] }],
	},
	commands: { test: "pnpm run test" },
	org: "Acme Corp",
	defaultBranch: "trunk",
};

/** A temp consumer repo with no `scripts/ai-skills/`, plus an answers file written outside it. */
async function withConsumer<T>(
	answers: unknown,
	fn: (root: string, answersPath: string) => Promise<T>
): Promise<T> {
	const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "prism-onboard-"));
	const root = path.join(tempRoot, "consumer");
	const answersPath = path.join(tempRoot, "answers.json");
	await fs.mkdir(root);
	execFileSync("git", ["init", "-q"], { cwd: root, stdio: "ignore" });
	await fs.writeFile(answersPath, JSON.stringify(answers), "utf8");
	try {
		return await fn(root, answersPath);
	} finally {
		await fs.rm(tempRoot, { recursive: true, force: true });
	}
}

async function exists(file: string): Promise<boolean> {
	try {
		await fs.access(file);

		return true;
	} catch {
		return false;
	}
}

/** Runs `runOnboardCli` and returns its exit code and what it printed to stdout and stderr. */
async function runCliCapturing(argv: string[]): Promise<{ code: number; out: string; err: string }> {
	const out: string[] = [];
	const err: string[] = [];
	const savedLog = console.log;
	const savedError = console.error;
	console.log = (...args: unknown[]) => {
		out.push(args.map(String).join(" "));
	};
	console.error = (...args: unknown[]) => {
		err.push(args.map(String).join(" "));
	};
	try {
		const code = await runOnboardCli(argv);

		return { code, out: out.join("\n"), err: err.join("\n") };
	} finally {
		console.log = savedLog;
		console.error = savedError;
	}
}

// --- write-config ---

test("onboard write-config writes a config the validator accepts, under the consumer root only", async () => {
	await withConsumer(ANSWERS, async (root, answersPath) => {
		assert.equal(await exists(path.join(root, "scripts", "ai-skills")), false);

		const result = await runOnboardWriteConfig(root, await readOnboardAnswers(answersPath));

		assert.equal(result.path, path.join(root, ".ai-skills", "config.json"));
		const written = JSON.parse(await fs.readFile(result.path, "utf8")) as PrismOnDiskConfig;
		assert.doesNotThrow(() => validateOnDiskConfig(written));
		assert.deepEqual(written.commands, { test: "pnpm run test", patterns: "node .claude/hooks/patterns/ratchet.mjs" });
		assert.deepEqual(written.techStack, ["nextjs", "typescript"]);
		assert.equal(written.org, "Acme Corp");
		assert.equal(written.defaultBranch, "trunk");
		assert.deepEqual(await fs.readdir(path.dirname(root)), ["answers.json", "consumer"]);
	});
});

test("onboard write-config writes the documentation block, Slack channel, and Linear workspace from the answers", async () => {
	const documentation = {
		location: "docs/",
		audience: "developer-user",
		keepsDevDocs: false,
		format: "flat-markdown-guides",
	};
	const answers = {
		...ANSWERS,
		linearTeam: "ACME",
		linearWorkspace: "acme-hq",
		slackChannel: "#acme-dev",
		documentation,
	};

	await withConsumer(answers, async (root, answersPath) => {
		const result = await runOnboardWriteConfig(root, await readOnboardAnswers(answersPath));

		const written = JSON.parse(await fs.readFile(result.path, "utf8")) as PrismOnDiskConfig;
		assert.deepEqual(written.documentation, documentation);
		assert.equal(written.slackChannel, "#acme-dev");
		assert.deepEqual(written.ticketSystem, { kind: "linear", teamKey: "ACME", workspace: "acme-hq" });
	});
});

test("readOnboardAnswers names the first bad field", async () => {
	const cases: Array<[Record<string, unknown>, RegExp]> = [
		[{ ...ANSWERS, project: undefined }, /project/],
		[{ ...ANSWERS, ticketPrefix: 7 }, /ticketPrefix/],
		[{ ...ANSWERS, existingStandards: "none" }, /existingStandards/],
		[{ ...ANSWERS, techStack: { languages: "typescript", frameworks: [] } }, /techStack\.languages/],
		[{ ...ANSWERS, techStack: { languages: [], frameworks: [{ name: 3 }] } }, /techStack\.frameworks/],
		[{ ...ANSWERS, techStack: { languages: [{ name: "kotlin" }], frameworks: [] } }, /techStack\.languages.*kotlin/],
		[{ ...ANSWERS, org: false }, /org/],
		[{ ...ANSWERS, commands: null }, /commands/],
		[{ ...ANSWERS, commands: "pnpm test" }, /commands/],
		[{ ...ANSWERS, commands: ["pnpm test"] }, /commands/],
		[{ ...ANSWERS, commands: { test: 1 } }, /commands\.test/],
	];

	for (const [answers, field] of cases) {
		await withConsumer(answers, async (_root, answersPath) => {
			await assert.rejects(readOnboardAnswers(answersPath), field);
		});
	}

	await withConsumer(ANSWERS, async (_root, answersPath) => {
		await fs.writeFile(answersPath, "{ not json", "utf8");
		await assert.rejects(readOnboardAnswers(answersPath), /answers\.json/);
	});
});

// --- hooks and gitHooks ---

const GIT_HOOKS_ANSWER = {
	preCommit: { command: "" },
	prePush: { command: "make lint FILES='{files}'", globs: ["**/*.go"] },
};

async function readWrittenConfig(configPath: string): Promise<Record<string, unknown>> {
	return JSON.parse(await fs.readFile(configPath, "utf8")) as Record<string, unknown>;
}

test("onboard write-config writes the hooks and gitHooks blocks from the answers unchanged", async () => {
	const hooks = { commitCleanupPass: false, pushVerification: true, pushVerificationTimeoutMs: 60000 };

	await withConsumer({ ...ANSWERS, hooks, gitHooks: GIT_HOOKS_ANSWER }, async (root, answersPath) => {
		const result = await runOnboardWriteConfig(root, await readOnboardAnswers(answersPath));

		const written = await readWrittenConfig(result.path);
		assert.deepEqual(written.hooks, hooks);
		assert.deepEqual(written.gitHooks, GIT_HOOKS_ANSWER);
	});
});

test("onboard write-config keeps the hooks and gitHooks blocks on disk when the answers omit them", async () => {
	const hooks = { commitCleanupPass: false, pushVerification: false };

	await withConsumer({ ...ANSWERS, hooks, gitHooks: GIT_HOOKS_ANSWER }, async (root, answersPath) => {
		await runOnboardWriteConfig(root, await readOnboardAnswers(answersPath));
		await fs.writeFile(answersPath, JSON.stringify(ANSWERS), "utf8");

		const result = await runOnboardWriteConfig(root, await readOnboardAnswers(answersPath));

		const written = await readWrittenConfig(result.path);
		assert.deepEqual(written.hooks, hooks);
		assert.deepEqual(written.gitHooks, GIT_HOOKS_ANSWER);
	});
});

test("onboard write-config fills both hooks booleans and the detected gitHooks for a new config with no hooks answer", async () => {
	await withConsumer(ANSWERS, async (root, answersPath) => {
		const result = await runOnboardWriteConfig(root, await readOnboardAnswers(answersPath));

		const written = await readWrittenConfig(result.path);
		assert.deepEqual(written.hooks, { commitCleanupPass: true, pushVerification: true });
		assert.equal("gitHooks" in written, false, "a repo with no formatter or linter gets no gitHooks block");
	});

	await withConsumer(ANSWERS, async (root, answersPath) => {
		await fs.writeFile(
			path.join(root, "package.json"),
			JSON.stringify({ name: "acme", devDependencies: { prettier: "^3.0.0" } }),
			"utf8"
		);
		await fs.writeFile(path.join(root, "pnpm-lock.yaml"), "", "utf8");

		const result = await runOnboardWriteConfig(root, await readOnboardAnswers(answersPath));

		const written = (await readWrittenConfig(result.path)) as { gitHooks?: { preCommit?: { command: string } } };
		assert.equal(written.gitHooks?.preCommit?.command, "pnpm exec prettier --stdin-filepath {path}");
	});
});

test("readOnboardAnswers names the first bad hooks or gitHooks field and accepts an empty command with no globs", async () => {
	const cases: Array<[Record<string, unknown>, RegExp]> = [
		[{ ...ANSWERS, hooks: null }, /hooks/],
		[{ ...ANSWERS, hooks: { commitCleanupPass: "yes" } }, /hooks\.commitCleanupPass/],
		[{ ...ANSWERS, hooks: { pushVerificationTimeoutMs: "fast" } }, /hooks\.pushVerificationTimeoutMs/],
		[{ ...ANSWERS, gitHooks: ["prettier"] }, /gitHooks/],
		[{ ...ANSWERS, gitHooks: { preCommit: { command: 1 } } }, /gitHooks\.preCommit\.command/],
		[{ ...ANSWERS, gitHooks: { prePush: { command: "eslint {files}" } } }, /gitHooks\.prePush\.globs/],
		[{ ...ANSWERS, gitHooks: { preCommit: { command: "x", globs: ["**/*.ts"], fix: 3 } } }, /gitHooks\.preCommit\.fix/],
	];

	for (const [answers, field] of cases) {
		await withConsumer(answers, async (_root, answersPath) => {
			await assert.rejects(readOnboardAnswers(answersPath), field);
		});
	}

	await withConsumer({ ...ANSWERS, gitHooks: { preCommit: { command: "" } } }, async (_root, answersPath) => {
		const answers = await readOnboardAnswers(answersPath);

		assert.deepEqual(answers.config.gitHooks, { preCommit: { command: "" } });
	});
});

test("readOnboardAnswers rejects unknown hooks and gitHooks keys, empty globs, and a timeout under 1000 or not whole", async () => {
	const cases: Array<[Record<string, unknown>, RegExp]> = [
		[{ ...ANSWERS, hooks: { commitCleanUpPass: false } }, /hooks\.commitCleanUpPass must be absent/],
		[{ ...ANSWERS, hooks: { pushVerificationTimeoutMs: 999 } }, /hooks\.pushVerificationTimeoutMs must be an integer of at least 1000/],
		[{ ...ANSWERS, hooks: { pushVerificationTimeoutMs: 1500.5 } }, /hooks\.pushVerificationTimeoutMs/],
		[{ ...ANSWERS, gitHooks: { prepush: { command: "" } } }, /gitHooks\.prepush must be absent/],
		[{ ...ANSWERS, gitHooks: { preCommit: { command: "x", glob: ["**/*.ts"] } } }, /gitHooks\.preCommit\.glob must be absent/],
		[{ ...ANSWERS, gitHooks: { prePush: { command: "x", globs: ["**/*.ts"], fix: "y" } } }, /gitHooks\.prePush\.fix must be absent/],
		[{ ...ANSWERS, gitHooks: { prePush: { command: "eslint {files}", globs: [] } } }, /gitHooks\.prePush\.globs/],
		[{ ...ANSWERS, gitHooks: { preCommit: { command: "", globs: [] } } }, /gitHooks\.preCommit\.globs/],
	];

	for (const [answers, field] of cases) {
		await withConsumer(answers, async (_root, answersPath) => {
			await assert.rejects(readOnboardAnswers(answersPath), field);
		});
	}

	const accepted = {
		...ANSWERS,
		hooks: { pushVerificationTimeoutMs: 1000 },
		gitHooks: { preCommit: { command: "", globs: ["**/*.ts"] } },
	};
	await withConsumer(accepted, async (_root, answersPath) => {
		const answers = await readOnboardAnswers(answersPath);

		assert.deepEqual(answers.config.hooks, accepted.hooks);
		assert.deepEqual(answers.config.gitHooks, accepted.gitHooks);
	});
});

// --- generate-rules ---

test("onboard generate-rules takes the stack from the answers, writes security.md, and skips it on a second run", async () => {
	await withConsumer(ANSWERS, async (root, answersPath) => {
		const answers = await readOnboardAnswers(answersPath);

		const first = await runOnboardGenerateRules(root, answers);
		const securityPath = path.join(root, ".prism", "rules", "security.md");
		const security = first.entries.find((entry) => entry.path === securityPath);
		assert.equal(security?.written, true);
		assert.equal(security?.generator, "security");
		assert.equal(first.failed, false);
		assert.ok(await exists(path.join(root, ".prism", "rules", "next-guidelines.md")), "the stack came from the answers, not detection");

		const second = await runOnboardGenerateRules(root, answers);
		const skipped = second.entries.find((entry) => entry.path === securityPath);
		assert.equal(skipped?.written, false);
		assert.equal(skipped?.reason, REASONS.exists);

		const forced = await runOnboardGenerateRules(root, answers, { force: true });
		assert.equal(forced.entries.find((entry) => entry.path === securityPath)?.written, true);
	});
});

test("onboard generate-rules writes the correctness check once write-config has put commands on disk", async () => {
	await withConsumer(ANSWERS, async (root, answersPath) => {
		const answers = await readOnboardAnswers(answersPath);
		await runOnboardWriteConfig(root, answers);
		await runOnboardGenerateRules(root, answers);

		assert.ok(await exists(path.join(root, ".prism", "review", "stack", "correctness.md")));
	});
});

test("onboard generate-rules reports a throwing generator as skipped with its error and runs the rest", async () => {
	await withConsumer(ANSWERS, async (root, answersPath) => {
		const generators = RULE_GENERATORS.map((entry) =>
			entry.name === "code-standards"
				? {
						name: entry.name,
						run: async () => {
							throw new Error("template missing");
						},
					}
				: entry
		);

		const result = await runOnboardGenerateRules(root, await readOnboardAnswers(answersPath), {
			generators,
		});

		assert.equal(result.failed, true);
		assert.deepEqual(
			result.entries.filter((entry) => entry.generator === "code-standards"),
			[{ generator: "code-standards", path: null, written: false, reason: "error: template missing" }]
		);
		assert.ok(await exists(path.join(root, ".prism", "rules", "security.md")));
		assert.ok(await exists(path.join(root, ".prism", "rules", "next-guidelines.md")));
	});
});

// --- state ---

test("onboard state mark records each step, and state shows it complete with the next step", async () => {
	await withConsumer(ANSWERS, async (root) => {
		assert.deepEqual(await runOnboardState(root), { state: null, next: null });

		const marked = await runOnboardStateMark(root, ["project-name", "ticket-prefix"]);
		assert.equal(marked.state.mode, "first-install");
		assert.equal(marked.next, "github-org-repo");

		const shown = await runOnboardState(root);
		const steps = shown.state?.steps ?? [];
		assert.equal(steps.find((step) => step.name === "project-name")?.status, "complete");
		assert.equal(steps.find((step) => step.name === "ticket-prefix")?.status, "complete");
		assert.equal(steps.find((step) => step.name === "github-org-repo")?.status, "pending");
		assert.equal(shown.next, "github-org-repo");
	});
});

test("onboard state mark takes --mode only for a new state, and an existing state keeps its mode", async () => {
	await withConsumer(ANSWERS, async (root) => {
		await runOnboardStateMark(root, ["project-name"], "init-bootstrapped");
		const again = await runOnboardStateMark(root, ["ticket-prefix"], "reconfigure");

		assert.equal(again.state.mode, "init-bootstrapped");
	});
});

test("onboard state mark refuses an unknown step, names the known ones, and writes nothing", async () => {
	await withConsumer(ANSWERS, async (root) => {
		await assert.rejects(runOnboardStateMark(root, ["project-name", "no-such-step"]), /no-such-step[\s\S]*project-name/);

		assert.equal(await exists(path.join(root, ".ai-skills", "registry", "onboarding-state.json")), false);
	});
});

test("onboard state and state mark refuse a state file that does not parse, naming it and leaving it as it was", async () => {
	await withConsumer(ANSWERS, async (root) => {
		const statePath = path.join(root, ".ai-skills", "registry", "onboarding-state.json");
		await fs.mkdir(path.dirname(statePath), { recursive: true });
		await fs.writeFile(statePath, "{ half a record", "utf8");

		await assert.rejects(runOnboardState(root), /onboarding-state\.json/);
		await assert.rejects(runOnboardStateMark(root, ["project-name"]), /onboarding-state\.json/);
		assert.equal(await fs.readFile(statePath, "utf8"), "{ half a record");
	});
});

// --- CLI ---

test("prism onboard prints each action's result as JSON and exits 0", async () => {
	await withConsumer(ANSWERS, async (root, answersPath) => {
		const empty = await runCliCapturing(["state", "--consumer", root]);
		assert.equal(empty.code, 0);
		assert.deepEqual(JSON.parse(empty.out), { state: null, next: null });

		const written = await runCliCapturing(["write-config", "--answers", answersPath, "--consumer", root]);
		assert.equal(written.code, 0, written.err);
		assert.deepEqual(JSON.parse(written.out), { path: path.join(root, ".ai-skills", "config.json") });

		const generated = await runCliCapturing(["generate-rules", "--answers", answersPath, "--consumer", root]);
		assert.equal(generated.code, 0, generated.err);
		assert.ok((JSON.parse(generated.out) as { entries: unknown[] }).entries.length > 0);

		const marked = await runCliCapturing(["state", "mark", "project-name", "--mode", "first-contact", "--consumer", root]);
		assert.equal(marked.code, 0, marked.err);
		assert.equal((JSON.parse(marked.out) as { state: { mode: string } }).state.mode, "first-contact");
	});
});

test("prism onboard generate-rules skips an existing file and rewrites it with --force", async () => {
	await withConsumer(ANSWERS, async (root, answersPath) => {
		const securityPath = path.join(root, ".prism", "rules", "security.md");
		const securityEntry = (out: string) =>
			(JSON.parse(out) as { entries: Array<{ path: string; written: boolean; reason: string }> }).entries.find(
				(entry) => entry.path === securityPath
			);
		const argv = ["generate-rules", "--answers", answersPath, "--consumer", root];

		assert.equal((await runCliCapturing(argv)).code, 0);

		const skipped = await runCliCapturing(argv);
		assert.equal(skipped.code, 0, skipped.err);
		assert.equal(securityEntry(skipped.out)?.reason, REASONS.exists);

		const forced = await runCliCapturing([...argv, "--force"]);
		assert.equal(forced.code, 0, forced.err);
		assert.equal(securityEntry(forced.out)?.written, true);
	});
});

test("prism onboard generate-rules exits 1 and prints every entry when a generator throws", async () => {
	await withConsumer(ANSWERS, async (root, answersPath) => {
		// A file where the rules directory belongs makes each rule write throw.
		await fs.mkdir(path.join(root, ".prism"));
		await fs.writeFile(path.join(root, ".prism", "rules"), "", "utf8");

		const run = await runCliCapturing(["generate-rules", "--answers", answersPath, "--consumer", root]);

		assert.equal(run.code, 1, run.err);
		const entries = (JSON.parse(run.out) as { entries: Array<{ generator: string; path: string | null; reason: string }> })
			.entries;
		const failed = entries.find((entry) => entry.generator === "security");
		assert.equal(failed?.path, null);
		assert.match(failed?.reason ?? "", /^error: /);
	});
});

test("prism onboard exits 1 with a message on a usage error or a failed action", async () => {
	await withConsumer(ANSWERS, async (root) => {
		for (const argv of [
			[],
			["bogus"],
			["write-config", "--consumer", root],
			["generate-rules", "--consumer", root],
			["state", "mark", "--consumer", root],
			["state", "mark", "project-name", "--mode", "sideways", "--consumer", root],
			["state", "mark", "no-such-step", "--consumer", root],
		]) {
			const run = await runCliCapturing(argv);
			assert.equal(run.code, 1, argv.join(" "));
			assert.notEqual(run.err, "", argv.join(" "));
		}
	});
});

test("prism onboard refuses a directory outside git with adopt's message and writes nothing", async () => {
	await withConsumer(ANSWERS, async (_root, answersPath) => {
		const outside = await fs.mkdtemp(path.join(os.tmpdir(), "prism-onboard-nogit-"));
		try {
			let expected = "";
			try {
				assertInsideGitRepo(outside);
			} catch (error) {
				expected = (error as Error).message;
			}
			assert.match(expected, /is not inside a git repository/);

			for (const argv of [
				["write-config", "--answers", answersPath],
				["generate-rules", "--answers", answersPath],
				["state"],
				["state", "mark", "project-name", "--mode", "first-contact"],
			]) {
				const run = await runCliCapturing([...argv, "--consumer", outside]);
				assert.equal(run.code, 1, argv.join(" "));
				assert.equal(run.err, expected, argv.join(" "));
			}
			assert.deepEqual(await fs.readdir(outside), []);
		} finally {
			await fs.rm(outside, { recursive: true, force: true });
		}
	});
});
