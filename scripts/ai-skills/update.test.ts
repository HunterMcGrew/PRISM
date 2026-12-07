/**
 * Per-file branch coverage for `pnpm prism:update`'s `applyFilePass` engine.
 *
 * Each test seeds a throwaway PRISM source `.prism/` and a consumer `.prism/`
 * (optionally with a recorded `.sync-manifest.json`), runs `applyFilePass`, and
 * asserts the consumer file state plus the returned outcome. Branches covered:
 * new / no-op / clean-overwrite / diverged→.bak / no-manifest byte-compare
 * fallback (no .bak when already current) / consumer-owned untouched /
 * unknown-classified untouched / deleted-in-PRISM removed / deleted-in-PRISM
 * already-absent no-op / manifest rewritten / --dry-run leaves the filesystem
 * untouched / config schema validation names the offending field / git-repo
 * check fails fast (issue #376, `runUpdate` integration tests only —
 * `applyFilePass` itself carries no guard and its tests are unaffected).
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import test from "node:test";
import assert from "node:assert/strict";

import { AGENTS_MD_BLOCK_BEGIN, AGENTS_MD_BLOCK_END } from "./agents-md-block";
import {
	appendHookStateGitignoreLines,
	appendReviewMissesAttribute,
	applyFilePass,
	assertSourceIsPlausible,
	listInstallScopePaths,
	mergeHookCodexRegistration,
	mergeHookSettingsRegistration,
	refreshHookRuntime,
	resolvePrismContentRoot,
	runUpdate,
	runUpdateCli,
} from "./update";
import { hashContent, loadPathDefinitions, pathExists } from "./utils";
import { buildInstallRecordScope, type InstallRecord, readInstallRecord, writeInstallRecord } from "./install-record";
import {
	SYNC_MANIFEST_FILENAME,
	type SyncManifest,
} from "./sync-manifest";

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
		platformContentCopies: { claude: ".claude", codex: ".codex", cursor: ".cursor" },
	},
};

const CONSUMER_CONFIG_JSON = {
	org: "Acme",
	project: "AcmeApp",
	ticketPrefix: "ACME",
	ticketSystem: { kind: "github-issues" },
};

async function withTempRoots(
	body: (roots: {
		prismContentRoot: string;
		consumerContentRoot: string;
	}) => Promise<void>
): Promise<void> {
	const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "prism-update-"));
	const prismContentRoot = path.join(tempRoot, "prism", ".prism");
	const consumerContentRoot = path.join(tempRoot, "consumer", ".prism");
	await fs.mkdir(prismContentRoot, { recursive: true });
	await fs.mkdir(consumerContentRoot, { recursive: true });
	try {
		await body({ prismContentRoot, consumerContentRoot });
	} finally {
		await fs.rm(tempRoot, { force: true, recursive: true });
	}
}

async function writeFile(
	contentRoot: string,
	relativePath: string,
	content: string
): Promise<void> {
	const absolutePath = path.join(contentRoot, relativePath);
	await fs.mkdir(path.dirname(absolutePath), { recursive: true });
	await fs.writeFile(absolutePath, content, "utf8");
}

async function readFile(
	contentRoot: string,
	relativePath: string
): Promise<string> {
	return fs.readFile(path.join(contentRoot, relativePath), "utf8");
}

async function fileExists(
	contentRoot: string,
	relativePath: string
): Promise<boolean> {
	try {
		await fs.access(path.join(contentRoot, relativePath));

		return true;
	} catch {
		return false;
	}
}

async function writeConsumerManifest(
	consumerContentRoot: string,
	files: Record<string, string>,
	prismVersion = "1.0.0"
): Promise<void> {
	const manifest: SyncManifest = {
		prismVersion,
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

/**
 * Writes a PRISM source manifest recording only `prismVersion` — enough for
 * `computeVersionDelta`'s `sourceManifest?.prismVersion` read, without
 * needing every source file hashed into `files`.
 */
async function writeSourceManifestVersion(
	prismContentRoot: string,
	prismVersion: string
): Promise<void> {
	const manifest: SyncManifest = {
		prismVersion,
		sourceCommit: "source-commit",
		generatedAt: "2026-01-01T00:00:00.000Z",
		files: {},
	};
	await writeFile(
		prismContentRoot,
		SYNC_MANIFEST_FILENAME,
		`${JSON.stringify(manifest, null, "\t")}\n`
	);
}

function outcomeFor(
	summary: Awaited<ReturnType<typeof applyFilePass>>,
	relativePath: string
) {
	const outcome = summary.outcomes.find(
		(entry) => entry.relativePath === relativePath
	);
	assert.ok(outcome, `expected an outcome for ${relativePath}`);

	return outcome;
}

test("writes a PRISM-owned file the consumer does not have", async () => {
	await withTempRoots(async ({ prismContentRoot, consumerContentRoot }) => {
		await writeFile(prismContentRoot, "rules/new-rule.md", "# New rule\n");

		const summary = await applyFilePass(prismContentRoot, consumerContentRoot);

		assert.equal(
			await readFile(consumerContentRoot, "rules/new-rule.md"),
			"# New rule\n"
		);
		assert.equal(outcomeFor(summary, "rules/new-rule.md").action, "written");
		assert.equal(summary.backups.length, 0);
	});
});

test("no-ops when the consumer file already matches incoming", async () => {
	await withTempRoots(async ({ prismContentRoot, consumerContentRoot }) => {
		await writeFile(prismContentRoot, "rules/same.md", "# Same\n");
		await writeFile(consumerContentRoot, "rules/same.md", "# Same\n");

		const summary = await applyFilePass(prismContentRoot, consumerContentRoot);

		assert.equal(outcomeFor(summary, "rules/same.md").action, "no-op");
		assert.equal(summary.backups.length, 0);
	});
});

test("overwrites freely when the consumer matches its recorded base", async () => {
	await withTempRoots(async ({ prismContentRoot, consumerContentRoot }) => {
		await writeFile(prismContentRoot, "rules/clean.md", "# v2\n");
		await writeFile(consumerContentRoot, "rules/clean.md", "# v1\n");
		await writeConsumerManifest(consumerContentRoot, {
			"rules/clean.md": "# v1\n",
		});

		const summary = await applyFilePass(prismContentRoot, consumerContentRoot);

		assert.equal(
			await readFile(consumerContentRoot, "rules/clean.md"),
			"# v2\n"
		);
		assert.equal(outcomeFor(summary, "rules/clean.md").action, "overwritten");
		assert.equal(summary.backups.length, 0);
		assert.equal(await fileExists(consumerContentRoot, "rules/clean.md.bak"), false);
	});
});

test("backs up a diverged file before overwriting it", async () => {
	await withTempRoots(async ({ prismContentRoot, consumerContentRoot }) => {
		await writeFile(prismContentRoot, "rules/diverged.md", "# incoming\n");
		await writeFile(consumerContentRoot, "rules/diverged.md", "# hand-edited\n");
		await writeConsumerManifest(consumerContentRoot, {
			"rules/diverged.md": "# original base\n",
		});

		const summary = await applyFilePass(prismContentRoot, consumerContentRoot);

		assert.equal(
			await readFile(consumerContentRoot, "rules/diverged.md"),
			"# incoming\n"
		);
		assert.equal(
			await readFile(consumerContentRoot, "rules/diverged.md.bak"),
			"# hand-edited\n"
		);
		assert.equal(outcomeFor(summary, "rules/diverged.md").action, "backed-up");
		assert.equal(summary.backups.length, 1);
	});
});

test("backs up a diverged file at a nested path with Windows-correct separators", async () => {
	await withTempRoots(async ({ prismContentRoot, consumerContentRoot }) => {
		// `resolveBackupPath`/`backupConsumerFile` operate on the absolute path
		// `path.join` already produced (native separators), not the manifest's
		// forward-slash key — this pins that a multi-segment nested relative
		// path still resolves to the correct `.bak` sibling on Windows, where
		// `path.dirname`/`path.join` on an intermediate directory could
		// otherwise mis-split on the wrong separator.
		const relativePath = "rules/nested/deeply/diverged.md";
		await writeFile(prismContentRoot, relativePath, "# incoming\n");
		await writeFile(consumerContentRoot, relativePath, "# hand-edited\n");
		await writeConsumerManifest(consumerContentRoot, {
			[relativePath]: "# original base\n",
		});

		const summary = await applyFilePass(prismContentRoot, consumerContentRoot);

		assert.equal(await readFile(consumerContentRoot, relativePath), "# incoming\n");
		assert.equal(
			await readFile(consumerContentRoot, `${relativePath}.bak`),
			"# hand-edited\n"
		);
		assert.equal(outcomeFor(summary, relativePath).action, "backed-up");

		const outcome = outcomeFor(summary, relativePath);
		assert.equal(
			outcome.backupPath,
			path.join(consumerContentRoot, `${relativePath}.bak`)
		);
	});
});

test("no-manifest fallback: a diverged file is backed up", async () => {
	await withTempRoots(async ({ prismContentRoot, consumerContentRoot }) => {
		await writeFile(prismContentRoot, "rules/r.md", "# incoming\n");
		await writeFile(consumerContentRoot, "rules/r.md", "# hand-edited\n");

		const summary = await applyFilePass(prismContentRoot, consumerContentRoot);

		assert.equal(outcomeFor(summary, "rules/r.md").action, "backed-up");
		assert.equal(
			await readFile(consumerContentRoot, "rules/r.md.bak"),
			"# hand-edited\n"
		);
	});
});

test("no-manifest fallback: an already-current file is a no-op, not a .bak", async () => {
	await withTempRoots(async ({ prismContentRoot, consumerContentRoot }) => {
		await writeFile(prismContentRoot, "rules/current.md", "# identical\n");
		await writeFile(consumerContentRoot, "rules/current.md", "# identical\n");

		const summary = await applyFilePass(prismContentRoot, consumerContentRoot);

		assert.equal(outcomeFor(summary, "rules/current.md").action, "no-op");
		assert.equal(summary.backups.length, 0);
		assert.equal(
			await fileExists(consumerContentRoot, "rules/current.md.bak"),
			false
		);
	});
});

test("leaves a consumer-owned flat architect doc untouched", async () => {
	await withTempRoots(async ({ prismContentRoot, consumerContentRoot }) => {
		await writeFile(prismContentRoot, "architect/foo.md", "# PRISM version\n");
		await writeFile(consumerContentRoot, "architect/foo.md", "# Consumer product doc\n");

		const summary = await applyFilePass(prismContentRoot, consumerContentRoot);

		assert.equal(
			await readFile(consumerContentRoot, "architect/foo.md"),
			"# Consumer product doc\n"
		);
		assert.equal(
			summary.outcomes.some((o) => o.relativePath === "architect/foo.md"),
			false,
			"consumer-owned path produces no outcome"
		);
	});
});

test("leaves the .prism/custom overlay source untouched", async () => {
	await withTempRoots(async ({ prismContentRoot, consumerContentRoot }) => {
		await writeFile(consumerContentRoot, "custom/rules/team.md", "# Team overlay\n");

		const summary = await applyFilePass(prismContentRoot, consumerContentRoot);

		assert.equal(
			await readFile(consumerContentRoot, "custom/rules/team.md"),
			"# Team overlay\n",
			"overlay source is never written by the canonical sync pass"
		);
		assert.equal(
			summary.outcomes.some((o) => o.relativePath.startsWith("custom/")),
			false,
			"no custom/ path produces an outcome"
		);
	});
});

test("leaves a deep-nested unknown-classified architect path untouched", async () => {
	await withTempRoots(async ({ prismContentRoot, consumerContentRoot }) => {
		await writeFile(prismContentRoot, "architect/subdir/deep.md", "# incoming\n");
		await writeFile(consumerContentRoot, "architect/subdir/deep.md", "# consumer\n");

		const summary = await applyFilePass(prismContentRoot, consumerContentRoot);

		assert.equal(
			await readFile(consumerContentRoot, "architect/subdir/deep.md"),
			"# consumer\n",
			"unknown-classified path is left untouched"
		);
		assert.equal(
			summary.outcomes.some(
				(o) => o.relativePath === "architect/subdir/deep.md"
			),
			false,
			"unknown-classified path produces no outcome"
		);
	});
});

test("removes a file present in the consumer manifest but absent from PRISM", async () => {
	await withTempRoots(async ({ prismContentRoot, consumerContentRoot }) => {
		await writeFile(consumerContentRoot, "rules/gone.md", "# recorded base\n");
		await writeConsumerManifest(consumerContentRoot, {
			"rules/gone.md": "# recorded base\n",
		});

		const summary = await applyFilePass(prismContentRoot, consumerContentRoot);

		assert.equal(await fileExists(consumerContentRoot, "rules/gone.md"), false);
		assert.equal(outcomeFor(summary, "rules/gone.md").action, "removed");
		assert.equal(summary.backups.length, 0);
	});
});

test("backs up a diverged file before removing it", async () => {
	await withTempRoots(async ({ prismContentRoot, consumerContentRoot }) => {
		await writeFile(consumerContentRoot, "rules/gone.md", "# hand-edited\n");
		await writeConsumerManifest(consumerContentRoot, {
			"rules/gone.md": "# recorded base\n",
		});

		const summary = await applyFilePass(prismContentRoot, consumerContentRoot);

		assert.equal(await fileExists(consumerContentRoot, "rules/gone.md"), false);
		assert.equal(
			await readFile(consumerContentRoot, "rules/gone.md.bak"),
			"# hand-edited\n"
		);
		assert.equal(
			outcomeFor(summary, "rules/gone.md").action,
			"removed-with-backup"
		);
		assert.equal(summary.backups.length, 1);
	});
});

test("no-ops a manifest-recorded deletion the consumer already removed", async () => {
	await withTempRoots(async ({ prismContentRoot, consumerContentRoot }) => {
		await writeConsumerManifest(consumerContentRoot, {
			"rules/gone.md": "# recorded base\n",
		});

		const summary = await applyFilePass(prismContentRoot, consumerContentRoot);

		assert.equal(await fileExists(consumerContentRoot, "rules/gone.md"), false);
		assert.equal(outcomeFor(summary, "rules/gone.md").action, "no-op");
		assert.equal(
			await fileExists(consumerContentRoot, "rules/gone.md.bak"),
			false
		);
		assert.equal(summary.backups.length, 0);
	});
});

test("rewrites the consumer manifest to the new PRISM base hashes after the run", async () => {
	await withTempRoots(async ({ prismContentRoot, consumerContentRoot }) => {
		await writeFile(prismContentRoot, "rules/a.md", "# A v2\n");
		await writeFile(prismContentRoot, "SPEC.md", "# Spec\n");
		await writeFile(consumerContentRoot, "rules/a.md", "# A v1\n");
		await writeConsumerManifest(consumerContentRoot, {
			"rules/a.md": "# A v1\n",
		});

		await applyFilePass(prismContentRoot, consumerContentRoot);

		const raw = await readFile(consumerContentRoot, SYNC_MANIFEST_FILENAME);
		const manifest = JSON.parse(raw) as SyncManifest;

		assert.equal(
			manifest.files["rules/a.md"].contentHash,
			hashContent("# A v2\n"),
			"manifest records the new incoming hash, not the old base"
		);
		assert.ok(
			manifest.files["SPEC.md"],
			"newly written file is recorded in the manifest"
		);
	});
});

test("applyFilePass leaves the manifest bytes alone when the version and every file hash are unchanged", async () => {
	await withTempRoots(async ({ prismContentRoot, consumerContentRoot }) => {
		await writeFile(prismContentRoot, "rules/a.md", "# A\n");

		await applyFilePass(prismContentRoot, consumerContentRoot, undefined, false, {
			prismVersion: "1.0.0",
			sourceCommit: "first-commit",
		});
		const afterFirst = await readFile(consumerContentRoot, SYNC_MANIFEST_FILENAME);

		// A consumer commit between runs moves the sourceCommit an npm install records.
		await applyFilePass(prismContentRoot, consumerContentRoot, undefined, false, {
			prismVersion: "1.0.0",
			sourceCommit: "second-commit",
		});
		assert.equal(
			await readFile(consumerContentRoot, SYNC_MANIFEST_FILENAME),
			afterFirst,
			"a no-op update rewrites neither generatedAt nor sourceCommit"
		);

		await writeFile(prismContentRoot, "rules/a.md", "# A v2\n");
		await applyFilePass(prismContentRoot, consumerContentRoot, undefined, false, {
			prismVersion: "1.0.0",
			sourceCommit: "third-commit",
		});
		const afterChange = JSON.parse(
			await readFile(consumerContentRoot, SYNC_MANIFEST_FILENAME)
		) as SyncManifest;
		assert.equal(afterChange.files["rules/a.md"].contentHash, hashContent("# A v2\n"));
		assert.equal(afterChange.sourceCommit, "third-commit");

		await writeFile(prismContentRoot, "rules/b.md", "# B\n");
		await applyFilePass(prismContentRoot, consumerContentRoot, undefined, false, {
			prismVersion: "1.0.0",
			sourceCommit: "third-commit",
		});
		const afterAdd = JSON.parse(
			await readFile(consumerContentRoot, SYNC_MANIFEST_FILENAME)
		) as SyncManifest;
		assert.equal(
			afterAdd.files["rules/b.md"]?.contentHash,
			hashContent("# B\n"),
			"a file added at the same version still rewrites the manifest"
		);

		await applyFilePass(prismContentRoot, consumerContentRoot, undefined, false, {
			prismVersion: "1.1.0",
			sourceCommit: "third-commit",
		});
		const afterVersion = JSON.parse(
			await readFile(consumerContentRoot, SYNC_MANIFEST_FILENAME)
		) as SyncManifest;
		assert.equal(afterVersion.prismVersion, "1.1.0", "a new version still rewrites the manifest");
	});
});

test("applyFilePass reports a version delta when the consumer's prior manifest is older", async () => {
	await withTempRoots(async ({ prismContentRoot, consumerContentRoot }) => {
		await writeFile(prismContentRoot, "rules/a.md", "# A\n");
		await writeSourceManifestVersion(prismContentRoot, "0.7.0");
		await writeFile(consumerContentRoot, "rules/a.md", "# A\n");
		await writeConsumerManifest(consumerContentRoot, { "rules/a.md": "# A\n" }, "0.6.0");

		const summary = await applyFilePass(prismContentRoot, consumerContentRoot);

		assert.deepEqual(summary.versionDelta, {
			previous: "0.6.0",
			current: "0.7.0",
			changed: true,
		});
	});
});

test("applyFilePass reports no delta on first-adopt (no prior manifest)", async () => {
	await withTempRoots(async ({ prismContentRoot, consumerContentRoot }) => {
		await writeFile(prismContentRoot, "rules/a.md", "# A\n");
		await writeSourceManifestVersion(prismContentRoot, "0.7.0");

		const summary = await applyFilePass(prismContentRoot, consumerContentRoot);

		assert.deepEqual(summary.versionDelta, {
			previous: null,
			current: "0.7.0",
			changed: false,
		});
	});
});

test("applyFilePass reports no delta when the consumer is already current", async () => {
	await withTempRoots(async ({ prismContentRoot, consumerContentRoot }) => {
		await writeFile(prismContentRoot, "rules/a.md", "# A\n");
		await writeSourceManifestVersion(prismContentRoot, "0.7.0");
		await writeFile(consumerContentRoot, "rules/a.md", "# A\n");
		await writeConsumerManifest(consumerContentRoot, { "rules/a.md": "# A\n" }, "0.7.0");

		const summary = await applyFilePass(prismContentRoot, consumerContentRoot);

		assert.deepEqual(summary.versionDelta, {
			previous: "0.7.0",
			current: "0.7.0",
			changed: false,
		});
	});
});

test("assertSourceIsPlausible refuses when the source has no PRISM-owned files", async () => {
	await withTempRoots(async ({ prismContentRoot }) => {
		await assert.rejects(
			() => assertSourceIsPlausible(prismContentRoot, 42),
			(err: unknown) => {
				assert.ok(err instanceof Error);
				assert.ok(
					err.message.includes("--prism-source looks empty"),
					`expected refusal message, got: ${err.message}`
				);
				assert.ok(
					err.message.includes("refusing 42"),
					`expected deletion count in message, got: ${err.message}`
				);

				return true;
			}
		);
	});
});

test("assertSourceIsPlausible passes when the source has at least one PRISM-owned file", async () => {
	await withTempRoots(async ({ prismContentRoot }) => {
		await writeFile(prismContentRoot, "rules/some-rule.md", "# Rule\n");

		await assert.doesNotReject(() =>
			assertSourceIsPlausible(prismContentRoot, 5)
		);
	});
});

// --- runUpdate integration: file pass + content copy + roster projection ---

/**
 * `consumerRepoRoot` is git-initialized so `assertInsideGitRepo` (issue #376)
 * passes for every test that doesn't specifically exercise the git-repo
 * refusal path. `prismRepoRoot` gets a copy of the real `config.schema.json`
 * so `validateConsumerConfigAgainstSchema` validates against the actual
 * schema shape.
 */
async function withTempRepoRoots(
	body: (roots: {
		prismRepoRoot: string;
		consumerRepoRoot: string;
		prismContentRoot: string;
		consumerContentRoot: string;
	}) => Promise<void>
): Promise<void> {
	const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "prism-runupdate-"));
	const prismRepoRoot = path.join(tempRoot, "prism");
	const consumerRepoRoot = path.join(tempRoot, "consumer");
	const prismContentRoot = path.join(prismRepoRoot, ".prism");
	const consumerContentRoot = path.join(consumerRepoRoot, ".prism");
	await fs.mkdir(prismContentRoot, { recursive: true });
	await fs.mkdir(consumerContentRoot, { recursive: true });
	gitInit(consumerRepoRoot);

	const realSchemaPath = path.join(process.cwd(), ".ai-skills", "config.schema.json");
	await fs.mkdir(path.join(prismRepoRoot, ".ai-skills"), { recursive: true });
	await fs.copyFile(
		realSchemaPath,
		path.join(prismRepoRoot, ".ai-skills", "config.schema.json")
	);

	// `runUpdate` loads this to invert the install-direction rename; empty
	// `renames` here since no test fixture uses a renamed seed file.
	await writeFile(
		prismRepoRoot,
		".ai-skills/definitions/seed-curation.json",
		`${JSON.stringify({ excluded: [], curated: [], seedOnly: [], renames: {} }, null, "\t")}\n`
	);

	// Consumer config + paths.json so the platform refresh resolves.
	await writeFile(
		consumerRepoRoot,
		".ai-skills/config.json",
		`${JSON.stringify(CONSUMER_CONFIG_JSON, null, "\t")}\n`
	);
	await writeFile(
		consumerRepoRoot,
		".ai-skills/definitions/paths.json",
		`${JSON.stringify(CONSUMER_PATHS_JSON, null, "\t")}\n`
	);

	// PRISM source: one persona skill + the matching roles.json entry.
	await writeFile(
		prismRepoRoot,
		".ai-skills/skills/prism-sample/frontmatter.yml",
		"name: prism-sample\ndescription: Sample persona for tests.\n"
	);
	await writeFile(
		prismRepoRoot,
		".ai-skills/skills/prism-sample/shared.md",
		"You build ${PROJECT} for ${TICKET_PREFIX}.\n"
	);
	await writeFile(
		prismRepoRoot,
		".ai-skills/definitions/roles.json",
		`${JSON.stringify({ skills: [{ id: "prism-sample", persona: "Sample", routing: "auto" }] }, null, "\t")}\n`
	);

	// Most callers exercise `runUpdate` mechanics unrelated to `load:` semantics
	// (version metadata, dry-run, dogfooding-source-root, persona-roster copy)
	// with bare-body rule fixtures that predate the `load:` mechanism — without
	// silencing here, `scanConsumerRuleLoad`'s now-unconditional scan (PRISM-417
	// review fix) would print a `missing a valid load:` warning on every one of
	// those runs, burying genuine warnings in noise. Tests that assert on
	// warnings opt back in via `withCapturedWarnings`, which overrides and
	// restores `console.warn` around its own call and composes correctly with
	// this outer silencer regardless of nesting order.
	const originalWarn = console.warn;
	console.warn = () => {};
	try {
		await body({
			prismRepoRoot,
			consumerRepoRoot,
			prismContentRoot,
			consumerContentRoot,
		});
	} finally {
		console.warn = originalWarn;
		await fs.rm(tempRoot, { force: true, recursive: true });
	}
}

test("runUpdate copies content and projects the persona roster", async () => {
	await withTempRepoRoots(
		async ({
			prismRepoRoot,
			consumerRepoRoot,
			prismContentRoot,
			consumerContentRoot,
		}) => {
			// A PRISM-owned rule the file pass copies, plus a consumer .prism/ rule
			// that the content-copy step mirrors into the platform dirs.
			await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");
			await writeFile(consumerContentRoot, "rules/local.md", "# Local rule\n");

			await runUpdate({
				prismRepoRoot,
				consumerRepoRoot,
				prismContentRoot,
				consumerContentRoot,
			});

			// File pass applied the PRISM-owned rule.
			assert.equal(
				await readFile(consumerContentRoot, "rules/shipped.md"),
				"# Shipped rule\n",
				"file pass applied the PRISM-owned rule"
			);

			// Content copy mirrored the consumer's .prism/rules into .claude/rules.
			assert.equal(
				await readFile(consumerRepoRoot, ".claude/rules/local.md"),
				"# Local rule\n",
				"content copy ran (output unchanged by the relocation into runUpdate)"
			);

			// Roster projected with the consumer's PROJECT token substituted.
			const skillBody = await readFile(
				consumerRepoRoot,
				".claude/skills/prism-sample/SKILL.md"
			);
			assert.match(skillBody, /You build AcmeApp for ACME\./);
			assert.equal(
				/\$\{[A-Z][A-Z0-9_]*\}/.test(skillBody),
				false,
				"no leftover token survives in the projected roster"
			);
		}
	);
});

test("runUpdate delivers the worktree union module the gate entry points import", async () => {
	await withTempRepoRoots(async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
		const realRoot = process.cwd();
		await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");
		await fs.cp(
			path.join(realRoot, "scripts", "ai-skills", "hooks"),
			path.join(prismRepoRoot, "scripts", "ai-skills", "hooks"),
			{ recursive: true }
		);
		for (const template of [".claude/settings.json", ".codex/hooks.json"]) {
			await writeFile(
				prismRepoRoot,
				`templates/install/${template}`,
				await fs.readFile(path.join(realRoot, "templates", "install", template), "utf8")
			);
		}

		await runUpdate({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot });

		const delivered = await readFile(consumerRepoRoot, ".claude/hooks/lib/worktree-union.mjs");
		assert.match(delivered.split("\n")[0] ?? "", /^\/\/ @prism-hook-runtime/);
		assert.equal(
			await pathExists(path.join(consumerRepoRoot, ".claude", "hooks", "lib", "worktree-union.d.mts")),
			false,
			"the type sidecar stays behind"
		);
	});
});

// --- hosts gating tests (PRISM-477 followup) ---

/** Overrides `CONSUMER_CONFIG_JSON` with a declared `hosts` array for one test run. */
async function writeHostsConfig(
	consumerRepoRoot: string,
	hosts: string[]
): Promise<void> {
	await writeFile(
		consumerRepoRoot,
		".ai-skills/config.json",
		`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, hosts }, null, "\t")}\n`
	);
}

test("runUpdate projects the roster to every host when the config declares none", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");

			await runUpdate({
				prismRepoRoot,
				consumerRepoRoot,
				prismContentRoot,
				consumerContentRoot,
			});

			for (const skillPath of [
				".claude/skills/prism-sample/SKILL.md",
				".agents/skills/prism-sample/SKILL.md",
				".cursor/skills/prism-sample/SKILL.md",
			]) {
				assert.equal(
					await fileExists(consumerRepoRoot, skillPath),
					true,
					`${skillPath} should exist when the config declares no hosts`
				);
			}
		}
	);
});

test("runUpdate projects the roster only to the hosts the config declares", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			await writeHostsConfig(consumerRepoRoot, ["codex"]);
			await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");

			await runUpdate({
				prismRepoRoot,
				consumerRepoRoot,
				prismContentRoot,
				consumerContentRoot,
			});

			assert.equal(
				await fileExists(consumerRepoRoot, ".agents/skills/prism-sample/SKILL.md"),
				true,
				"Codex's roster is written"
			);
			assert.equal(
				await fileExists(consumerRepoRoot, ".claude/skills/prism-sample/SKILL.md"),
				false,
				"Claude's roster is not written"
			);
			assert.equal(
				await fileExists(consumerRepoRoot, ".cursor/skills/prism-sample/SKILL.md"),
				false,
				"Cursor's roster is not written"
			);
		}
	);
});

// --- Codex AGENTS.md read limit (PRISM-519) ---

const OVERSIZED_AGENTS_MD = "a".repeat(40_000);

test("runUpdate sets Codex's AGENTS.md read limit when Codex is a host and AGENTS.md is over 32 KiB", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");
			await writeFile(consumerRepoRoot, "AGENTS.md", OVERSIZED_AGENTS_MD);

			const summary = await runUpdate({
				prismRepoRoot,
				consumerRepoRoot,
				prismContentRoot,
				consumerContentRoot,
			});

			const config = await readFile(consumerRepoRoot, ".codex/config.toml");
			assert.match(config, /^project_doc_max_bytes = 131072$/m);
			assert.equal(outcomeFor(summary, ".codex/config.toml").action, "written");
		}
	);
});

test("runUpdate creates no Codex config for an AGENTS.md inside Codex's default window", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");
			await writeFile(consumerRepoRoot, "AGENTS.md", "a".repeat(32_768));

			const summary = await runUpdate({
				prismRepoRoot,
				consumerRepoRoot,
				prismContentRoot,
				consumerContentRoot,
			});

			assert.equal(await fileExists(consumerRepoRoot, ".codex/config.toml"), false);
			assert.equal(
				summary.outcomes.some((entry) => entry.relativePath === ".codex/config.toml"),
				false
			);
		}
	);
});

test("runUpdate creates no Codex config when Codex is not among the hosts", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			await writeHostsConfig(consumerRepoRoot, ["claude"]);
			await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");
			await writeFile(consumerRepoRoot, "AGENTS.md", OVERSIZED_AGENTS_MD);

			const summary = await runUpdate({
				prismRepoRoot,
				consumerRepoRoot,
				prismContentRoot,
				consumerContentRoot,
			});

			assert.equal(await fileExists(consumerRepoRoot, ".codex/config.toml"), false);
			assert.equal(
				summary.outcomes.some((entry) => entry.relativePath === ".codex/config.toml"),
				false
			);
		}
	);
});

test("runUpdate --dry-run reports the Codex read limit outcome and writes nothing", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");
			await writeFile(consumerRepoRoot, "AGENTS.md", OVERSIZED_AGENTS_MD);

			const summary = await runUpdate({
				prismRepoRoot,
				consumerRepoRoot,
				prismContentRoot,
				consumerContentRoot,
				dryRun: true,
			});

			assert.equal(outcomeFor(summary, ".codex/config.toml").action, "written");
			assert.equal(await fileExists(consumerRepoRoot, ".codex/config.toml"), false);
		}
	);
});

test("runUpdate writes agent definitions and the Codex config only for their own host", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			await writeHostsConfig(consumerRepoRoot, ["claude"]);
			await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");

			await runUpdate({
				prismRepoRoot,
				consumerRepoRoot,
				prismContentRoot,
				consumerContentRoot,
			});

			assert.equal(
				await fileExists(consumerRepoRoot, ".claude/agents/prism-sample.md"),
				true,
				"Claude's agent definition is written"
			);
			assert.equal(
				await fileExists(consumerRepoRoot, ".codex/agents/prism-sample.toml"),
				false,
				"Codex's agent adapter is not written"
			);
			assert.equal(
				await fileExists(consumerRepoRoot, ".codex/codex-config.toml"),
				false,
				"the Codex config file is not written"
			);
		}
	);
});

test("runUpdate copies platform content only to the hosts the config declares", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			await writeHostsConfig(consumerRepoRoot, ["cursor"]);
			await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");
			await writeFile(consumerContentRoot, "rules/local.md", "# Local rule\n");

			await runUpdate({
				prismRepoRoot,
				consumerRepoRoot,
				prismContentRoot,
				consumerContentRoot,
			});

			assert.equal(
				await fileExists(consumerRepoRoot, ".cursor/rules/local.mdc"),
				true,
				"Cursor's rule copy is written"
			);
			assert.equal(
				await fileExists(consumerRepoRoot, ".claude/rules"),
				false,
				"Claude's platform content dir is not written"
			);
			assert.equal(
				await fileExists(consumerRepoRoot, ".codex/rules"),
				false,
				"Codex's platform content dir is not written"
			);
		}
	);
});

test("runUpdate scans only the roots it wrote for unresolved token literals", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			await writeHostsConfig(consumerRepoRoot, ["codex"]);
			await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");
			// A stale Claude skill left over from before `hosts` narrowed to Codex —
			// this run never touches `.claude/skills`, so an unresolved token there
			// must not fail the update.
			await writeFile(
				consumerRepoRoot,
				".claude/skills/stale-skill/SKILL.md",
				"Stale ${LEFTOVER_TOKEN} literal.\n"
			);

			await assert.doesNotReject(
				() =>
					runUpdate({
						prismRepoRoot,
						consumerRepoRoot,
						prismContentRoot,
						consumerContentRoot,
					}),
				"a leftover token in a root this pass did not write must not fail the update"
			);
		}
	);
});

test("runUpdate takes back a dropped host's roster, agent files, and content copies", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");

			await runUpdate({
				prismRepoRoot,
				consumerRepoRoot,
				prismContentRoot,
				consumerContentRoot,
			});
			// Every host received output on the first pass, matching the schema's
			// absent-`hosts`-means-all default.
			assert.equal(
				await fileExists(consumerRepoRoot, ".claude/skills/prism-sample/SKILL.md"),
				true,
				"Claude's roster exists before the drop"
			);

			await writeHostsConfig(consumerRepoRoot, ["codex"]);
			await runUpdate({
				prismRepoRoot,
				consumerRepoRoot,
				prismContentRoot,
				consumerContentRoot,
			});

			for (const droppedPath of [
				".claude/skills/prism-sample",
				".cursor/skills/prism-sample",
				".claude/agents/prism-sample.md",
				".claude/rules",
				".cursor/rules",
			]) {
				assert.equal(
					await fileExists(consumerRepoRoot, droppedPath),
					false,
					`${droppedPath} is taken back out once codex is the only declared host`
				);
			}
			for (const keptPath of [
				".agents/skills/prism-sample/SKILL.md",
				".codex/rules/shipped.md",
			]) {
				assert.equal(
					await fileExists(consumerRepoRoot, keptPath),
					true,
					`${keptPath} survives the drop — codex is still declared`
				);
			}
		}
	);
});

test("a consumer's own file under a dropped host's directory survives the sweep", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");

			await runUpdate({
				prismRepoRoot,
				consumerRepoRoot,
				prismContentRoot,
				consumerContentRoot,
			});

			// A hand-authored skill (no managed marker) and a loose note, both under
			// the Claude root that is about to be dropped.
			await writeFile(
				consumerRepoRoot,
				".claude/skills/my-own-skill/SKILL.md",
				"# My own skill\n"
			);
			await writeFile(consumerRepoRoot, ".claude/notes.md", "# Notes\n");

			await writeHostsConfig(consumerRepoRoot, ["codex"]);
			await runUpdate({
				prismRepoRoot,
				consumerRepoRoot,
				prismContentRoot,
				consumerContentRoot,
			});

			assert.equal(
				await fileExists(consumerRepoRoot, ".claude/skills/my-own-skill/SKILL.md"),
				true,
				"the unmarked skill directory survives the sweep"
			);
			assert.equal(
				await fileExists(consumerRepoRoot, ".claude/notes.md"),
				true,
				"the unmarked loose file survives the sweep"
			);
		}
	);
});

test("the Cursor skills sweep removes a marked skill and leaves an unmarked one, the same as Claude's", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");

			await runUpdate({
				prismRepoRoot,
				consumerRepoRoot,
				prismContentRoot,
				consumerContentRoot,
			});
			assert.equal(
				await fileExists(consumerRepoRoot, ".cursor/skills/prism-sample/SKILL.md"),
				true,
				"Cursor's roster exists before the drop"
			);

			// A hand-authored skill (no managed marker) under the Cursor root that
			// is about to be dropped — Cursor's skill output is git-committed, so a
			// regression here lands in a consumer's history, not just their tree.
			await writeFile(
				consumerRepoRoot,
				".cursor/skills/my-own-skill/SKILL.md",
				"# My own skill\n"
			);

			await writeHostsConfig(consumerRepoRoot, ["codex"]);
			await runUpdate({
				prismRepoRoot,
				consumerRepoRoot,
				prismContentRoot,
				consumerContentRoot,
			});

			assert.equal(
				await fileExists(consumerRepoRoot, ".cursor/skills/prism-sample"),
				false,
				"the marker-bearing Cursor skill is removed once cursor is dropped"
			);
			assert.equal(
				await fileExists(consumerRepoRoot, ".cursor/skills/my-own-skill/SKILL.md"),
				true,
				"the unmarked Cursor skill directory survives the sweep"
			);
		}
	);
});

test("a dropped host's Codex config is never removed on the generated header alone", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");

			await runUpdate({
				prismRepoRoot,
				consumerRepoRoot,
				prismContentRoot,
				consumerContentRoot,
			});
			assert.equal(
				await fileExists(consumerRepoRoot, ".codex/codex-config.toml"),
				true,
				"the Codex config exists before the drop"
			);

			await writeHostsConfig(consumerRepoRoot, ["claude"]);
			const { warnings } = await withCapturedWarnings(() =>
				runUpdate({
					prismRepoRoot,
					consumerRepoRoot,
					prismContentRoot,
					consumerContentRoot,
				})
			);
			assert.equal(
				await fileExists(consumerRepoRoot, ".codex/codex-config.toml"),
				true,
				"a host's generator can write the same header, so the header alone never removes the file"
			);
			assert.ok(
				warnings.some((warning) =>
					warning.includes(path.join(".codex", "codex-config.toml"))
				),
				"the kept Codex config is named in a printed line"
			);
		}
	);

	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");

			await runUpdate({
				prismRepoRoot,
				consumerRepoRoot,
				prismContentRoot,
				consumerContentRoot,
			});

			// The consumer replaced the generated file's contents entirely.
			await writeFile(
				consumerRepoRoot,
				".codex/codex-config.toml",
				"# hand-written by the consumer\n"
			);

			await writeHostsConfig(consumerRepoRoot, ["claude"]);
			await runUpdate({
				prismRepoRoot,
				consumerRepoRoot,
				prismContentRoot,
				consumerContentRoot,
			});
			assert.equal(
				await readFile(consumerRepoRoot, ".codex/codex-config.toml"),
				"# hand-written by the consumer\n",
				"a Codex config without PRISM's header is left alone when codex is dropped"
			);
		}
	);
});

test("runUpdate --dry-run previews a dropped host's removals without performing them", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");

			await runUpdate({
				prismRepoRoot,
				consumerRepoRoot,
				prismContentRoot,
				consumerContentRoot,
			});

			await writeHostsConfig(consumerRepoRoot, ["codex"]);
			await runUpdate({
				prismRepoRoot,
				consumerRepoRoot,
				prismContentRoot,
				consumerContentRoot,
				dryRun: true,
			});

			for (const survivingPath of [
				".claude/skills/prism-sample/SKILL.md",
				".claude/agents/prism-sample.md",
				".claude/rules",
			]) {
				assert.equal(
					await fileExists(consumerRepoRoot, survivingPath),
					true,
					`${survivingPath} is still on disk after a dry-run that only previews the drop`
				);
			}
		}
	);
});

/**
 * Writes host-owned files a repo with its own generator has before adopt: a
 * marker-bearing skill dir, header-bearing agent files, and rule files, under
 * the paths PRISM also writes to.
 */
async function writeHostOwnedTooling(consumerRepoRoot: string): Promise<void> {
	await writeFile(consumerRepoRoot, ".claude/skills/acme-own/SKILL.md", "# Acme skill\n");
	await writeFile(consumerRepoRoot, ".claude/skills/acme-own/.ai-skill-generated", "acme\n");
	await writeFile(
		consumerRepoRoot,
		".claude/agents/acme-own.md",
		"<!-- AUTO-GENERATED FILE. DO NOT EDIT DIRECTLY. -->\n# Acme agent\n"
	);
	await writeFile(
		consumerRepoRoot,
		".codex/agents/acme-own.toml",
		"# AUTO-GENERATED FILE. DO NOT EDIT DIRECTLY.\nname = \"acme-own\"\n"
	);
	await writeFile(consumerRepoRoot, ".claude/rules/host-own.md", "# Host rule\n");
	await writeFile(consumerRepoRoot, ".cursor/rules/next-image.mdc", "# Host cursor rule\n");
}

const HOST_OWNED_PATHS = [
	".claude/skills/acme-own/SKILL.md",
	".claude/agents/acme-own.md",
	".codex/agents/acme-own.toml",
	".claude/rules/host-own.md",
	".cursor/rules/next-image.mdc",
];

test("runUpdate keeps a host's own skills, agents, and rule files across repeated updates", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");
			await writeHostOwnedTooling(consumerRepoRoot);
			const roots = { prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot };

			await runUpdate(roots);
			await runUpdate(roots);

			for (const hostPath of HOST_OWNED_PATHS) {
				assert.equal(await fileExists(consumerRepoRoot, hostPath), true, `${hostPath} survives`);
			}
			assert.equal(await fileExists(consumerRepoRoot, ".claude/rules/shipped.md"), true);
		}
	);
});

test("dropping a host sweeps only PRISM's skills, agents, and recorded content copies", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");
			await writeHostOwnedTooling(consumerRepoRoot);
			const roots = { prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot };
			await runUpdate(roots);

			await writeHostsConfig(consumerRepoRoot, ["cursor"]);
			await runUpdate(roots);

			for (const hostPath of HOST_OWNED_PATHS) {
				assert.equal(await fileExists(consumerRepoRoot, hostPath), true, `${hostPath} survives the drop`);
			}
			for (const prismPath of [
				".claude/skills/prism-sample",
				".claude/agents/prism-sample.md",
				".codex/agents/prism-sample.toml",
				".claude/rules/shipped.md",
				".claude/rules/.ai-skill-generated",
			]) {
				assert.equal(await fileExists(consumerRepoRoot, prismPath), false, `${prismPath} is swept`);
			}
		}
	);
});

test("a host's own architect file survives a first update, and a later host drop backs it up before removing it", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			await writeFile(prismContentRoot, "architect/_toolkit/shipped.md", "# Shipped doc\n");
			await writeFile(consumerRepoRoot, ".claude/architect/host-notes.md", "# Host notes\n");
			const roots = { prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot };

			await runUpdate(roots);

			assert.equal(
				await fs.readFile(path.join(consumerRepoRoot, ".claude/architect/host-notes.md"), "utf8"),
				"# Host notes\n"
			);
			assert.equal(await fileExists(consumerRepoRoot, ".claude/architect/host-notes.md.bak"), false);

			await writeHostsConfig(consumerRepoRoot, ["cursor"]);
			await runUpdate(roots);

			assert.equal(await fileExists(consumerRepoRoot, ".claude/architect/host-notes.md"), false);
			assert.equal(
				await fs.readFile(path.join(consumerRepoRoot, ".claude/architect/host-notes.md.bak"), "utf8"),
				"# Host notes\n"
			);
		}
	);
});

test("an orphaned overlay copy under rules/custom/ is still removed", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");
			await writeFile(consumerContentRoot, "custom/rules/extra.md", "# Extra\n");
			const roots = { prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot };
			await runUpdate(roots);
			assert.equal(await fileExists(consumerRepoRoot, ".claude/rules/custom/extra.md"), true);

			await fs.rm(path.join(consumerContentRoot, "custom", "rules", "extra.md"));
			await runUpdate(roots);

			assert.equal(await fileExists(consumerRepoRoot, ".claude/rules/custom/extra.md"), false);
		}
	);
});

test("a host's codex-config.toml is backed up once before PRISM's lands", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");
			const hostConfig = "# AUTO-GENERATED FILE. DO NOT EDIT DIRECTLY.\n[agents]\nmax_threads = 2\n";
			await writeFile(consumerRepoRoot, ".codex/codex-config.toml", hostConfig);
			const roots = { prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot };

			await runUpdate(roots);
			await runUpdate(roots);

			assert.equal(await readFile(consumerRepoRoot, ".codex/codex-config.toml.bak"), hostConfig);
			assert.match(await readFile(consumerRepoRoot, ".codex/codex-config.toml"), /max_threads = 6/);
			assert.equal(await fileExists(consumerRepoRoot, ".codex/codex-config.toml.bak.1"), false);
		}
	);
});

test("the backup of a git-ignored codex-config.toml is git-ignored too", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");
			await writeFile(consumerRepoRoot, ".gitignore", "/.codex/codex-config.toml\n");
			await writeFile(consumerRepoRoot, ".codex/codex-config.toml", "[agents]\nmax_threads = 2\n");
			const roots = { prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot };

			await runUpdate(roots);
			await runUpdate(roots);

			assert.equal(await readFile(consumerRepoRoot, ".codex/codex-config.toml.bak"), "[agents]\nmax_threads = 2\n");
			const status = execFileSync("git", ["status", "--porcelain", "--untracked-files=all"], {
				cwd: consumerRepoRoot,
				encoding: "utf8",
			});
			assert.doesNotMatch(status, /codex-config\.toml/);
			const exclude = await readFile(consumerRepoRoot, ".git/info/exclude");
			assert.equal(exclude.split("\n").filter((line) => line === "/.codex/codex-config.toml.bak").length, 1);
		}
	);
});

test("runUpdate applies a renamed seed file under its consumer name and records it in the manifest that way", async () => {
	await withTempRepoRoots(
		async ({
			prismRepoRoot,
			consumerRepoRoot,
			prismContentRoot,
			consumerContentRoot,
		}) => {
			await writeFile(prismContentRoot, "SPEC.md.tmpl", "# Seed SPEC\n");
			await writeFile(
				prismRepoRoot,
				".ai-skills/definitions/seed-curation.json",
				`${JSON.stringify(
					{ excluded: [], curated: [], seedOnly: [], renames: { "SPEC.md": "SPEC.md.tmpl" } },
					null,
					"\t"
				)}\n`
			);

			await runUpdate({
				prismRepoRoot,
				consumerRepoRoot,
				prismContentRoot,
				consumerContentRoot,
			});

			assert.equal(
				await readFile(consumerContentRoot, "SPEC.md"),
				"# Seed SPEC\n",
				"the seed's SPEC.md.tmpl bytes land at the consumer's SPEC.md"
			);
			assert.equal(
				await fileExists(consumerContentRoot, "SPEC.md.tmpl"),
				false,
				"the seed name is never written to the consumer"
			);

			const raw = await readFile(consumerContentRoot, SYNC_MANIFEST_FILENAME);
			const manifest = JSON.parse(raw) as SyncManifest;
			assert.ok(
				manifest.files["SPEC.md"],
				"the manifest records the renamed file under its consumer name"
			);
			assert.equal(
				"SPEC.md.tmpl" in manifest.files,
				false,
				"the manifest never records the file under its seed name"
			);
		}
	);
});

// --- anchor content renders at update time, and the PRISM source is never mutated ---

test("runUpdate renders the consumer's productDomain into the roster and leaves the PRISM source untouched", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			// assertSourceIsPlausible needs at least one PRISM-owned file under
			// .prism/ — unrelated to the anchor content this test exercises.
			await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");

			// Override the base fixture's config with a non-empty productDomain, and
			// give the persona source a `domain-context` anchor to substitute into.
			await writeFile(
				consumerRepoRoot,
				".ai-skills/config.json",
				`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, productDomain: "home-service scheduling" }, null, "\t")}\n`
			);
			const sharedPath = ".ai-skills/skills/prism-sample/shared.md";
			await writeFile(
				prismRepoRoot,
				sharedPath,
				[
					"You build ${PROJECT} for ${TICKET_PREFIX}.",
					"",
					"<!-- atlas:domain-context -->",
					"Populated during onboarding from the team's actual product domain.",
					"<!-- atlas:end -->",
					"",
				].join("\n")
			);
			const beforeBytes = await readFile(prismRepoRoot, sharedPath);

			await runUpdate({
				prismRepoRoot,
				consumerRepoRoot,
				prismContentRoot,
				consumerContentRoot,
			});

			const skillBody = await readFile(
				consumerRepoRoot,
				".claude/skills/prism-sample/SKILL.md"
			);
			assert.match(
				skillBody,
				/home-service scheduling/,
				"the rendered persona carries the consumer's product domain"
			);
			assert.doesNotMatch(
				skillBody,
				/Populated during onboarding from the team's actual product domain\./,
				"the generic anchor default is replaced, not left in place"
			);

			// Nothing under the PRISM source's own .ai-skills/skills/ tree changed —
			// anchor substitution runs in memory against the rendered output only.
			const afterBytes = await readFile(prismRepoRoot, sharedPath);
			assert.equal(
				afterBytes,
				beforeBytes,
				"the canonical persona source is byte-identical after the update"
			);
		}
	);
});

/**
 * Captures `console.warn` calls made during `body`, restoring the original
 * afterward regardless of whether `body` throws.
 */
async function withCapturedWarnings<T>(
	body: () => Promise<T>
): Promise<{ result: T; warnings: string[] }> {
	const warnings: string[] = [];
	const originalWarn = console.warn;
	console.warn = (message?: unknown) => {
		warnings.push(String(message));
	};
	try {
		const result = await body();
		return { result, warnings };
	} finally {
		console.warn = originalWarn;
	}
}

// --- consumer AGENTS.md Tier-1 marker-pair refresh (PRISM-417) ---

test("runUpdate refreshes the consumer AGENTS.md Tier-1 block from the consumer's own rules", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			await writeFile(
				prismContentRoot,
				"rules/shipped.md",
				"---\nload: always\n---\n\n# Shipped rule\n"
			);
			await writeFile(
				consumerRepoRoot,
				"AGENTS.md",
				[
					"# Agent Behavior Rules",
					"",
					AGENTS_MD_BLOCK_BEGIN,
					"",
					"stale content from a previous fill",
					"",
					AGENTS_MD_BLOCK_END,
					"",
				].join("\n")
			);
			await writeFile(
				consumerContentRoot,
				"rules/always.md",
				"---\nload: always\n---\n\n# Always Rule\n"
			);
			await writeFile(
				consumerContentRoot,
				"rules/paths.md",
				'---\nload: paths\npaths:\n  - "**/*.tsx"\n---\n\n# Paths Rule\n'
			);

			const summary = await runUpdate({
				prismRepoRoot,
				consumerRepoRoot,
				prismContentRoot,
				consumerContentRoot,
			});

			const agentsMd = await readFile(consumerRepoRoot, "AGENTS.md");
			assert.match(agentsMd, /# Always Rule/);
			assert.doesNotMatch(agentsMd, /# Paths Rule/, "load: paths rule excluded from the block");
			assert.doesNotMatch(agentsMd, /stale content from a previous fill/);
			assert.equal(summary.agentsMdRefresh.refreshed, true);
			assert.deepEqual(summary.ruleLoadWarnings, []);
		}
	);
});

test("runUpdate leaves a consumer AGENTS.md with no marker pair untouched", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			await writeFile(
				prismContentRoot,
				"rules/shipped.md",
				"---\nload: always\n---\n\n# Shipped rule\n"
			);
			const original = "# Agent Behavior Rules\n\nHand-authored, no PRISM markers.\n";
			await writeFile(consumerRepoRoot, "AGENTS.md", original);
			await writeFile(
				consumerContentRoot,
				"rules/always.md",
				"---\nload: always\n---\n\n# Always Rule\n"
			);

			const summary = await runUpdate({
				prismRepoRoot,
				consumerRepoRoot,
				prismContentRoot,
				consumerContentRoot,
			});

			assert.equal(await readFile(consumerRepoRoot, "AGENTS.md"), original);
			assert.equal(summary.agentsMdRefresh.refreshed, false);
			assert.deepEqual(summary.ruleLoadWarnings, []);
		}
	);
});

test("runUpdate treats a consumer rule missing load: as always-on and warns, never excludes it", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			await writeFile(
				prismContentRoot,
				"rules/shipped.md",
				"---\nload: always\n---\n\n# Shipped rule\n"
			);
			await writeFile(
				consumerRepoRoot,
				"AGENTS.md",
				[
					"# Agent Behavior Rules",
					"",
					AGENTS_MD_BLOCK_BEGIN,
					"",
					AGENTS_MD_BLOCK_END,
					"",
				].join("\n")
			);
			await writeFile(
				consumerContentRoot,
				"rules/legacy.md",
				"# Legacy Rule\n\nPredates the load: mechanism.\n"
			);

			const summary = await runUpdate({
				prismRepoRoot,
				consumerRepoRoot,
				prismContentRoot,
				consumerContentRoot,
			});

			const agentsMd = await readFile(consumerRepoRoot, "AGENTS.md");
			assert.match(
				agentsMd,
				/# Legacy Rule/,
				"undeclared rule is included (treated as always), never silently dropped"
			);
			assert.equal(summary.ruleLoadWarnings.length, 1);
			assert.match(summary.ruleLoadWarnings[0], /legacy\.md/);
			assert.match(summary.ruleLoadWarnings[0], /load:/);
		}
	);
});

test("runUpdate --dry-run does not write the consumer AGENTS.md block", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			await writeFile(
				prismContentRoot,
				"rules/shipped.md",
				"---\nload: always\n---\n\n# Shipped rule\n"
			);
			const original = [
				"# Agent Behavior Rules",
				"",
				AGENTS_MD_BLOCK_BEGIN,
				"",
				AGENTS_MD_BLOCK_END,
				"",
			].join("\n");
			await writeFile(consumerRepoRoot, "AGENTS.md", original);
			await writeFile(
				consumerContentRoot,
				"rules/always.md",
				"---\nload: always\n---\n\n# Always Rule\n"
			);

			const summary = await runUpdate({
				prismRepoRoot,
				consumerRepoRoot,
				prismContentRoot,
				consumerContentRoot,
				dryRun: true,
			});

			assert.equal(await readFile(consumerRepoRoot, "AGENTS.md"), original);
			assert.equal(summary.agentsMdRefresh.refreshed, true, "dry-run still reports what would change");
		}
	);
});

// --- unconditional warning emission + paths: preservation (PRISM-417 review fixes) ---

test("runUpdate warns on an undeclared consumer rule even when there is no AGENTS.md at all", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			await writeFile(
				prismContentRoot,
				"rules/shipped.md",
				"---\nload: always\n---\n\n# Shipped rule\n"
			);
			await writeFile(
				consumerContentRoot,
				"rules/legacy.md",
				"# Legacy Rule\n\nPredates the load: mechanism.\n"
			);

			const { result: summary, warnings } = await withCapturedWarnings(() =>
				runUpdate({
					prismRepoRoot,
					consumerRepoRoot,
					prismContentRoot,
					consumerContentRoot,
				})
			);

			assert.equal(
				await fileExists(consumerRepoRoot, "AGENTS.md"),
				false,
				"no AGENTS.md was created — the consumer seam never seeds one"
			);
			assert.equal(summary.agentsMdRefresh.refreshed, false);
			assert.equal(summary.ruleLoadWarnings.length, 1);
			assert.ok(
				warnings.some((w) => w.includes("legacy.md") && w.includes("load:")),
				`expected a printed warning naming legacy.md, got: ${JSON.stringify(warnings)}`
			);
		}
	);
});

test("runUpdate preserves paths: scoping for an undeclared rule instead of widening it to always-on", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			await writeFile(
				prismContentRoot,
				"rules/shipped.md",
				"---\nload: always\n---\n\n# Shipped rule\n"
			);
			await writeFile(
				consumerRepoRoot,
				"AGENTS.md",
				[
					"# Agent Behavior Rules",
					"",
					AGENTS_MD_BLOCK_BEGIN,
					"",
					AGENTS_MD_BLOCK_END,
					"",
				].join("\n")
			);
			await writeFile(
				consumerContentRoot,
				"rules/legacy-paths.md",
				'---\npaths:\n  - "**/*.tsx"\n---\n\n# Legacy Paths Rule\n'
			);

			const summary = await runUpdate({
				prismRepoRoot,
				consumerRepoRoot,
				prismContentRoot,
				consumerContentRoot,
			});

			const agentsMd = await readFile(consumerRepoRoot, "AGENTS.md");
			assert.doesNotMatch(
				agentsMd,
				/# Legacy Paths Rule/,
				"undeclared rule with paths: stays path-scoped — not inlined into the always-on AGENTS.md block"
			);
			assert.equal(summary.ruleLoadWarnings.length, 1);
			assert.match(summary.ruleLoadWarnings[0], /legacy-paths\.md/);
			assert.match(
				summary.ruleLoadWarnings[0],
				/load: paths/,
				"the warning states the preserved paths classification, not a blanket always-on claim"
			);
		}
	);
});

test("runUpdate warns on an undeclared rule in the .prism/custom overlay, labeled custom/ so it isn't confused with a base rule", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			await writeFile(
				prismContentRoot,
				"rules/shipped.md",
				"---\nload: always\n---\n\n# Shipped rule\n"
			);
			await writeFile(
				consumerRepoRoot,
				"AGENTS.md",
				[
					"# Agent Behavior Rules",
					"",
					AGENTS_MD_BLOCK_BEGIN,
					"",
					AGENTS_MD_BLOCK_END,
					"",
				].join("\n")
			);
			await writeFile(
				consumerContentRoot,
				"custom/rules/team.md",
				"# Team overlay rule\n\nNo load: key.\n"
			);

			const { result: summary, warnings } = await withCapturedWarnings(() =>
				runUpdate({
					prismRepoRoot,
					consumerRepoRoot,
					prismContentRoot,
					consumerContentRoot,
				})
			);

			assert.equal(
				summary.ruleLoadWarnings.length,
				1,
				"the overlay rule is warned on even though it never feeds the AGENTS.md block"
			);
			assert.match(summary.ruleLoadWarnings[0], /custom\/team\.md/);
			assert.ok(
				warnings.some((w) => w.includes("custom/team.md") && w.includes("load:")),
				`expected a printed warning naming custom/team.md, got: ${JSON.stringify(warnings)}`
			);

			const agentsMd = await readFile(consumerRepoRoot, "AGENTS.md");
			assert.match(
				agentsMd,
				/# Shipped rule/,
				"the base always-on rule still renders into the block"
			);
			assert.doesNotMatch(
				agentsMd,
				/# Team overlay rule/,
				"the overlay rule is classified for the warning but never inlined into AGENTS.md — Tier-1 inlining is a base-rules-only concern"
			);
		}
	);
});

test("runUpdate preserves paths: scoping for an undeclared overlay rule instead of widening it to always-on", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			await writeFile(
				prismContentRoot,
				"rules/shipped.md",
				"---\nload: always\n---\n\n# Shipped rule\n"
			);
			await writeFile(
				consumerContentRoot,
				"custom/rules/legacy-paths.md",
				'---\npaths:\n  - "**/*.tsx"\n---\n\n# Legacy Paths Overlay Rule\n'
			);

			const summary = await runUpdate({
				prismRepoRoot,
				consumerRepoRoot,
				prismContentRoot,
				consumerContentRoot,
			});

			assert.equal(summary.ruleLoadWarnings.length, 1);
			assert.match(summary.ruleLoadWarnings[0], /custom\/legacy-paths\.md/);
			assert.match(
				summary.ruleLoadWarnings[0],
				/load: paths/,
				"the warning states the preserved paths classification, not a blanket always-on claim"
			);
		}
	);
});

// --- content sources from the install seed, not the raw dogfooding tree (bug #2) ---

test("resolvePrismContentRoot resolves to the genericized install seed", () => {
	assert.equal(
		resolvePrismContentRoot("/repo"),
		path.join("/repo", "templates", "install", ".prism")
	);
});

test("runUpdate sources canonical content from the install seed, not the raw dogfooding tree", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			// Raw dogfooding tree and seed both carry the same relative path with
			// different content — the caller resolves prismContentRoot via
			// resolvePrismContentRoot, mirroring runAdoptCli/runUpdateCli.
			await writeFile(prismContentRoot, "rules/dogfooding-check.md", "# Raw content\n");
			const seedContentRoot = resolvePrismContentRoot(prismRepoRoot);
			await writeFile(seedContentRoot, "rules/dogfooding-check.md", "# Seed content\n");

			await runUpdate({
				prismRepoRoot,
				consumerRepoRoot,
				prismContentRoot: seedContentRoot,
				consumerContentRoot,
			});

			assert.equal(
				await readFile(consumerContentRoot, "rules/dogfooding-check.md"),
				"# Seed content\n",
				"consumer receives the seed content when the caller resolves the seam"
			);
		}
	);
});

test("runUpdate records the resolved package.json version in the consumer manifest, not 0.0.0", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");
			await writeFile(
				prismRepoRoot,
				"package.json",
				`${JSON.stringify({ name: "@huntermcgrew/prism", version: "0.7.0" }, null, "\t")}\n`
			);

			await runUpdate({
				prismRepoRoot,
				consumerRepoRoot,
				prismContentRoot,
				consumerContentRoot,
			});

			const raw = await readFile(consumerContentRoot, SYNC_MANIFEST_FILENAME);
			const manifest = JSON.parse(raw) as SyncManifest;
			assert.equal(
				manifest.prismVersion,
				"0.7.0",
				"manifest records the version resolved from package.json, not the 0.0.0 fallback"
			);
		}
	);
});

test("applyFilePass called without versionMetadata still produces a valid summary (back-compat)", async () => {
	await withTempRoots(async ({ prismContentRoot, consumerContentRoot }) => {
		await writeFile(prismContentRoot, "rules/a.md", "# A\n");

		const summary = await applyFilePass(prismContentRoot, consumerContentRoot);

		assert.equal(outcomeFor(summary, "rules/a.md").action, "written");
		assert.deepEqual(summary.versionDelta, {
			previous: null,
			current: "0.0.0",
			changed: false,
		});
	});
});

// --- --dry-run tests (issue #376) ---

test("runUpdate --dry-run writes nothing but returns the full summary", async () => {
	await withTempRepoRoots(
		async ({
			prismRepoRoot,
			consumerRepoRoot,
			prismContentRoot,
			consumerContentRoot,
		}) => {
			await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");
			await writeFile(consumerContentRoot, "rules/local.md", "# Local rule\n");

			const summary = await runUpdate({
				prismRepoRoot,
				consumerRepoRoot,
				prismContentRoot,
				consumerContentRoot,
				dryRun: true,
			});

			const outcome = outcomeFor(summary, "rules/shipped.md");
			assert.equal(outcome.action, "written");
			assert.equal(
				await fileExists(consumerContentRoot, "rules/shipped.md"),
				false,
				"dry-run must not write the PRISM-owned file"
			);
			assert.equal(
				await fileExists(consumerContentRoot, SYNC_MANIFEST_FILENAME),
				false,
				"dry-run must not write the sync manifest"
			);
			assert.equal(
				await fileExists(consumerRepoRoot, ".claude/rules/local.md"),
				false,
				"dry-run must not run the platform content copy"
			);
			assert.equal(
				await fileExists(consumerRepoRoot, ".claude/skills/prism-sample/SKILL.md"),
				false,
				"dry-run must not project the persona roster"
			);
		}
	);
});

test("runUpdate --dry-run reports a diverged file as backed-up without writing anything", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			await writeFile(prismContentRoot, "rules/diverged.md", "# incoming\n");
			await writeFile(consumerContentRoot, "rules/diverged.md", "# hand-edited\n");

			const summary = await runUpdate({
				prismRepoRoot,
				consumerRepoRoot,
				prismContentRoot,
				consumerContentRoot,
				dryRun: true,
			});

			const outcome = outcomeFor(summary, "rules/diverged.md");
			assert.equal(outcome.action, "backed-up");
			assert.equal(
				await readFile(consumerContentRoot, "rules/diverged.md"),
				"# hand-edited\n",
				"dry-run must not overwrite the consumer's diverged file"
			);
			assert.equal(
				await fileExists(consumerContentRoot, "rules/diverged.md.bak"),
				false,
				"dry-run must not write a .bak"
			);
		}
	);
});

test("runUpdate --dry-run reports the same version delta a real run would record", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");
			// runUpdate resolves prismVersion from the PRISM source's package.json
			// (resolvePrismVersion), not from the (possibly absent) source manifest —
			// see plan Decision "Version metadata from package.json".
			await writeFile(
				prismRepoRoot,
				"package.json",
				`${JSON.stringify({ name: "@huntermcgrew/prism", version: "0.7.0" }, null, "\t")}\n`
			);
			await writeConsumerManifest(consumerContentRoot, {}, "0.6.0");

			const summary = await runUpdate({
				prismRepoRoot,
				consumerRepoRoot,
				prismContentRoot,
				consumerContentRoot,
				dryRun: true,
			});

			assert.deepEqual(summary.versionDelta, {
				previous: "0.6.0",
				current: "0.7.0",
				changed: true,
			});
			const rawManifest = await readFile(consumerContentRoot, SYNC_MANIFEST_FILENAME);
			assert.equal(
				(JSON.parse(rawManifest) as SyncManifest).prismVersion,
				"0.6.0",
				"dry-run must not rewrite the sync manifest even though the delta was computed"
			);
		}
	);
});

// --- config schema validation tests (issue #376) ---

test("runUpdate refuses a config.json with a ticketPrefix that fails the schema pattern", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			await writeFile(prismContentRoot, "rules/rule.md", "# Rule\n");
			await writeFile(
				consumerRepoRoot,
				".ai-skills/config.json",
				`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, ticketPrefix: "lowercase" }, null, "\t")}\n`
			);

			await assert.rejects(
				() =>
					runUpdate({
						prismRepoRoot,
						consumerRepoRoot,
						prismContentRoot,
						consumerContentRoot,
					}),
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
				await fileExists(consumerContentRoot, "rules/rule.md"),
				false,
				"a schema-invalid config must fail before any file is written"
			);
		}
	);
});

test("runUpdate refuses a config.json missing a required field", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			await writeFile(prismContentRoot, "rules/rule.md", "# Rule\n");
			const { ticketSystem: _ticketSystem, ...withoutTicketSystem } = CONSUMER_CONFIG_JSON;
			await writeFile(
				consumerRepoRoot,
				".ai-skills/config.json",
				`${JSON.stringify(withoutTicketSystem, null, "\t")}\n`
			);

			await assert.rejects(
				() =>
					runUpdate({
						prismRepoRoot,
						consumerRepoRoot,
						prismContentRoot,
						consumerContentRoot,
					}),
				(err: unknown) => {
					assert.ok(err instanceof Error);
					assert.ok(
						err.message.includes("/ticketSystem"),
						`expected the offending field named in the message, got: ${err.message}`
					);
					return true;
				}
			);
			assert.equal(
				await fileExists(consumerContentRoot, "rules/rule.md"),
				false,
				"a schema-invalid config must fail before any file is written"
			);
		}
	);
});

test("runUpdate refuses a config.json whose hosts array names an unrecognized host", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			await writeFile(prismContentRoot, "rules/rule.md", "# Rule\n");
			await writeFile(
				consumerRepoRoot,
				".ai-skills/config.json",
				`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, hosts: ["claude", "windsurf"] }, null, "\t")}\n`
			);

			await assert.rejects(
				() =>
					runUpdate({
						prismRepoRoot,
						consumerRepoRoot,
						prismContentRoot,
						consumerContentRoot,
					}),
				(err: unknown) => {
					assert.ok(err instanceof Error);
					assert.ok(
						err.message.includes("/hosts/1"),
						`expected the offending array element named in the message, got: ${err.message}`
					);
					return true;
				}
			);
			assert.equal(
				await fileExists(consumerContentRoot, "rules/rule.md"),
				false,
				"a schema-invalid config must fail before any file is written"
			);
		}
	);
});

// --- git-repo check tests (issue #376) ---

test("runUpdate fails fast when the consumer directory is not inside a git repository", async () => {
	const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "prism-update-nogit-"));
	try {
		const prismRepoRoot = path.join(tempRoot, "prism");
		const consumerRepoRoot = path.join(tempRoot, "consumer");
		const prismContentRoot = path.join(prismRepoRoot, ".prism");
		const consumerContentRoot = path.join(consumerRepoRoot, ".prism");
		await fs.mkdir(prismContentRoot, { recursive: true });
		await fs.mkdir(consumerContentRoot, { recursive: true });
		// Deliberately no gitInit(consumerRepoRoot) — this is the case under test.

		const realSchemaPath = path.join(process.cwd(), ".ai-skills", "config.schema.json");
		await fs.mkdir(path.join(prismRepoRoot, ".ai-skills"), { recursive: true });
		await fs.copyFile(
			realSchemaPath,
			path.join(prismRepoRoot, ".ai-skills", "config.schema.json")
		);

		await writeFile(prismContentRoot, "rules/rule.md", "# Rule\n");
		await writeFile(
			consumerRepoRoot,
			".ai-skills/config.json",
			`${JSON.stringify(CONSUMER_CONFIG_JSON, null, "\t")}\n`
		);

		await assert.rejects(
			() =>
				runUpdate({
					prismRepoRoot,
					consumerRepoRoot,
					prismContentRoot,
					consumerContentRoot,
				}),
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
			await fileExists(consumerContentRoot, "rules/rule.md"),
			false,
			"a non-git target must fail before any file is written"
		);
	} finally {
		await fs.rm(tempRoot, { force: true, recursive: true });
	}
});

// --- mergeHookSettingsRegistration: consumer-hook preservation ---

/**
 * PRISM's own hook registration block, mirroring
 * `templates/install/.claude/settings.json` closely enough to exercise the
 * merge without depending on that file's exact content.
 */
const PRISM_HOOK_SETTINGS = {
	hooks: {
		PreToolUse: [
			{
				matcher: "Write|Edit|NotebookEdit|Bash|PowerShell",
				hooks: [
					{
						type: "command",
						command:
							'node "$CLAUDE_PROJECT_DIR/.claude/hooks/hook.mjs" --tool=claude --event=PreToolUse',
					},
				],
			},
			{
				matcher: "Bash|PowerShell",
				hooks: [
					{
						type: "command",
						command:
							'node "$CLAUDE_PROJECT_DIR/.claude/hooks/git-gates.mjs" --tool=claude --event=PreToolUse',
					},
				],
			},
		],
		PostToolUse: [
			{
				matcher: "Read|Grep|Bash",
				hooks: [
					{
						type: "command",
						command:
							'node "$CLAUDE_PROJECT_DIR/.claude/hooks/hook.mjs" --tool=claude',
					},
				],
			},
		],
		PostCompact: [
			{
				hooks: [
					{
						type: "command",
						command:
							'node "$CLAUDE_PROJECT_DIR/.claude/hooks/hook.mjs" --tool=claude --event=PostCompact',
					},
				],
			},
		],
	},
};

const PRISM_CODEX_HOOKS = {
	hooks: {
		PreToolUse: [
			{
				matcher: "^(Bash|apply_patch|Edit|Write)$",
				hooks: [
					{
						type: "command",
						command: 'node ".claude/hooks/hook.mjs" --tool=codex --event=PreToolUse',
					},
				],
			},
		],
		PostToolUse: [
			{
				matcher: "^(Bash|apply_patch|Edit|Write)$",
				hooks: [
					{
						type: "command",
						command: 'node ".claude/hooks/hook.mjs" --tool=codex',
					},
				],
			},
		],
	},
};

async function withHookMergeRoots(
	body: (roots: {
		prismRepoRoot: string;
		consumerRepoRoot: string;
	}) => Promise<void>
): Promise<void> {
	const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "prism-hook-merge-"));
	const prismRepoRoot = path.join(tempRoot, "prism");
	const consumerRepoRoot = path.join(tempRoot, "consumer");
	await writeFile(
		prismRepoRoot,
		"templates/install/.claude/settings.json",
		`${JSON.stringify(PRISM_HOOK_SETTINGS, null, "\t")}\n`
	);
	await writeFile(
		prismRepoRoot,
		"templates/install/.codex/hooks.json",
		`${JSON.stringify(PRISM_CODEX_HOOKS, null, "\t")}\n`
	);
	try {
		await body({ prismRepoRoot, consumerRepoRoot });
	} finally {
		await fs.rm(tempRoot, { force: true, recursive: true });
	}
}

async function readConsumerSettings(
	consumerRepoRoot: string
): Promise<{ hooks?: Record<string, unknown[]> }> {
	return JSON.parse(
		await fs.readFile(
			path.join(consumerRepoRoot, ".claude", "settings.json"),
			"utf8"
		)
	) as { hooks?: Record<string, unknown[]> };
}

async function readConsumerCodexHooks(
	consumerRepoRoot: string
): Promise<{ hooks?: Record<string, unknown[]> }> {
	return JSON.parse(
		await fs.readFile(
			path.join(consumerRepoRoot, ".codex", "hooks.json"),
			"utf8"
		)
	) as { hooks?: Record<string, unknown[]> };
}

test("mergeHookSettingsRegistration: a consumer's own hook on an event PRISM also registers survives, and PRISM's is added", async () => {
	await withHookMergeRoots(async ({ prismRepoRoot, consumerRepoRoot }) => {
		const consumerOwnHook = {
			matcher: "Write",
			hooks: [{ type: "command", command: "./scripts/consumer-audit.sh" }],
		};
		await writeFile(
			consumerRepoRoot,
			".claude/settings.json",
			`${JSON.stringify({ hooks: { PostToolUse: [consumerOwnHook] } }, null, "\t")}\n`
		);

		await mergeHookSettingsRegistration(prismRepoRoot, consumerRepoRoot, false);

		const settings = await readConsumerSettings(consumerRepoRoot);
		const postToolUse = settings.hooks?.PostToolUse ?? [];
		assert.deepEqual(
			postToolUse[0],
			consumerOwnHook,
			"the consumer's own PostToolUse entry must survive the merge"
		);
		assert.equal(
			postToolUse.length,
			2,
			"PRISM's PostToolUse entry must be added alongside the consumer's"
		);
		assert.ok(
			JSON.stringify(postToolUse[1]).includes(".claude/hooks/hook.mjs"),
			"the second entry must be PRISM's own registration"
		);
		assert.ok(
			settings.hooks?.PostCompact,
			"PostCompact is added outright since the consumer never registered it"
		);
	});
});

test("mergeHookSettingsRegistration: running twice does not duplicate PRISM's entry or drift the consumer's", async () => {
	await withHookMergeRoots(async ({ prismRepoRoot, consumerRepoRoot }) => {
		const consumerOwnHook = {
			matcher: "Write",
			hooks: [{ type: "command", command: "./scripts/consumer-audit.sh" }],
		};
		await writeFile(
			consumerRepoRoot,
			".claude/settings.json",
			`${JSON.stringify({ hooks: { PostToolUse: [consumerOwnHook] } }, null, "\t")}\n`
		);

		await mergeHookSettingsRegistration(prismRepoRoot, consumerRepoRoot, false);
		const firstPass = await readConsumerSettings(consumerRepoRoot);

		await mergeHookSettingsRegistration(prismRepoRoot, consumerRepoRoot, false);
		const secondPass = await readConsumerSettings(consumerRepoRoot);

		assert.deepEqual(
			secondPass,
			firstPass,
			"a repeat merge must be a no-op byte-for-byte, not just entry-count-stable"
		);
		assert.equal(
			secondPass.hooks?.PostToolUse?.length,
			2,
			"the consumer entry plus exactly one PRISM entry — no duplicate PRISM registration"
		);
	});
});

test("mergeHookSettingsRegistration: a consumer with no prior settings file receives PRISM's registration untouched", async () => {
	await withHookMergeRoots(async ({ prismRepoRoot, consumerRepoRoot }) => {
		await mergeHookSettingsRegistration(prismRepoRoot, consumerRepoRoot, false);

		const settings = await readConsumerSettings(consumerRepoRoot);
		assert.equal(settings.hooks?.PostToolUse?.length, 1);
		assert.equal(settings.hooks?.PostCompact?.length, 1);
	});
});

test("mergeHookCodexRegistration: a consumer's own PreToolUse entry survives, and PRISM's is added beside it", async () => {
	await withHookMergeRoots(async ({ prismRepoRoot, consumerRepoRoot }) => {
		const consumerOwnHook = {
			matcher: "apply_patch",
			hooks: [{ type: "command", command: "./scripts/consumer-guard.sh" }],
		};
		await writeFile(
			consumerRepoRoot,
			".codex/hooks.json",
			`${JSON.stringify({ hooks: { PreToolUse: [consumerOwnHook] } }, null, "\t")}\n`
		);

		await mergeHookCodexRegistration(prismRepoRoot, consumerRepoRoot, false);

		const hooksJson = await readConsumerCodexHooks(consumerRepoRoot);
		const preToolUse = hooksJson.hooks?.PreToolUse ?? [];
		assert.deepEqual(
			preToolUse[0],
			consumerOwnHook,
			"the consumer's own PreToolUse entry must survive the merge"
		);
		assert.equal(
			preToolUse.length,
			2,
			"PRISM's PreToolUse entry must be added alongside the consumer's"
		);
		assert.ok(
			JSON.stringify(preToolUse[1]).includes(".claude/hooks/hook.mjs"),
			"the second entry must be PRISM's own registration"
		);
		assert.ok(
			hooksJson.hooks?.PostToolUse,
			"PostToolUse is added outright since the consumer never registered it"
		);
	});
});

test("mergeHookCodexRegistration: running twice does not duplicate PRISM's entry or drift the consumer's", async () => {
	await withHookMergeRoots(async ({ prismRepoRoot, consumerRepoRoot }) => {
		const consumerOwnHook = {
			matcher: "apply_patch",
			hooks: [{ type: "command", command: "./scripts/consumer-guard.sh" }],
		};
		await writeFile(
			consumerRepoRoot,
			".codex/hooks.json",
			`${JSON.stringify({ hooks: { PreToolUse: [consumerOwnHook] } }, null, "\t")}\n`
		);

		await mergeHookCodexRegistration(prismRepoRoot, consumerRepoRoot, false);
		const firstPass = await readConsumerCodexHooks(consumerRepoRoot);

		await mergeHookCodexRegistration(prismRepoRoot, consumerRepoRoot, false);
		const secondPass = await readConsumerCodexHooks(consumerRepoRoot);

		assert.deepEqual(
			secondPass,
			firstPass,
			"a repeat merge must be a no-op byte-for-byte, not just entry-count-stable"
		);
		assert.equal(
			secondPass.hooks?.PreToolUse?.length,
			2,
			"the consumer entry plus exactly one PRISM entry — no duplicate PRISM registration"
		);
	});
});

test("mergeHookCodexRegistration: a consumer with no prior hooks.json receives PRISM's registration untouched", async () => {
	await withHookMergeRoots(async ({ prismRepoRoot, consumerRepoRoot }) => {
		await mergeHookCodexRegistration(prismRepoRoot, consumerRepoRoot, false);

		const hooksJson = await readConsumerCodexHooks(consumerRepoRoot);
		assert.equal(hooksJson.hooks?.PreToolUse?.length, 1);
		assert.equal(hooksJson.hooks?.PostToolUse?.length, 1);
	});
});

const HOOK_RUNTIME_RELATIVE_PATHS = [
	"hook.mjs",
	"git-gates.mjs",
	"architect-route.mjs",
	"compact-handoff.mjs",
	"harnesses.mjs",
	"lib/match.mjs",
	"approve-guard.mjs",
	"plan/approve.mjs",
	"plan/chat-approval.mjs",
	"plan/watch-ci.mjs",
	"review/reconcile.mjs",
	"verify/check-report.mjs",
	"verify/catching.mjs",
	"verify/evidence.mjs",
];

/** The state-file globs `refreshHookRuntime` appends — one pair per hook entry point. */
const HOOK_STATE_GITIGNORE_GLOBS = [
	".prism/architect-route-state.*.json",
	".prism/architect-route-state.*.json.tmp",
	".prism/git-gates-state.*.json",
	".prism/git-gates-state.*.json.tmp",
];

/** The `PreToolUse` entries whose command names `git-gates.mjs`. */
function gitGatesEntries(settings: { hooks?: Record<string, unknown[]> }): unknown[] {
	return (settings.hooks?.PreToolUse ?? []).filter((entry) =>
		JSON.stringify(entry).includes("git-gates.mjs")
	);
}

/** Stand-in for a delivered runtime file — carries the ownership marker `refreshHookRuntime` classifies on. */
function prismRuntimeSource(label: string): string {
	return `// @prism-hook-runtime\nexport const label = "${label}";\n`;
}

/**
 * Seeds a PRISM source tree carrying both halves `refreshHookRuntime` reads —
 * the hook runtime files and the settings block it merges — beside an empty
 * consumer root.
 */
async function withHookRuntimeRoots(
	body: (roots: {
		prismRepoRoot: string;
		consumerRepoRoot: string;
	}) => Promise<void>
): Promise<void> {
	const tempRoot = await fs.mkdtemp(
		path.join(os.tmpdir(), "prism-hook-runtime-")
	);
	const prismRepoRoot = path.join(tempRoot, "prism");
	const consumerRepoRoot = path.join(tempRoot, "consumer");
	// The real consumer root is always an existing git repo — `runUpdate` fails
	// fast otherwise — so the fixture creates it rather than leaving the seam to
	// tolerate a root that cannot occur.
	await fs.mkdir(consumerRepoRoot, { recursive: true });
	await writeFile(
		prismRepoRoot,
		"templates/install/.claude/settings.json",
		`${JSON.stringify(PRISM_HOOK_SETTINGS, null, "\t")}\n`
	);
	await writeFile(
		prismRepoRoot,
		"templates/install/.codex/hooks.json",
		`${JSON.stringify(PRISM_CODEX_HOOKS, null, "\t")}\n`
	);
	for (const relativePath of HOOK_RUNTIME_RELATIVE_PATHS) {
		await writeFile(
			prismRepoRoot,
			`scripts/ai-skills/hooks/${relativePath}`,
			prismRuntimeSource(relativePath)
		);
	}
	await writeFile(
		prismRepoRoot,
		"scripts/ai-skills/hooks/hook.d.mts",
		"export declare const label: string;\n"
	);
	try {
		await body({ prismRepoRoot, consumerRepoRoot });
	} finally {
		await fs.rm(tempRoot, { force: true, recursive: true });
	}
}

test("refreshHookRuntime: a consumer's own file at a runtime path is backed up, never silently overwritten", async () => {
	await withHookRuntimeRoots(async ({ prismRepoRoot, consumerRepoRoot }) => {
		const consumerOwnBody = "// the consumer's own hook, unrelated to PRISM\n";
		await writeFile(consumerRepoRoot, ".claude/hooks/hook.mjs", consumerOwnBody);

		const outcomes = await refreshHookRuntime(
			prismRepoRoot,
			consumerRepoRoot,
			false,
			["claude"]
		);

		assert.equal(
			await readFile(consumerRepoRoot, ".claude/hooks/hook.mjs.bak"),
			consumerOwnBody,
			"the consumer's bytes survive at the .bak path"
		);
		assert.equal(
			await readFile(consumerRepoRoot, ".claude/hooks/hook.mjs"),
			prismRuntimeSource("hook.mjs")
		);

		const hookOutcome = outcomes.find(
			(outcome) => outcome.relativePath === ".claude/hooks/hook.mjs"
		);
		assert.equal(
			hookOutcome?.action,
			"backed-up",
			"the run summary reports the backup rather than writing silently"
		);
		assert.ok(hookOutcome?.backupPath);
	});
});

test("refreshHookRuntime: an earlier PRISM copy is replaced in place with no backup", async () => {
	await withHookRuntimeRoots(async ({ prismRepoRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".claude/hooks/hook.mjs",
			"// @prism-hook-runtime\nexport const label = \"an older version\";\n"
		);

		const outcomes = await refreshHookRuntime(
			prismRepoRoot,
			consumerRepoRoot,
			false,
			["claude"]
		);

		assert.equal(
			outcomes.find((o) => o.relativePath === ".claude/hooks/hook.mjs")?.action,
			"overwritten",
			"a marked file is PRISM's own at any version, so a version bump is not a divergence"
		);
		assert.equal(
			await pathExists(
				path.join(consumerRepoRoot, ".claude", "hooks", "hook.mjs.bak")
			),
			false,
			"replacing PRISM's own copy leaves no .bak behind"
		);
	});
});

test("refreshHookRuntime: an already-current file is a no-op", async () => {
	await withHookRuntimeRoots(async ({ prismRepoRoot, consumerRepoRoot }) => {
		await refreshHookRuntime(prismRepoRoot, consumerRepoRoot, false, ["claude"]);
		const outcomes = await refreshHookRuntime(
			prismRepoRoot,
			consumerRepoRoot,
			false,
			["claude"]
		);

		assert.deepEqual(
			outcomes.map((outcome) => outcome.action),
			HOOK_RUNTIME_RELATIVE_PATHS.map(() => "no-op"),
			"a repeat run rewrites nothing"
		);
	});
});

test("refreshHookRuntime: dryRun reports the same outcomes without touching the filesystem", async () => {
	await withHookRuntimeRoots(async ({ prismRepoRoot, consumerRepoRoot }) => {
		const consumerOwnBody = "// the consumer's own hook\n";
		await writeFile(consumerRepoRoot, ".claude/hooks/hook.mjs", consumerOwnBody);

		const outcomes = await refreshHookRuntime(
			prismRepoRoot,
			consumerRepoRoot,
			true,
			["claude"]
		);

		assert.equal(
			outcomes.find((o) => o.relativePath === ".claude/hooks/hook.mjs")?.action,
			"backed-up",
			"the preview names what a real run would do"
		);
		assert.equal(
			await readFile(consumerRepoRoot, ".claude/hooks/hook.mjs"),
			consumerOwnBody,
			"the consumer's file is left exactly as it was"
		);
		assert.equal(
			await pathExists(
				path.join(consumerRepoRoot, ".claude", "hooks", "architect-route.mjs")
			),
			false,
			"no runtime file is written"
		);
		assert.equal(
			await pathExists(path.join(consumerRepoRoot, ".gitignore")),
			false,
			"no .gitignore is created"
		);
	});
});

test("refreshHookRuntime: delivers the runtime modules only, not the type sidecars beside them", async () => {
	await withHookRuntimeRoots(async ({ prismRepoRoot, consumerRepoRoot }) => {
		await refreshHookRuntime(prismRepoRoot, consumerRepoRoot, false, ["claude"]);

		for (const relativePath of HOOK_RUNTIME_RELATIVE_PATHS) {
			assert.ok(
				await pathExists(
					path.join(consumerRepoRoot, ".claude", "hooks", ...relativePath.split("/"))
				),
				`${relativePath} is delivered`
			);
		}
		assert.equal(
			await pathExists(
				path.join(consumerRepoRoot, ".claude", "hooks", "hook.d.mts")
			),
			false,
			"declaration sidecars exist for PRISM's own type-check and are inert in a consumer"
		);
	});
});

test("refreshHookRuntime: prunes a marked file it no longer ships, backs it up first, and leaves the consumer's own alongside it", async () => {
	await withHookRuntimeRoots(async ({ prismRepoRoot, consumerRepoRoot }) => {
		const staleContents = prismRuntimeSource("a runtime file from a past version");
		await writeFile(
			consumerRepoRoot,
			".claude/hooks/claude-post-read.mjs",
			staleContents
		);
		const consumerScript = "#!/usr/bin/env node\nconsole.log('mine');\n";
		await writeFile(
			consumerRepoRoot,
			".claude/hooks/consumer-audit.mjs",
			consumerScript
		);

		const outcomes = await refreshHookRuntime(
			prismRepoRoot,
			consumerRepoRoot,
			false,
			["claude"]
		);

		const pruned = outcomes.find(
			(o) => o.relativePath === ".claude/hooks/claude-post-read.mjs"
		);
		assert.equal(pruned?.action, "removed-with-backup");
		assert.equal(
			await pathExists(
				path.join(consumerRepoRoot, ".claude", "hooks", "claude-post-read.mjs")
			),
			false,
			"a renamed runtime file does not stay resident forever"
		);
		assert.ok(pruned?.backupPath, "the outcome names the backup path");
		assert.equal(
			await readFile(consumerRepoRoot, ".claude/hooks/claude-post-read.mjs.bak"),
			staleContents,
			"a marked file carried at a path PRISM no longer ships is recoverable, not silently lost — it may be a consumer's own adaptation"
		);
		assert.equal(
			await readFile(consumerRepoRoot, ".claude/hooks/consumer-audit.mjs"),
			consumerScript,
			"an unmarked file sharing the directory is the consumer's and is never removed"
		);
	});
});

test("refreshHookRuntime: the backup of a pruned file is not itself pruned on the next run", async () => {
	await withHookRuntimeRoots(async ({ prismRepoRoot, consumerRepoRoot }) => {
		const adapted = prismRuntimeSource("a consumer's adaptation of a delivered file");
		await writeFile(
			consumerRepoRoot,
			".claude/hooks/my-adapted-hook.mjs",
			adapted
		);

		const backupNamesPerRun: string[][] = [];
		const prunedPerRun: number[] = [];
		for (let run = 0; run < 4; run += 1) {
			const outcomes = await refreshHookRuntime(
				prismRepoRoot,
				consumerRepoRoot,
				false,
				["claude"]
			);
			prunedPerRun.push(
				outcomes.filter((o) => o.action === "removed-with-backup").length
			);
			const names = await fs.readdir(
				path.join(consumerRepoRoot, ".claude", "hooks")
			);
			backupNamesPerRun.push(
				names.filter((name) => name.startsWith("my-adapted-hook")).sort()
			);
		}

		assert.deepEqual(
			prunedPerRun,
			[1, 0, 0, 0],
			"the adaptation is pruned once; the backup PRISM wrote is never a later run's prune target"
		);
		for (const names of backupNamesPerRun) {
			assert.deepEqual(
				names,
				["my-adapted-hook.mjs.bak"],
				"the backup name is stable across runs — a growing `.bak.bak.bak` chain means prune is re-selecting its own output"
			);
		}
		assert.equal(
			await readFile(consumerRepoRoot, ".claude/hooks/my-adapted-hook.mjs.bak"),
			adapted,
			"the recovery guarantee holds past the first update cycle"
		);
	});
});

test("refreshHookRuntime: a repo that runs neither Claude Code nor Codex receives every runtime file but no registration, git shim, or gitignore lines", async () => {
	await withHookRuntimeRoots(async ({ prismRepoRoot, consumerRepoRoot }) => {
		await refreshHookRuntime(prismRepoRoot, consumerRepoRoot, false, ["cursor"]);

		for (const relativePath of HOOK_RUNTIME_RELATIVE_PATHS) {
			assert.ok(
				await pathExists(
					path.join(consumerRepoRoot, ".claude", "hooks", ...relativePath.split("/"))
				),
				`${relativePath} is delivered so the skills' scripts run from a terminal`
			);
		}
		assert.equal(
			await pathExists(path.join(consumerRepoRoot, ".githooks")),
			false,
			"no git hook shims are delivered"
		);
		assert.equal(
			await pathExists(path.join(consumerRepoRoot, ".claude", "settings.json")),
			false,
			"no settings registration is written"
		);
		assert.equal(
			await pathExists(path.join(consumerRepoRoot, ".codex", "hooks.json")),
			false,
			"no codex registration is written"
		);
		assert.equal(
			await pathExists(path.join(consumerRepoRoot, ".gitignore")),
			false,
			"no gitignore lines are appended"
		);
	});
});

test("refreshHookRuntime: a hosts: [\"codex\"] consumer receives the runtime and only the codex registration", async () => {
	await withHookRuntimeRoots(async ({ prismRepoRoot, consumerRepoRoot }) => {
		await refreshHookRuntime(prismRepoRoot, consumerRepoRoot, false, ["codex"]);

		for (const relativePath of HOOK_RUNTIME_RELATIVE_PATHS) {
			assert.ok(
				await pathExists(
					path.join(consumerRepoRoot, ".claude", "hooks", ...relativePath.split("/"))
				),
				`${relativePath} is delivered even though only codex is in hosts`
			);
		}

		const hooksJson = await readConsumerCodexHooks(consumerRepoRoot);
		assert.equal(hooksJson.hooks?.PreToolUse?.length, 1);
		assert.equal(hooksJson.hooks?.PostToolUse?.length, 1);
		assert.equal(
			await pathExists(path.join(consumerRepoRoot, ".claude", "settings.json")),
			false,
			"no claude registration is written for a codex-only consumer"
		);
	});
});

test("refreshHookRuntime: dropping Claude Code from hosts takes back only its own registration, and the runtime stays because codex is still declared", async () => {
	await withHookRuntimeRoots(async ({ prismRepoRoot, consumerRepoRoot }) => {
		await refreshHookRuntime(prismRepoRoot, consumerRepoRoot, false, ["claude"]);
		await refreshHookRuntime(prismRepoRoot, consumerRepoRoot, false, ["codex"]);

		for (const relativePath of HOOK_RUNTIME_RELATIVE_PATHS) {
			assert.ok(
				await pathExists(
					path.join(consumerRepoRoot, ".claude", "hooks", ...relativePath.split("/"))
				),
				`${relativePath} stays — codex is still in hosts`
			);
		}

		const settings = await readConsumerSettings(consumerRepoRoot);
		assert.ok(
			!JSON.stringify(settings).includes(".claude/hooks/hook.mjs"),
			"PRISM's claude registration no longer names the runtime path"
		);

		const hooksJson = await readConsumerCodexHooks(consumerRepoRoot);
		assert.equal(
			hooksJson.hooks?.PreToolUse?.length,
			1,
			"the codex registration is added since codex is now the declared host"
		);
	});
});

test("refreshHookRuntime: dropping codex from hosts removes only PRISM's codex entries, and the consumer's own survive", async () => {
	await withHookRuntimeRoots(async ({ prismRepoRoot, consumerRepoRoot }) => {
		const consumerOwnHook = {
			matcher: "apply_patch",
			hooks: [{ type: "command", command: "./scripts/consumer-guard.sh" }],
		};
		await writeFile(
			consumerRepoRoot,
			".codex/hooks.json",
			`${JSON.stringify({ hooks: { PreToolUse: [consumerOwnHook] } }, null, "\t")}\n`
		);

		await refreshHookRuntime(prismRepoRoot, consumerRepoRoot, false, ["codex"]);
		await refreshHookRuntime(prismRepoRoot, consumerRepoRoot, false, ["claude"]);

		const hooksJson = await readConsumerCodexHooks(consumerRepoRoot);
		assert.deepEqual(
			hooksJson.hooks?.PreToolUse,
			[consumerOwnHook],
			"the consumer's own PreToolUse entry is the only one left"
		);
		assert.ok(
			!hooksJson.hooks || !("PostToolUse" in hooksJson.hooks),
			"PostToolUse, which only PRISM registered on codex, is dropped entirely"
		);
	});
});

test("refreshHookRuntime: dropping both hosts removes both registrations and leaves the runtime in place — the regression guard on the split host gate", async () => {
	await withHookRuntimeRoots(async ({ prismRepoRoot, consumerRepoRoot }) => {
		await refreshHookRuntime(prismRepoRoot, consumerRepoRoot, false, ["claude", "codex"]);
		await refreshHookRuntime(prismRepoRoot, consumerRepoRoot, false, []);

		for (const relativePath of HOOK_RUNTIME_RELATIVE_PATHS) {
			assert.ok(
				await pathExists(
					path.join(consumerRepoRoot, ".claude", "hooks", ...relativePath.split("/"))
				),
				`${relativePath} stays once neither host is declared`
			);
		}

		const settings = await readConsumerSettings(consumerRepoRoot);
		assert.ok(
			!JSON.stringify(settings).includes(".claude/hooks/hook.mjs"),
			"PRISM's claude registration no longer names the runtime path"
		);

		const hooksJson = await readConsumerCodexHooks(consumerRepoRoot);
		assert.ok(
			!JSON.stringify(hooksJson).includes(".claude/hooks/hook.mjs"),
			"PRISM's codex registration no longer names the runtime path"
		);
	});
});

test("refreshHookRuntime: a consumer's own hook on an event PRISM registered survives the removal", async () => {
	await withHookRuntimeRoots(async ({ prismRepoRoot, consumerRepoRoot }) => {
		const consumerOwnHook = {
			matcher: "Write",
			hooks: [{ type: "command", command: "./scripts/consumer-audit.sh" }],
		};
		await writeFile(
			consumerRepoRoot,
			".claude/settings.json",
			`${JSON.stringify({ hooks: { PostToolUse: [consumerOwnHook] } }, null, "\t")}\n`
		);

		await refreshHookRuntime(prismRepoRoot, consumerRepoRoot, false, ["claude"]);
		await refreshHookRuntime(prismRepoRoot, consumerRepoRoot, false, []);

		const settings = await readConsumerSettings(consumerRepoRoot);
		assert.deepEqual(
			settings.hooks?.PostToolUse,
			[consumerOwnHook],
			"the consumer's PostToolUse entry is the only one left"
		);
		assert.ok(
			!settings.hooks || !("PostCompact" in settings.hooks),
			"PostCompact, which only PRISM registered, is dropped entirely rather than left as an empty array"
		);
	});
});

test("refreshHookRuntime: a consumer's unmarked file at a runtime path is backed up on a repo with no hook host", async () => {
	await withHookRuntimeRoots(async ({ prismRepoRoot, consumerRepoRoot }) => {
		const consumerOwnBody = "// the consumer's own hook, unrelated to PRISM\n";
		await writeFile(consumerRepoRoot, ".claude/hooks/hook.mjs", consumerOwnBody);

		await refreshHookRuntime(prismRepoRoot, consumerRepoRoot, false, ["cursor"]);

		assert.equal(
			await readFile(consumerRepoRoot, ".claude/hooks/hook.mjs.bak"),
			consumerOwnBody,
			"a file without the ownership marker is never lost"
		);
		assert.equal(
			await readFile(consumerRepoRoot, ".claude/hooks/hook.mjs"),
			prismRuntimeSource("hook.mjs")
		);
	});
});

test("refreshHookRuntime: the state-file gitignore lines are left in place when both hosts are dropped", async () => {
	await withHookRuntimeRoots(async ({ prismRepoRoot, consumerRepoRoot }) => {
		await refreshHookRuntime(prismRepoRoot, consumerRepoRoot, false, ["claude"]);
		await refreshHookRuntime(prismRepoRoot, consumerRepoRoot, false, []);

		const gitignore = await readFile(consumerRepoRoot, ".gitignore");
		assert.ok(
			gitignore.includes(".prism/architect-route-state.*.json"),
			"the state-file glob is not removed"
		);
		assert.ok(
			gitignore.includes(".prism/architect-route-state.*.json.tmp"),
			"the tmp-sidecar glob is not removed"
		);
	});
});

test("refreshHookRuntime: dryRun with no hook host previews no runtime removal and performs nothing", async () => {
	await withHookRuntimeRoots(async ({ prismRepoRoot, consumerRepoRoot }) => {
		await refreshHookRuntime(prismRepoRoot, consumerRepoRoot, false, ["claude"]);

		const outcomes = await refreshHookRuntime(
			prismRepoRoot,
			consumerRepoRoot,
			true,
			[]
		);

		assert.deepEqual(
			outcomes.filter(
				(o) => o.action === "removed" && o.relativePath.startsWith(".claude/hooks/")
			),
			[],
			"the runtime is never previewed for removal"
		);
		assert.ok(
			JSON.stringify(await readConsumerSettings(consumerRepoRoot)).includes(
				".claude/hooks/hook.mjs"
			),
			"the registration is still in place — dryRun performs nothing"
		);

		for (const relativePath of HOOK_RUNTIME_RELATIVE_PATHS) {
			assert.ok(
				await pathExists(
					path.join(consumerRepoRoot, ".claude", "hooks", ...relativePath.split("/"))
				),
				`${relativePath} is still on disk — dryRun performs nothing`
			);
		}
	});
});

test("refreshHookRuntime: running twice leaves exactly one git-gates registration", async () => {
	await withHookRuntimeRoots(async ({ prismRepoRoot, consumerRepoRoot }) => {
		await refreshHookRuntime(prismRepoRoot, consumerRepoRoot, false, ["claude"]);
		await refreshHookRuntime(prismRepoRoot, consumerRepoRoot, false, ["claude"]);

		const settings = await readConsumerSettings(consumerRepoRoot);
		assert.equal(gitGatesEntries(settings).length, 1);
		const entry = gitGatesEntries(settings)[0] as { matcher: string };
		assert.equal(entry.matcher, "Bash|PowerShell", "the git gates fire on the shell tools only");
	});
});

test("mergeHookSettingsRegistration: a settings file from an older PRISM with hook.mjs entries only gains the git-gates entry", async () => {
	await withHookMergeRoots(async ({ prismRepoRoot, consumerRepoRoot }) => {
		const olderPrism = {
			hooks: {
				PreToolUse: [
					{
						matcher: "Write|Edit|Bash",
						hooks: [
							{
								type: "command",
								command:
									'node "$CLAUDE_PROJECT_DIR/.claude/hooks/hook.mjs" --tool=claude --event=PreToolUse',
							},
						],
					},
				],
				PostToolUse: [
					{
						matcher: "Read|Grep|Bash",
						hooks: [
							{
								type: "command",
								command: 'node "$CLAUDE_PROJECT_DIR/.claude/hooks/hook.mjs" --tool=claude',
							},
						],
					},
				],
			},
		};
		await writeFile(
			consumerRepoRoot,
			".claude/settings.json",
			`${JSON.stringify(olderPrism, null, "\t")}\n`
		);

		await mergeHookSettingsRegistration(prismRepoRoot, consumerRepoRoot, false);

		const settings = await readConsumerSettings(consumerRepoRoot);
		assert.equal(gitGatesEntries(settings).length, 1, "the new entry point is registered");
		assert.equal(
			settings.hooks?.PreToolUse?.length,
			2,
			"the older hook.mjs entry is replaced, not kept alongside its successor"
		);
	});
});

test("mergeHookSettingsRegistration: a consumer wrapper around git-gates.mjs is not claimed", async () => {
	await withHookMergeRoots(async ({ prismRepoRoot, consumerRepoRoot }) => {
		const wrapper = {
			matcher: "Bash",
			hooks: [
				{
					type: "command",
					command: "bash -c 'my-lint && node .claude/hooks/git-gates.mjs --tool=claude'",
				},
			],
		};
		await writeFile(
			consumerRepoRoot,
			".claude/settings.json",
			`${JSON.stringify({ hooks: { PreToolUse: [wrapper] } }, null, "\t")}\n`
		);

		await mergeHookSettingsRegistration(prismRepoRoot, consumerRepoRoot, false);
		await mergeHookSettingsRegistration(prismRepoRoot, consumerRepoRoot, false);

		const preToolUse = (await readConsumerSettings(consumerRepoRoot)).hooks?.PreToolUse ?? [];
		assert.deepEqual(preToolUse[0], wrapper, "the wrapper survives at the front");
		assert.equal(gitGatesEntries({ hooks: { PreToolUse: preToolUse } }).length, 2, "the wrapper plus PRISM's own entry");
	});
});

test("mergeHookSettingsRegistration: a consumer command that merely mentions the entry point is not treated as PRISM's", async () => {
	await withHookMergeRoots(async ({ prismRepoRoot, consumerRepoRoot }) => {
		const wrapper = {
			matcher: "Read",
			hooks: [
				{
					type: "command",
					command:
						"bash -c 'my-lint && node .claude/hooks/hook.mjs --tool=claude'",
				},
			],
		};
		const backupTwin = {
			matcher: "Read",
			hooks: [
				{
					type: "command",
					command:
						'node "$CLAUDE_PROJECT_DIR/.claude/hooks/hook.mjs.bak" --tool=claude',
				},
			],
		};
		await writeFile(
			consumerRepoRoot,
			".claude/settings.json",
			`${JSON.stringify({ hooks: { PostToolUse: [wrapper, backupTwin] } }, null, "\t")}\n`
		);

		await mergeHookSettingsRegistration(prismRepoRoot, consumerRepoRoot, false);

		const postToolUse =
			(await readConsumerSettings(consumerRepoRoot)).hooks?.PostToolUse ?? [];
		assert.deepEqual(
			postToolUse.slice(0, 2),
			[wrapper, backupTwin],
			"a wrapper command and a .bak-twin registration are the consumer's, not PRISM's"
		);
		assert.equal(postToolUse.length, 3, "PRISM's own entry is appended alongside");
	});
});

/** The groups in `entries` whose `hooks` hold a hook running exactly `command`. */
function groupsHoldingCommand(
	entries: unknown[] | undefined,
	command: string
): Array<{ matcher?: string; hooks: Array<{ command?: string }> }> {
	return ((entries ?? []) as Array<{ matcher?: string; hooks: Array<{ command?: string }> }>).filter(
		(group) => group.hooks.some((hook) => hook.command === command)
	);
}

const CONSUMER_LINT_COMMAND = "./scripts/consumer-lint.sh";
const OLDER_GIT_GATES_COMMAND =
	'node "$CLAUDE_PROJECT_DIR/.claude/hooks/git-gates.mjs" --tool=claude';

/**
 * A `PreToolUse` group an older PRISM registered under `Bash`, with a consumer
 * hook added inside it and an extra key the consumer set on the group.
 */
const MIXED_BASH_GROUP = {
	matcher: "Bash",
	description: "team lint beside PRISM's push gate",
	hooks: [
		{ type: "command", command: OLDER_GIT_GATES_COMMAND },
		{ type: "command", command: CONSUMER_LINT_COMMAND },
	],
};

test("mergeHookSettingsRegistration: a consumer hook inside a PRISM-owned group moves to its own group under the old matcher", async () => {
	await withHookMergeRoots(async ({ prismRepoRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".claude/settings.json",
			`${JSON.stringify({ hooks: { PreToolUse: [MIXED_BASH_GROUP] } }, null, "\t")}\n`
		);

		await mergeHookSettingsRegistration(prismRepoRoot, consumerRepoRoot, false);

		const preToolUse = (await readConsumerSettings(consumerRepoRoot)).hooks?.PreToolUse;
		assert.deepEqual(
			groupsHoldingCommand(preToolUse, CONSUMER_LINT_COMMAND),
			[
				{
					matcher: "Bash",
					description: "team lint beside PRISM's push gate",
					hooks: [{ type: "command", command: CONSUMER_LINT_COMMAND }],
				},
			],
			"the consumer hook sits alone in one group that keeps the old matcher and the group's other keys"
		);
		assert.equal(
			groupsHoldingCommand(preToolUse, OLDER_GIT_GATES_COMMAND).length,
			0,
			"the older PRISM hook is dropped"
		);
		for (const group of PRISM_HOOK_SETTINGS.hooks.PreToolUse) {
			const command = group.hooks[0].command;
			const holders = groupsHoldingCommand(preToolUse, command);
			assert.equal(holders.length, 1, `${command} is registered once`);
			assert.equal(holders[0].matcher, group.matcher, `${command} keeps the template's matcher`);
		}
	});
});

test("mergeHookSettingsRegistration: a second run after splitting a mixed group changes nothing", async () => {
	await withHookMergeRoots(async ({ prismRepoRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".claude/settings.json",
			`${JSON.stringify({ hooks: { PreToolUse: [MIXED_BASH_GROUP] } }, null, "\t")}\n`
		);

		await mergeHookSettingsRegistration(prismRepoRoot, consumerRepoRoot, false);
		const firstPass = await readFile(consumerRepoRoot, ".claude/settings.json");

		await mergeHookSettingsRegistration(prismRepoRoot, consumerRepoRoot, false);
		const secondPass = await readFile(consumerRepoRoot, ".claude/settings.json");

		assert.equal(secondPass, firstPass, "the split group and PRISM's entries are stable on a repeat run");
	});
});

test("mergeHookSettingsRegistration: removing the registration keeps a consumer hook that shared PRISM's group", async () => {
	await withHookMergeRoots(async ({ prismRepoRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".claude/settings.json",
			`${JSON.stringify({ hooks: { PreToolUse: [MIXED_BASH_GROUP] } }, null, "\t")}\n`
		);

		await mergeHookSettingsRegistration(prismRepoRoot, consumerRepoRoot, false, false);

		const settings = await readConsumerSettings(consumerRepoRoot);
		assert.deepEqual(
			settings.hooks,
			{
				PreToolUse: [
					{
						matcher: "Bash",
						description: "team lint beside PRISM's push gate",
						hooks: [{ type: "command", command: CONSUMER_LINT_COMMAND }],
					},
				],
			},
			"only the consumer hook remains, in its own group under the old matcher"
		);
	});
});

test("mergeHookCodexRegistration: a consumer hook inside a PRISM-owned group moves to its own group under the old matcher", async () => {
	await withHookMergeRoots(async ({ prismRepoRoot, consumerRepoRoot }) => {
		const mixedGroup = {
			matcher: "^Bash$",
			hooks: [
				{ type: "command", command: 'node ".claude/hooks/hook.mjs" --tool=codex --event=PreToolUse' },
				{ type: "command", command: CONSUMER_LINT_COMMAND },
			],
		};
		await writeFile(
			consumerRepoRoot,
			".codex/hooks.json",
			`${JSON.stringify({ hooks: { PreToolUse: [mixedGroup] } }, null, "\t")}\n`
		);

		await mergeHookCodexRegistration(prismRepoRoot, consumerRepoRoot, false);

		const preToolUse = (await readConsumerCodexHooks(consumerRepoRoot)).hooks?.PreToolUse;
		assert.deepEqual(
			groupsHoldingCommand(preToolUse, CONSUMER_LINT_COMMAND),
			[{ matcher: "^Bash$", hooks: [{ type: "command", command: CONSUMER_LINT_COMMAND }] }],
			"the consumer hook sits alone under the matcher it had"
		);
		assert.equal(preToolUse?.length, 2, "the consumer's group plus PRISM's one current entry");
	});
});

test("appendHookStateGitignoreLines: writes every state-file glob as an exact line", async () => {
	await withHookRuntimeRoots(async ({ consumerRepoRoot }) => {
		await appendHookStateGitignoreLines(consumerRepoRoot, false);

		const lines = (await readFile(consumerRepoRoot, ".gitignore")).split("\n");
		for (const expected of HOOK_STATE_GITIGNORE_GLOBS) {
			assert.ok(lines.includes(expected), `${expected} is written`);
		}
	});
});

test("appendHookStateGitignoreLines: appends after a file with no trailing newline without joining lines", async () => {
	await withHookRuntimeRoots(async ({ consumerRepoRoot }) => {
		await writeFile(consumerRepoRoot, ".gitignore", "node_modules");

		await appendHookStateGitignoreLines(consumerRepoRoot, false);

		const lines = (await readFile(consumerRepoRoot, ".gitignore")).split("\n");
		assert.ok(lines.includes("node_modules"), "the existing entry stays its own line");
		assert.ok(lines.includes(".prism/architect-route-state.*.json"));
	});
});

test("appendHookStateGitignoreLines: running twice leaves exactly one copy of each line", async () => {
	await withHookRuntimeRoots(async ({ consumerRepoRoot }) => {
		await appendHookStateGitignoreLines(consumerRepoRoot, false);
		await appendHookStateGitignoreLines(consumerRepoRoot, false);

		const lines = (await readFile(consumerRepoRoot, ".gitignore")).split("\n");
		for (const expected of HOOK_STATE_GITIGNORE_GLOBS) {
			assert.equal(
				lines.filter((line) => line === expected).length,
				1,
				`${expected} appears exactly once after a repeat run`
			);
		}
	});
});

// --- install record upkeep ---

/** A record as adopt would leave it: every created path with its current hash. */
async function writeRecordOfCreated(consumerRepoRoot: string, createdPaths: string[]): Promise<InstallRecord> {
	const created: Record<string, string> = {};
	for (const createdPath of createdPaths) {
		created[createdPath] = hashContent(await readFile(consumerRepoRoot, createdPath));
	}
	const record: InstallRecord = {
		schemaVersion: 1,
		created,
		createdDirs: [],
		replaced: {},
		edits: {},
		gitHooksPath: { local: null, worktree: null },
	};
	await writeInstallRecord(consumerRepoRoot, record);

	return record;
}

test("appendHookStateGitignoreLines reports the lines it added, the separator, and whether it created the file", async () => {
	const repoRoot = await fs.mkdtemp(path.join(os.tmpdir(), "prism-gitignore-edit-"));
	try {
		const created = await appendHookStateGitignoreLines(repoRoot, false);
		assert.equal(created?.created, true);
		assert.equal(created?.addedSeparator, false);
		assert.equal(created?.added.length, 4);
		assert.equal(await appendHookStateGitignoreLines(repoRoot, false), null, "nothing added on a second run");

		await fs.writeFile(path.join(repoRoot, ".gitignore"), "node_modules");
		const appended = await appendHookStateGitignoreLines(repoRoot, false);
		assert.deepEqual(
			{ created: appended?.created, addedSeparator: appended?.addedSeparator, count: appended?.added.length },
			{ created: false, addedSeparator: true, count: 4 }
		);
	} finally {
		await fs.rm(repoRoot, { force: true, recursive: true });
	}
});

test("appendReviewMissesAttribute reports the line it added and returns null when the line is present", async () => {
	const repoRoot = await fs.mkdtemp(path.join(os.tmpdir(), "prism-gitattributes-edit-"));
	try {
		await fs.writeFile(path.join(repoRoot, ".gitattributes"), "*.png binary");
		const edit = await appendReviewMissesAttribute(repoRoot, false);
		assert.equal(edit?.created, false);
		assert.equal(edit?.addedSeparator, true);
		assert.equal(edit?.added.length, 1);
		assert.equal(await appendReviewMissesAttribute(repoRoot, false), null);
	} finally {
		await fs.rm(repoRoot, { force: true, recursive: true });
	}
});

test("mergeHookSettingsRegistration reports the prior bytes when it writes and null when nothing changes", async () => {
	await withHookMergeRoots(async ({ prismRepoRoot, consumerRepoRoot }) => {
		const hostSettings = '{ "permissions": { "allow": [] } }\n';
		await writeFile(consumerRepoRoot, ".claude/settings.json", hostSettings);

		assert.deepEqual(await mergeHookSettingsRegistration(prismRepoRoot, consumerRepoRoot, false), {
			prior: hostSettings,
		});
		assert.equal(await mergeHookSettingsRegistration(prismRepoRoot, consumerRepoRoot, false), null);
	});

	await withHookMergeRoots(async ({ prismRepoRoot, consumerRepoRoot }) => {
		assert.deepEqual(await mergeHookCodexRegistration(prismRepoRoot, consumerRepoRoot, false), { prior: null });
	});
});

test("runUpdate returns the paths it wrote and created and the shared-file edits it made", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			const roots = { prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot };
			await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");

			const summary = await runUpdate(roots);

			for (const createdPath of [".prism/rules/shipped.md", ".claude/rules/shipped.md", ".codex/codex-config.toml"]) {
				assert.ok(summary.createdPaths.includes(createdPath), `${createdPath} is created`);
				assert.ok(summary.writtenPaths.includes(createdPath), `${createdPath} is written`);
			}
			assert.ok(summary.createdDirs.includes(".claude/rules"));
			assert.equal(summary.createdPaths.includes(".prism/.sync-manifest.json"), false);
			const attributesEdit = summary.edits[".gitattributes"];
			assert.equal(attributesEdit?.kind, "lines");
			assert.deepEqual(
				attributesEdit?.kind === "lines"
					? { created: attributesEdit.created, count: attributesEdit.added.length }
					: null,
				{ created: true, count: 1 }
			);
			assert.equal(await readInstallRecord(consumerRepoRoot), null, "an install with no record gets none");

			const second = await runUpdate(roots);
			assert.deepEqual(second.createdPaths, []);
			assert.deepEqual(second.edits, {});
		}
	);
});

test("runUpdate keeps an existing install record current: adds, drops, and rehashes entries", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			const roots = { prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot };
			await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");
			await writeFile(prismContentRoot, "rules/retired.md", "# Retired rule\n");
			const first = await runUpdate(roots);
			await writeRecordOfCreated(consumerRepoRoot, first.createdPaths);

			await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule, revised\n");
			await fs.rm(path.join(prismContentRoot, "rules", "retired.md"));
			await writeFile(prismContentRoot, "rules/added.md", "# Added rule\n");
			await runUpdate(roots);

			const record = await readInstallRecord(consumerRepoRoot);
			assert.ok(record);
			assert.equal(record.created[".claude/rules/shipped.md"], hashContent("# Shipped rule, revised\n"));
			assert.equal(record.created[".claude/rules/added.md"], hashContent("# Added rule\n"));
			assert.equal(record.created[".claude/rules/retired.md"], undefined);
			assert.equal(record.created[".prism/rules/retired.md"], undefined);
		}
	);
});

test("runUpdate drops a replaced entry whose path is gone and keeps one still on disk", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			const roots = { prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot };
			await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");
			await writeFile(prismContentRoot, "rules/retired.md", "# Retired rule\n");
			await runUpdate(roots);
			const record = await writeRecordOfCreated(consumerRepoRoot, []);
			for (const replacedPath of [".claude/rules/shipped.md", ".claude/rules/retired.md"]) {
				await writeFile(consumerRepoRoot, `${replacedPath}.bak`, "# The host's own rule\n");
				record.replaced[replacedPath] = {
					backup: `${replacedPath}.bak`,
					hash: hashContent(await readFile(consumerRepoRoot, replacedPath)),
				};
			}
			await writeInstallRecord(consumerRepoRoot, record);

			await fs.rm(path.join(prismContentRoot, "rules", "retired.md"));
			await runUpdate(roots);

			assert.equal(await fileExists(consumerRepoRoot, ".claude/rules/retired.md"), false);
			const next = await readInstallRecord(consumerRepoRoot);
			assert.equal(
				next?.replaced[".claude/rules/retired.md"],
				undefined,
				"a kept entry makes eject report a removed path as changed after adopt"
			);
			assert.deepEqual(next?.replaced[".claude/rules/shipped.md"], record.replaced[".claude/rules/shipped.md"]);
		}
	);
});

test("listInstallScopePaths never enters a host tool's nested worktrees", async () => {
	await withTempRepoRoots(async ({ consumerRepoRoot }) => {
		await writeFile(consumerRepoRoot, ".claude/rules/kept.md", "# Kept\n");
		await writeFile(consumerRepoRoot, ".claude/worktrees/feature/AGENTS.md", "# A nested checkout's file\n");
		await writeFile(consumerRepoRoot, ".codex/worktrees/other/.prism/lessons.md", "# Lessons\n");

		const scope = buildInstallRecordScope(await loadPathDefinitions(consumerRepoRoot));
		const listing = await listInstallScopePaths(consumerRepoRoot, scope);

		assert.ok(listing.files.has(".claude/rules/kept.md"));
		const nested = [...listing.files, ...listing.dirs].filter((listed) => listed.includes("/worktrees"));
		assert.deepEqual(nested, [], "a nested checkout's files would be recorded as created by PRISM");
	});
});

test("a shared file update creates is recorded once, as an edit, so eject keeps a user's later hook in it", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			const roots = { prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot };
			await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");
			await writeFile(prismRepoRoot, "templates/install/.claude/settings.json", `${JSON.stringify(PRISM_HOOK_SETTINGS, null, "\t")}\n`);
			await writeFile(prismRepoRoot, "templates/install/.codex/hooks.json", `${JSON.stringify(PRISM_CODEX_HOOKS, null, "\t")}\n`);
			await writeFile(prismRepoRoot, "scripts/ai-skills/hooks/hook.mjs", prismRuntimeSource("hook.mjs"));
			await writeHostsConfig(consumerRepoRoot, ["claude"]);
			await runUpdate(roots);
			await writeRecordOfCreated(consumerRepoRoot, []);
			assert.equal(await fileExists(consumerRepoRoot, ".codex/hooks.json"), false);

			await writeHostsConfig(consumerRepoRoot, ["claude", "codex"]);
			await runUpdate(roots);
			const hooks = JSON.parse(await readFile(consumerRepoRoot, ".codex/hooks.json")) as { hooks: Record<string, unknown[]> };
			hooks.hooks.Stop = [{ hooks: [{ type: "command", command: "node scripts/my-own-hook.mjs" }] }];
			await writeFile(consumerRepoRoot, ".codex/hooks.json", `${JSON.stringify(hooks, null, "\t")}\n`);
			await runUpdate(roots);

			const record = await readInstallRecord(consumerRepoRoot);
			assert.equal(
				record?.created[".codex/hooks.json"],
				undefined,
				"a created entry would make eject back up and delete the file, user hook included"
			);
			assert.deepEqual(record?.edits[".codex/hooks.json"], { kind: "hook-registration", prior: null });
		}
	);
});

test("an AGENTS.md the record lists as created keeps a hash of PRISM's latest block write and gains no edit", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			const roots = { prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot };
			await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");
			await writeFile(
				consumerRepoRoot,
				"AGENTS.md",
				["# Agent Behavior Rules", "", AGENTS_MD_BLOCK_BEGIN, "", "seeded fill", "", AGENTS_MD_BLOCK_END, ""].join("\n")
			);
			await writeRecordOfCreated(consumerRepoRoot, ["AGENTS.md"]);
			await writeFile(consumerContentRoot, "rules/always.md", "---\nload: always\n---\n\n# Always Rule\n");

			const summary = await runUpdate(roots);

			assert.equal(summary.agentsMdRefresh.refreshed, true);
			const record = await readInstallRecord(consumerRepoRoot);
			assert.equal(record?.created["AGENTS.md"], hashContent(await readFile(consumerRepoRoot, "AGENTS.md")));
			assert.equal(record?.edits["AGENTS.md"], undefined, "a created AGENTS.md is removed whole, never block-reversed");
		}
	);
});

test("dropping codex removes a codex-config.toml the install record lists as created", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			const roots = { prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot };
			await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");
			const first = await runUpdate(roots);
			await writeRecordOfCreated(consumerRepoRoot, first.createdPaths);

			await writeHostsConfig(consumerRepoRoot, ["claude"]);
			await runUpdate(roots);

			assert.equal(await fileExists(consumerRepoRoot, ".codex/codex-config.toml"), false);
			const record = await readInstallRecord(consumerRepoRoot);
			assert.equal(record?.created[".codex/codex-config.toml"], undefined);
		}
	);
});

test("a codex-config.toml the record lists as PRISM's is re-rendered with no backup", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			const roots = { prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot };
			await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");
			const olderRender = "# AUTO-GENERATED FILE. DO NOT EDIT DIRECTLY.\n[agents]\nmax_threads = 2\n";
			await writeFile(consumerRepoRoot, ".codex/codex-config.toml", olderRender);
			await writeRecordOfCreated(consumerRepoRoot, [".codex/codex-config.toml"]);

			await runUpdate(roots);

			assert.equal(await fileExists(consumerRepoRoot, ".codex/codex-config.toml.bak"), false);
			const record = await readInstallRecord(consumerRepoRoot);
			assert.equal(
				record?.created[".codex/codex-config.toml"],
				hashContent(await readFile(consumerRepoRoot, ".codex/codex-config.toml"))
			);
		}
	);
});

test("with an install record, update removes the recorded copies of deleted flat docs and keeps an unrecorded host file", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			const roots = { prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot };
			await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");
			await writeFile(consumerContentRoot, "architect/created-doc.md", "# Created doc\n");
			await writeFile(consumerContentRoot, "architect/replaced-doc.md", "# Replaced doc\n");
			await writeFile(consumerRepoRoot, ".claude/architect/host-notes.md", "# Host notes\n");
			const first = await runUpdate(roots);
			const record = await writeRecordOfCreated(consumerRepoRoot, first.createdPaths);
			const replacedCopy = ".claude/architect/replaced-doc.md";
			assert.ok(record.created[replacedCopy], "the first update created the copy");
			record.replaced[replacedCopy] = { backup: `${replacedCopy}.bak`, hash: record.created[replacedCopy] };
			delete record.created[replacedCopy];
			await writeInstallRecord(consumerRepoRoot, record);

			await fs.rm(path.join(consumerContentRoot, "architect", "created-doc.md"));
			await fs.rm(path.join(consumerContentRoot, "architect", "replaced-doc.md"));
			await runUpdate(roots);

			for (const recordedCopy of [".claude/architect/created-doc.md", replacedCopy]) {
				assert.equal(await fileExists(consumerRepoRoot, recordedCopy), false, `${recordedCopy} is removed`);
				assert.equal(await fileExists(consumerRepoRoot, `${recordedCopy}.bak`), false, `${recordedCopy} gets no backup`);
			}
			assert.equal(
				await fs.readFile(path.join(consumerRepoRoot, ".claude/architect/host-notes.md"), "utf8"),
				"# Host notes\n"
			);
			assert.equal(await fileExists(consumerRepoRoot, ".claude/architect/host-notes.md.bak"), false);
		}
	);
});

test("runUpdate records a replaced host codex-config.toml and the exclude line that hides its backup", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			const roots = { prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot };
			await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");
			await writeFile(consumerRepoRoot, ".gitignore", "/.codex/codex-config.toml\n");
			await writeFile(consumerRepoRoot, ".codex/codex-config.toml", "[agents]\nmax_threads = 2\n");
			await writeRecordOfCreated(consumerRepoRoot, []);

			const summary = await runUpdate(roots);

			assert.deepEqual(summary.replacements, [
				{ path: ".codex/codex-config.toml", backupPath: ".codex/codex-config.toml.bak" },
			]);
			const record = await readInstallRecord(consumerRepoRoot);
			assert.deepEqual(record?.replaced[".codex/codex-config.toml"], {
				backup: ".codex/codex-config.toml.bak",
				hash: hashContent(await readFile(consumerRepoRoot, ".codex/codex-config.toml")),
			});
			assert.deepEqual(
				Object.keys(record?.created ?? {}).filter((recorded) => recorded.includes(".bak")),
				[],
				"a backup holds the host's bytes, so it is never a created file eject would delete"
			);
			const excludeEdit = record?.edits[".git/info/exclude"];
			assert.equal(excludeEdit?.kind, "lines");
			assert.deepEqual(excludeEdit?.kind === "lines" ? excludeEdit.added : [], ["/.codex/codex-config.toml.bak"]);
		}
	);
});

test("refreshHookRuntime reports a host file it backed up and the shared-file edits it made", async () => {
	await withHookRuntimeRoots(async ({ prismRepoRoot, consumerRepoRoot }) => {
		await writeFile(consumerRepoRoot, ".claude/hooks/hook.mjs", "// the host's own hook\n");
		const collector = { edits: {}, replaced: [] as { path: string; backupPath: string }[] };

		await refreshHookRuntime(prismRepoRoot, consumerRepoRoot, false, ["claude"], collector);

		assert.deepEqual(collector.replaced, [
			{
				path: path.join(consumerRepoRoot, ".claude", "hooks", "hook.mjs"),
				backupPath: path.join(consumerRepoRoot, ".claude", "hooks", "hook.mjs.bak"),
			},
		]);
		assert.deepEqual(Object.keys(collector.edits).sort(), [".claude/settings.json", ".gitignore"]);
	});
});

// --- config fill: absent hooks and gitHooks defaults ---

/** A consumer that declares Prettier and ESLint under pnpm, so detection fills both git hook slots. */
async function declarePrettierAndEslint(consumerRepoRoot: string): Promise<void> {
	await writeFile(
		consumerRepoRoot,
		"package.json",
		`${JSON.stringify({ name: "acme", devDependencies: { prettier: "^3.0.0", eslint: "^9.0.0" } }, null, "\t")}\n`
	);
	await writeFile(consumerRepoRoot, "pnpm-lock.yaml", "lockfileVersion: '9.0'\n");
}

test("runUpdate fills absent hooks booleans and detected gitHooks entries, keeping every other key, the indent, and the final newline", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");
			await declarePrettierAndEslint(consumerRepoRoot);
			await writeFile(
				consumerRepoRoot,
				".ai-skills/config.json",
				`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, hooks: { pushVerificationTimeoutMs: 90000 } }, null, "  ")}\n`
			);

			const summary = await runUpdate({
				prismRepoRoot,
				consumerRepoRoot,
				prismContentRoot,
				consumerContentRoot,
			});

			assert.deepEqual(summary.configFill.added, [
				"hooks.commitCleanupPass",
				"hooks.pushVerification",
				"gitHooks.preCommit",
				"gitHooks.prePush",
				"commands.patterns",
			]);
			const raw = await readFile(consumerRepoRoot, ".ai-skills/config.json");
			const config = JSON.parse(raw) as Record<string, unknown> & {
				hooks: Record<string, unknown>;
				gitHooks: { preCommit: { command: string }; prePush: { command: string } };
			};
			assert.equal(config.org, "Acme");
			assert.equal(config.project, "AcmeApp");
			assert.deepEqual(config.ticketSystem, { kind: "github-issues" });
			assert.deepEqual(config.hooks, {
				pushVerificationTimeoutMs: 90000,
				commitCleanupPass: true,
				pushVerification: true,
			});
			assert.equal(config.gitHooks.preCommit.command, "pnpm exec prettier --stdin-filepath {path}");
			assert.equal(config.gitHooks.prePush.command, "pnpm exec eslint {files}");
			assert.deepEqual(config.commands, { patterns: "node .claude/hooks/patterns/ratchet.mjs" });
			assert.equal(raw, `${JSON.stringify(config, null, "  ")}\n`, "the file keeps its two-space indent and final newline");
		}
	);
});

test("runUpdate leaves a config that already holds every default key byte-for-byte alone, off switches included", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");
			await declarePrettierAndEslint(consumerRepoRoot);
			const before =
				'{\n  "org": "Acme", "project": "AcmeApp", "ticketPrefix": "ACME",\n' +
				'  "ticketSystem": { "kind": "github-issues" },\n' +
				'  "hooks": { "commitCleanupPass": false, "pushVerification": false },\n' +
				'  "gitHooks": { "preCommit": { "command": "" }, "prePush": { "command": "" } },\n' +
				'  "commands": { "patterns": "" }\n}\n';
			await writeFile(consumerRepoRoot, ".ai-skills/config.json", before);

			const summary = await runUpdate({
				prismRepoRoot,
				consumerRepoRoot,
				prismContentRoot,
				consumerContentRoot,
			});

			assert.deepEqual(summary.configFill.added, []);
			assert.equal(await readFile(consumerRepoRoot, ".ai-skills/config.json"), before);
		}
	);
});

/** Runs `runUpdateCli` against `consumerRepoRoot` with `extraArgs` and returns what it printed. */
async function runUpdateCliCapturing(
	prismRepoRoot: string,
	consumerRepoRoot: string,
	extraArgs: string[] = []
): Promise<string[]> {
	const printed: string[] = [];
	const savedArgv = process.argv;
	const savedLog = console.log;
	process.argv = ["node", "prism", "update", "--consumer", consumerRepoRoot, "--prism-source", prismRepoRoot, ...extraArgs];
	console.log = (...args: unknown[]) => {
		printed.push(args.map(String).join(" "));
	};
	try {
		await runUpdateCli();
	} finally {
		process.argv = savedArgv;
		console.log = savedLog;
	}

	return printed;
}

test("prism update keeps a set false and a custom gitHooks.prePush, adds only the absent keys, and prints one line per key added", async () => {
	await withTempRepoRoots(async ({ prismRepoRoot, consumerRepoRoot }) => {
		await writeFile(resolvePrismContentRoot(prismRepoRoot), "rules/shipped.md", "# Shipped rule\n");
		await declarePrettierAndEslint(consumerRepoRoot);
		const customPrePush = { command: "make lint FILES='{files}'", globs: ["**/*.go"] };
		await writeFile(
			consumerRepoRoot,
			".ai-skills/config.json",
			`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, hooks: { pushVerification: false }, gitHooks: { prePush: customPrePush } }, null, "\t")}\n`
		);

		const printed = await runUpdateCliCapturing(prismRepoRoot, consumerRepoRoot);

		const config = JSON.parse(await readFile(consumerRepoRoot, ".ai-skills/config.json")) as {
			hooks: Record<string, unknown>;
			gitHooks: Record<string, unknown>;
		};
		assert.deepEqual(config.hooks, { pushVerification: false, commitCleanupPass: true });
		assert.deepEqual(config.gitHooks.prePush, customPrePush);
		assert.ok(config.gitHooks.preCommit !== undefined, "the absent preCommit entry is filled from detection");
		const fillLines = printed.filter((line) => line.includes(".ai-skills/config.json") && line.startsWith("prism:update:"));
		assert.deepEqual(fillLines, [
			"prism:update: added hooks.commitCleanupPass to .ai-skills/config.json",
			"prism:update: added gitHooks.preCommit to .ai-skills/config.json",
			"prism:update: added commands.patterns to .ai-skills/config.json",
		]);
	});
});

test("prism update --dry-run prints the config keys it would add", async () => {
	await withTempRepoRoots(async ({ prismRepoRoot, consumerRepoRoot }) => {
		await writeFile(resolvePrismContentRoot(prismRepoRoot), "rules/shipped.md", "# Shipped rule\n");

		const printed = await runUpdateCliCapturing(prismRepoRoot, consumerRepoRoot, ["--dry-run"]);

		assert.deepEqual(
			printed.filter((line) => line.includes("would add")),
			[
				"prism:update: would add hooks.commitCleanupPass to .ai-skills/config.json",
				"prism:update: would add hooks.pushVerification to .ai-skills/config.json",
				"prism:update: would add commands.patterns to .ai-skills/config.json",
			]
		);
	});
});

test("runUpdate --dry-run reports the config keys it would add and writes nothing", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");
			const before = await readFile(consumerRepoRoot, ".ai-skills/config.json");

			const summary = await runUpdate({
				prismRepoRoot,
				consumerRepoRoot,
				prismContentRoot,
				consumerContentRoot,
				dryRun: true,
			});

			assert.deepEqual(summary.configFill.added, [
				"hooks.commitCleanupPass",
				"hooks.pushVerification",
				"commands.patterns",
			]);
			assert.equal(await readFile(consumerRepoRoot, ".ai-skills/config.json"), before);
		}
	);
});

test("runUpdate writes no config default when it refuses an empty source", async () => {
	await withTempRepoRoots(
		async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
			const before = await readFile(consumerRepoRoot, ".ai-skills/config.json");

			await assert.rejects(
				runUpdate({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }),
				/looks empty/
			);

			assert.equal(await readFile(consumerRepoRoot, ".ai-skills/config.json"), before);
		}
	);
});

// --- a host's own skill or agent at a roster ID ---

/** Adds a persona skill to the PRISM source fixture, beside `prism-sample`. */
async function addSourceSkill(prismRepoRoot: string, skillId: string): Promise<void> {
	await writeFile(prismRepoRoot, `.ai-skills/skills/${skillId}/frontmatter.yml`, `name: ${skillId}\ndescription: ${skillId} for tests.\n`);
	await writeFile(prismRepoRoot, `.ai-skills/skills/${skillId}/shared.md`, "You review ${PROJECT}.\n");
	await writeFile(
		prismRepoRoot,
		".ai-skills/definitions/roles.json",
		`${JSON.stringify(
			{
				skills: [
					{ id: "prism-sample", persona: "Sample", routing: "auto" },
					{ id: skillId, persona: "Newcomer", routing: "auto" },
				],
			},
			null,
			"\t"
		)}\n`
	);
}

test("with an install record, update skips a host's marked skill and agent at a new roster ID and rewrites the skills it created", async () => {
	await withTempRepoRoots(async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
		const roots = { prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot };
		await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");
		const first = await runUpdate(roots);
		await writeRecordOfCreated(consumerRepoRoot, first.createdPaths);

		const hostFiles = {
			".claude/skills/prism-new/SKILL.md": "# Host skill\n",
			".claude/skills/prism-new/.ai-skill-generated": "acme\n",
			".claude/agents/prism-new.md": "<!-- AUTO-GENERATED FILE. DO NOT EDIT DIRECTLY. -->\n# Host agent\n",
		};
		for (const [relativePath, content] of Object.entries(hostFiles)) {
			await writeFile(consumerRepoRoot, relativePath, content);
		}
		await addSourceSkill(prismRepoRoot, "prism-new");
		await writeFile(prismRepoRoot, ".ai-skills/skills/prism-sample/shared.md", "You ship ${PROJECT}.\n");

		const { warnings } = await withCapturedWarnings(() => runUpdate(roots));

		for (const [relativePath, content] of Object.entries(hostFiles)) {
			assert.equal(await readFile(consumerRepoRoot, relativePath), content, `${relativePath} keeps the host's bytes`);
		}
		assert.ok(
			warnings.some((warning) =>
				warning.includes("kept your .claude/skills/prism-new. PRISM's prism-new is not installed for claude")
			)
		);
		assert.ok(warnings.some((warning) => warning.includes("kept your .claude/agents/prism-new.md")));
		assert.match(await readFile(consumerRepoRoot, ".cursor/skills/prism-new/SKILL.md"), /You review AcmeApp\./);
		assert.match(await readFile(consumerRepoRoot, ".claude/skills/prism-sample/SKILL.md"), /You ship AcmeApp\./);
		assert.deepEqual(
			(await fs.readdir(path.join(consumerRepoRoot, ".claude", "skills", "prism-sample"))).sort(),
			[".ai-skill-generated", "SKILL.md"]
		);
		const record = await readInstallRecord(consumerRepoRoot);
		assert.ok(record !== null);
		assert.equal(Object.keys(record.created).some((recorded) => recorded.startsWith(".claude/skills/prism-new/")), false);
		assert.equal(record.created[".claude/agents/prism-new.md"], undefined);
		assert.ok(record.created[".cursor/skills/prism-new/.ai-skill-generated"] !== undefined);
	});
});

test("without an install record, update rewrites a marked skill at a roster ID and skips an unmarked one", async () => {
	await withTempRepoRoots(async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
		const roots = { prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot };
		await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");
		await runUpdate(roots);

		await writeFile(consumerRepoRoot, ".claude/skills/prism-new/SKILL.md", "# Host skill\n");
		await writeFile(consumerRepoRoot, ".cursor/skills/prism-new/SKILL.md", "# Stale PRISM skill\n");
		await writeFile(consumerRepoRoot, ".cursor/skills/prism-new/.ai-skill-generated", "Managed by scripts/ai-skills/build.ts\n");
		await addSourceSkill(prismRepoRoot, "prism-new");

		await runUpdate(roots);

		assert.equal(await readFile(consumerRepoRoot, ".claude/skills/prism-new/SKILL.md"), "# Host skill\n");
		assert.equal(await fileExists(consumerRepoRoot, ".claude/skills/prism-new/.ai-skill-generated"), false);
		assert.match(await readFile(consumerRepoRoot, ".cursor/skills/prism-new/SKILL.md"), /You review AcmeApp\./);
	});
});

test("dropping a host keeps a host's marked skill at a roster ID that the install record does not list", async () => {
	await withTempRepoRoots(async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
		const roots = { prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot };
		await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");
		await writeFile(consumerRepoRoot, ".cursor/skills/prism-sample/SKILL.md", "# Host skill\n");
		await writeFile(consumerRepoRoot, ".cursor/skills/prism-sample/.ai-skill-generated", "acme\n");
		const first = await runUpdate(roots);
		await writeRecordOfCreated(consumerRepoRoot, first.createdPaths);

		await writeHostsConfig(consumerRepoRoot, ["claude", "codex"]);
		await runUpdate(roots);

		assert.equal(await readFile(consumerRepoRoot, ".cursor/skills/prism-sample/SKILL.md"), "# Host skill\n");
		assert.equal(await fileExists(consumerRepoRoot, ".cursor/skills/prism-sample/.ai-skill-generated"), true);
	});
});

test("the roster prune leaves a host's marked prism-* skill on the first sync and while the install record does not list it", async () => {
	await withTempRepoRoots(async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
		const roots = { prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot };
		await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");
		await writeFile(consumerRepoRoot, ".claude/skills/prism-host/SKILL.md", "# Host skill\n");
		await writeFile(consumerRepoRoot, ".claude/skills/prism-host/.ai-skill-generated", "acme\n");
		await writeFile(consumerRepoRoot, ".claude/agents/prism-host.md", "<!-- AUTO-GENERATED FILE. DO NOT EDIT DIRECTLY. -->\n# Host agent\n");

		const first = await runUpdate(roots);
		assert.equal(await fileExists(consumerRepoRoot, ".claude/skills/prism-host/SKILL.md"), true, "the first sync keeps it");
		assert.equal(await fileExists(consumerRepoRoot, ".claude/agents/prism-host.md"), true, "the first sync keeps the agent");

		await writeRecordOfCreated(consumerRepoRoot, first.createdPaths);
		await runUpdate(roots);
		assert.equal(await fileExists(consumerRepoRoot, ".claude/skills/prism-host/SKILL.md"), true, "an update with a record keeps it");
		assert.equal(await fileExists(consumerRepoRoot, ".claude/agents/prism-host.md"), true, "an update with a record keeps the agent");
	});
});

test("a host skill at a roster ID that holds an unresolved-looking token does not fail the update", async () => {
	await withTempRepoRoots(async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
		const roots = { prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot };
		await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");
		await writeFile(consumerRepoRoot, ".claude/skills/prism-sample/SKILL.md", "Run `ls ${HOME}`.\n");

		await runUpdate(roots);

		assert.equal(await readFile(consumerRepoRoot, ".claude/skills/prism-sample/SKILL.md"), "Run `ls ${HOME}`.\n");
	});
});

test("a host skill and agent under the host's own prefix that hold an unresolved-looking token do not fail the update", async () => {
	await withTempRepoRoots(async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
		const roots = { prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot };
		await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");
		await writeFile(consumerRepoRoot, ".claude/skills/acme-x/SKILL.md", "Run `ls ${HOME}`.\n");
		await writeFile(consumerRepoRoot, ".claude/agents/acme-x.md", "Run `ls ${HOME}`.\n");

		await runUpdate(roots);
		await runUpdate(roots);

		assert.equal(await readFile(consumerRepoRoot, ".claude/skills/acme-x/SKILL.md"), "Run `ls ${HOME}`.\n");
		assert.equal(await readFile(consumerRepoRoot, ".claude/agents/acme-x.md"), "Run `ls ${HOME}`.\n");
	});
});

test("a token literal left in a skill the render wrote still fails the update", async () => {
	await withTempRepoRoots(async ({ prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot }) => {
		const roots = { prismRepoRoot, consumerRepoRoot, prismContentRoot, consumerContentRoot };
		await writeFile(prismContentRoot, "rules/shipped.md", "# Shipped rule\n");
		await writeFile(
			consumerRepoRoot,
			".ai-skills/config.json",
			`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, project: "${LEFTOVER}" }, null, "\t")}\n`
		);

		await assert.rejects(() => runUpdate(roots), /\.claude\/skills\/prism-sample\/SKILL\.md:\d+: \$\{LEFTOVER\}/);
	});
});
