/**
 * Tests for Atlas's config writer (PR-2.1, plan task 8).
 *
 * Covers the four contract guarantees `writeOnboardingConfig` makes:
 * - Valid input writes successfully and produces the documented result.
 * - Invalid input (missing required field, malformed ticketPrefix, unknown
 *   techStack value) throws `OnboardingConfigValidationError` *before* the
 *   filesystem is touched.
 * - Atomic write — when the underlying `rename` fails after the tmp file
 *   lands, the prior `.ai-skills/config.json` is left untouched.
 * - Idempotent — writing the same config twice produces byte-identical
 *   output. The schema-validated build's substitution layer depends on this
 *   property; a non-idempotent writer would dirty `git status` on every
 *   `pnpm prism:build` even when nothing changed.
 */
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import assert from "node:assert/strict";

import {
	OnboardingConfigValidationError,
	toOnDiskConfig,
	validateOnDiskConfig,
	writeOnboardingConfig,
	type PrismOnDiskConfig,
} from "./lib/onboarding-config";
import type { OnboardingConfig } from "./lib/onboarding-types";
import { validateConsumerConfigAgainstSchema } from "./lib/config-schema-validate";
import type { ConfigDefaults, GitHooksConfig } from "./lib/config-defaults";
import type { DetectedLanguage } from "./lib/stack-detect";

const SAMPLE_CONFIG: OnboardingConfig = {
	project: "PRISM",
	ticketPrefix: "PRISM",
	githubOwner: "HunterMcGrew",
	githubRepo: "agent-crew",
	linearTeam: "PRISM",
	productDomain: "multi-team AI agent toolkit",
	techStack: {
		languages: [
			{ name: "typescript", confidence: "high", evidence: ["package.json"] },
		],
		frameworks: [
			{ name: "react", confidence: "high", evidence: ["package.json"] },
			{ name: "nextjs", confidence: "high", evidence: ["package.json"] },
		],
	},
	existingStandards: [],
};

async function withTempRepo<T>(
	build: (repoRoot: string) => Promise<T>
): Promise<T> {
	const tempRoot = await fs.mkdtemp(
		path.join(os.tmpdir(), "prism-onboard-config-")
	);
	try {
		return await build(tempRoot);
	} finally {
		await fs.rm(tempRoot, { force: true, recursive: true });
	}
}

test("writeOnboardingConfig writes a schema-valid config", async () => {
	await withTempRepo(async (root) => {
		const result = await writeOnboardingConfig(root, SAMPLE_CONFIG);

		assert.equal(result.schemaValidated, true);
		assert.equal(result.path, path.join(root, ".ai-skills", "config.json"));

		const written = await fs.readFile(result.path, "utf8");
		const parsed = JSON.parse(written) as PrismOnDiskConfig;

		assert.equal(parsed.project, "PRISM");
		assert.equal(parsed.ticketPrefix, "PRISM");
		assert.equal(parsed.ticketSystem.kind, "linear");
		assert.equal(parsed.ticketSystem.teamKey, "PRISM");
		assert.deepEqual(parsed.github, {
			owner: "HunterMcGrew",
			repo: "agent-crew",
		});
		assert.deepEqual(parsed.techStack, ["nextjs", "react", "typescript"]);
		assert.equal(parsed.defaultBranch, "main");
	});
});

test("writeOnboardingConfig throws with the field name when required input is missing", async () => {
	await withTempRepo(async (root) => {
		const invalid = { ...SAMPLE_CONFIG, project: "" };

		await assert.rejects(
			() => writeOnboardingConfig(root, invalid),
			(error: unknown) =>
				error instanceof OnboardingConfigValidationError &&
				error.field === "project" &&
				error.message.includes("project"),
			"empty project throws with the field name"
		);

		const configPath = path.join(root, ".ai-skills", "config.json");
		await assert.rejects(
			() => fs.access(configPath),
			"validation failure leaves no on-disk config"
		);
	});
});

test("writeOnboardingConfig throws when ticketPrefix violates the pattern", async () => {
	await withTempRepo(async (root) => {
		const invalid = { ...SAMPLE_CONFIG, ticketPrefix: "prism" };

		await assert.rejects(
			() => writeOnboardingConfig(root, invalid),
			(error: unknown) =>
				error instanceof OnboardingConfigValidationError &&
				error.field === "ticketPrefix",
			"lowercase ticketPrefix throws"
		);
	});
});

test("validateOnDiskConfig throws on unknown techStack values", () => {
	const onDisk: PrismOnDiskConfig = {
		org: "ACME",
		project: "Widget",
		ticketPrefix: "WGT",
		ticketSystem: { kind: "linear" },
		techStack: ["typescript", "nonsense-language"],
	};

	assert.throws(
		() => validateOnDiskConfig(onDisk),
		(error: unknown) =>
			error instanceof OnboardingConfigValidationError &&
			error.field === "techStack" &&
			error.message.includes("nonsense-language")
	);
});

test("toOnDiskConfig flattens techStack and skips the unknown sentinel", () => {
	const config: OnboardingConfig = {
		...SAMPLE_CONFIG,
		techStack: {
			languages: [
				{ name: "unknown", confidence: "high", evidence: [] },
			] as unknown as OnboardingConfig["techStack"]["languages"],
			frameworks: [],
		},
	};

	const onDisk = toOnDiskConfig(config);
	assert.deepEqual(onDisk.techStack, []);
});

test("writeOnboardingConfig is idempotent — same input produces byte-identical output", async () => {
	await withTempRepo(async (root) => {
		const firstResult = await writeOnboardingConfig(root, SAMPLE_CONFIG);
		const firstBytes = await fs.readFile(firstResult.path, "utf8");

		const secondResult = await writeOnboardingConfig(root, SAMPLE_CONFIG);
		const secondBytes = await fs.readFile(secondResult.path, "utf8");

		assert.equal(secondBytes, firstBytes);
	});
});

test("writeOnboardingConfig is atomic — a failed rename leaves the prior config untouched", async () => {
	await withTempRepo(async (root) => {
		await writeOnboardingConfig(root, SAMPLE_CONFIG);

		const configPath = path.join(root, ".ai-skills", "config.json");
		const tmpPath = path.join(root, ".ai-skills", "config.json.tmp");
		const priorBytes = await fs.readFile(configPath, "utf8");

		const originalRename = fs.rename;
		(fs as unknown as { rename: typeof fs.rename }).rename = async () => {
			throw new Error("simulated rename failure");
		};

		try {
			const altered: OnboardingConfig = {
				...SAMPLE_CONFIG,
				productDomain: "the new domain that should not land",
			};

			await assert.rejects(
				() => writeOnboardingConfig(root, altered),
				/simulated rename failure/
			);
		} finally {
			(fs as unknown as { rename: typeof fs.rename }).rename = originalRename;
		}

		const afterBytes = await fs.readFile(configPath, "utf8");
		assert.equal(
			afterBytes,
			priorBytes,
			"rename failure must not corrupt the prior config"
		);

		await assert.rejects(
			() => fs.access(tmpPath),
			"tmp file is cleaned up after a failed rename"
		);
	});
});

test("writeOnboardingConfig honors options.org and options.slackChannel", async () => {
	await withTempRepo(async (root) => {
		const result = await writeOnboardingConfig(root, SAMPLE_CONFIG, {
			org: "TracTru",
			slackChannel: "#prism-dev",
			linearWorkspace: "tractru",
		});

		const parsed = JSON.parse(
			await fs.readFile(result.path, "utf8")
		) as PrismOnDiskConfig;

		assert.equal(parsed.org, "TracTru");
		assert.equal(parsed.slackChannel, "#prism-dev");
		assert.equal(parsed.ticketSystem.workspace, "tractru");
	});
});

test("writeOnboardingConfig writes the documentation block when provided", async () => {
	await withTempRepo(async (root) => {
		const configWithDocs: OnboardingConfig = {
			...SAMPLE_CONFIG,
			documentation: {
				location: "docs/",
				audience: "developer-user",
				keepsDevDocs: true,
				format: "nextra-blocks",
			},
		};

		const result = await writeOnboardingConfig(root, configWithDocs);
		const parsed = JSON.parse(
			await fs.readFile(result.path, "utf8")
		) as PrismOnDiskConfig;

		assert.deepEqual(parsed.documentation, {
			location: "docs/",
			audience: "developer-user",
			keepsDevDocs: true,
			format: "nextra-blocks",
		});
	});
});

test("writeOnboardingConfig omits the documentation block when not provided", async () => {
	await withTempRepo(async (root) => {
		const result = await writeOnboardingConfig(root, SAMPLE_CONFIG);
		const parsed = JSON.parse(
			await fs.readFile(result.path, "utf8")
		) as PrismOnDiskConfig;

		assert.equal(parsed.documentation, undefined);
	});
});

test("writeOnboardingConfig writes a github-issues config when linearTeam is empty", async () => {
	await withTempRepo(async (root) => {
		const githubIssuesConfig: OnboardingConfig = {
			...SAMPLE_CONFIG,
			linearTeam: "",
		};

		const result = await writeOnboardingConfig(root, githubIssuesConfig);

		const written = await fs.readFile(result.path, "utf8");
		const parsed = JSON.parse(written) as PrismOnDiskConfig;

		assert.equal(parsed.ticketSystem.kind, "github-issues");
		assert.equal(
			"teamKey" in parsed.ticketSystem,
			false,
			"github-issues config must not include teamKey"
		);
		assert.equal(
			"workspace" in parsed.ticketSystem,
			false,
			"github-issues config must not include workspace"
		);
	});
});

test("toOnDiskConfig preserves the open-string format field verbatim", () => {
	const config: OnboardingConfig = {
		...SAMPLE_CONFIG,
		documentation: {
			location: "site/content/",
			audience: "mixed",
			keepsDevDocs: false,
			format: "my-custom-format",
		},
	};

	const onDisk = toOnDiskConfig(config);
	assert.equal(onDisk.documentation?.format, "my-custom-format");
});

test("writeOnboardingConfig preserves unknown fields from the existing config on reconfigure", async () => {
	await withTempRepo(async (root) => {
		await writeOnboardingConfig(root, SAMPLE_CONFIG);

		const configPath = path.join(root, ".ai-skills", "config.json");
		const initial = JSON.parse(await fs.readFile(configPath, "utf8")) as Record<string, unknown>;

		initial["customField"] = { kept: true };
		await fs.writeFile(configPath, JSON.stringify(initial, null, "\t") + "\n", "utf8");

		await writeOnboardingConfig(root, SAMPLE_CONFIG);

		const after = JSON.parse(await fs.readFile(configPath, "utf8")) as Record<string, unknown>;
		const customField = after["customField"] as { kept?: boolean } | undefined;
		assert.equal(customField?.kept, true, "an unknown field must survive a reconfigure");

		assert.equal(after["project"], "PRISM", "known fields are still present after reconfigure");
	});
});

test("writeOnboardingConfig does not emit unknown fields when prior config is absent", async () => {
	await withTempRepo(async (root) => {
		const result = await writeOnboardingConfig(root, SAMPLE_CONFIG);
		const parsed = JSON.parse(await fs.readFile(result.path, "utf8")) as Record<string, unknown>;

		assert.equal("customField" in parsed, false, "no unknown fields appear on a fresh write");
	});
});

test("writeOnboardingConfig emits unknown fields in sorted order after known fields", async () => {
	await withTempRepo(async (root) => {
		await writeOnboardingConfig(root, SAMPLE_CONFIG);

		const configPath = path.join(root, ".ai-skills", "config.json");
		const initial = JSON.parse(await fs.readFile(configPath, "utf8")) as Record<string, unknown>;

		initial["zzz"] = "last";
		initial["aaa"] = "first";
		await fs.writeFile(configPath, JSON.stringify(initial, null, "\t") + "\n", "utf8");

		await writeOnboardingConfig(root, SAMPLE_CONFIG);

		const raw = await fs.readFile(configPath, "utf8");
		const aaaPos = raw.indexOf('"aaa"');
		const zzzPos = raw.indexOf('"zzz"');
		assert.ok(aaaPos < zzzPos, "unknown fields appear in sorted key order");

		const documentationPos = raw.indexOf('"documentation"');
		assert.ok(documentationPos < aaaPos || documentationPos === -1, "unknown fields appear after all known fields");
	});
});

test("documentation block round-trips: same input produces byte-identical output", async () => {
	await withTempRepo(async (root) => {
		const configWithDocs: OnboardingConfig = {
			...SAMPLE_CONFIG,
			documentation: {
				location: "docs/",
				audience: "end-user",
				keepsDevDocs: false,
				format: "flat-markdown-guides",
			},
		};

		const first = await writeOnboardingConfig(root, configWithDocs);
		const firstBytes = await fs.readFile(first.path, "utf8");

		const second = await writeOnboardingConfig(root, configWithDocs);
		const secondBytes = await fs.readFile(second.path, "utf8");

		assert.equal(secondBytes, firstBytes);
	});
});

// --- commands ---

async function readConfig(root: string): Promise<{ raw: string; parsed: Record<string, unknown> }> {
	const raw = await fs.readFile(path.join(root, ".ai-skills", "config.json"), "utf8");

	return { raw, parsed: JSON.parse(raw) as Record<string, unknown> };
}

test("writeOnboardingConfig writes commands in identical bytes, between techStack and rules, slots in a fixed order", async () => {
	await withTempRepo(async (root) => {
		const config: OnboardingConfig = {
			...SAMPLE_CONFIG,
			commands: {
				e2e: "pnpm run e2e",
				build: "pnpm run build",
				lint: "pnpm run lint",
				a11y: "pnpm run a11y",
				format: "pnpm run format:check",
				test: "pnpm run test",
				typecheck: "pnpm run typecheck",
			},
		};

		await writeOnboardingConfig(root, config);
		const first = await readConfig(root);
		await writeOnboardingConfig(root, config);
		const second = await readConfig(root);

		assert.equal(second.raw, first.raw);

		const topLevel = Object.keys(first.parsed);
		assert.equal(topLevel.indexOf("commands"), topLevel.indexOf("techStack") + 1);
		assert.equal(topLevel.indexOf("rules"), topLevel.indexOf("commands") + 1);
		assert.deepEqual(Object.keys(first.parsed.commands as object), [
			"typecheck",
			"test",
			"lint",
			"format",
			"build",
			"a11y",
			"e2e",
		]);
	});
});

test("writeOnboardingConfig keeps the on-disk commands block when its input has none", async () => {
	await withTempRepo(async (root) => {
		await writeOnboardingConfig(root, { ...SAMPLE_CONFIG, commands: { test: "pnpm run test", e2e: "pnpm e2e" } });
		await writeOnboardingConfig(root, SAMPLE_CONFIG);

		const { parsed } = await readConfig(root);
		assert.deepEqual(parsed.commands, { test: "pnpm run test", e2e: "pnpm e2e" });
	});
});

test("writeOnboardingConfig keeps the on-disk commands block a person added by hand", async () => {
	await withTempRepo(async (root) => {
		await writeOnboardingConfig(root, SAMPLE_CONFIG);
		const configPath = path.join(root, ".ai-skills", "config.json");
		const handEdited = JSON.parse(await fs.readFile(configPath, "utf8")) as Record<string, unknown>;
		handEdited.commands = { lint: "make lint" };
		await fs.writeFile(configPath, `${JSON.stringify(handEdited, null, "\t")}\n`, "utf8");

		await writeOnboardingConfig(root, SAMPLE_CONFIG);

		const { parsed } = await readConfig(root);
		assert.deepEqual(parsed.commands, { lint: "make lint" });
	});
});

test("writeOnboardingConfig replaces the whole on-disk commands block when its input carries one", async () => {
	await withTempRepo(async (root) => {
		await writeOnboardingConfig(root, { ...SAMPLE_CONFIG, commands: { test: "pnpm run test", e2e: "pnpm e2e" } });
		await writeOnboardingConfig(root, { ...SAMPLE_CONFIG, commands: { lint: "pnpm run lint" } });

		const { parsed } = await readConfig(root);
		assert.deepEqual(parsed.commands, { lint: "pnpm run lint" });
	});
});

test("writeOnboardingConfig writes no commands key when neither its input nor the file has one", async () => {
	await withTempRepo(async (root) => {
		await writeOnboardingConfig(root, SAMPLE_CONFIG);

		const { parsed } = await readConfig(root);
		assert.equal("commands" in parsed, false);
	});
});

test("validateOnDiskConfig rejects a non-string commands slot and accepts an empty one", () => {
	const base: PrismOnDiskConfig = {
		org: "ACME",
		project: "Widget",
		ticketPrefix: "WGT",
		ticketSystem: { kind: "github-issues" },
	};

	for (const commands of [{ test: 3 }, { lint: null }, { build: ["pnpm", "build"] }, ["pnpm test"], "pnpm test"]) {
		assert.throws(
			() => validateOnDiskConfig({ ...base, commands } as unknown as PrismOnDiskConfig),
			(error: unknown) =>
				error instanceof OnboardingConfigValidationError && error.field.startsWith("commands"),
			JSON.stringify(commands)
		);
	}

	assert.doesNotThrow(() => validateOnDiskConfig({ ...base, commands: { format: "", test: "pnpm test" } }));
});

test("writeOnboardingConfig rejects a non-string commands slot kept from disk and leaves the file untouched", async () => {
	await withTempRepo(async (root) => {
		await writeOnboardingConfig(root, SAMPLE_CONFIG);
		const configPath = path.join(root, ".ai-skills", "config.json");
		const handEdited = JSON.parse(await fs.readFile(configPath, "utf8")) as Record<string, unknown>;
		handEdited.commands = { test: true };
		const before = `${JSON.stringify(handEdited, null, "\t")}\n`;
		await fs.writeFile(configPath, before, "utf8");

		await assert.rejects(
			writeOnboardingConfig(root, SAMPLE_CONFIG),
			(error: unknown) =>
				error instanceof OnboardingConfigValidationError && error.field === "commands.test"
		);
		assert.equal(await fs.readFile(configPath, "utf8"), before);
	});
});

test("writeOnboardingConfig rejects an on-disk commands value that is not an object and leaves the file untouched", async () => {
	for (const commands of ["pnpm test", ["pnpm test"], null]) {
		await withTempRepo(async (root) => {
			await writeOnboardingConfig(root, SAMPLE_CONFIG);
			const configPath = path.join(root, ".ai-skills", "config.json");
			const handEdited = JSON.parse(await fs.readFile(configPath, "utf8")) as Record<string, unknown>;
			handEdited.commands = commands;
			const before = `${JSON.stringify(handEdited, null, "\t")}\n`;
			await fs.writeFile(configPath, before, "utf8");

			await assert.rejects(
				writeOnboardingConfig(root, SAMPLE_CONFIG),
				(error: unknown) =>
					error instanceof OnboardingConfigValidationError &&
					error.field === "commands" &&
					/must be an object/.test(error.message),
				JSON.stringify(commands)
			);
			assert.equal(await fs.readFile(configPath, "utf8"), before, JSON.stringify(commands));
		});
	}
});

// --- detector names ---

/** Every name `detectStack` can emit, per the inspectors in `lib/stack-detect.ts`. The `unknown` sentinel is skipped by `toOnDiskConfig`. */
const DETECTOR_LANGUAGES: Array<DetectedLanguage["name"]> = [
	"typescript",
	"javascript",
	"php",
	"python",
	"go",
	"rust",
	"ruby",
	"elixir",
	"java",
];

const DETECTOR_FRAMEWORKS = [
	"react",
	"next",
	"vue",
	"nuxt",
	"svelte",
	"sveltekit",
	"express",
	"fastify",
	"nestjs",
	"wordpress",
	"laravel",
	"symfony",
	"django",
	"flask",
	"fastapi",
	"actix-web",
	"axum",
	"rocket",
	"warp",
	"rails",
	"sinatra",
	"phoenix",
	"spring",
];

function configDetecting(languages: Array<DetectedLanguage["name"]>, frameworks: string[]): OnboardingConfig {
	return {
		...SAMPLE_CONFIG,
		techStack: {
			languages: languages.map((name) => ({ name, confidence: "high" as const, evidence: [] })),
			frameworks: frameworks.map((name) => ({ name, confidence: "high" as const, evidence: [] })),
		},
	};
}

test("every detector name passes validation by the writer and by the shipped schema", async () => {
	for (const name of [...DETECTOR_LANGUAGES, ...DETECTOR_FRAMEWORKS]) {
		const config = DETECTOR_LANGUAGES.includes(name as DetectedLanguage["name"])
			? configDetecting([name as DetectedLanguage["name"]], [])
			: configDetecting([], [name]);

		assert.doesNotThrow(() => validateOnDiskConfig(toOnDiskConfig(config)), name);

		await withTempRepo(async (root) => {
			await writeOnboardingConfig(root, config);
			assert.doesNotThrow(() => validateConsumerConfigAgainstSchema(root, process.cwd()), name);
		});
	}
});

test("toOnDiskConfig maps next to nextjs and sveltekit to svelte, deduplicated and sorted", () => {
	const config = configDetecting(["typescript"], ["next", "react", "sveltekit", "svelte", "express"]);

	assert.deepEqual(toOnDiskConfig(config).techStack, [
		"express",
		"nextjs",
		"react",
		"svelte",
		"typescript",
	]);
	assert.deepEqual(
		config.techStack.frameworks.map((f) => f.name),
		["next", "react", "sveltekit", "svelte", "express"],
		"the flow-internal techStack keeps detector names for the framework-guidelines generator"
	);
});

// --- hooks and gitHooks ---

const DEFAULTS: ConfigDefaults = {
	hooks: { commitCleanupPass: true, pushVerification: true },
	gitHooks: {
		preCommit: { command: "pnpm exec prettier --stdin-filepath {path}", globs: ["**/*.ts", "!.prism/**"] },
		prePush: { command: "pnpm exec eslint {files}", globs: ["**/*.ts", "!.prism/**"] },
	},
};

test("toOnDiskConfig carries hooks and gitHooks when present and emits neither when absent", () => {
	const onDisk = toOnDiskConfig({
		...SAMPLE_CONFIG,
		hooks: { commitCleanupPass: false },
		gitHooks: { preCommit: { command: "" } },
	});
	assert.deepEqual(onDisk.hooks, { commitCleanupPass: false });
	assert.deepEqual(onDisk.gitHooks, { preCommit: { command: "" } });

	const bare = toOnDiskConfig(SAMPLE_CONFIG);
	assert.equal("hooks" in bare, false);
	assert.equal("gitHooks" in bare, false);
});

test("writeOnboardingConfig writes hooks then gitHooks right after documentation, before unknown fields", async () => {
	await withTempRepo(async (root) => {
		await fs.mkdir(path.join(root, ".ai-skills"), { recursive: true });
		await fs.writeFile(
			path.join(root, ".ai-skills", "config.json"),
			`${JSON.stringify({ aaa: "first", customField: { kept: true } }, null, "\t")}\n`,
			"utf8"
		);

		await writeOnboardingConfig(root, {
			...SAMPLE_CONFIG,
			documentation: { location: "guides/", audience: "end-user", keepsDevDocs: false, format: "x" },
			gitHooks: { prePush: { command: "pnpm run lint", globs: ["**/*.ts"] } },
			hooks: { pushVerification: true },
		});

		const topLevel = Object.keys((await readConfig(root)).parsed);
		assert.equal(topLevel.indexOf("hooks"), topLevel.indexOf("documentation") + 1);
		assert.equal(topLevel.indexOf("gitHooks"), topLevel.indexOf("hooks") + 1);
		assert.equal(topLevel.indexOf("aaa"), topLevel.indexOf("gitHooks") + 1);
	});
});

test("writeOnboardingConfig keeps the on-disk hooks and gitHooks blocks when its input has neither", async () => {
	await withTempRepo(async (root) => {
		const hooks = { commitCleanupPass: false, pushVerificationTimeoutMs: 5000 };
		const gitHooks: GitHooksConfig = { preCommit: { command: "" }, prePush: { command: "make lint", globs: ["src/**"] } };
		await writeOnboardingConfig(root, { ...SAMPLE_CONFIG, hooks, gitHooks });
		await writeOnboardingConfig(root, SAMPLE_CONFIG);

		const { parsed } = await readConfig(root);
		assert.deepEqual(parsed.hooks, hooks);
		assert.deepEqual(parsed.gitHooks, gitHooks);
	});
});

test("writeOnboardingConfig lays its input's gitHooks slots over the on-disk block, replacing only the slots it names", async () => {
	await withTempRepo(async (root) => {
		await writeOnboardingConfig(root, {
			...SAMPLE_CONFIG,
			gitHooks: {
				preCommit: { command: "make fmt", globs: ["src/**"], fix: "make fmt-fix" },
				prePush: { command: "make lint", globs: ["src/**"] },
			},
		});
		await writeOnboardingConfig(root, { ...SAMPLE_CONFIG, gitHooks: { preCommit: { command: "" } } });

		assert.deepEqual((await readConfig(root)).parsed.gitHooks, {
			preCommit: { command: "" },
			prePush: { command: "make lint", globs: ["src/**"] },
		});
	});
});

test("writeOnboardingConfig with defaults keeps an on-disk false and empty command that a partial input block omits", async () => {
	await withTempRepo(async (root) => {
		await writeOnboardingConfig(root, {
			...SAMPLE_CONFIG,
			hooks: { commitCleanupPass: false, pushVerificationTimeoutMs: 5000 },
			gitHooks: { preCommit: { command: "" } },
		});
		await writeOnboardingConfig(
			root,
			{
				...SAMPLE_CONFIG,
				hooks: { pushVerification: true },
				gitHooks: { prePush: { command: "make lint", globs: ["src/**"] } },
			},
			{ defaults: DEFAULTS }
		);

		const { parsed } = await readConfig(root);
		assert.deepEqual(parsed.hooks, {
			commitCleanupPass: false,
			pushVerificationTimeoutMs: 5000,
			pushVerification: true,
		});
		assert.deepEqual(parsed.gitHooks, {
			preCommit: { command: "" },
			prePush: { command: "make lint", globs: ["src/**"] },
		});
		assert.doesNotThrow(() => validateConsumerConfigAgainstSchema(root, process.cwd()));
	});
});

test("writeOnboardingConfig carries a non-object on-disk block only when its input has none", async () => {
	await withTempRepo(async (root) => {
		await fs.mkdir(path.join(root, ".ai-skills"), { recursive: true });
		await fs.writeFile(
			path.join(root, ".ai-skills", "config.json"),
			`${JSON.stringify({ hooks: true }, null, "\t")}\n`,
			"utf8"
		);
		await writeOnboardingConfig(root, { ...SAMPLE_CONFIG, hooks: { pushVerification: false } });

		assert.deepEqual((await readConfig(root)).parsed.hooks, { pushVerification: false });
	});
});

test("writeOnboardingConfig never writes through a symlink at its temp path", async () => {
	await withTempRepo(async (root) => {
		const outside = path.join(root, "outside.txt");
		await fs.writeFile(outside, "untouched\n", "utf8");
		await fs.mkdir(path.join(root, ".ai-skills"), { recursive: true });
		await fs.symlink(outside, path.join(root, ".ai-skills", "config.json.tmp"));

		await writeOnboardingConfig(root, SAMPLE_CONFIG);

		assert.equal(await fs.readFile(outside, "utf8"), "untouched\n");
		assert.equal((await readConfig(root)).parsed.project, SAMPLE_CONFIG.project);
		assert.equal((await fs.lstat(path.join(root, ".ai-skills", "config.json"))).isSymbolicLink(), false);
	});
});

test("writeOnboardingConfig with defaults fills every absent key and writes a schema-valid file", async () => {
	await withTempRepo(async (root) => {
		await writeOnboardingConfig(root, SAMPLE_CONFIG, { defaults: DEFAULTS });

		const { parsed } = await readConfig(root);
		assert.deepEqual(parsed.hooks, { commitCleanupPass: true, pushVerification: true });
		assert.deepEqual(parsed.gitHooks, DEFAULTS.gitHooks);
		assert.deepEqual(parsed.commands, { patterns: "node .claude/hooks/patterns/ratchet.mjs" });
		assert.doesNotThrow(() => validateConsumerConfigAgainstSchema(root, process.cwd()));
	});
});

for (const [label, onDisk] of [
	["an empty off switch", ""],
	["a custom command", "make ratchet"],
] as const) {
	test(`writeOnboardingConfig with defaults keeps an on-disk commands.patterns of ${label} that its input's commands omit`, async () => {
		await withTempRepo(async (root) => {
			await writeOnboardingConfig(
				root,
				{ ...SAMPLE_CONFIG, commands: { test: "pnpm run test", patterns: onDisk } },
				{ defaults: DEFAULTS }
			);
			const before = await readConfig(root);

			await writeOnboardingConfig(
				root,
				{ ...SAMPLE_CONFIG, commands: { test: "pnpm run test" } },
				{ defaults: DEFAULTS }
			);

			const after = await readConfig(root);
			assert.equal((after.parsed.commands as Record<string, string>).patterns, onDisk);
			assert.equal(after.raw, before.raw);
		});
	});
}

test("writeOnboardingConfig with defaults writes the commands.patterns its input sets over the on-disk one", async () => {
	await withTempRepo(async (root) => {
		await writeOnboardingConfig(root, { ...SAMPLE_CONFIG, commands: { patterns: "make ratchet" } });
		await writeOnboardingConfig(
			root,
			{ ...SAMPLE_CONFIG, commands: { test: "pnpm run test", patterns: "" } },
			{ defaults: DEFAULTS }
		);

		assert.deepEqual((await readConfig(root)).parsed.commands, { test: "pnpm run test", patterns: "" });
	});
});

test("writeOnboardingConfig drops an on-disk commands slot other than patterns that its input's commands omit", async () => {
	await withTempRepo(async (root) => {
		await writeOnboardingConfig(root, { ...SAMPLE_CONFIG, commands: { lint: "make lint", patterns: "" } });
		await writeOnboardingConfig(root, { ...SAMPLE_CONFIG, commands: { test: "pnpm run test" } });

		assert.deepEqual((await readConfig(root)).parsed.commands, { test: "pnpm run test", patterns: "" });
	});
});

test("writeOnboardingConfig with defaults keeps a present false and an empty command, from input or disk", async () => {
	await withTempRepo(async (root) => {
		await writeOnboardingConfig(root, {
			...SAMPLE_CONFIG,
			hooks: { pushVerification: false },
			gitHooks: { preCommit: { command: "" } },
		});
		await writeOnboardingConfig(root, SAMPLE_CONFIG, { defaults: DEFAULTS });

		const { parsed } = await readConfig(root);
		assert.deepEqual(parsed.hooks, { pushVerification: false, commitCleanupPass: true });
		assert.deepEqual(parsed.gitHooks, { preCommit: { command: "" }, prePush: DEFAULTS.gitHooks.prePush });
		assert.doesNotThrow(() => validateConsumerConfigAgainstSchema(root, process.cwd()));
	});
});

test("writeOnboardingConfig with defaults that detect nothing writes no gitHooks block", async () => {
	await withTempRepo(async (root) => {
		await writeOnboardingConfig(root, SAMPLE_CONFIG, { defaults: { hooks: DEFAULTS.hooks, gitHooks: {} } });

		const { parsed } = await readConfig(root);
		assert.deepEqual(parsed.hooks, { commitCleanupPass: true, pushVerification: true });
		assert.equal("gitHooks" in parsed, false);
	});
});

test("writeOnboardingConfig without defaults fills nothing", async () => {
	await withTempRepo(async (root) => {
		await writeOnboardingConfig(root, SAMPLE_CONFIG);

		const { parsed } = await readConfig(root);
		assert.equal("hooks" in parsed, false);
		assert.equal("gitHooks" in parsed, false);
	});
});

test("writeOnboardingConfig with defaults never changes the caller's input or the shared defaults", async () => {
	await withTempRepo(async (root) => {
		const input: OnboardingConfig = { ...SAMPLE_CONFIG, hooks: {}, gitHooks: {} };
		const defaultsBefore = structuredClone(DEFAULTS);
		await writeOnboardingConfig(root, input, { defaults: DEFAULTS });

		assert.deepEqual(input.hooks, {});
		assert.deepEqual(input.gitHooks, {});
		assert.deepEqual(DEFAULTS, defaultsBefore);
	});
});
