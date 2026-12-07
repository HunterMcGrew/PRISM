/**
 * Coverage for `pnpm prism:adopt`'s seed and orchestration logic.
 *
 * Each test seeds a throwaway PRISM source layout (`.prism/` + `templates/install/.prism/`)
 * and a consumer root, runs the relevant function, and asserts the consumer file
 * state plus the returned summary. Branches covered: seed writes-absent /
 * seed skips-present / runAdopt produces .sync-manifest.json / byte-identical
 * consumer file is a no-op not a .bak / diverged consumer file preserved as .bak /
 * manifest-exists refusal / --dry-run leaves the filesystem untouched / config
 * schema validation names the offending field / git-repo check fails fast.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import test from "node:test";
import assert from "node:assert/strict";

import {
	type AdoptSummary,
	assertConsumerIsEstablished,
	formatPathDefinitionsLines,
	runAdopt,
	runAdoptCli,
	seedConsumerContentRoot,
} from "./adopt";
import { buildHostRepo, HOST_PATHS_JSON } from "./__fixtures__/host-repo/build-host-repo";
import type { HostRepoOptions } from "./__fixtures__/host-repo/build-host-repo";
import {
	AGENTS_MD_BLOCK_BEGIN,
	AGENTS_MD_BLOCK_END,
	AGENTS_MD_SEEDED_MARKER,
} from "./agents-md-block";
import {
	ensureConsumerPathDefinitions,
	hashContent,
	isPathDefinitionsComplete,
	listRelativeDirectoryEntries,
} from "./utils";
import { readInstallRecord } from "./install-record";
import { SYNC_MANIFEST_FILENAME, type SyncManifest } from "./sync-manifest";

/** Initializes a git repo at `dir` with deterministic, side-effect-free config. */
function gitInit(dir: string): void {
	execFileSync("git", ["init", "-q"], { cwd: dir, stdio: "ignore" });
	execFileSync("git", ["config", "user.email", "test@prism.local"], {
		cwd: dir,
		stdio: "ignore",
	});
	execFileSync("git", ["config", "user.name", "PRISM Test"], {
		cwd: dir,
		stdio: "ignore",
	});
}

/**
 * Sets up a temporary directory tree with isolated prism and consumer roots.
 * Provides `prismSourceRoot` (the PRISM repo root, containing both `.prism/`
 * and `templates/install/.prism/`) and `consumerRepoRoot`.
 *
 * `consumerRepoRoot` is git-initialized so `assertInsideGitRepo` (issue #376)
 * passes for every test that doesn't specifically exercise the git-repo
 * refusal path. `prismSourceRoot` gets a copy of the real `config.schema.json`
 * so `validateConsumerConfigAgainstSchema` validates against the actual schema
 * shape, not a hand-maintained test double that could drift from it.
 */
async function withTempRoots(
	body: (roots: {
		prismSourceRoot: string;
		prismContentRoot: string;
		installSeedRoot: string;
		consumerRepoRoot: string;
		consumerContentRoot: string;
	}) => Promise<void>
): Promise<void> {
	const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "prism-adopt-"));
	const prismSourceRoot = path.join(tempRoot, "prism");
	const prismContentRoot = path.join(prismSourceRoot, ".prism");
	const installSeedRoot = path.join(prismSourceRoot, "templates", "install", ".prism");
	const consumerRepoRoot = path.join(tempRoot, "consumer");
	const consumerContentRoot = path.join(consumerRepoRoot, ".prism");

	await fs.mkdir(prismContentRoot, { recursive: true });
	await fs.mkdir(installSeedRoot, { recursive: true });
	await fs.mkdir(consumerContentRoot, { recursive: true });
	gitInit(consumerRepoRoot);

	const realSchemaPath = path.join(
		process.cwd(),
		".ai-skills",
		"config.schema.json"
	);
	await fs.mkdir(path.join(prismSourceRoot, ".ai-skills"), { recursive: true });
	await fs.copyFile(
		realSchemaPath,
		path.join(prismSourceRoot, ".ai-skills", "config.schema.json")
	);

	// `runAdopt` loads this to invert the install-direction rename; empty
	// `renames` here since no default fixture uses a renamed seed file — tests
	// that exercise the rename write their own `renames` table over this.
	await fs.mkdir(path.join(prismSourceRoot, ".ai-skills", "definitions"), {
		recursive: true,
	});
	await fs.writeFile(
		path.join(prismSourceRoot, ".ai-skills", "definitions", "seed-curation.json"),
		`${JSON.stringify({ excluded: [], curated: [], seedOnly: [], renames: {} }, null, "\t")}\n`,
		"utf8"
	);

	// Most callers exercise `runAdopt` mechanics unrelated to `load:` semantics
	// (seed writes, manifest creation, dry-run, config validation) with bare-body
	// rule fixtures that predate the `load:` mechanism — without silencing here,
	// `scanConsumerRuleLoad`'s now-unconditional scan (PRISM-417 review fix, via
	// `runAdopt`'s `runUpdate` call) would print a `missing a valid load:` warning
	// on every one of those runs, burying genuine warnings in noise. No test in
	// this file asserts on warnings, so no capture/opt-in wiring is needed.
	const originalWarn = console.warn;
	console.warn = () => {};
	try {
		await body({
			prismSourceRoot,
			prismContentRoot,
			installSeedRoot,
			consumerRepoRoot,
			consumerContentRoot,
		});
	} finally {
		console.warn = originalWarn;
		await fs.rm(tempRoot, { force: true, recursive: true });
	}
}

async function writeFile(
	root: string,
	relativePath: string,
	content: string
): Promise<void> {
	const absolutePath = path.join(root, relativePath);
	await fs.mkdir(path.dirname(absolutePath), { recursive: true });
	await fs.writeFile(absolutePath, content, "utf8");
}

async function readFile(root: string, relativePath: string): Promise<string> {
	return fs.readFile(path.join(root, relativePath), "utf8");
}

async function fileExists(root: string, relativePath: string): Promise<boolean> {
	try {
		await fs.access(path.join(root, relativePath));
		return true;
	} catch {
		return false;
	}
}

async function writeConsumerManifest(
	consumerContentRoot: string,
	files: Record<string, string>
): Promise<void> {
	const manifest: SyncManifest = {
		prismVersion: "1.0.0",
		sourceCommit: "abc123",
		generatedAt: "2026-01-01T00:00:00.000Z",
		files: Object.fromEntries(
			Object.entries(files).map(([relativePath, content]) => [
				relativePath,
				{ contentHash: hashContent(content) },
			])
		),
	};
	await writeFile(
		consumerContentRoot,
		SYNC_MANIFEST_FILENAME,
		`${JSON.stringify(manifest, null, "\t")}\n`
	);
}

const CONSUMER_PATHS_JSON = {
	canonical: {
		skillsRoot: ".ai-skills/skills",
		contentRoot: ".prism",
		templatesContentRoot: "templates/install/.prism",
	},
	generated: {
		claudeSkillsRoot: ".claude/skills",
		claudeAgentsRoot: ".claude/agents",
		codexSkillsRoot: ".agents/skills",
		codexAgentsRoot: ".codex/agents",
		codexConfigFile: ".codex/codex-config.toml",
		cursorSkillsRoot: ".cursor/skills",
		platformContentCopies: {
			claude: ".claude",
			codex: ".codex",
			cursor: ".cursor",
		},
	},
};

const CONSUMER_CONFIG_JSON = {
	org: "Acme",
	project: "Acme",
	ticketPrefix: "ACME",
	ticketSystem: { kind: "github-issues" },
};

// A paths.json whose generated block omits platformContentCopies — the structurally
// incomplete shape that crashes buildPlatformDirs when it dereferences `.claude`.
const STALE_CONSUMER_PATHS_JSON = {
	canonical: {
		skillsRoot: ".ai-skills/skills",
		contentRoot: ".prism",
		templatesContentRoot: "templates/install/.prism",
	},
	generated: {
		claudeSkillsRoot: ".claude/skills",
		claudeAgentsRoot: ".claude/agents",
		codexSkillsRoot: ".agents/skills",
		codexAgentsRoot: ".codex/agents",
		codexConfigFile: ".codex/codex-config.toml",
		cursorSkillsRoot: ".cursor/skills",
	},
};

/**
 * Gives the temp roots the minimum needed for `runUpdate`'s platform refresh to
 * traverse: a consumer `config.json` + `paths.json`, and a PRISM source skill
 * (one persona) plus the matching `roles.json` entry. The persona body carries a
 * `${PROJECT}` token so the leftover-token guard has real substitution to verify.
 */
async function scaffoldConsumerAndSkills(roots: {
	prismSourceRoot: string;
	consumerRepoRoot: string;
}): Promise<void> {
	await writeFile(
		roots.consumerRepoRoot,
		".ai-skills/config.json",
		`${JSON.stringify(CONSUMER_CONFIG_JSON, null, "\t")}\n`
	);
	await writeFile(
		roots.consumerRepoRoot,
		".ai-skills/definitions/paths.json",
		`${JSON.stringify(CONSUMER_PATHS_JSON, null, "\t")}\n`
	);
	await writeFile(
		roots.prismSourceRoot,
		".ai-skills/skills/prism-sample/frontmatter.yml",
		"name: prism-sample\ndescription: Sample persona for tests.\n"
	);
	await writeFile(
		roots.prismSourceRoot,
		".ai-skills/skills/prism-sample/shared.md",
		"You are the sample persona for ${PROJECT}.\n"
	);
	await writeFile(
		roots.prismSourceRoot,
		".ai-skills/definitions/roles.json",
		`${JSON.stringify({ skills: [{ id: "prism-sample", persona: "Sample", routing: "auto" }] }, null, "\t")}\n`
	);
	// The provisioner copies from prismSourceRoot/.ai-skills/definitions/paths.json
	// — write the package's copy so ensureConsumerPathDefinitions has a source to
	// provision from in both mode-A and mode-B tests.
	await writeFile(
		roots.prismSourceRoot,
		".ai-skills/definitions/paths.json",
		`${JSON.stringify(CONSUMER_PATHS_JSON, null, "\t")}\n`
	);
}

// --- seed tests ---

test("seed writes an absent file into the consumer content root", async () => {
	await withTempRoots(
		async ({ installSeedRoot, consumerContentRoot }) => {
			await writeFile(installSeedRoot, "rules/new-rule.md", "# New rule\n");

			const summary = await seedConsumerContentRoot(installSeedRoot, consumerContentRoot);

			assert.equal(
				await readFile(consumerContentRoot, "rules/new-rule.md"),
				"# New rule\n"
			);
			assert.deepEqual(summary.written, ["rules/new-rule.md"]);
			assert.deepEqual(summary.skipped, []);
		}
	);
});

test("seed writes a nested multi-segment path with a forward-slash-normalized summary key", async () => {
	await withTempRoots(
		async ({ installSeedRoot, consumerContentRoot }) => {
			// walkAndSeed builds its relativePath via
			// `path.relative(seedRoot, seedAbsolute).split(path.sep).join("/")` —
			// pins that a deeply nested seed path still lands at the correct
			// consumer location and reports a forward-slash key in the summary
			// on Windows, where `path.relative` returns backslash segments.
			await writeFile(
				installSeedRoot,
				"architect/_toolkit/nested/deep/doc.md",
				"# nested seed\n"
			);

			const summary = await seedConsumerContentRoot(installSeedRoot, consumerContentRoot);

			assert.equal(
				await readFile(consumerContentRoot, "architect/_toolkit/nested/deep/doc.md"),
				"# nested seed\n"
			);
			assert.deepEqual(summary.written, ["architect/_toolkit/nested/deep/doc.md"]);
			assert.ok(!summary.written[0].includes("\\"));
		}
	);
});

test("seed skips a path already present in the consumer", async () => {
	await withTempRoots(
		async ({ installSeedRoot, consumerContentRoot }) => {
			await writeFile(installSeedRoot, "rules/existing.md", "# Seed version\n");
			await writeFile(consumerContentRoot, "rules/existing.md", "# Consumer version\n");

			const summary = await seedConsumerContentRoot(installSeedRoot, consumerContentRoot);

			assert.equal(
				await readFile(consumerContentRoot, "rules/existing.md"),
				"# Consumer version\n",
				"consumer file must not be overwritten"
			);
			assert.deepEqual(summary.written, []);
			assert.deepEqual(summary.skipped, ["rules/existing.md"]);
		}
	);
});

test("seed writes absent files and skips present ones in the same pass", async () => {
	await withTempRoots(
		async ({ installSeedRoot, consumerContentRoot }) => {
			await writeFile(installSeedRoot, "rules/new.md", "# New\n");
			await writeFile(installSeedRoot, "rules/existing.md", "# Seed\n");
			await writeFile(consumerContentRoot, "rules/existing.md", "# Consumer\n");

			const summary = await seedConsumerContentRoot(installSeedRoot, consumerContentRoot);

			assert.equal(await readFile(consumerContentRoot, "rules/new.md"), "# New\n");
			assert.equal(
				await readFile(consumerContentRoot, "rules/existing.md"),
				"# Consumer\n"
			);
			assert.ok(summary.written.includes("rules/new.md"));
			assert.ok(summary.skipped.includes("rules/existing.md"));
		}
	);
});

// --- runAdopt orchestration tests ---

test("runAdopt produces a .sync-manifest.json after the first pass", async () => {
	await withTempRoots(
		async ({
			prismSourceRoot,
			installSeedRoot,
			consumerRepoRoot,
			consumerContentRoot,
		}) => {
			// Seed the PRISM install surface with a PRISM-owned file so runUpdate has
			// something to apply and rewriteConsumerManifest can record it. runUpdate
			// now sources canonical content from the install seed, not the raw
			// dogfooding .prism/ tree — see resolvePrismContentRoot.
			await writeFile(installSeedRoot, "rules/some-rule.md", "# Rule\n");
			await scaffoldConsumerAndSkills({ prismSourceRoot, consumerRepoRoot });

			const summary = await runAdopt({ prismSourceRoot, consumerRepoRoot });

			assert.ok(
				await fileExists(consumerContentRoot, SYNC_MANIFEST_FILENAME),
				"baseline manifest must exist after runAdopt"
			);

			const raw = await readFile(consumerContentRoot, SYNC_MANIFEST_FILENAME);
			const manifest = JSON.parse(raw) as SyncManifest;
			assert.ok(
				manifest.files["rules/some-rule.md"],
				"manifest records the PRISM-owned file written during adopt"
			);

			assert.ok(Array.isArray(summary.seed.written));
			assert.ok(Array.isArray(summary.update.outcomes));
		}
	);
});

test("runAdopt inverts seed renames — consumer receives manifest.json and SPEC.md, and a pre-existing consumer source file is left alone", async () => {
	await withTempRoots(
		async ({
			prismSourceRoot,
			installSeedRoot,
			consumerRepoRoot,
			consumerContentRoot,
		}) => {
			await writeFile(
				installSeedRoot,
				"architect/manifest.stub.json",
				`${JSON.stringify({ routes: [] }, null, "\t")}\n`
			);
			await writeFile(installSeedRoot, "SPEC.md.tmpl", "# Test Project SPEC\n");
			await fs.writeFile(
				path.join(prismSourceRoot, ".ai-skills", "definitions", "seed-curation.json"),
				`${JSON.stringify(
					{
						excluded: [],
						curated: [],
						seedOnly: [],
						renames: {
							"architect/manifest.json": "architect/manifest.stub.json",
							"SPEC.md": "SPEC.md.tmpl",
						},
					},
					null,
					"\t"
				)}\n`,
				"utf8"
			);
			await scaffoldConsumerAndSkills({ prismSourceRoot, consumerRepoRoot });

			// A cold-start consumer source file outside .prism/ — adopt must never
			// touch it.
			await writeFile(consumerRepoRoot, "src/index.ts", "export const hello = 1;\n");

			await runAdopt({ prismSourceRoot, consumerRepoRoot });

			assert.ok(
				await fileExists(consumerContentRoot, "architect/manifest.json"),
				"consumer receives manifest.json, not the seed's manifest.stub.json name"
			);
			assert.equal(
				await fileExists(consumerContentRoot, "architect/manifest.stub.json"),
				false,
				"the seed-named copy is never written to the consumer"
			);
			assert.deepEqual(
				JSON.parse(await readFile(consumerContentRoot, "architect/manifest.json")),
				{ routes: [] }
			);

			assert.ok(
				await fileExists(consumerContentRoot, "SPEC.md"),
				"consumer receives SPEC.md, not the seed's SPEC.md.tmpl name"
			);
			assert.equal(
				await fileExists(consumerContentRoot, "SPEC.md.tmpl"),
				false,
				"the seed-named copy is never written to the consumer"
			);
			assert.equal(
				await readFile(consumerContentRoot, "SPEC.md"),
				"# Test Project SPEC\n"
			);

			assert.equal(
				await readFile(consumerRepoRoot, "src/index.ts"),
				"export const hello = 1;\n",
				"adopt must not touch a pre-existing consumer source file outside .prism/"
			);
		}
	);
});

test("runAdopt projects the persona roster into the consumer", async () => {
	await withTempRoots(
		async ({ prismSourceRoot, installSeedRoot, consumerRepoRoot }) => {
			await writeFile(installSeedRoot, "rules/some-rule.md", "# Rule\n");
			await scaffoldConsumerAndSkills({ prismSourceRoot, consumerRepoRoot });

			await runAdopt({ prismSourceRoot, consumerRepoRoot });

			const skillBody = await readFile(
				consumerRepoRoot,
				".claude/skills/prism-sample/SKILL.md"
			);
			assert.match(
				skillBody,
				/the sample persona for Acme/,
				"roster renders with the consumer's PROJECT token substituted"
			);
			assert.ok(
				await fileExists(
					consumerRepoRoot,
					".claude/skills/prism-sample/.ai-skill-generated"
				),
				"managed marker written so steady-state cleanup is marker-keyed"
			);
			assert.ok(
				await fileExists(consumerRepoRoot, ".codex/agents/prism-sample.toml"),
				"codex agent adapter projected on adopt"
			);
			assert.equal(
				/\$\{[A-Z][A-Z0-9_]*\}/.test(skillBody),
				false,
				"no leftover token survives in the projected roster"
			);
		}
	);
});

test("no-manifest byte-identical consumer file is a no-op, not a .bak", async () => {
	await withTempRoots(
		async ({
			prismSourceRoot,
			installSeedRoot,
			consumerRepoRoot,
			consumerContentRoot,
		}) => {
			// Consumer already has the file at the exact same bytes as PRISM ships.
			await writeFile(installSeedRoot, "rules/current.md", "# identical\n");
			await writeFile(consumerContentRoot, "rules/current.md", "# identical\n");
			await scaffoldConsumerAndSkills({ prismSourceRoot, consumerRepoRoot });

			const summary = await runAdopt({ prismSourceRoot, consumerRepoRoot });

			const outcome = summary.update.outcomes.find(
				(o) => o.relativePath === "rules/current.md"
			);
			assert.ok(outcome, "expected an outcome for rules/current.md");
			assert.equal(outcome.action, "no-op");
			assert.equal(summary.update.backups.length, 0);
			assert.equal(
				await fileExists(consumerContentRoot, "rules/current.md.bak"),
				false,
				"no .bak for a byte-identical file"
			);
		}
	);
});

test("diverged consumer file is preserved as .bak during runAdopt", async () => {
	await withTempRoots(
		async ({
			prismSourceRoot,
			installSeedRoot,
			consumerRepoRoot,
			consumerContentRoot,
		}) => {
			// PRISM ships an updated version; consumer has a hand-edited copy.
			// No manifest exists (first-contact scenario).
			await writeFile(installSeedRoot, "rules/rule.md", "# PRISM version\n");
			await writeFile(consumerContentRoot, "rules/rule.md", "# Hand-edited\n");
			await scaffoldConsumerAndSkills({ prismSourceRoot, consumerRepoRoot });

			const summary = await runAdopt({ prismSourceRoot, consumerRepoRoot });

			assert.equal(
				await readFile(consumerContentRoot, "rules/rule.md"),
				"# PRISM version\n",
				"consumer file updated to PRISM version"
			);
			assert.equal(
				await readFile(consumerContentRoot, "rules/rule.md.bak"),
				"# Hand-edited\n",
				"diverged consumer edit preserved as .bak"
			);

			const outcome = summary.update.outcomes.find(
				(o) => o.relativePath === "rules/rule.md"
			);
			assert.ok(outcome, "expected an outcome for rules/rule.md");
			assert.equal(outcome.action, "backed-up");
			assert.equal(summary.update.backups.length, 1);
		}
	);
});

// --- manifest-exists refusal test ---

test("assertConsumerIsEstablished throws when a .sync-manifest.json already exists", async () => {
	await withTempRoots(async ({ consumerContentRoot }) => {
		await writeConsumerManifest(consumerContentRoot, {});

		await assert.rejects(
			() => assertConsumerIsEstablished(consumerContentRoot),
			(err: unknown) => {
				assert.ok(err instanceof Error);
				assert.ok(
					err.message.includes("already has a PRISM baseline"),
					`expected refusal message, got: ${err.message}`
				);
				assert.ok(
					err.message.includes("prism update") && !err.message.includes("pnpm prism:update"),
					`expected consumer update guidance in message, got: ${err.message}`
				);
				return true;
			}
		);
	});
});

test("assertConsumerIsEstablished passes when no .sync-manifest.json exists", async () => {
	await withTempRoots(async ({ consumerContentRoot }) => {
		await assert.doesNotReject(() =>
			assertConsumerIsEstablished(consumerContentRoot)
		);
	});
});

test("runAdopt throws when .ai-skills/config.json is absent — points at prism init", async () => {
	await withTempRoots(
		async ({ prismSourceRoot, prismContentRoot, consumerRepoRoot }) => {
			await writeFile(prismContentRoot, "rules/some-rule.md", "# Rule\n");
			// Intentionally do NOT write .ai-skills/config.json — simulates a cold consumer
			// that has not run prism init yet.

			await assert.rejects(
				() => runAdopt({ prismSourceRoot, consumerRepoRoot }),
				(err: unknown) => {
					assert.ok(err instanceof Error);
					assert.ok(
						err.message.includes("npx @huntermcgrew/prism init"),
						`expected init guidance in message, got: ${err.message}`
					);
					return true;
				}
			);
		}
	);
});

test("runAdopt throws when a .sync-manifest.json already exists", async () => {
	await withTempRoots(
		async ({ prismSourceRoot, prismContentRoot, consumerRepoRoot, consumerContentRoot }) => {
			// Seed a PRISM source file so runUpdate has something to operate on,
			// then pre-seed a manifest to simulate a repo already in steady-state.
			// A repo in steady-state always has a config.json, so write one so the
			// config-guard passes and the manifest-guard is what fires.
			await writeFile(prismContentRoot, "rules/some-rule.md", "# Rule\n");
			await writeFile(
				consumerRepoRoot,
				".ai-skills/config.json",
				`${JSON.stringify(CONSUMER_CONFIG_JSON, null, "\t")}\n`
			);
			await writeConsumerManifest(consumerContentRoot, {});

			await assert.rejects(
				() => runAdopt({ prismSourceRoot, consumerRepoRoot }),
				(err: unknown) => {
					assert.ok(err instanceof Error);
					assert.ok(
						err.message.includes("already has a PRISM baseline"),
						`expected refusal message, got: ${err.message}`
					);
					assert.ok(
						err.message.includes("prism update") && !err.message.includes("pnpm prism:update"),
						`expected consumer update guidance in message, got: ${err.message}`
					);
					return true;
				}
			);
		}
	);
});

// --- paths.json provisioning tests (regression: cold-adopt crash #252) ---

test("runAdopt provisions an absent paths.json and completes (Mode A)", async () => {
	await withTempRoots(
		async ({ prismSourceRoot, installSeedRoot, consumerRepoRoot, consumerContentRoot }) => {
			await writeFile(installSeedRoot, "rules/some-rule.md", "# Rule\n");
			await scaffoldConsumerAndSkills({ prismSourceRoot, consumerRepoRoot });
			// Mode A: remove the consumer paths.json that scaffolding wrote, simulating
			// a cold consumer that ran prism init (config only) but has no paths.json.
			await fs.rm(path.join(consumerRepoRoot, ".ai-skills/definitions/paths.json"));

			const summary = await runAdopt({ prismSourceRoot, consumerRepoRoot });

			assert.equal(summary.pathDefinitions.outcome, "written");
			assert.ok(
				await fileExists(consumerRepoRoot, ".ai-skills/definitions/paths.json"),
				"paths.json provisioned"
			);
			const provisioned = JSON.parse(
				await readFile(consumerRepoRoot, ".ai-skills/definitions/paths.json")
			);
			assert.equal(
				typeof provisioned.generated?.platformContentCopies?.claude,
				"string",
				"provisioned paths.json is structurally complete (has generated.platformContentCopies.claude)"
			);
			assert.equal(
				typeof provisioned.generated?.platformContentCopies?.codex,
				"string",
				"provisioned paths.json is structurally complete (has generated.platformContentCopies.codex)"
			);
			assert.equal(
				typeof provisioned.generated?.platformContentCopies?.cursor,
				"string",
				"provisioned paths.json is structurally complete (has generated.platformContentCopies.cursor)"
			);
			assert.ok(
				await fileExists(consumerContentRoot, SYNC_MANIFEST_FILENAME),
				"adopt completed and wrote the baseline manifest"
			);
		}
	);
});

test("runAdopt repairs an incomplete paths.json and completes (Mode B)", async () => {
	await withTempRoots(
		async ({ prismSourceRoot, installSeedRoot, consumerRepoRoot, consumerContentRoot }) => {
			await writeFile(installSeedRoot, "rules/some-rule.md", "# Rule\n");
			await scaffoldConsumerAndSkills({ prismSourceRoot, consumerRepoRoot });
			// Mode B: overwrite with the structurally incomplete shape — generated block
			// present but missing platformContentCopies, which crashes the platform refresh.
			await writeFile(
				consumerRepoRoot,
				".ai-skills/definitions/paths.json",
				`${JSON.stringify(STALE_CONSUMER_PATHS_JSON, null, "\t")}\n`
			);

			const summary = await runAdopt({ prismSourceRoot, consumerRepoRoot });

			assert.equal(summary.pathDefinitions.outcome, "written");
			const repaired = JSON.parse(
				await readFile(consumerRepoRoot, ".ai-skills/definitions/paths.json")
			);
			assert.equal(
				typeof repaired.generated?.platformContentCopies?.claude,
				"string",
				"repaired paths.json is structurally complete (has generated.platformContentCopies.claude)"
			);
			assert.equal(
				typeof repaired.generated?.platformContentCopies?.codex,
				"string",
				"repaired paths.json is structurally complete (has generated.platformContentCopies.codex)"
			);
			assert.equal(
				typeof repaired.generated?.platformContentCopies?.cursor,
				"string",
				"repaired paths.json is structurally complete (has generated.platformContentCopies.cursor)"
			);
			assert.ok(
				await fileExists(consumerContentRoot, SYNC_MANIFEST_FILENAME),
				"adopt completed without the reading 'claude' crash"
			);
		}
	);
});

test("runAdopt leaves a complete consumer paths.json untouched (no clobber)", async () => {
	await withTempRoots(
		async ({ prismSourceRoot, installSeedRoot, consumerRepoRoot }) => {
			await writeFile(installSeedRoot, "rules/some-rule.md", "# Rule\n");
			await scaffoldConsumerAndSkills({ prismSourceRoot, consumerRepoRoot });
			// A complete consumer file with a customized (but structurally valid) value.
			const customized = {
				...CONSUMER_PATHS_JSON,
				generated: {
					...CONSUMER_PATHS_JSON.generated,
					claudeSkillsRoot: ".claude/custom-skills",
				},
			};
			await writeFile(
				consumerRepoRoot,
				".ai-skills/definitions/paths.json",
				`${JSON.stringify(customized, null, "\t")}\n`
			);

			const summary = await runAdopt({ prismSourceRoot, consumerRepoRoot });

			assert.equal(summary.pathDefinitions.outcome, "ok");
			const after = JSON.parse(
				await readFile(consumerRepoRoot, ".ai-skills/definitions/paths.json")
			);
			assert.equal(
				after.generated.claudeSkillsRoot,
				".claude/custom-skills",
				"customized complete paths.json must not be clobbered"
			);
		}
	);
});

// --- config fill ---

test("runAdopt fills the absent hooks.commitCleanupPass and hooks.pushVerification into the init-written config", async () => {
	await withTempRoots(async ({ prismSourceRoot, installSeedRoot, consumerRepoRoot }) => {
		await writeFile(installSeedRoot, "rules/some-rule.md", "# Rule\n");
		await scaffoldConsumerAndSkills({ prismSourceRoot, consumerRepoRoot });

		const summary = await runAdopt({ prismSourceRoot, consumerRepoRoot });

		assert.deepEqual(summary.update.configFill.added, [
			"hooks.commitCleanupPass",
			"hooks.pushVerification",
			"commands.patterns",
		]);
		const config = JSON.parse(await readFile(consumerRepoRoot, ".ai-skills/config.json")) as Record<string, unknown>;
		assert.deepEqual(config.hooks, { commitCleanupPass: true, pushVerification: true });
		assert.deepEqual(config.commands, { patterns: "node .claude/hooks/patterns/ratchet.mjs" });
		assert.equal(config.project, CONSUMER_CONFIG_JSON.project);
		assert.equal("gitHooks" in config, false, "a repo with no formatter or linter gets no gitHooks block");
	});
});

test("prism adopt keeps a set false and a custom gitHooks.prePush, adds only the absent keys, and prints one line per key added", async () => {
	await withTempRoots(async ({ prismSourceRoot, installSeedRoot, consumerRepoRoot }) => {
		await writeFile(installSeedRoot, "rules/some-rule.md", "# Rule\n");
		await scaffoldConsumerAndSkills({ prismSourceRoot, consumerRepoRoot });
		await writeFile(
			consumerRepoRoot,
			"package.json",
			`${JSON.stringify({ name: "acme", devDependencies: { prettier: "^3.0.0" } })}\n`
		);
		const customPrePush = { command: "make lint FILES='{files}'", globs: ["**/*.go"] };
		await writeFile(
			consumerRepoRoot,
			".ai-skills/config.json",
			`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, hooks: { pushVerification: false }, gitHooks: { prePush: customPrePush } }, null, "\t")}\n`
		);

		const printed: string[] = [];
		const savedArgv = process.argv;
		const savedLog = console.log;
		process.argv = ["node", "prism", "adopt", "--consumer", consumerRepoRoot, "--prism-source", prismSourceRoot];
		console.log = (...args: unknown[]) => {
			printed.push(args.map(String).join(" "));
		};
		try {
			await runAdoptCli();
		} finally {
			process.argv = savedArgv;
			console.log = savedLog;
		}

		const config = JSON.parse(await readFile(consumerRepoRoot, ".ai-skills/config.json")) as Record<string, unknown> & {
			hooks: Record<string, unknown>;
			gitHooks: Record<string, unknown>;
		};
		assert.deepEqual(config.hooks, { pushVerification: false, commitCleanupPass: true });
		assert.deepEqual(config.gitHooks.prePush, customPrePush);
		assert.ok(config.gitHooks.preCommit !== undefined, "the absent preCommit entry is filled from detection");
		assert.equal(config.project, CONSUMER_CONFIG_JSON.project);
		assert.deepEqual(
			printed.filter((line) => line.includes(".ai-skills/config.json") && line.startsWith("prism:adopt:")),
			[
				"prism:adopt: added hooks.commitCleanupPass to .ai-skills/config.json",
				"prism:adopt: added gitHooks.preCommit to .ai-skills/config.json",
				"prism:adopt: added commands.patterns to .ai-skills/config.json",
			]
		);
	});
});

test("runAdopt leaves a config that already holds every default key byte-for-byte alone", async () => {
	await withTempRoots(async ({ prismSourceRoot, installSeedRoot, consumerRepoRoot }) => {
		await writeFile(installSeedRoot, "rules/some-rule.md", "# Rule\n");
		await scaffoldConsumerAndSkills({ prismSourceRoot, consumerRepoRoot });
		const before = `${JSON.stringify(
			{
				...CONSUMER_CONFIG_JSON,
				hooks: { commitCleanupPass: true, pushVerification: false },
				commands: { patterns: "" },
			},
			null,
			"  "
		)}\n`;
		await writeFile(consumerRepoRoot, ".ai-skills/config.json", before);

		const summary = await runAdopt({ prismSourceRoot, consumerRepoRoot });

		assert.deepEqual(summary.update.configFill.added, []);
		assert.equal(await readFile(consumerRepoRoot, ".ai-skills/config.json"), before);
	});
});

test("runAdopt --dry-run reports the config keys it would add and leaves the config unchanged", async () => {
	await withTempRoots(async ({ prismSourceRoot, installSeedRoot, consumerRepoRoot }) => {
		await writeFile(installSeedRoot, "rules/some-rule.md", "# Rule\n");
		await scaffoldConsumerAndSkills({ prismSourceRoot, consumerRepoRoot });
		const before = await readFile(consumerRepoRoot, ".ai-skills/config.json");

		const summary = await runAdopt({ prismSourceRoot, consumerRepoRoot, dryRun: true });

		assert.deepEqual(summary.update.configFill.added, [
			"hooks.commitCleanupPass",
			"hooks.pushVerification",
			"commands.patterns",
		]);
		assert.equal(await readFile(consumerRepoRoot, ".ai-skills/config.json"), before);
	});
});

// --- --dry-run tests (issue #376) ---

test("runAdopt --dry-run writes nothing but returns the full summary", async () => {
	await withTempRoots(
		async ({
			prismSourceRoot,
			installSeedRoot,
			consumerRepoRoot,
			consumerContentRoot,
		}) => {
			// Phase A (seed) and phase B (runUpdate) source from the same install
			// seed, so the file phase A would write is already current when phase B
			// runs: the preview reports it as seed.written and a no-op, as a real
			// run does, and neither persists.
			await writeFile(installSeedRoot, "rules/some-rule.md", "# Rule\n");
			await scaffoldConsumerAndSkills({ prismSourceRoot, consumerRepoRoot });

			const summary = await runAdopt({ prismSourceRoot, consumerRepoRoot, dryRun: true });

			assert.deepEqual(summary.seed.written, ["rules/some-rule.md"]);
			assert.equal(
				await fileExists(consumerContentRoot, "rules/some-rule.md"),
				false,
				"dry-run must not write the seed file"
			);

			const outcome = summary.update.outcomes.find(
				(o) => o.relativePath === "rules/some-rule.md"
			);
			assert.ok(outcome, "dry-run still computes the file-pass outcome");
			assert.equal(outcome.action, "no-op");
			assert.equal(
				await fileExists(consumerContentRoot, "rules/some-rule.md"),
				false,
				"dry-run must not write the PRISM-owned file"
			);
			assert.equal(
				await fileExists(consumerContentRoot, SYNC_MANIFEST_FILENAME),
				false,
				"dry-run must not write the sync manifest"
			);
			assert.equal(
				await fileExists(consumerRepoRoot, ".claude/skills/prism-sample/SKILL.md"),
				false,
				"dry-run must not project the persona roster"
			);
		}
	);
});

test("runAdopt --dry-run reports a diverged file as backed-up without writing a .bak", async () => {
	await withTempRoots(
		async ({
			prismSourceRoot,
			installSeedRoot,
			consumerRepoRoot,
			consumerContentRoot,
		}) => {
			await writeFile(installSeedRoot, "rules/rule.md", "# PRISM version\n");
			await writeFile(consumerContentRoot, "rules/rule.md", "# Hand-edited\n");
			await scaffoldConsumerAndSkills({ prismSourceRoot, consumerRepoRoot });

			const summary = await runAdopt({ prismSourceRoot, consumerRepoRoot, dryRun: true });

			const outcome = summary.update.outcomes.find(
				(o) => o.relativePath === "rules/rule.md"
			);
			assert.ok(outcome);
			assert.equal(outcome.action, "backed-up");
			assert.equal(
				await readFile(consumerContentRoot, "rules/rule.md"),
				"# Hand-edited\n",
				"dry-run must not touch the consumer's existing file"
			);
			assert.equal(
				await fileExists(consumerContentRoot, "rules/rule.md.bak"),
				false,
				"dry-run must not write a .bak"
			);
		}
	);
});

test("ensureConsumerPathDefinitions --dry-run reports 'written' without provisioning an absent paths.json", async () => {
	await withTempRoots(
		async ({ prismSourceRoot, consumerRepoRoot }) => {
			await scaffoldConsumerAndSkills({ prismSourceRoot, consumerRepoRoot });
			await fs.rm(path.join(consumerRepoRoot, ".ai-skills/definitions/paths.json"));

			const outcome = await ensureConsumerPathDefinitions(
				prismSourceRoot,
				consumerRepoRoot,
				true
			);

			assert.equal(outcome.outcome, "written", "dry-run reports the outcome a real run would have");
			assert.equal(
				await fileExists(consumerRepoRoot, ".ai-skills/definitions/paths.json"),
				false,
				"dry-run must not provision paths.json"
			);
		}
	);
});

test("ensureConsumerPathDefinitions backs up an unparseable paths.json to a free name, keeping an earlier backup", async () => {
	await withTempRoots(
		async ({ prismSourceRoot, consumerRepoRoot }) => {
			await scaffoldConsumerAndSkills({ prismSourceRoot, consumerRepoRoot });
			const pathsFile = ".ai-skills/definitions/paths.json";
			await writeFile(consumerRepoRoot, pathsFile, "{ not json");
			await writeFile(consumerRepoRoot, `${pathsFile}.bak`, "an earlier backup\n");

			const outcome = await ensureConsumerPathDefinitions(prismSourceRoot, consumerRepoRoot);

			assert.equal(outcome.backupPath, path.join(consumerRepoRoot, `${pathsFile}.bak.1`));
			assert.equal(await readFile(consumerRepoRoot, `${pathsFile}.bak.1`), "{ not json");
			assert.equal(await readFile(consumerRepoRoot, `${pathsFile}.bak`), "an earlier backup\n");
			assert.deepEqual(
				JSON.parse(await readFile(consumerRepoRoot, pathsFile)),
				CONSUMER_PATHS_JSON
			);
		}
	);
});

test("ensureConsumerPathDefinitions reports a required key PRISM cannot read as a replaced conflict and backs up the file", async () => {
	await withTempRoots(
		async ({ prismSourceRoot, consumerRepoRoot }) => {
			await scaffoldConsumerAndSkills({ prismSourceRoot, consumerRepoRoot });
			const pathsFile = ".ai-skills/definitions/paths.json";
			const hostPaths = structuredClone(CONSUMER_PATHS_JSON) as {
				generated: Record<string, unknown>;
			};
			hostPaths.generated.claudeSkillsRoot = 7;
			hostPaths.generated.platformContentCopies = "everywhere";
			const hostRaw = `${JSON.stringify(hostPaths, null, "\t")}\n`;
			await writeFile(consumerRepoRoot, pathsFile, hostRaw);

			const outcome = await ensureConsumerPathDefinitions(prismSourceRoot, consumerRepoRoot);

			// The other two keys under the replaced string are new to the host.
			assert.deepEqual(Object.keys(outcome.added), [
				"generated.platformContentCopies.codex",
				"generated.platformContentCopies.cursor",
			]);
			assert.deepEqual(
				outcome.conflicts.map(({ key, hostValue, kept }) => ({ key, hostValue, kept })),
				[
					{ key: "generated.claudeSkillsRoot", hostValue: "7", kept: false },
					{ key: "generated.platformContentCopies.claude", hostValue: '"everywhere"', kept: false },
				]
			);
			assert.equal(await readFile(consumerRepoRoot, `${pathsFile}.bak`), hostRaw);
			assert.deepEqual(
				JSON.parse(await readFile(consumerRepoRoot, pathsFile)).generated,
				CONSUMER_PATHS_JSON.generated
			);
			const lines = formatPathDefinitionsLines(outcome, false);
			assert.ok(
				lines.some((line) => line.includes("generated.claudeSkillsRoot") && line.includes(`${pathsFile}.bak`)),
				lines.join("\n")
			);
		}
	);
});

// --- config schema validation tests (issue #376) ---

test("runAdopt refuses a config.json with a ticketPrefix that fails the schema pattern", async () => {
	await withTempRoots(
		async ({ prismSourceRoot, prismContentRoot, consumerRepoRoot, consumerContentRoot }) => {
			await writeFile(prismContentRoot, "rules/some-rule.md", "# Rule\n");
			await scaffoldConsumerAndSkills({ prismSourceRoot, consumerRepoRoot });
			await writeFile(
				consumerRepoRoot,
				".ai-skills/config.json",
				`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, ticketPrefix: "not-valid" }, null, "\t")}\n`
			);

			await assert.rejects(
				() => runAdopt({ prismSourceRoot, consumerRepoRoot }),
				(err: unknown) => {
					assert.ok(err instanceof Error);
					assert.ok(
						err.message.includes("/ticketPrefix"),
						`expected the offending field named in the message, got: ${err.message}`
					);
					return true;
				}
			);
			assert.equal(
				await fileExists(consumerContentRoot, "rules/some-rule.md"),
				false,
				"a schema-invalid config must fail before any file is written"
			);
		}
	);
});

test("runAdopt refuses a config.json with an unrecognized techStack entry", async () => {
	await withTempRoots(
		async ({ prismSourceRoot, prismContentRoot, consumerRepoRoot, consumerContentRoot }) => {
			await writeFile(prismContentRoot, "rules/some-rule.md", "# Rule\n");
			await scaffoldConsumerAndSkills({ prismSourceRoot, consumerRepoRoot });
			await writeFile(
				consumerRepoRoot,
				".ai-skills/config.json",
				`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, techStack: ["not-a-real-stack"] }, null, "\t")}\n`
			);

			await assert.rejects(
				() => runAdopt({ prismSourceRoot, consumerRepoRoot }),
				(err: unknown) => {
					assert.ok(err instanceof Error);
					assert.ok(
						err.message.includes("techStack"),
						`expected the offending field named in the message, got: ${err.message}`
					);
					return true;
				}
			);
			assert.equal(
				await fileExists(consumerContentRoot, "rules/some-rule.md"),
				false,
				"a schema-invalid config must fail before any file is written"
			);
		}
	);
});

// --- root-file coexistence notices (issue #374) ---

const GUIDE_URL =
	"https://github.com/HunterMcGrew/PRISM/blob/main/docs/adopting-into-existing-repos.md";

test("runAdopt reports the absent-AGENTS.md notice and no CLAUDE.md notice when neither file exists", async () => {
	await withTempRoots(
		async ({ prismSourceRoot, installSeedRoot, consumerRepoRoot, consumerContentRoot }) => {
			await writeFile(installSeedRoot, "rules/some-rule.md", "# Rule\n");
			await scaffoldConsumerAndSkills({ prismSourceRoot, consumerRepoRoot });

			const summary = await runAdopt({ prismSourceRoot, consumerRepoRoot });

			assert.equal(summary.rootFileNotices.length, 1);
			assert.ok(
				summary.rootFileNotices[0].includes("no AGENTS.md found at repo root"),
				`expected the absent-AGENTS.md notice, got: ${summary.rootFileNotices.join(" | ")}`
			);
			assert.ok(
				summary.rootFileNotices[0].includes("--seed-agents-md"),
				"absent-AGENTS.md notice names the flag that writes one"
			);
			assert.ok(
				summary.rootFileNotices[0].includes(GUIDE_URL),
				"absent-AGENTS.md notice links the coexistence guide by absolute URL"
			);
			assert.ok(
				!summary.rootFileNotices[0]
					.replaceAll(GUIDE_URL, "")
					.includes("docs/adopting-into-existing-repos.md"),
				"absent-AGENTS.md notice names no relative docs/ path a consumer lacks"
			);
			assert.ok(
				!summary.rootFileNotices.some((n) => n.includes("CLAUDE.md")),
				"no CLAUDE.md notice fires when CLAUDE.md is absent"
			);
			assert.equal(
				await fileExists(consumerContentRoot, SYNC_MANIFEST_FILENAME),
				true,
				"adopt still completes successfully alongside the notice"
			);
		}
	);
});

test("runAdopt reports the present-AGENTS.md notice and no CLAUDE.md notice when both files exist", async () => {
	await withTempRoots(
		async ({ prismSourceRoot, installSeedRoot, consumerRepoRoot, consumerContentRoot }) => {
			await writeFile(installSeedRoot, "rules/some-rule.md", "# Rule\n");
			await scaffoldConsumerAndSkills({ prismSourceRoot, consumerRepoRoot });
			await writeFile(consumerRepoRoot, "AGENTS.md", "# AGENTS\n");
			await writeFile(consumerRepoRoot, "CLAUDE.md", "# CLAUDE.md\n");

			const summary = await runAdopt({ prismSourceRoot, consumerRepoRoot });

			assert.equal(summary.rootFileNotices.length, 1);
			assert.ok(
				summary.rootFileNotices[0].includes("existing AGENTS.md left untouched"),
				`expected the present-AGENTS.md notice, got: ${summary.rootFileNotices.join(" | ")}`
			);
			assert.ok(
				summary.rootFileNotices[0].includes("prism update"),
				"present-AGENTS.md notice names the consumer command that fills the block"
			);
			assert.ok(
				summary.rootFileNotices[0].includes(GUIDE_URL),
				"present-AGENTS.md notice links the coexistence guide by absolute URL"
			);
			assert.ok(
				!summary.rootFileNotices[0].includes("pnpm prism:build"),
				"present-AGENTS.md notice names no maintainer command"
			);
			assert.ok(
				!summary.rootFileNotices.some((n) => n.includes("CLAUDE.md")),
				"no CLAUDE.md notice fires when CLAUDE.md is present"
			);
			assert.equal(
				await fileExists(consumerContentRoot, SYNC_MANIFEST_FILENAME),
				true,
				"adopt still completes successfully alongside the notice"
			);
		}
	);
});

test("runAdopt tells a consumer whose AGENTS.md already has the marker pair that the block was filled", async () => {
	await withTempRoots(
		async ({ prismSourceRoot, installSeedRoot, consumerRepoRoot }) => {
			await writeFile(
				installSeedRoot,
				"rules/always-rule.md",
				"---\nload: always\n---\n\n# Always Rule\n\nAlways-on rule body.\n"
			);
			await scaffoldConsumerAndSkills({ prismSourceRoot, consumerRepoRoot });
			await writeFile(
				consumerRepoRoot,
				"AGENTS.md",
				`# AGENTS\n\n${AGENTS_MD_BLOCK_BEGIN}\n\n${AGENTS_MD_BLOCK_END}\n`
			);

			const summary = await runAdopt({ prismSourceRoot, consumerRepoRoot });

			assert.equal(summary.rootFileNotices.length, 1);
			assert.ok(
				(await readFile(consumerRepoRoot, "AGENTS.md")).includes("Always-on rule body."),
				"the sync fills an existing marker pair"
			);
			assert.ok(
				!summary.rootFileNotices[0].includes("add PRISM's begin and end marker lines"),
				`no add-markers instruction for a file that has them, got: ${summary.rootFileNotices[0]}`
			);
			assert.ok(
				summary.rootFileNotices[0].includes("prism update keeps it current"),
				`the notice says the block is filled and kept current, got: ${summary.rootFileNotices[0]}`
			);
		}
	);
});

// --- --seed-agents-md tests (issue #393) ---

test("runAdopt seeds a minimal AGENTS.md when absent and the opt-in flag is given", async () => {
	await withTempRoots(
		async ({ prismSourceRoot, installSeedRoot, consumerRepoRoot, consumerContentRoot }) => {
			await writeFile(installSeedRoot, "rules/some-rule.md", "# Rule\n");
			await scaffoldConsumerAndSkills({ prismSourceRoot, consumerRepoRoot });

			const summary = await runAdopt({
				prismSourceRoot,
				consumerRepoRoot,
				seedAgentsMd: true,
			});

			assert.equal(summary.agentsMdSeeded, true);
			assert.ok(
				await fileExists(consumerRepoRoot, "AGENTS.md"),
				"AGENTS.md written when seedAgentsMd is true and the file is absent"
			);
			const seeded = await readFile(consumerRepoRoot, "AGENTS.md");
			assert.ok(
				seeded.includes(AGENTS_MD_SEEDED_MARKER),
				"seeded file carries the provenance marker"
			);
			assert.ok(seeded.includes(AGENTS_MD_BLOCK_BEGIN), "seeded file carries the begin marker");
			assert.ok(seeded.includes(AGENTS_MD_BLOCK_END), "seeded file carries the end marker");
			assert.equal(
				await fileExists(consumerContentRoot, SYNC_MANIFEST_FILENAME),
				true,
				"adopt still completes successfully alongside the seed"
			);
		}
	);
});

test("runAdopt --seed-agents-md fills the seeded block with always-on rules in the same run", async () => {
	await withTempRoots(
		async ({ prismSourceRoot, installSeedRoot, consumerRepoRoot }) => {
			await writeFile(
				installSeedRoot,
				"rules/always-rule.md",
				"---\nload: always\n---\n\n# Always Rule\n\nAlways-on rule body.\n"
			);
			await scaffoldConsumerAndSkills({ prismSourceRoot, consumerRepoRoot });

			const summary = await runAdopt({
				prismSourceRoot,
				consumerRepoRoot,
				seedAgentsMd: true,
			});

			const seeded = await readFile(consumerRepoRoot, "AGENTS.md");
			const begin = seeded.indexOf(AGENTS_MD_BLOCK_BEGIN);
			const end = seeded.indexOf(AGENTS_MD_BLOCK_END);
			assert.ok(begin !== -1 && end > begin, "seeded file keeps its marker pair in order");
			assert.ok(
				seeded.slice(begin, end).includes("Always-on rule body."),
				`the block between the markers holds the always-on rule, got: ${seeded}`
			);
			assert.deepEqual(
				summary.rootFileNotices,
				[],
				"a seeded file gets no AGENTS.md notice beside the summary line"
			);
		}
	);
});

test("runAdopt does not seed AGENTS.md when absent and the opt-in flag is omitted", async () => {
	await withTempRoots(
		async ({ prismSourceRoot, installSeedRoot, consumerRepoRoot }) => {
			await writeFile(installSeedRoot, "rules/some-rule.md", "# Rule\n");
			await scaffoldConsumerAndSkills({ prismSourceRoot, consumerRepoRoot });

			const summary = await runAdopt({ prismSourceRoot, consumerRepoRoot });

			assert.equal(summary.agentsMdSeeded, false);
			assert.equal(
				await fileExists(consumerRepoRoot, "AGENTS.md"),
				false,
				"AGENTS.md is not created without the opt-in flag"
			);
			assert.ok(
				summary.rootFileNotices.some((n) => n.includes("no AGENTS.md found at repo root")),
				"the absent-AGENTS.md warning still prints without the opt-in flag"
			);
		}
	);
});

test("runAdopt never overwrites an existing AGENTS.md even with the opt-in flag given", async () => {
	await withTempRoots(
		async ({ prismSourceRoot, installSeedRoot, consumerRepoRoot }) => {
			await writeFile(installSeedRoot, "rules/some-rule.md", "# Rule\n");
			await scaffoldConsumerAndSkills({ prismSourceRoot, consumerRepoRoot });
			const consumerAuthored = "# My AGENTS.md\nCustom consumer content.\n";
			await writeFile(consumerRepoRoot, "AGENTS.md", consumerAuthored);

			const summary = await runAdopt({
				prismSourceRoot,
				consumerRepoRoot,
				seedAgentsMd: true,
			});

			assert.equal(summary.agentsMdSeeded, false);
			assert.equal(
				await readFile(consumerRepoRoot, "AGENTS.md"),
				consumerAuthored,
				"existing AGENTS.md is left byte-for-byte unchanged"
			);
		}
	);
});

test("runAdopt --dry-run computes the seed outcome but writes nothing", async () => {
	await withTempRoots(
		async ({ prismSourceRoot, installSeedRoot, consumerRepoRoot }) => {
			await writeFile(installSeedRoot, "rules/some-rule.md", "# Rule\n");
			await scaffoldConsumerAndSkills({ prismSourceRoot, consumerRepoRoot });

			const summary = await runAdopt({
				prismSourceRoot,
				consumerRepoRoot,
				seedAgentsMd: true,
				dryRun: true,
			});

			assert.equal(
				summary.agentsMdSeeded,
				true,
				"dry-run still reports the outcome a real run would produce"
			);
			assert.equal(
				await fileExists(consumerRepoRoot, "AGENTS.md"),
				false,
				"dry-run must not write AGENTS.md"
			);
		}
	);
});

// --- content sources from the install seed, not the raw dogfooding tree (bug #2) ---

test("runAdopt sources canonical content from the install seed, not the raw dogfooding tree", async () => {
	await withTempRoots(
		async ({
			prismSourceRoot,
			prismContentRoot,
			installSeedRoot,
			consumerRepoRoot,
			consumerContentRoot,
		}) => {
			// The raw dogfooding tree carries PRISM-internal literals; the seed is the
			// genericized version consumers must receive. Both source the same
			// relative path so a regression back to the raw tree would surface here.
			await writeFile(
				prismContentRoot,
				"rules/dogfooding-check.md",
				"# Raw rule citing THR-1881 and PRISM-1234\n"
			);
			await writeFile(
				installSeedRoot,
				"rules/dogfooding-check.md",
				"# Genericized rule\n"
			);
			await scaffoldConsumerAndSkills({ prismSourceRoot, consumerRepoRoot });

			await runAdopt({ prismSourceRoot, consumerRepoRoot });

			assert.equal(
				await readFile(consumerContentRoot, "rules/dogfooding-check.md"),
				"# Genericized rule\n",
				"consumer receives the seed content, not the raw dogfooding content"
			);
			assert.equal(
				await fileExists(consumerContentRoot, "rules/dogfooding-check.md.bak"),
				false,
				"a fresh adopt produces no .bak — phase A and phase B source the same seed"
			);

			const entries = await listRelativeDirectoryEntries(consumerContentRoot);
			for (const entry of entries) {
				if (entry.kind !== "file") {
					continue;
				}
				const content = await readFile(consumerContentRoot, entry.relativePath);
				assert.doesNotMatch(
					content,
					/(THR-[0-9]+|PRISM-[0-9]+)/,
					`no dogfooding literal expected in ${entry.relativePath}`
				);
			}
		}
	);
});

// --- dry-run tolerates a fresh consumer's absent/incomplete paths.json (bug #3) ---

test("runAdopt --dry-run completes on a fresh consumer with no paths.json", async () => {
	await withTempRoots(
		async ({ prismSourceRoot, installSeedRoot, consumerRepoRoot }) => {
			await writeFile(installSeedRoot, "rules/some-rule.md", "# Rule\n");
			await scaffoldConsumerAndSkills({ prismSourceRoot, consumerRepoRoot });
			// Fresh consumer: prism init ran (config.json exists) but paths.json does
			// not — the exact state ensureConsumerPathDefinitions's dry-run write-skip
			// leaves behind (see resolveRunPathDefinitions).
			await fs.rm(path.join(consumerRepoRoot, ".ai-skills/definitions/paths.json"));

			await assert.doesNotReject(() =>
				runAdopt({ prismSourceRoot, consumerRepoRoot, dryRun: true })
			);
		}
	);
});

test("runAdopt --dry-run completes when paths.json omits generated.platformContentCopies", async () => {
	await withTempRoots(
		async ({ prismSourceRoot, installSeedRoot, consumerRepoRoot }) => {
			await writeFile(installSeedRoot, "rules/some-rule.md", "# Rule\n");
			await scaffoldConsumerAndSkills({ prismSourceRoot, consumerRepoRoot });
			await writeFile(
				consumerRepoRoot,
				".ai-skills/definitions/paths.json",
				`${JSON.stringify(STALE_CONSUMER_PATHS_JSON, null, "\t")}\n`
			);

			await assert.doesNotReject(() =>
				runAdopt({ prismSourceRoot, consumerRepoRoot, dryRun: true })
			);
		}
	);
});

test("runAdopt --dry-run treats a malformed PRISM package paths.json as absent, not an unguarded crash", async () => {
	await withTempRoots(
		async ({ prismSourceRoot, installSeedRoot, consumerRepoRoot }) => {
			await writeFile(installSeedRoot, "rules/some-rule.md", "# Rule\n");
			await scaffoldConsumerAndSkills({ prismSourceRoot, consumerRepoRoot });
			// Fresh consumer (no paths.json) plus a corrupt PRISM package copy — the
			// dry-run fallback in resolveRunPathDefinitions must guard this parse the
			// same way it guards the consumer-file parse, falling through to the
			// strict loader's clear error instead of an unguarded JSON.parse throw.
			await fs.rm(path.join(consumerRepoRoot, ".ai-skills/definitions/paths.json"));
			await writeFile(
				prismSourceRoot,
				".ai-skills/definitions/paths.json",
				"{ not valid json"
			);

			await assert.rejects(
				() => runAdopt({ prismSourceRoot, consumerRepoRoot, dryRun: true }),
				(err: unknown) => {
					assert.ok(err instanceof Error);
					assert.ok(
						err.message.includes("Missing path definitions"),
						`expected the strict-loader fallback message, got: ${err.message}`
					);
					return true;
				}
			);
		}
	);
});

// --- git-repo check tests (issue #376) ---

test("runAdopt fails fast when the consumer directory is not inside a git repository", async () => {
	const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "prism-adopt-nogit-"));
	try {
		const prismSourceRoot = path.join(tempRoot, "prism");
		const prismContentRoot = path.join(prismSourceRoot, ".prism");
		const consumerRepoRoot = path.join(tempRoot, "consumer");
		const consumerContentRoot = path.join(consumerRepoRoot, ".prism");

		await fs.mkdir(prismContentRoot, { recursive: true });
		await fs.mkdir(consumerContentRoot, { recursive: true });
		// Deliberately no gitInit(consumerRepoRoot) — this is the case under test.

		const realSchemaPath = path.join(process.cwd(), ".ai-skills", "config.schema.json");
		await fs.mkdir(path.join(prismSourceRoot, ".ai-skills"), { recursive: true });
		await fs.copyFile(
			realSchemaPath,
			path.join(prismSourceRoot, ".ai-skills", "config.schema.json")
		);

		await writeFile(prismContentRoot, "rules/some-rule.md", "# Rule\n");
		await writeFile(
			consumerRepoRoot,
			".ai-skills/config.json",
			`${JSON.stringify(CONSUMER_CONFIG_JSON, null, "\t")}\n`
		);

		await assert.rejects(
			() => runAdopt({ prismSourceRoot, consumerRepoRoot }),
			(err: unknown) => {
				assert.ok(err instanceof Error);
				assert.ok(
					err.message.includes("not inside a git repository"),
					`expected a git-repo refusal message, got: ${err.message}`
				);
				return true;
			}
		);
		assert.equal(
			await fileExists(consumerContentRoot, "rules/some-rule.md"),
			false,
			"a non-git target must fail before any file is written"
		);
	} finally {
		await fs.rm(tempRoot, { force: true, recursive: true });
	}
});

// --- a host repo with its own AI tooling ---

/** The real PRISM tree, so adopt renders the shipped roster and runtime against the fixture. */
const PRISM_SOURCE_ROOT = process.cwd();

const HOST_OWNED_FILES = [
	".claude/skills/acme-build/SKILL.md",
	".agents/skills/acme-build/SKILL.md",
	".claude/agents/acme-build.md",
	".codex/agents/acme-build.toml",
	".codex/codex-config.toml",
	".cursor/rules/next-image.mdc",
	".githooks/post-checkout",
];

async function withHostRepos(
	count: number,
	body: (repoRoots: string[]) => Promise<void>
): Promise<void> {
	const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "prism-adopt-host-"));
	const originalWarn = console.warn;
	const originalLog = console.log;
	console.warn = () => {};
	console.log = () => {};
	try {
		const repoRoots: string[] = [];
		for (let index = 0; index < count; index += 1) {
			const parentDir = path.join(tempRoot, String(index));
			await fs.mkdir(parentDir);
			repoRoots.push(await buildHostRepo(parentDir));
		}
		await body(repoRoots);
	} finally {
		console.warn = originalWarn;
		console.log = originalLog;
		await fs.rm(tempRoot, { force: true, recursive: true });
	}
}

/** Every leaf value of a JSON object, keyed by its dotted path. */
function flattenJson(value: unknown, prefix = ""): Map<string, unknown> {
	const leaves = new Map<string, unknown>();
	if (typeof value !== "object" || value === null || Array.isArray(value)) {
		leaves.set(prefix, value);
		return leaves;
	}
	for (const [key, child] of Object.entries(value)) {
		for (const [leafKey, leaf] of flattenJson(child, prefix ? `${prefix}.${key}` : key)) {
			leaves.set(leafKey, leaf);
		}
	}
	return leaves;
}

async function writeConflictingClaudeSkillsRoot(repoRoot: string): Promise<void> {
	await writeFile(
		repoRoot,
		".ai-skills/definitions/paths.json",
		`${JSON.stringify(
			{
				...HOST_PATHS_JSON,
				generated: { ...HOST_PATHS_JSON.generated, claudeSkillsRoot: ".claude/acme-skills" },
			},
			null,
			"\t"
		)}\n`
	);
}

function countOutcomes(summary: AdoptSummary): Record<string, number> {
	const counts: Record<string, number> = {};
	for (const outcome of summary.update.outcomes) {
		counts[outcome.action] = (counts[outcome.action] ?? 0) + 1;
	}
	return counts;
}

test("adopt keeps the host's paths.json keys and its own skills, agents, and rule files", async () => {
	await withHostRepos(1, async ([repoRoot]) => {
		const pathsJson = ".ai-skills/definitions/paths.json";
		const before = flattenJson(JSON.parse(await readFile(repoRoot, pathsJson)));
		const hostBytes = new Map<string, string>();
		for (const hostFile of HOST_OWNED_FILES) {
			hostBytes.set(hostFile, await readFile(repoRoot, hostFile));
		}

		await runAdopt({ prismSourceRoot: PRISM_SOURCE_ROOT, consumerRepoRoot: repoRoot });

		const afterValue: unknown = JSON.parse(await readFile(repoRoot, pathsJson));
		const after = flattenJson(afterValue);
		for (const [key, value] of before) {
			assert.equal(after.get(key), value, `${key} keeps its value`);
		}
		assert.equal(isPathDefinitionsComplete(afterValue), true);
		for (const [hostFile, bytes] of hostBytes) {
			const kept =
				(await fileExists(repoRoot, hostFile)) && (await readFile(repoRoot, hostFile)) === bytes;
			const backedUp =
				(await fileExists(repoRoot, `${hostFile}.bak`)) &&
				(await readFile(repoRoot, `${hostFile}.bak`)) === bytes;
			assert.ok(kept || backedUp, `${hostFile} keeps its bytes or a .bak holds them`);
		}
		assert.equal(await fileExists(repoRoot, ".claude/skills/prism-implement/SKILL.md"), true);
	});
});

test("adopt keeps a host's conflicting paths.json value and prints one line naming it", async () => {
	await withHostRepos(1, async ([repoRoot]) => {
		await writeConflictingClaudeSkillsRoot(repoRoot);

		const summary = await runAdopt({ prismSourceRoot: PRISM_SOURCE_ROOT, consumerRepoRoot: repoRoot });

		const after = JSON.parse(await readFile(repoRoot, ".ai-skills/definitions/paths.json"));
		assert.equal(after.generated.claudeSkillsRoot, ".claude/acme-skills");
		const lines = formatPathDefinitionsLines(summary.pathDefinitions, false).filter((line) =>
			line.includes("generated.claudeSkillsRoot")
		);
		assert.equal(lines.length, 1);
		assert.match(lines[0] ?? "", /\.claude\/acme-skills/);
		assert.equal(
			await fileExists(repoRoot, ".claude/acme-skills/prism-implement/SKILL.md"),
			true
		);
	});
});

test("adopt --dry-run predicts the written and no-op counts a real adopt reports", async () => {
	await withHostRepos(2, async ([dryRoot, realRoot]) => {
		await writeConflictingClaudeSkillsRoot(dryRoot);
		await writeConflictingClaudeSkillsRoot(realRoot);

		const predicted = await runAdopt({
			prismSourceRoot: PRISM_SOURCE_ROOT,
			consumerRepoRoot: dryRoot,
			dryRun: true,
		});
		const actual = await runAdopt({ prismSourceRoot: PRISM_SOURCE_ROOT, consumerRepoRoot: realRoot });

		assert.deepEqual(countOutcomes(predicted), countOutcomes(actual));
	});
});


// --- install record ---

async function withHostRepo(
	options: HostRepoOptions,
	body: (repoRoot: string) => Promise<void>
): Promise<void> {
	const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "prism-adopt-record-"));
	const originalWarn = console.warn;
	const originalLog = console.log;
	console.warn = () => {};
	console.log = () => {};
	try {
		await body(await buildHostRepo(tempRoot, options));
	} finally {
		console.warn = originalWarn;
		console.log = originalLog;
		await fs.rm(tempRoot, { force: true, recursive: true });
	}
}

test("adopt writes an install record of what it created, replaced, and edited", async () => {
	await withHostRepo({}, async (repoRoot) => {
		const priorSettings = await readFile(repoRoot, ".claude/settings.json");
		const priorPathsJson = await readFile(repoRoot, ".ai-skills/definitions/paths.json");

		await runAdopt({ prismSourceRoot: PRISM_SOURCE_ROOT, consumerRepoRoot: repoRoot });

		const record = await readInstallRecord(repoRoot);
		assert.ok(record, "a successful adopt writes the record");
		for (const createdPath of [
			".claude/hooks/hook.mjs",
			".githooks/pre-commit",
			".claude/skills/prism-implement/SKILL.md",
			".prism/rules/code-standards.md",
		]) {
			assert.equal(
				record.created[createdPath],
				hashContent(await readFile(repoRoot, createdPath)),
				`${createdPath} is recorded with its hash`
			);
		}
		assert.ok(record.createdDirs.includes(".claude/hooks"));
		assert.deepEqual(
			Object.keys(record.created).filter((recorded) => /\.bak(\.\d+)?$/.test(recorded)),
			[],
			"no backup is a created file"
		);
		for (const sharedFile of [".gitignore", ".gitattributes", ".claude/settings.json", ".ai-skills/definitions/paths.json"]) {
			assert.equal(record.created[sharedFile], undefined, `${sharedFile} existed before adopt`);
		}

		assert.deepEqual(record.replaced[".codex/codex-config.toml"], {
			backup: ".codex/codex-config.toml.bak",
			hash: hashContent(await readFile(repoRoot, ".codex/codex-config.toml")),
		});

		assert.deepEqual(record.edits[".claude/settings.json"], { kind: "hook-registration", prior: priorSettings });
		const pathsEdit = record.edits[".ai-skills/definitions/paths.json"];
		assert.equal(pathsEdit?.kind, "json-keys");
		assert.equal(pathsEdit?.kind === "json-keys" ? pathsEdit.prior : null, priorPathsJson);
		const attributesEdit = record.edits[".gitattributes"];
		assert.deepEqual(
			attributesEdit?.kind === "lines" ? [attributesEdit.addedSeparator, attributesEdit.created] : null,
			[true, false],
			"the fixture's .gitattributes had no trailing newline"
		);
		assert.equal(record.edits[".gitignore"]?.kind, "lines");
		assert.deepEqual(record.gitHooksPath, { local: ".githooks", worktree: null });
	});
});

test("adopt records shared files it created and an unset core.hooksPath", async () => {
	await withHostRepo({ withoutSharedFiles: true, hooksPathUnset: true }, async (repoRoot) => {
		await runAdopt({ prismSourceRoot: PRISM_SOURCE_ROOT, consumerRepoRoot: repoRoot });

		const record = await readInstallRecord(repoRoot);
		assert.ok(record);
		const { edits, created } = record;
		for (const sharedFile of [".gitignore", ".gitattributes"]) {
			const edit = edits[sharedFile];
			assert.equal(edit?.kind === "lines" ? edit.created : null, true, `${sharedFile} is recorded as created`);
			assert.equal(created[sharedFile], undefined, `${sharedFile} is recorded once, as an edit`);
		}
		assert.deepEqual(record.gitHooksPath, { local: null, worktree: null });
	});
});

test("a dry-run adopt writes no install record", async () => {
	await withHostRepo({}, async (repoRoot) => {
		await runAdopt({ prismSourceRoot: PRISM_SOURCE_ROOT, consumerRepoRoot: repoRoot, dryRun: true });

		assert.equal(await readInstallRecord(repoRoot), null);
	});
});

test("an adopt that fails partway writes no install record", async () => {
	await withHostRepo({}, async (repoRoot) => {
		// A file where the hook runtime directory belongs makes the sync throw after the seed.
		await writeFile(repoRoot, ".claude/hooks", "not a directory\n");

		await assert.rejects(runAdopt({ prismSourceRoot: PRISM_SOURCE_ROOT, consumerRepoRoot: repoRoot }));

		assert.equal(await readInstallRecord(repoRoot), null);
	});
});
