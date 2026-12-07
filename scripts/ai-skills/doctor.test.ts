/**
 * Coverage for `prism doctor` (issue #375): the config-schema check and the
 * git-repo check reuse L376's `validateConsumerConfigAgainstSchema` and
 * `assertInsideGitRepo`, so this file focuses on the behavior specific to
 * `doctor` — findings accumulate instead of throwing, the sync-manifest report
 * (healthy / missing / diverged), and the npm version check degrading
 * gracefully instead of depending on live network.
 *
 * Fixture shape mirrors `update.test.ts`'s `withTempRepoRoots`: a temp PRISM
 * source root carrying a copy of the real `config.schema.json` and
 * `package.json`, and a temp consumer root that is git-initialized by default
 * (tests exercising the git-repo finding skip `gitInit`).
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import test from "node:test";
import assert from "node:assert/strict";

import {
	AGENTS_MD_LEAD_RULES,
	measureLeadSectionEnds,
	renderTier1Block,
} from "./agents-md-block";
import {
	formatDoctorReport,
	resolvePrismSourceOrFinding,
	runDoctor,
	type NpmVersionFetcher,
} from "./doctor";
import { installGitHooks } from "./hooks/git-hooks/install.mjs";
import { hashContent } from "./utils";
import { SYNC_MANIFEST_FILENAME, type SyncManifest } from "./sync-manifest";
import { type InstallRecord, writeInstallRecord } from "./install-record";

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

const CONSUMER_CONFIG_JSON = {
	org: "Acme",
	project: "AcmeApp",
	ticketPrefix: "ACME",
	ticketSystem: { kind: "github-issues" },
};

/** `checkHostOutput` reads this via `loadPathDefinitions` to resolve each host's skills, agents, and content roots. */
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

/** A fetcher stub that always reports the lookup as unavailable — no test hits the network. */
const NEVER_FETCH: NpmVersionFetcher = async () => null;

async function writeFile(root: string, relativePath: string, content: string): Promise<void> {
	const absolutePath = path.join(root, relativePath);
	await fs.mkdir(path.dirname(absolutePath), { recursive: true });
	await fs.writeFile(absolutePath, content, "utf8");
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

/**
 * Seeds a temp PRISM source root with the real `config.schema.json` (so
 * schema validation checks real rules) and a minimal `package.json` (so the
 * installed-version read has something to parse). Consumer root is
 * git-initialized by default — tests exercising the non-git finding pass
 * `{ gitInit: false }`.
 */
async function withTempRoots(
	body: (roots: { prismSourceRoot: string; consumerRepoRoot: string }) => Promise<void>,
	options: { gitInit?: boolean } = {}
): Promise<void> {
	const { gitInit: shouldGitInit = true } = options;
	const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "prism-doctor-"));
	const prismSourceRoot = path.join(tempRoot, "prism");
	const consumerRepoRoot = path.join(tempRoot, "consumer");
	await fs.mkdir(prismSourceRoot, { recursive: true });
	await fs.mkdir(consumerRepoRoot, { recursive: true });

	const realSchemaPath = path.join(process.cwd(), ".ai-skills", "config.schema.json");
	await fs.mkdir(path.join(prismSourceRoot, ".ai-skills"), { recursive: true });
	await fs.copyFile(realSchemaPath, path.join(prismSourceRoot, ".ai-skills", "config.schema.json"));
	await writeFile(
		prismSourceRoot,
		"package.json",
		`${JSON.stringify({ name: "@huntermcgrew/prism", version: "9.9.9" }, null, "\t")}\n`
	);
	// `checkSeedDelivery` loads this; empty `renames` here since no default
	// fixture uses a renamed seed file — tests exercising the rename write
	// their own `renames` table over this.
	await writeFile(
		prismSourceRoot,
		".ai-skills/definitions/seed-curation.json",
		`${JSON.stringify({ excluded: [], curated: [], seedOnly: [], renames: {} }, null, "\t")}\n`
	);

	await writeFile(
		consumerRepoRoot,
		".ai-skills/config.json",
		`${JSON.stringify(CONSUMER_CONFIG_JSON, null, "\t")}\n`
	);

	if (shouldGitInit) {
		gitInit(consumerRepoRoot);
	}

	try {
		await body({ prismSourceRoot, consumerRepoRoot });
	} finally {
		await fs.rm(tempRoot, { force: true, recursive: true });
	}
}

// --- healthy repo ---

test("runDoctor reports healthy for a valid config, a git repo, and no manifest yet", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		assert.equal(report.healthy, true);
		assert.deepEqual(
			report.findings.filter((f) => f.severity === "error"),
			[]
		);
		// No manifest yet is an "info" finding, not an error — a fresh repo that
		// hasn't run `prism adopt` is still a healthy target for it.
		assert.ok(
			report.findings.some((f) => f.check === "sync-manifest" && f.severity === "info"),
			"expected an info finding for the absent manifest"
		);
	});
});

test("runDoctor reports healthy with no findings at all when the manifest is fully in sync", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		const consumerContentRoot = path.join(consumerRepoRoot, ".prism");
		const ruleContent = "---\nload: always\n---\n\n# A\n";
		await writeFile(consumerContentRoot, "rules/a.md", ruleContent);
		await writeConsumerManifest(consumerContentRoot, { "rules/a.md": ruleContent });

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		assert.equal(report.healthy, true);
		assert.equal(
			report.findings.some((f) => f.check === "rule-load"),
			false,
			"a declared load: draws no rule-load finding"
		);
		assert.equal(report.syncState.manifest?.prismOwnedCount, 1);
		assert.equal(report.syncState.manifest?.divergedFiles.length, 0);
		assert.equal(report.syncState.manifest?.missingFiles.length, 0);
	});
});

// --- bad config field ---

test("runDoctor names the offending config field without throwing", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".ai-skills/config.json",
			`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, ticketPrefix: "lowercase" }, null, "\t")}\n`
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		assert.equal(report.healthy, false);
		const configFinding = report.findings.find((f) => f.check === "config");
		assert.ok(configFinding, "expected a config finding");
		assert.equal(configFinding?.severity, "error");
		assert.ok(
			configFinding?.message.includes("/ticketPrefix"),
			`expected the offending field named, got: ${configFinding?.message}`
		);

		// Other checks still ran — the bad config didn't stop the git-repo check.
		assert.equal(
			report.findings.some((f) => f.check === "git-repo"),
			false,
			"the git-repo check should still pass since the consumer root is a real git repo"
		);
	});
});

// --- resolve-before-check ordering (issue #375 Briar Major) ---

test("resolvePrismSourceOrFinding reports a missing required config key as a finding instead of throwing, with no --prism-source flag", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		// Missing "ticketPrefix" entirely — loadConfig throws synchronously on
		// this before any of runDoctor's own try/catch checks would run.
		const { ticketPrefix: _omitted, ...configMissingKey } = CONSUMER_CONFIG_JSON;
		await writeFile(
			consumerRepoRoot,
			".ai-skills/config.json",
			`${JSON.stringify(configMissingKey, null, "\t")}\n`
		);

		// No --prism-source flag — forces resolvePrismSource down the
		// loadConfig(consumerRepoRoot) path that throws.
		const argv: string[] = [];

		const { prismSourceRoot: resolvedRoot, finding } = resolvePrismSourceOrFinding(
			argv,
			consumerRepoRoot
		);

		assert.ok(finding, "expected a finding instead of a throw");
		assert.equal(finding?.check, "config");
		assert.equal(finding?.severity, "error");
		assert.ok(
			finding?.message.includes("ticketPrefix"),
			`expected the missing field named, got: ${finding?.message}`
		);
		// Falls back to a real source root so the other checks still have a
		// schema/package.json to read against.
		assert.notEqual(resolvedRoot, "");

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot: resolvedRoot,
			npmVersionFetcher: NEVER_FETCH,
			additionalFindings: [finding as NonNullable<typeof finding>],
		});

		assert.equal(report.healthy, false);
		assert.ok(
			report.findings.some((f) => f.check === "config" && f.message.includes("ticketPrefix")),
			"expected the resolution finding to carry through into the full report"
		);
		// The other checks still ran despite the config resolution failure —
		// this is the crux of the fix: one bad-config throw no longer prevents
		// git-repo, sync-manifest, and version checks from executing.
		assert.equal(
			report.findings.some((f) => f.check === "git-repo"),
			false,
			"the git-repo check should still have run and passed (consumer root is a real git repo)"
		);
		assert.ok(
			report.findings.some((f) => f.check === "sync-manifest"),
			"the sync-manifest check should still have run"
		);
		void prismSourceRoot; // unused fixture root — resolvePrismSourceOrFinding derives its own fallback
	});
});

test("resolvePrismSourceOrFinding reports invalid JSON as a finding instead of throwing", async () => {
	await withTempRoots(async ({ consumerRepoRoot }) => {
		await writeFile(consumerRepoRoot, ".ai-skills/config.json", "{ not valid json");

		const { finding } = resolvePrismSourceOrFinding([], consumerRepoRoot);

		assert.ok(finding, "expected a finding instead of a throw");
		assert.equal(finding?.check, "config");
		assert.equal(finding?.severity, "error");
		assert.ok(finding?.message.includes("Invalid JSON"));
	});
});

// --- missing manifest ---

test("runDoctor treats a missing sync manifest as an info finding, not a crash", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		// No manifest written — the default state of withTempRoots.
		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		assert.equal(report.syncState.manifest, null);
		const manifestFinding = report.findings.find((f) => f.check === "sync-manifest");
		assert.ok(manifestFinding);
		assert.equal(manifestFinding?.severity, "info");
	});
});

test("runDoctor reports diverged files with their .bak siblings and missing files as an error", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		const consumerContentRoot = path.join(consumerRepoRoot, ".prism");
		await writeFile(consumerContentRoot, "rules/diverged.md", "# hand-edited\n");
		await writeFile(consumerContentRoot, "rules/diverged.md.bak", "# original\n");
		// "rules/missing.md" is recorded in the manifest but never written to disk.
		await writeConsumerManifest(consumerContentRoot, {
			"rules/diverged.md": "# original\n",
			"rules/missing.md": "# gone\n",
		});

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		assert.equal(report.healthy, false);
		assert.equal(report.syncState.manifest?.missingFiles.length, 1);
		assert.equal(report.syncState.manifest?.missingFiles[0], "rules/missing.md");
		assert.equal(report.syncState.manifest?.divergedFiles.length, 1);
		assert.equal(report.syncState.manifest?.divergedFiles[0]?.relativePath, "rules/diverged.md");
		assert.deepEqual(
			report.syncState.manifest?.divergedFiles[0]?.backups.map((p) => path.basename(p)),
			["diverged.md.bak"]
		);

		const errorFinding = report.findings.find((f) => f.check === "sync-manifest" && f.severity === "error");
		assert.ok(errorFinding, "expected an error finding for the missing file");
		assert.ok(errorFinding?.message.includes("rules/missing.md"));
	});
});

// --- seed-delivery (renamed seed files never inverted before the fix) ---

test("runDoctor stays healthy for a fresh, never-adopted repo even with a real (non-empty) renames table", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		// A production-shaped renames table, not the default empty-`{}` fixture —
		// every other test in this file inherits the empty table, so only this
		// one exercises checkSeedDelivery against a table with real entries.
		await writeFile(
			prismSourceRoot,
			".ai-skills/definitions/seed-curation.json",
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
			)}\n`
		);
		// No sync manifest, no renamed files — this consumer has never run
		// `prism adopt`, so there is nothing for `checkSeedDelivery` to report yet.

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		assert.equal(report.healthy, true, "a fresh repo that hasn't adopted yet is still a healthy adopt target");
		assert.equal(
			report.findings.some((f) => f.check === "seed-delivery"),
			false,
			"seed-delivery should not run before a sync manifest exists"
		);
	});
});

test("runDoctor flags a missing manifest.json with an mv remedy when the stale manifest.stub.json copy is still on disk", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		const consumerContentRoot = path.join(consumerRepoRoot, ".prism");
		await writeFile(
			prismSourceRoot,
			".ai-skills/definitions/seed-curation.json",
			`${JSON.stringify(
				{
					excluded: [],
					curated: [],
					seedOnly: [],
					renames: { "architect/manifest.json": "architect/manifest.stub.json" },
				},
				null,
				"\t"
			)}\n`
		);
		// Simulates a repo that adopted before the fix — the seed's own name
		// landed on disk, and the consumer-facing manifest.json never did.
		await writeFile(consumerContentRoot, "architect/manifest.stub.json", "{}\n");
		await writeConsumerManifest(consumerContentRoot, {});

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		assert.equal(report.healthy, false);
		const finding = report.findings.find(
			(f) => f.check === "seed-delivery" && f.message.includes("manifest.json")
		);
		assert.ok(finding, "expected a seed-delivery finding for the missing manifest.json");
		assert.equal(finding?.severity, "error");
		assert.ok(
			finding?.message.includes("mv .prism/architect/manifest.stub.json .prism/architect/manifest.json"),
			`expected an mv remedy, got: ${finding?.message}`
		);
	});
});

test("runDoctor reports no seed-delivery finding once manifest.json is present", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		const consumerContentRoot = path.join(consumerRepoRoot, ".prism");
		await writeFile(
			prismSourceRoot,
			".ai-skills/definitions/seed-curation.json",
			`${JSON.stringify(
				{
					excluded: [],
					curated: [],
					seedOnly: [],
					renames: { "architect/manifest.json": "architect/manifest.stub.json" },
				},
				null,
				"\t"
			)}\n`
		);
		await writeFile(consumerContentRoot, "architect/manifest.json", "{}\n");
		await writeConsumerManifest(consumerContentRoot, {});

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		assert.equal(
			report.findings.some((f) => f.check === "seed-delivery"),
			false
		);
	});
});

test("runDoctor points at the install seed when an adopted consumer has neither the canonical file nor a stale seed-named copy", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		const consumerContentRoot = path.join(consumerRepoRoot, ".prism");
		await writeFile(
			prismSourceRoot,
			".ai-skills/definitions/seed-curation.json",
			`${JSON.stringify(
				{
					excluded: [],
					curated: [],
					seedOnly: [],
					renames: { "architect/manifest.json": "architect/manifest.stub.json" },
				},
				null,
				"\t"
			)}\n`
		);
		// Adopted (sync manifest present) but the .prism/ tree is corrupted —
		// neither the canonical file nor the stale seed-named copy exists.
		await writeConsumerManifest(consumerContentRoot, {});

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		assert.equal(report.healthy, false);
		const finding = report.findings.find(
			(f) => f.check === "seed-delivery" && f.message.includes("manifest.json")
		);
		assert.ok(finding, "expected a seed-delivery finding for the missing manifest.json");
		assert.equal(finding?.severity, "error");
		assert.ok(
			finding?.message.includes(
				path.join(prismSourceRoot, "templates", "install", ".prism", "architect", "manifest.stub.json")
			) && finding?.message.includes("as .prism/architect/manifest.json"),
			`expected a copy-from-seed remedy, got: ${finding?.message}`
		);
		assert.ok(
			finding?.message.includes("npx @huntermcgrew/prism update"),
			`expected the npx remedy command, got: ${finding?.message}`
		);
	});
});

test("runDoctor degrades to a warning instead of throwing when seed-curation.json is missing", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		const consumerContentRoot = path.join(consumerRepoRoot, ".prism");
		await fs.rm(path.join(prismSourceRoot, ".ai-skills/definitions/seed-curation.json"));
		await writeConsumerManifest(consumerContentRoot, {});

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const finding = report.findings.find((f) => f.check === "seed-delivery");
		assert.ok(finding, "expected a seed-delivery finding for the missing seed-curation.json");
		assert.equal(finding?.severity, "warning");
		assert.ok(
			finding?.message.includes("Could not check renamed seed files"),
			`expected the degrade-to-warning message, got: ${finding?.message}`
		);
	});
});

// --- rule-load declarations (PRISM-417) ---

test("runDoctor warns on a consumer rule missing load: with the file name and remedy, but stays healthy", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		const consumerContentRoot = path.join(consumerRepoRoot, ".prism");
		await writeFile(consumerContentRoot, "rules/undeclared.md", "# Undeclared\n\nNo load: key.\n");

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		assert.equal(report.healthy, true, "a missing load: is a warning, not an error");
		const finding = report.findings.find((f) => f.check === "rule-load");
		assert.ok(finding, "expected a rule-load finding");
		assert.equal(finding?.severity, "warning");
		assert.match(finding?.message ?? "", /undeclared\.md/);
		assert.match(finding?.message ?? "", /load:/);
	});
});

test("runDoctor warns on a consumer rule missing load: but carrying paths:, preserving path-scoped classification", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		const consumerContentRoot = path.join(consumerRepoRoot, ".prism");
		await writeFile(
			consumerContentRoot,
			"rules/undeclared-paths.md",
			'---\npaths:\n  - "**/*.tsx"\n---\n\n# Undeclared Paths Rule\n'
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		assert.equal(report.healthy, true, "a missing load: is a warning, not an error");
		const finding = report.findings.find((f) => f.check === "rule-load");
		assert.ok(finding, "expected a rule-load finding");
		assert.match(finding?.message ?? "", /undeclared-paths\.md/);
		assert.match(
			finding?.message ?? "",
			/load: paths/,
			"the paths: scoping is preserved, not widened to always-on"
		);
	});
});

test("runDoctor reports no rule-load finding for a rule that declares load:", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		const consumerContentRoot = path.join(consumerRepoRoot, ".prism");
		await writeFile(
			consumerContentRoot,
			"rules/declared.md",
			"---\nload: paths\npaths:\n  - \"**/*.ts\"\n---\n\n# Declared\n"
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		assert.equal(
			report.findings.some((f) => f.check === "rule-load"),
			false
		);
	});
});

test("runDoctor warns on an overlay rule missing load:, labeled custom/ so it isn't confused with a base rule", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		const consumerContentRoot = path.join(consumerRepoRoot, ".prism");
		await writeFile(
			consumerContentRoot,
			"custom/rules/team.md",
			"# Team overlay rule\n\nNo load: key.\n"
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		assert.equal(report.healthy, true, "a missing load: is a warning, not an error");
		const finding = report.findings.find((f) => f.check === "rule-load");
		assert.ok(finding, "expected a rule-load finding for the overlay rule");
		assert.match(finding?.message ?? "", /custom\/team\.md/);
	});
});

test("runDoctor reports no rule-load findings when .prism/rules/ does not exist yet", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		assert.equal(
			report.findings.some((f) => f.check === "rule-load"),
			false
		);
	});
});

// --- non-git dir ---

test("runDoctor reports a non-git target as a finding without throwing", async () => {
	await withTempRoots(
		async ({ prismSourceRoot, consumerRepoRoot }) => {
			const report = await runDoctor({
				consumerRepoRoot,
				prismSourceRoot,
				npmVersionFetcher: NEVER_FETCH,
			});

			assert.equal(report.healthy, false);
			const gitFinding = report.findings.find((f) => f.check === "git-repo");
			assert.ok(gitFinding, "expected a git-repo finding");
			assert.equal(gitFinding?.severity, "error");
			assert.ok(gitFinding?.message.includes("not inside a git repository"));
		},
		{ gitInit: false }
	);
});

// --- npm version check ---

test("runDoctor reports the version check as unavailable when the fetcher returns null", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		assert.equal(report.version.installed, "9.9.9");
		assert.equal(report.version.latest, null);
		assert.equal(report.version.outOfDate, false);
		assert.ok(
			report.findings.some((f) => f.check === "version" && f.severity === "info"),
			"expected an info finding when the npm lookup is unavailable"
		);
		// An unavailable version check must never make the run unhealthy on its own.
		assert.equal(report.healthy, true);
	});
});

test("runDoctor reports an out-of-date warning when the fetcher returns a newer version", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		const fetchNewer: NpmVersionFetcher = async () => "99.0.0";

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: fetchNewer,
		});

		assert.equal(report.version.installed, "9.9.9");
		assert.equal(report.version.latest, "99.0.0");
		assert.equal(report.version.outOfDate, true);
		const versionFinding = report.findings.find((f) => f.check === "version");
		assert.equal(versionFinding?.severity, "warning");
		// A version drift is informational, not a health failure — it must not flip
		// `healthy` to false on its own.
		assert.equal(report.healthy, true);
	});
});

test("runDoctor reports no version finding when installed matches latest", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		const fetchSame: NpmVersionFetcher = async () => "9.9.9";

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: fetchSame,
		});

		assert.equal(report.version.outOfDate, false);
		assert.equal(
			report.findings.some((f) => f.check === "version"),
			false
		);
	});
});

test("runDoctor reports no out-of-date warning when the installed version is ahead of latest", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		const fetchOlder: NpmVersionFetcher = async () => "8.0.0";

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: fetchOlder,
		});

		assert.equal(report.version.outOfDate, false);
		assert.equal(
			report.findings.some((f) => f.check === "version"),
			false
		);
	});
});

test("runDoctor orders version fields numerically, not as text", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeFile(
			prismSourceRoot,
			"package.json",
			`${JSON.stringify({ name: "@huntermcgrew/prism", version: "0.10.0" }, null, "\t")}\n`
		);
		const fetchNineSeries: NpmVersionFetcher = async () => "0.9.0";

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: fetchNineSeries,
		});

		assert.equal(report.version.installed, "0.10.0");
		assert.equal(report.version.outOfDate, false);
		assert.equal(
			report.findings.some((f) => f.check === "version"),
			false
		);
	});
});

// --- architect route integrity ---

/** Writes an architect tree: a routing manifest plus the docs listed in `docs`. */
async function writeArchitectFixture(
	consumerRepoRoot: string,
	manifest: Record<string, string | string[]>,
	docs: string[]
): Promise<void> {
	const contentRoot = path.join(consumerRepoRoot, ".prism");
	await writeFile(
		contentRoot,
		"architect/manifest.json",
		`${JSON.stringify(manifest, null, "\t")}\n`
	);

	for (const doc of docs) {
		await writeFile(contentRoot, `architect/${doc}`, `# ${doc}\n`);
		// A prose line keeps each fixture doc from reading as empty to the architect-route content check
		await fs.appendFile(path.join(contentRoot, `architect/${doc}`), "One line of prose.\n", "utf8");
	}
}

function architectMessages(findings: Array<{ check: string; message: string }>): string[] {
	return findings.filter((f) => f.check === "architect-route").map((f) => f.message);
}

test("runDoctor reports an architect doc on disk that no manifest route names", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeArchitectFixture(
			consumerRepoRoot,
			{ ".prism/rules/**": "_toolkit/routed.md" },
			["_toolkit/routed.md", "_toolkit/orphan.md"]
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const messages = architectMessages(report.findings);
		assert.equal(messages.length, 1);
		assert.match(messages[0], /_toolkit\/orphan\.md/);
		assert.doesNotMatch(messages[0], /_toolkit\/routed\.md/);
	});
});

test("runDoctor reports no architect finding when every doc on disk is routed", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeArchitectFixture(
			consumerRepoRoot,
			{ ".prism/rules/**": ["_toolkit/routed.md", "guides/writing.md"] },
			["_toolkit/routed.md", "guides/writing.md"]
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		assert.deepEqual(architectMessages(report.findings), []);
	});
});

test("runDoctor treats the umbrellas key as a list, not a route to dead docs", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeArchitectFixture(
			consumerRepoRoot,
			{
				".prism/rules/**": "_toolkit/routed.md",
				umbrellas: [".prism/rules/*.md", ".prism/custom/rules/*.md"],
			},
			["_toolkit/routed.md"]
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		assert.deepEqual(architectMessages(report.findings), []);
	});
});

test("runDoctor reports a consumer manifest route anchored to nothing", async () => {
	// The catch-all rejection in `pnpm prism:check` is a development gate and
	// never runs in a consumer's repo, where `manifest.json` is the
	// consumer's own file. Without this check a consumer or Atlas can author
	// `**` and every edit in their tree denies unconditionally.
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeArchitectFixture(
			consumerRepoRoot,
			{ "**": "_toolkit/routed.md" },
			["_toolkit/routed.md"]
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const catchAll = report.findings.filter(
			(f) => f.check === "architect-route" && f.severity === "error"
		);
		assert.equal(catchAll.length, 1);
		assert.match(catchAll[0].message, /matches every path/);
		assert.equal(report.healthy, false);
	});
});

test("runDoctor reports a consumer manifest route written as a brace glob", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeArchitectFixture(
			consumerRepoRoot,
			{ "src/**/*.{ts,tsx}": "_toolkit/routed.md" },
			["_toolkit/routed.md"]
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const braces = report.findings.filter(
			(f) => f.check === "architect-route" && f.severity === "error"
		);
		assert.equal(braces.length, 1);
		assert.match(braces[0].message, /brace glob/);
		assert.equal(report.healthy, false);
	});
});

test("runDoctor reports a manifest route naming a doc that is not on disk", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeArchitectFixture(
			consumerRepoRoot,
			{ ".prism/rules/**": ["_toolkit/routed.md", "_toolkit/gone.md"] },
			["_toolkit/routed.md"]
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const messages = architectMessages(report.findings);
		assert.equal(messages.length, 1);
		assert.match(messages[0], /not on disk/);
		assert.match(messages[0], /_toolkit\/gone\.md/);
	});
});

test("runDoctor skips non-Markdown files in the architect tree, so a routing table is not an orphan", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeArchitectFixture(consumerRepoRoot, { ".prism/rules/**": "_toolkit/routed.md" }, [
			"_toolkit/routed.md",
		]);
		await writeFile(
			path.join(consumerRepoRoot, ".prism"),
			"architect/_toolkit/manifest.base.json",
			"{}\n"
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		assert.deepEqual(architectMessages(report.findings), []);
	});
});

test("runDoctor treats a doc routed only by the toolkit base table as reached, not an orphan", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeArchitectFixture(consumerRepoRoot, { ".prism/rules/**": "_toolkit/routed.md" }, [
			"_toolkit/routed.md",
			"_toolkit/base-only.md",
		]);
		await writeFile(
			path.join(consumerRepoRoot, ".prism"),
			"architect/_toolkit/manifest.base.json",
			`${JSON.stringify({ ".prism/templates/**": "_toolkit/base-only.md" })}\n`
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		assert.deepEqual(
			architectMessages(report.findings),
			[],
			"the base table's route counts as routed"
		);
	});
});

test("runDoctor reports a base-table route naming a doc that is not on disk", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeArchitectFixture(consumerRepoRoot, { ".prism/rules/**": "_toolkit/routed.md" }, [
			"_toolkit/routed.md",
		]);
		await writeFile(
			path.join(consumerRepoRoot, ".prism"),
			"architect/_toolkit/manifest.base.json",
			`${JSON.stringify({ ".prism/templates/**": "_toolkit/base-gone.md" })}\n`
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const messages = architectMessages(report.findings);
		assert.equal(messages.length, 1);
		assert.match(messages[0], /not on disk/);
		assert.match(messages[0], /_toolkit\/base-gone\.md/);
	});
});

// --- hook registration ---

function hookFindings(findings: Array<{ check: string; message: string }>): string[] {
	return findings.filter((f) => f.check === "hook-registration").map((f) => f.message);
}

const SETTINGS_WITH_HOOK = {
	hooks: {
		PostToolUse: [
			{
				matcher: "Read",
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

const SETTINGS_WITH_BOTH_HOOKS = {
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
		...SETTINGS_WITH_HOOK.hooks,
	},
};

/** Seeds both runtime entry points on disk, registered together, over a config carrying the given extra fields. */
async function seedGitGatesConsumer(
	consumerRepoRoot: string,
	configExtras: Record<string, unknown>
): Promise<void> {
	await writeFile(consumerRepoRoot, ".claude/hooks/hook.mjs", "// runtime\n");
	await writeFile(consumerRepoRoot, ".claude/hooks/git-gates.mjs", "// runtime\n");
	await writeFile(
		consumerRepoRoot,
		".claude/settings.json",
		`${JSON.stringify(SETTINGS_WITH_BOTH_HOOKS, null, "\t")}\n`
	);
	await writeFile(
		consumerRepoRoot,
		".ai-skills/config.json",
		`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, hosts: ["claude"], ...configExtras }, null, "\t")}\n`
	);
}

test("runDoctor reports a git-gates runtime on disk that settings.json never registers", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".ai-skills/config.json",
			`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, hosts: ["claude"] }, null, "\t")}\n`
		);
		await writeFile(consumerRepoRoot, ".claude/hooks/hook.mjs", "// runtime\n");
		await writeFile(consumerRepoRoot, ".claude/hooks/git-gates.mjs", "// runtime\n");
		await writeFile(
			consumerRepoRoot,
			".claude/settings.json",
			`${JSON.stringify(SETTINGS_WITH_HOOK, null, "\t")}\n`
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const messages = hookFindings(report.findings);
		assert.equal(messages.length, 1);
		assert.match(messages[0], /git-gates\.mjs is present but .claude\/settings\.json registers no hook command/);
	});
});

test("runDoctor reports an approve-guard runtime on disk that settings.json never registers", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".ai-skills/config.json",
			`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, hosts: ["claude"] }, null, "\t")}\n`
		);
		await writeFile(consumerRepoRoot, ".claude/hooks/hook.mjs", "// runtime\n");
		await writeFile(consumerRepoRoot, ".claude/hooks/approve-guard.mjs", "// runtime\n");
		await writeFile(
			consumerRepoRoot,
			".claude/settings.json",
			`${JSON.stringify(SETTINGS_WITH_HOOK, null, "\t")}\n`
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const messages = hookFindings(report.findings);
		assert.equal(messages.length, 1, "the warning replaces the installed-and-registered line");
		assert.match(
			messages[0],
			/approve-guard\.mjs is present but \.claude\/settings\.json registers no hook command/
		);
	});
});

test("runDoctor reports an approve-guard runtime on disk that .codex/hooks.json never registers", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".ai-skills/config.json",
			`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, hosts: ["codex"] }, null, "\t")}\n`
		);
		await writeFile(consumerRepoRoot, ".claude/hooks/hook.mjs", "// runtime\n");
		await writeFile(consumerRepoRoot, ".claude/hooks/approve-guard.mjs", "// runtime\n");
		await writeFile(
			consumerRepoRoot,
			".codex/hooks.json",
			`${JSON.stringify({ hooks: { PreToolUse: [{ matcher: "^(Bash|apply_patch|Edit|Write)$", hooks: [{ type: "command", command: 'node ".claude/hooks/hook.mjs" --tool=codex --event=PreToolUse' }] }] } }, null, "\t")}\n`
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const messages = hookFindings(report.findings);
		assert.equal(messages.length, 1);
		assert.match(messages[0], /approve-guard\.mjs is present but \.codex\/hooks\.json registers no hook command/);
	});
});

for (const gate of ["secrets-gate", "commit-gate", "brief-gate"]) {
	test(`runDoctor reports a ${gate} runtime on disk that settings.json never registers`, async () => {
		await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
			await writeFile(
				consumerRepoRoot,
				".ai-skills/config.json",
				`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, hosts: ["claude"] }, null, "\t")}\n`
			);
			await writeFile(consumerRepoRoot, ".claude/hooks/hook.mjs", "// runtime\n");
			await writeFile(consumerRepoRoot, `.claude/hooks/${gate}.mjs`, "// runtime\n");
			await writeFile(
				consumerRepoRoot,
				".claude/settings.json",
				`${JSON.stringify(SETTINGS_WITH_HOOK, null, "\t")}\n`
			);

			const report = await runDoctor({
				consumerRepoRoot,
				prismSourceRoot,
				npmVersionFetcher: NEVER_FETCH,
			});

			const messages = hookFindings(report.findings);
			assert.equal(messages.length, 1, "the warning replaces the installed-and-registered line");
			assert.match(
				messages[0],
				new RegExp(`${gate}\\.mjs is present but \\.claude/settings\\.json registers no hook command`)
			);
		});
	});

	test(`runDoctor reports a ${gate} runtime on disk that .codex/hooks.json never registers`, async () => {
		await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
			await writeFile(
				consumerRepoRoot,
				".ai-skills/config.json",
				`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, hosts: ["codex"] }, null, "\t")}\n`
			);
			await writeFile(consumerRepoRoot, ".claude/hooks/hook.mjs", "// runtime\n");
			await writeFile(consumerRepoRoot, `.claude/hooks/${gate}.mjs`, "// runtime\n");
			await writeFile(
				consumerRepoRoot,
				".codex/hooks.json",
				`${JSON.stringify({ hooks: { PreToolUse: [{ matcher: "^(Bash|apply_patch|Edit|Write)$", hooks: [{ type: "command", command: 'node ".claude/hooks/hook.mjs" --tool=codex --event=PreToolUse' }] }] } }, null, "\t")}\n`
			);

			const report = await runDoctor({
				consumerRepoRoot,
				prismSourceRoot,
				npmVersionFetcher: NEVER_FETCH,
			});

			const messages = hookFindings(report.findings);
			assert.equal(messages.length, 1, "the warning replaces the installed-and-registered line");
			assert.match(
				messages[0],
				new RegExp(`${gate}\\.mjs is present but \\.codex/hooks\\.json registers no hook command`)
			);
		});
	});
}

test("runDoctor reports an approve-guard registration pointing at a file that is not on disk", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".claude/settings.json",
			`${JSON.stringify(
				{
					hooks: {
						UserPromptSubmit: [
							{
								hooks: [
									{
										type: "command",
										command:
											'node "$CLAUDE_PROJECT_DIR/.claude/hooks/approve-guard.mjs" --tool=claude --event=UserPromptSubmit',
									},
								],
							},
						],
					},
				},
				null,
				"\t"
			)}\n`
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const messages = hookFindings(report.findings);
		assert.equal(messages.length, 1);
		assert.match(messages[0], /approve-guard\.mjs, which is not on disk/);
	});
});

test("runDoctor reports a registration naming a secrets-gate.mjs that is not on disk", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".claude/settings.json",
			`${JSON.stringify(
				{
					hooks: {
						PreToolUse: [
							{
								matcher: "Read|Grep|Bash|PowerShell",
								hooks: [
									{
										type: "command",
										command:
											'node "$CLAUDE_PROJECT_DIR/.claude/hooks/secrets-gate.mjs" --tool=claude --event=PreToolUse',
									},
								],
							},
						],
					},
				},
				null,
				"\t"
			)}\n`
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const messages = hookFindings(report.findings);
		assert.equal(messages.length, 1);
		assert.match(messages[0], /secrets-gate\.mjs, which is not on disk/);
	});
});

test("runDoctor reports a registration naming a commit-gate.mjs that is not on disk", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".claude/settings.json",
			`${JSON.stringify(
				{
					hooks: {
						PreToolUse: [
							{
								matcher: "Bash|PowerShell",
								hooks: [
									{
										type: "command",
										command:
											'node "$CLAUDE_PROJECT_DIR/.claude/hooks/commit-gate.mjs" --tool=claude --event=PreToolUse',
									},
								],
							},
						],
					},
				},
				null,
				"\t"
			)}\n`
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const messages = hookFindings(report.findings);
		assert.equal(messages.length, 1);
		assert.match(messages[0], /commit-gate\.mjs, which is not on disk/);
	});
});

test("runDoctor says the git gates are delivered and off when the config has no hooks block", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await seedGitGatesConsumer(consumerRepoRoot, {});

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const messages = hookFindings(report.findings);
		assert.equal(messages.length, 2, "the reach line and the git-gates line");
		assert.match(messages[1], /Git gates are delivered and off/);
		assert.ok(
			report.findings
				.filter((f) => f.check === "hook-registration")
				.every((f) => f.severity === "info")
		);
	});
});

test("runDoctor reports each git gate's state and the commands the push gate will run", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await seedGitGatesConsumer(consumerRepoRoot, {
			hooks: { commitCleanupPass: true, pushVerification: true },
			commands: { lint: "pnpm lint" },
		});

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const messages = hookFindings(report.findings);
		assert.equal(messages.length, 2);
		assert.match(
			messages[1],
			/Git gates: commit cleanup pass on, push verification on \(lint: pnpm lint, format: unset\)/
		);
	});
});

test("runDoctor warns when push verification is on with no command to run", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await seedGitGatesConsumer(consumerRepoRoot, { hooks: { pushVerification: true } });

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const warning = report.findings.find(
			(f) => f.check === "hook-registration" && f.severity === "warning"
		);
		assert.ok(warning, "the empty push gate is a warning, not an info line");
		assert.match(warning!.message, /can never deny/);
	});
});

/** The `config` warnings `runDoctor` raises about the `commands` block. */
function commandsWarnings(findings: Array<{ check: string; severity: string; message: string }>) {
	return findings.filter(
		(f) => f.check === "config" && f.severity === "warning" && /commands/.test(f.message)
	);
}

test("runDoctor warns when no commands slot is set, and the report stays healthy", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		assert.equal(report.healthy, true);
		assert.equal(commandsWarnings(report.findings).length, 1);
		assert.match(commandsWarnings(report.findings)[0].message, /verify stage will check nothing/);

		const rendered = formatDoctorReport(report);
		const warnLines = rendered.split("\n").filter((line) => line.startsWith("[WARN]"));
		assert.equal(warnLines.filter((line) => line.includes("commands")).length, 1);
		assert.doesNotMatch(rendered, /No issues found\./);
		assert.match(rendered, /prism doctor: healthy\./);
	});
});

test("runDoctor warns when every commands slot is empty or blank", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".ai-skills/config.json",
			`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, commands: { test: "", lint: "   " } }, null, "\t")}\n`
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		assert.equal(commandsWarnings(report.findings).length, 1);
	});
});

test("runDoctor still warns when the filled commands.patterns is the only slot set", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".ai-skills/config.json",
			`${JSON.stringify(
				{
					...CONSUMER_CONFIG_JSON,
					hooks: { pushVerification: false },
					commands: { patterns: "node .claude/hooks/patterns/ratchet.mjs" },
				},
				null,
				"\t"
			)}\n`
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		assert.deepEqual(
			commandsWarnings(report.findings).map((f) => f.message),
			[
				"no commands slot is set in .ai-skills/config.json — the verify stage will check nothing. Set commands.typecheck, test, lint, format, or build.",
			]
		);
	});
});

test("runDoctor raises no commands warning when commands.test is set beside commands.patterns", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".ai-skills/config.json",
			`${JSON.stringify(
				{
					...CONSUMER_CONFIG_JSON,
					hooks: { pushVerification: false },
					commands: { test: "pnpm run test", patterns: "node .claude/hooks/patterns/ratchet.mjs" },
				},
				null,
				"\t"
			)}\n`
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		assert.deepEqual(commandsWarnings(report.findings), []);
	});
});

test("runDoctor raises no commands warning once one slot is set", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".ai-skills/config.json",
			`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, commands: { test: "pnpm run test" } }, null, "\t")}\n`
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		assert.deepEqual(commandsWarnings(report.findings), []);
	});
});

test("runDoctor prints only the push-gate warning when push verification is on with no commands", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await seedGitGatesConsumer(consumerRepoRoot, { hooks: { pushVerification: true } });

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const warnings = report.findings.filter((f) => f.severity === "warning");
		assert.equal(warnings.length, 1);
		assert.equal(warnings[0].check, "hook-registration");
		assert.match(warnings[0].message, /can never deny/);
	});
});

test("runDoctor raises no commands warning when the config is absent or does not parse", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await fs.rm(path.join(consumerRepoRoot, ".ai-skills", "config.json"), { force: true });
		const absent = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});
		assert.deepEqual(commandsWarnings(absent.findings), []);

		await writeFile(consumerRepoRoot, ".ai-skills/config.json", "{ not json");
		const unparseable = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});
		assert.deepEqual(commandsWarnings(unparseable.findings), []);
	});
});

test("runDoctor reports a hook runtime on disk that settings.json never registers", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".ai-skills/config.json",
			`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, hosts: ["claude"] }, null, "\t")}\n`
		);
		await writeFile(consumerRepoRoot, ".claude/hooks/hook.mjs", "// runtime\n");
		await writeFile(consumerRepoRoot, ".claude/settings.json", `${JSON.stringify({}, null, "\t")}\n`);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const messages = hookFindings(report.findings);
		assert.equal(messages.length, 1);
		assert.match(messages[0], /registers no hook command/);
	});
});

test("runDoctor reports a hook runtime on disk that .codex/hooks.json never registers", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".ai-skills/config.json",
			`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, hosts: ["codex"] }, null, "\t")}\n`
		);
		await writeFile(consumerRepoRoot, ".claude/hooks/hook.mjs", "// runtime\n");
		await writeFile(consumerRepoRoot, ".codex/hooks.json", `${JSON.stringify({}, null, "\t")}\n`);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const messages = hookFindings(report.findings);
		assert.equal(messages.length, 1);
		assert.match(messages[0], /registers no hook command/);
		assert.match(messages[0], /Codex/);
	});
});

test("runDoctor reports a hook registration pointing at a file that is not on disk", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".claude/settings.json",
			`${JSON.stringify(SETTINGS_WITH_HOOK, null, "\t")}\n`
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const messages = hookFindings(report.findings);
		assert.equal(messages.length, 1);
		assert.match(messages[0], /which is not on disk/);
	});
});

test("runDoctor keeps Windows path separators in a dead hook registration it reports", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		const windowsSettings = {
			hooks: {
				PostToolUse: [
					{
						matcher: "Read",
						hooks: [
							{
								type: "command",
								command: 'node "$CLAUDE_PROJECT_DIR\\.claude\\hooks\\hook.mjs" --tool=claude',
							},
						],
					},
				],
			},
		};

		await writeFile(
			consumerRepoRoot,
			".claude/settings.json",
			`${JSON.stringify(windowsSettings, null, "\t")}\n`
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const messages = hookFindings(report.findings);
		assert.equal(messages.length, 1);
		assert.match(messages[0], /\.claude/);
		assert.doesNotMatch(messages[0], /claudehooks/);
		assert.doesNotMatch(
			messages[0],
			/\\\\/,
			"the path is reported as the consumer typed it, not with the JSON escapes still in"
		);
	});
});

test("runDoctor reports a settings.json that is not valid JSON", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".ai-skills/config.json",
			`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, hosts: ["claude"] }, null, "\t")}\n`
		);
		await writeFile(consumerRepoRoot, ".claude/hooks/hook.mjs", "// runtime\n");
		await writeFile(consumerRepoRoot, ".claude/settings.json", "{ not json\n");

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const messages = hookFindings(report.findings);
		assert.equal(messages.length, 1);
		assert.match(messages[0], /not valid JSON/);
	});
});

test("runDoctor reports a .codex/hooks.json that is not valid JSON", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".ai-skills/config.json",
			`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, hosts: ["codex"] }, null, "\t")}\n`
		);
		await writeFile(consumerRepoRoot, ".claude/hooks/hook.mjs", "// runtime\n");
		await writeFile(consumerRepoRoot, ".codex/hooks.json", "{ not json\n");

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const messages = hookFindings(report.findings);
		assert.equal(messages.length, 1);
		assert.match(messages[0], /\.codex\/hooks\.json is not valid JSON/);
	});
});

test("runDoctor's settings.json parse failure does not suppress Codex's own findings", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".ai-skills/config.json",
			`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, hosts: ["claude", "codex"] }, null, "\t")}\n`
		);
		await writeFile(consumerRepoRoot, ".claude/hooks/hook.mjs", "// runtime\n");
		await writeFile(consumerRepoRoot, ".claude/settings.json", "{ not json\n");
		await writeFile(
			consumerRepoRoot,
			".codex/hooks.json",
			`${JSON.stringify({ hooks: { PreToolUse: [{ matcher: "^(Bash|apply_patch|Edit|Write)$", hooks: [{ type: "command", command: 'node ".claude/hooks/hook.mjs" --tool=codex --event=PreToolUse' }] }] } }, null, "\t")}\n`
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const hookFindingsList = report.findings.filter((f) => f.check === "hook-registration");
		const parseError = hookFindingsList.find((f) => /\.claude\/settings\.json is not valid JSON/.test(f.message));
		const codexReach = hookFindingsList.find((f) => /installed and registered for Codex/.test(f.message));
		assert.ok(parseError, "the unreadable Claude file still reports its own parse error");
		assert.ok(
			codexReach,
			"Codex's own, readable registration is unaffected by Claude's file failing to parse"
		);
	});
});

test("runDoctor reports hook reach, not a problem, when the runtime and its registration agree", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".ai-skills/config.json",
			`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, hosts: ["claude"] }, null, "\t")}\n`
		);
		await writeFile(consumerRepoRoot, ".claude/hooks/hook.mjs", "// runtime\n");
		await writeFile(
			consumerRepoRoot,
			".claude/settings.json",
			`${JSON.stringify(SETTINGS_WITH_HOOK, null, "\t")}\n`
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const messages = hookFindings(report.findings);
		assert.equal(messages.length, 1);
		assert.match(messages[0], /installed and registered for Claude Code/);
		assert.equal(report.findings.find((f) => f.check === "hook-registration")?.severity, "info");
	});
});

test("runDoctor reports codex hook reach, not a problem, when the runtime and its registration agree", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".ai-skills/config.json",
			`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, hosts: ["codex"] }, null, "\t")}\n`
		);
		await writeFile(consumerRepoRoot, ".claude/hooks/hook.mjs", "// runtime\n");
		await writeFile(
			consumerRepoRoot,
			".codex/hooks.json",
			`${JSON.stringify({ hooks: { PreToolUse: [{ matcher: "^(Bash|apply_patch|Edit|Write)$", hooks: [{ type: "command", command: 'node ".claude/hooks/hook.mjs" --tool=codex --event=PreToolUse' }] }] } }, null, "\t")}\n`
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const messages = hookFindings(report.findings);
		assert.equal(messages.length, 1);
		assert.match(messages[0], /installed and registered for Codex/);
		assert.equal(report.findings.find((f) => f.check === "hook-registration")?.severity, "info");
	});
});

test("runDoctor omits the hook reach line when the runtime is present but unregistered", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".ai-skills/config.json",
			`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, hosts: ["claude"] }, null, "\t")}\n`
		);
		await writeFile(consumerRepoRoot, ".claude/hooks/hook.mjs", "// runtime\n");
		await writeFile(consumerRepoRoot, ".claude/settings.json", `${JSON.stringify({}, null, "\t")}\n`);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const hookFindingsList = report.findings.filter((f) => f.check === "hook-registration");
		assert.equal(hookFindingsList.length, 1);
		assert.equal(hookFindingsList[0].severity, "warning");
		assert.equal(hookFindingsList.filter((f) => f.severity === "info").length, 0);
	});
});

test("runDoctor reports the prose fallback, not a problem, on a repo whose hosts have no hook host", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".ai-skills/config.json",
			`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, hosts: ["cursor"] }, null, "\t")}\n`
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const messages = hookFindings(report.findings);
		assert.equal(messages.length, 1);
		assert.match(messages[0], /not delivered on this repo's hosts/);
		assert.match(messages[0], /cursor/);
		assert.equal(report.findings.find((f) => f.check === "hook-registration")?.severity, "info");
	});
});

test("runDoctor reports no hook warning on a Cursor-only repo that carries the runtime files", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".ai-skills/config.json",
			`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, hosts: ["cursor"] }, null, "\t")}\n`
		);
		await writeFile(
			consumerRepoRoot,
			".claude/hooks/hook.mjs",
			"// @prism-hook-runtime\nexport const label = \"delivered\";\n"
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const hookFindingsList = report.findings.filter((f) => f.check === "hook-registration");
		assert.equal(hookFindingsList.length, 1);
		assert.equal(hookFindingsList[0].severity, "info");
		assert.match(hookFindingsList[0].message, /not delivered on this repo's hosts/);
	});
});

test("runDoctor warns that the runtime is inert when Codex is declared but nothing registers it", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".ai-skills/config.json",
			`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, hosts: ["codex"] }, null, "\t")}\n`
		);
		await writeFile(
			consumerRepoRoot,
			".claude/hooks/hook.mjs",
			"// @prism-hook-runtime\nexport const label = \"delivered\";\n"
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const messages = hookFindings(report.findings);
		assert.equal(messages.length, 1);
		assert.match(messages[0], /run npx @huntermcgrew\/prism update/);
		assert.equal(report.findings.find((f) => f.check === "hook-registration")?.severity, "warning");
	});
});

test("runDoctor warns when hosts exclude Claude Code but PRISM's registration is still in settings", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".ai-skills/config.json",
			`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, hosts: ["codex"] }, null, "\t")}\n`
		);
		await writeFile(
			consumerRepoRoot,
			".claude/settings.json",
			`${JSON.stringify(SETTINGS_WITH_HOOK, null, "\t")}\n`
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		// No runtime file is on disk, so the registration is both stale (claude
		// is no longer in hosts) and dead (the command it names does not exist)
		// — the dead-registration check runs unconditionally alongside the
		// stale-registration one, so both are real, independent findings here.
		const hookFindingsList = report.findings.filter((f) => f.check === "hook-registration");
		const staleRegistration = hookFindingsList.find((f) => /registration in \.claude\/settings\.json is/.test(f.message));
		const deadRegistration = hookFindingsList.find((f) => /which is not on disk/.test(f.message));
		assert.ok(staleRegistration, "the stale claude registration is reported");
		assert.equal(staleRegistration!.severity, "warning");
		assert.ok(deadRegistration, "the same registration is also dead — nothing on disk backs it");
		assert.equal(hookFindingsList.length, 2, "exactly these two findings, nothing else");
	});
});

test("runDoctor ignores a consumer's own hook entry when deciding whether PRISM's registration is stale", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".ai-skills/config.json",
			`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, hosts: ["codex"] }, null, "\t")}\n`
		);
		const consumerOwnSettings = {
			hooks: {
				PostToolUse: [
					{
						matcher: "Write",
						hooks: [{ type: "command", command: "./scripts/consumer-audit.sh" }],
					},
				],
			},
		};
		await writeFile(
			consumerRepoRoot,
			".claude/settings.json",
			`${JSON.stringify(consumerOwnSettings, null, "\t")}\n`
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const hookFindingsList = report.findings.filter((f) => f.check === "hook-registration");
		assert.equal(
			hookFindingsList.filter((f) => f.severity === "warning").length,
			0,
			"a consumer's own hook entry is not PRISM's, so it does not read as a stale delivery"
		);
	});
});

test("runDoctor warns on a dead registration even when hosts excludes Claude Code", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".ai-skills/config.json",
			`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, hosts: ["codex"] }, null, "\t")}\n`
		);
		// A hand-edited command that mentions the runtime path but no longer
		// matches PRISM_HOOK_COMMAND_PATTERN — update.ts's removal branch does
		// not claim it, so it survives dropping claude from hosts while the
		// runtime file it points at is gone.
		const handEditedRegistration = {
			hooks: {
				PostToolUse: [
					{
						matcher: "Read",
						hooks: [
							{
								type: "command",
								command: "bash -c 'my-lint && node .claude/hooks/hook.mjs --tool=claude'",
							},
						],
					},
				],
			},
		};
		await writeFile(
			consumerRepoRoot,
			".claude/settings.json",
			`${JSON.stringify(handEditedRegistration, null, "\t")}\n`
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const hookFindingsList = report.findings.filter((f) => f.check === "hook-registration");
		const deadRegistration = hookFindingsList.find((f) => /which is not on disk/.test(f.message));
		assert.ok(
			deadRegistration,
			"a registration pointing at a missing file is wrong on every host mix, not only when claude is in hosts"
		);
		assert.equal(deadRegistration!.severity, "warning");
	});
});

test("runDoctor reports a dead registration and an inert runtime together — neither suppresses the other", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".ai-skills/config.json",
			`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, hosts: ["claude"] }, null, "\t")}\n`
		);
		// The runtime is on disk but not registered anywhere — this should
		// warn on its own. A second, unrelated registration entry names a
		// hook.mjs path that is not on disk — a dead registration unrelated to
		// the inert runtime. Both are real, independent findings.
		await writeFile(consumerRepoRoot, ".claude/hooks/hook.mjs", "// runtime\n");
		const unrelatedStaleRegistration = {
			hooks: {
				PostToolUse: [
					{
						matcher: "Read",
						hooks: [
							{
								type: "command",
								command: "node .claude/hooks/old-hook.mjs --tool=claude",
							},
						],
					},
				],
			},
		};
		await writeFile(
			consumerRepoRoot,
			".claude/settings.json",
			`${JSON.stringify(unrelatedStaleRegistration, null, "\t")}\n`
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const hookFindingsList = report.findings.filter((f) => f.check === "hook-registration");
		const deadRegistration = hookFindingsList.find((f) => /which is not on disk/.test(f.message));
		const inertRuntime = hookFindingsList.find((f) => /registers no hook command/.test(f.message));
		assert.ok(deadRegistration, "the dead registration on old-hook.mjs is reported");
		assert.ok(
			inertRuntime,
			"the inert runtime is also reported — the dead-registration finding must not suppress it"
		);
		assert.equal(hookFindingsList.length, 2, "exactly these two findings, nothing else");
	});
});

test("runDoctor reports a stale registration for one host and a healthy reach for another — neither suppresses the other", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".ai-skills/config.json",
			`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, hosts: ["claude"] }, null, "\t")}\n`
		);
		// A healthy, fully-registered Claude delivery — this host's own
		// findings should always run unconditionally, regardless of what the
		// per-host stale-registration checks push for the other host.
		await writeFile(consumerRepoRoot, ".claude/hooks/hook.mjs", "// runtime\n");
		await writeFile(
			consumerRepoRoot,
			".claude/settings.json",
			`${JSON.stringify(SETTINGS_WITH_HOOK, null, "\t")}\n`
		);
		// A leftover Codex registration from before `codex` was dropped from
		// `hosts` — this is what used to short-circuit the whole function.
		await writeFile(
			consumerRepoRoot,
			".codex/hooks.json",
			`${JSON.stringify({ hooks: { PreToolUse: [{ matcher: "^(Bash|apply_patch|Edit|Write)$", hooks: [{ type: "command", command: 'node ".claude/hooks/hook.mjs" --tool=codex --event=PreToolUse' }] }] } }, null, "\t")}\n`
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const hookFindingsList = report.findings.filter((f) => f.check === "hook-registration");
		const codexStale = hookFindingsList.find((f) => /hosts does not list "codex"/.test(f.message));
		const claudeReach = hookFindingsList.find((f) => /installed and registered for Claude Code/.test(f.message));
		assert.ok(codexStale, "the leftover Codex registration is reported");
		assert.ok(
			claudeReach,
			"Claude's own healthy-reach finding must still run — the Codex stale-registration finding must not suppress it"
		);
	});
});

test("runDoctor reports a stale registration for one host and a dead registration for the other — neither suppresses the other", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".ai-skills/config.json",
			`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, hosts: ["claude"] }, null, "\t")}\n`
		);
		// Claude is registered, but the runtime it points at is not on disk —
		// a genuinely broken Claude hook, independent of the Codex host below.
		await writeFile(
			consumerRepoRoot,
			".claude/settings.json",
			`${JSON.stringify(SETTINGS_WITH_HOOK, null, "\t")}\n`
		);
		// A leftover Codex registration from before `codex` was dropped from
		// `hosts` — this is what used to short-circuit the whole function
		// before the dead-registration loop below ever ran.
		await writeFile(
			consumerRepoRoot,
			".codex/hooks.json",
			`${JSON.stringify({ hooks: { PreToolUse: [{ matcher: "^(Bash|apply_patch|Edit|Write)$", hooks: [{ type: "command", command: 'node ".claude/hooks/hook.mjs" --tool=codex --event=PreToolUse' }] }] } }, null, "\t")}\n`
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const hookFindingsList = report.findings.filter((f) => f.check === "hook-registration");
		const codexStale = hookFindingsList.find((f) => /hosts does not list "codex"/.test(f.message));
		const deadRegistration = hookFindingsList.find((f) => /which is not on disk/.test(f.message));
		assert.ok(codexStale, "the leftover Codex registration is reported");
		assert.ok(
			deadRegistration,
			"the dead Claude registration is also reported — a consumer with a genuinely broken Claude hook must not be told only about the unrelated Codex message"
		);
	});
});

test("runDoctor does not credit Claude Code with a hook.mjs registration that only Codex's file carries", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".ai-skills/config.json",
			`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, hosts: ["claude", "codex"] }, null, "\t")}\n`
		);
		await writeFile(consumerRepoRoot, ".claude/hooks/hook.mjs", "// runtime\n");
		await writeFile(consumerRepoRoot, ".claude/hooks/git-gates.mjs", "// runtime\n");
		// Claude's own file registers only git-gates.mjs — hook.mjs is not
		// registered for Claude at all, even though the shared pattern also
		// matches git-gates.mjs commands and the merged cross-host set carries
		// hook.mjs from Codex's file below.
		await writeFile(
			consumerRepoRoot,
			".claude/settings.json",
			`${JSON.stringify(
				{
					hooks: {
						PreToolUse: [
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
					},
				},
				null,
				"\t"
			)}\n`
		);
		// Codex also registers git-gates.mjs of its own, so the reach
		// assertion below tests only the cross-host leak this test is named
		// for — an unregistered Codex git-gates.mjs would separately withhold
		// the reach line per the "runDoctor withholds the Codex reach line
		// when Codex's git gates are inert" test.
		await writeFile(
			consumerRepoRoot,
			".codex/hooks.json",
			`${JSON.stringify(
				{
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
							{
								matcher: "^Bash$",
								hooks: [
									{
										type: "command",
										command: 'node ".claude/hooks/git-gates.mjs" --tool=codex --event=PreToolUse',
									},
								],
							},
						],
					},
				},
				null,
				"\t"
			)}\n`
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const hookFindingsList = report.findings.filter((f) => f.check === "hook-registration");
		const falseClaudeReach = hookFindingsList.find((f) =>
			/installed and registered for Claude Code/.test(f.message)
		);
		const claudeHookInert = hookFindingsList.find((f) =>
			/hook\.mjs is present but \.claude\/settings\.json registers no hook command/.test(f.message)
		);
		const codexReach = hookFindingsList.find((f) => /installed and registered for Codex/.test(f.message));
		assert.equal(
			falseClaudeReach,
			undefined,
			"Claude's own file never names hook.mjs, so the write gate does not actually fire for Claude"
		);
		assert.ok(claudeHookInert, "hook.mjs is inert for Claude even though git-gates.mjs is registered");
		assert.ok(codexReach, "Codex's own file does register hook.mjs, so its reach line still fires");
	});
});

test("runDoctor does not credit Codex with a hook.mjs registration when its own file names only git-gates.mjs", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".ai-skills/config.json",
			`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, hosts: ["codex"] }, null, "\t")}\n`
		);
		await writeFile(consumerRepoRoot, ".claude/hooks/hook.mjs", "// runtime\n");
		await writeFile(
			consumerRepoRoot,
			".codex/hooks.json",
			`${JSON.stringify(
				{
					hooks: {
						PreToolUse: [
							{
								matcher: "^(Bash|apply_patch|Edit|Write)$",
								hooks: [
									{
										type: "command",
										command:
											'node ".claude/hooks/git-gates.mjs" --tool=codex --event=PreToolUse',
									},
								],
							},
						],
					},
				},
				null,
				"\t"
			)}\n`
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const hookFindingsList = report.findings.filter((f) => f.check === "hook-registration");
		const falseCodexReach = hookFindingsList.find((f) => /installed and registered for Codex/.test(f.message));
		const codexHookInert = hookFindingsList.find((f) =>
			/hook\.mjs is present but \.codex\/hooks\.json registers no hook command/.test(f.message)
		);
		assert.equal(
			falseCodexReach,
			undefined,
			"Codex's own file names git-gates.mjs, not hook.mjs, so the write gate does not actually fire"
		);
		assert.ok(codexHookInert, "hook.mjs is inert for Codex even though git-gates.mjs is registered");
	});
});

test("runDoctor withholds the Codex reach line when Codex's git gates are inert", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".ai-skills/config.json",
			`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, hosts: ["codex"] }, null, "\t")}\n`
		);
		await writeFile(consumerRepoRoot, ".claude/hooks/hook.mjs", "// runtime\n");
		await writeFile(consumerRepoRoot, ".claude/hooks/git-gates.mjs", "// runtime\n");
		// Codex's own file registers only hook.mjs — git-gates.mjs is present
		// on disk but never named, so the reach line's clean-bill claim would
		// be wrong exactly the way it already was for the Claude arm.
		await writeFile(
			consumerRepoRoot,
			".codex/hooks.json",
			`${JSON.stringify({ hooks: { PreToolUse: [{ matcher: "^(Bash|apply_patch|Edit|Write)$", hooks: [{ type: "command", command: 'node ".claude/hooks/hook.mjs" --tool=codex --event=PreToolUse' }] }] } }, null, "\t")}\n`
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const messages = hookFindings(report.findings);
		assert.equal(
			messages.length,
			0,
			"no Codex git-gates message exists yet (issue-488 B4), so withholding the reach line leaves nothing to report"
		);
	});
});

test("runDoctor treats an unreadable config as declaring every host", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await fs.rm(path.join(consumerRepoRoot, ".ai-skills", "config.json"), { force: true });
		await writeFile(consumerRepoRoot, ".claude/hooks/hook.mjs", "// runtime\n");
		await writeFile(
			consumerRepoRoot,
			".claude/settings.json",
			`${JSON.stringify(SETTINGS_WITH_HOOK, null, "\t")}\n`
		);
		await writeFile(
			consumerRepoRoot,
			".codex/hooks.json",
			`${JSON.stringify({ hooks: { PreToolUse: [{ matcher: "^(Bash|apply_patch|Edit|Write)$", hooks: [{ type: "command", command: 'node ".claude/hooks/hook.mjs" --tool=codex --event=PreToolUse' }] }] } }, null, "\t")}\n`
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const hookFindingsList = report.findings.filter((f) => f.check === "hook-registration");
		assert.equal(
			hookFindingsList.filter((f) => f.severity === "info").length,
			2,
			"an unreadable config resolves to every host, so both claude and codex reach fire"
		);
		assert.equal(
			hookFindingsList.filter((f) => f.severity === "warning").length,
			0,
			"the stale-delivery warning does not fire when the config could not be read"
		);
	});
});

test("formatDoctorReport still prints No issues found. alongside an info-only finding", async () => {
	const report = {
		findings: [
			{
				check: "hook-registration" as const,
				severity: "info" as const,
				message: "The hook runtime is installed and registered.",
			},
		],
		syncState: { manifest: null },
		version: { installed: "1.0.0", latest: null, outOfDate: false },
		healthy: true,
	};

	const rendered = formatDoctorReport(report);
	assert.match(rendered, /No issues found\./);
	assert.match(rendered, /\[INFO\] hook-registration:/);
});

test("runDoctor stays silent when a repo has neither a hook runtime nor a registration — the check reports each half against the other, so their joint absence is outside what it can see", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".ai-skills/config.json",
			`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, hosts: ["claude"] }, null, "\t")}\n`
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		assert.deepEqual(hookFindings(report.findings), []);
	});
});

// --- git hooks install state ---

const MARKED_SHIM = "#!/bin/sh\n# @prism-hook-runtime: PRISM git hook shim.\n";

/** Writes PRISM's marked shim with the mode git needs to run it, unless `mode` says otherwise. */
async function writeMarkedShim(root: string, name: string, mode = 0o755): Promise<void> {
	await writeFile(root, `.githooks/${name}`, MARKED_SHIM);
	await fs.chmod(path.join(root, ".githooks", name), mode);
}

/**
 * Runs `body` with git config isolated from the developer's own — the doctor
 * check reads `core.hooksPath` through `process.env`, so a machine-wide hooks
 * path would otherwise leak into the finding under test.
 */
async function withIsolatedGitConfig(
	consumerRepoRoot: string,
	body: () => Promise<void>
): Promise<void> {
	const saved = { ...process.env };
	try {
		for (const key of Object.keys(process.env)) {
			if (key.startsWith("GIT_")) {
				delete process.env[key];
			}
		}
		const emptyConfig = path.join(consumerRepoRoot, ".git", "empty-gitconfig");
		await fs.writeFile(emptyConfig, "");
		process.env.GIT_CONFIG_NOSYSTEM = "1";
		process.env.GIT_CONFIG_GLOBAL = emptyConfig;

		await body();
	} finally {
		for (const key of Object.keys(process.env)) {
			delete process.env[key];
		}
		Object.assign(process.env, saved);
	}
}

function gitHooksFindings(
	findings: Array<{ check: string; severity: string; message: string }>
): Array<{ severity: string; message: string }> {
	return findings.filter(
		(f) =>
			f.check === "hook-registration" &&
			/git hooks|core\.hooksPath/i.test(f.message)
	);
}

async function doctorGitHooks(roots: { prismSourceRoot: string; consumerRepoRoot: string }) {
	const report = await runDoctor({
		consumerRepoRoot: roots.consumerRepoRoot,
		prismSourceRoot: roots.prismSourceRoot,
		npmVersionFetcher: NEVER_FETCH,
	});

	return { report, findings: gitHooksFindings(report.findings) };
}

function setHooksPath(consumerRepoRoot: string, value: string): void {
	execFileSync("git", ["config", "--local", "core.hooksPath", value], {
		cwd: consumerRepoRoot,
		stdio: "ignore",
	});
}

test("runDoctor reports no git hooks finding when PRISM's shim is not in .githooks", async () => {
	await withTempRoots(async (roots) => {
		await withIsolatedGitConfig(roots.consumerRepoRoot, async () => {
			assert.deepEqual((await doctorGitHooks(roots)).findings, []);

			await writeFile(roots.consumerRepoRoot, ".githooks/pre-commit", "#!/bin/sh\necho mine\n");
			assert.deepEqual(
				(await doctorGitHooks(roots)).findings,
				[],
				"a consumer's own .githooks/pre-commit is not PRISM's to report on"
			);
		});
	});
});

test("runDoctor reports an info when the git hooks are installed", async () => {
	await withTempRoots(async (roots) => {
		await withIsolatedGitConfig(roots.consumerRepoRoot, async () => {
			await writeMarkedShim(roots.consumerRepoRoot, "pre-commit");
			setHooksPath(roots.consumerRepoRoot, ".githooks");

			const { findings } = await doctorGitHooks(roots);

			assert.equal(findings.length, 1);
			assert.equal(findings[0].severity, "info");
			assert.match(findings[0].message, /^Git hooks are installed \(core\.hooksPath → \.githooks\)\./);
		});
	});
});

test("runDoctor reports an info naming the value when a foreign hooks path is in force", async () => {
	await withTempRoots(async (roots) => {
		await withIsolatedGitConfig(roots.consumerRepoRoot, async () => {
			await writeMarkedShim(roots.consumerRepoRoot, "pre-commit");
			setHooksPath(roots.consumerRepoRoot, ".husky");

			const { findings } = await doctorGitHooks(roots);

			assert.equal(findings.length, 1);
			assert.equal(findings[0].severity, "info");
			assert.equal(
				findings[0].message,
				"PRISM's git hooks are not active: the local core.hooksPath is '.husky'. Compose them with your hooks by hand."
			);
		});
	});
});

test("runDoctor reports an info, not a warning, when hooks in .git/hooks would be displaced", async () => {
	await withTempRoots(async (roots) => {
		await withIsolatedGitConfig(roots.consumerRepoRoot, async () => {
			await writeMarkedShim(roots.consumerRepoRoot, "pre-commit");
			await writeFile(roots.consumerRepoRoot, ".git/hooks/pre-commit", "#!/bin/sh\nexit 0\n");

			const { findings } = await doctorGitHooks(roots);

			assert.equal(findings.length, 1);
			assert.equal(findings[0].severity, "info");
			assert.match(
				findings[0].message,
				/^PRISM's git hooks are not active: \.git\/hooks holds pre-commit, which git stops running once core\.hooksPath is set\./
			);
		});
	});
});

test(
	"runDoctor warns when an installed shim has lost its executable bit",
	{ skip: process.platform === "win32" && "Windows has no executable bit" },
	async () => {
		await withTempRoots(async (roots) => {
			await withIsolatedGitConfig(roots.consumerRepoRoot, async () => {
				await writeMarkedShim(roots.consumerRepoRoot, "pre-commit");
				await writeMarkedShim(roots.consumerRepoRoot, "pre-push", 0o644);
				setHooksPath(roots.consumerRepoRoot, ".githooks");

				const { findings } = await doctorGitHooks(roots);

				assert.equal(findings.length, 1);
				assert.equal(findings[0].severity, "warning");
				assert.match(
					findings[0].message,
					/git skips a hook file without the executable bit: \.githooks\/pre-push\. Run npx @huntermcgrew\/prism update/
				);

				await fs.chmod(path.join(roots.consumerRepoRoot, ".githooks", "pre-push"), 0o755);
				assert.match((await doctorGitHooks(roots)).findings[0].message, /^Git hooks are installed/);
			});
		});
	}
);

test("runDoctor warns that delivered git hooks are not installed, then stops once the installer runs", async () => {
	await withTempRoots(async (roots) => {
		await withIsolatedGitConfig(roots.consumerRepoRoot, async () => {
			await writeMarkedShim(roots.consumerRepoRoot, "pre-commit");

			const before = await doctorGitHooks(roots);

			assert.equal(before.findings.length, 1);
			assert.equal(before.findings[0].severity, "warning");
			assert.match(before.findings[0].message, /not installed in this clone/);
			assert.match(before.findings[0].message, /npx @huntermcgrew\/prism hooks install/);
			assert.match(before.findings[0].message, /node \.claude\/hooks\/git-hooks\/install\.mjs/);
			assert.equal(before.report.healthy, true, "a warning leaves doctor's exit code alone");

			installGitHooks(roots.consumerRepoRoot);

			const after = await doctorGitHooks(roots);
			assert.equal(
				after.findings.some((f) => f.severity === "warning"),
				false
			);
			assert.match(after.findings[0].message, /^Git hooks are installed/);
		});
	});
});

test("runDoctor says the gitHooks commands are unset only when both are", async () => {
	await withTempRoots(async (roots) => {
		await withIsolatedGitConfig(roots.consumerRepoRoot, async () => {
			await writeMarkedShim(roots.consumerRepoRoot, "pre-commit");

			const bothUnset = await doctorGitHooks(roots);
			assert.match(
				bothUnset.findings[0].message,
				/gitHooks\.preCommit\.command and gitHooks\.prePush\.command are unset/
			);

			await writeFile(
				roots.consumerRepoRoot,
				".ai-skills/config.json",
				JSON.stringify({
					...CONSUMER_CONFIG_JSON,
					gitHooks: { prePush: { command: "eslint {files}", globs: ["**/*.ts"] } },
				})
			);
			const oneSet = await doctorGitHooks(roots);
			assert.doesNotMatch(oneSet.findings[0].message, /are unset/);
		});
	});
});

// --- host-output check ---

test("runDoctor warns when a host the config excludes still has PRISM's output on disk", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".ai-skills/config.json",
			`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, hosts: ["codex"] }, null, "\t")}\n`
		);
		await writeFile(
			consumerRepoRoot,
			".ai-skills/definitions/paths.json",
			`${JSON.stringify(CONSUMER_PATHS_JSON, null, "\t")}\n`
		);
		await writeFile(
			consumerRepoRoot,
			".claude/skills/prism-sample/SKILL.md",
			"# Sample\n"
		);
		await writeFile(
			consumerRepoRoot,
			".claude/skills/prism-sample/.ai-skill-generated",
			""
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const hostOutputFindings = report.findings.filter((f) => f.check === "host-output");
		assert.equal(hostOutputFindings.length, 1);
		assert.equal(hostOutputFindings[0].severity, "warning");
		assert.match(hostOutputFindings[0].message, /"claude"/);
	});
});

test("runDoctor reports no host-output finding when the tree matches the declared hosts", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".ai-skills/config.json",
			`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, hosts: ["codex"] }, null, "\t")}\n`
		);
		await writeFile(
			consumerRepoRoot,
			".ai-skills/definitions/paths.json",
			`${JSON.stringify(CONSUMER_PATHS_JSON, null, "\t")}\n`
		);
		// No output under .claude/ or .cursor/ — only the declared host, codex,
		// has anything on disk.
		await writeFile(
			consumerRepoRoot,
			".agents/skills/prism-sample/SKILL.md",
			"# Sample\n"
		);
		await writeFile(
			consumerRepoRoot,
			".agents/skills/prism-sample/.ai-skill-generated",
			""
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		assert.deepEqual(
			report.findings.filter((f) => f.check === "host-output"),
			[]
		);
	});
});

test("runDoctor reports no host-output finding when the config declares no hosts", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".ai-skills/definitions/paths.json",
			`${JSON.stringify(CONSUMER_PATHS_JSON, null, "\t")}\n`
		);
		// Output under every host's root — legitimate when hosts is absent, since
		// the resolver's default is every host.
		for (const skillsRoot of [".claude/skills", ".agents/skills", ".cursor/skills"]) {
			await writeFile(consumerRepoRoot, `${skillsRoot}/prism-sample/SKILL.md`, "# Sample\n");
			await writeFile(consumerRepoRoot, `${skillsRoot}/prism-sample/.ai-skill-generated`, "");
		}

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		assert.deepEqual(
			report.findings.filter((f) => f.check === "host-output"),
			[]
		);
	});
});

// --- codex-doc-limit check (PRISM-519) ---

/**
 * Runs doctor against a repo whose `AGENTS.md` is `agentsMd` (a string, or
 * that many bytes of filler), returning the report and its `codex-doc-limit` findings. The repo has a sync
 * manifest (has adopted) unless `adopted` is false.
 */
async function runCodexDocLimitDoctor(
	roots: { prismSourceRoot: string; consumerRepoRoot: string },
	agentsMd: number | string,
	codexConfigToml: string | null,
	{ adopted = true }: { adopted?: boolean } = {}
) {
	if (adopted) {
		await writeConsumerManifest(path.join(roots.consumerRepoRoot, ".prism"), {});
	}

	await writeFile(
		roots.consumerRepoRoot,
		"AGENTS.md",
		typeof agentsMd === "string" ? agentsMd : "a".repeat(agentsMd)
	);
	if (codexConfigToml !== null) {
		await writeFile(roots.consumerRepoRoot, ".codex/config.toml", codexConfigToml);
	}

	const report = await runDoctor({
		consumerRepoRoot: roots.consumerRepoRoot,
		prismSourceRoot: roots.prismSourceRoot,
		npmVersionFetcher: NEVER_FETCH,
	});

	return {
		report,
		findings: report.findings.filter((f) => f.check === "codex-doc-limit"),
	};
}

test("runDoctor warns when AGENTS.md is over 32 KiB and the Codex config sets no read limit", async () => {
	await withTempRoots(async (roots) => {
		const { report, findings } = await runCodexDocLimitDoctor(roots, 40_000, null);

		assert.equal(findings.length, 1);
		assert.equal(findings[0].severity, "warning");
		assert.match(findings[0].message, /AGENTS\.md is 40000 bytes/);
		assert.match(findings[0].message, /sets no project_doc_max_bytes/);
		assert.match(findings[0].message, /set it to 131072/);
		assert.match(findings[0].message, /~\/\.codex\/config\.toml/);
		assert.equal(report.healthy, true);
	});
});

test("runDoctor warns when the Codex config's read limit is below the AGENTS.md size", async () => {
	await withTempRoots(async (roots) => {
		const { report, findings } = await runCodexDocLimitDoctor(
			roots,
			40_000,
			"project_doc_max_bytes = 32768\n"
		);

		assert.equal(findings.length, 1);
		assert.equal(findings[0].severity, "warning");
		assert.match(findings[0].message, /sets project_doc_max_bytes = 32768/);
		assert.match(findings[0].message, /raise it to 131072/);
		assert.match(findings[0].message, /~\/\.codex\/config\.toml/);
		assert.equal(report.healthy, true);
	});
});

test("runDoctor warns when the Codex config's read limit cannot be read", async () => {
	await withTempRoots(async (roots) => {
		const { report, findings } = await runCodexDocLimitDoctor(
			roots,
			40_000,
			"project_doc_max_bytes = 0x100000\n"
		);

		assert.equal(findings.length, 1);
		assert.equal(findings[0].severity, "warning");
		assert.match(findings[0].message, /0x100000, which PRISM cannot read/);
		assert.match(findings[0].message, /Set it to 131072 or more/);
		assert.match(findings[0].message, /~\/\.codex\/config\.toml/);
		assert.equal(report.healthy, true);
	});
});

test("runDoctor reports an info line, not a warning, when the Codex config's read limit covers AGENTS.md", async () => {
	await withTempRoots(async (roots) => {
		const { report, findings } = await runCodexDocLimitDoctor(
			roots,
			40_000,
			"project_doc_max_bytes = 131072\n"
		);

		assert.equal(findings.length, 1);
		assert.equal(findings[0].severity, "info");
		assert.match(findings[0].message, /enough for AGENTS\.md \(40000 bytes\)/);
		assert.match(findings[0].message, /~\/\.codex\/config\.toml/);
		assert.equal(report.healthy, true);
	});
});

/**
 * An `AGENTS.md` with `preambleBytes` of consumer content above a generated
 * block whose every lead rule body is `leadBodyBytes` long, plus the byte
 * where the last lead rule ends.
 */
function agentsMdWithLeadRules(preambleBytes: number, leadBodyBytes: number) {
	const agentsMd = `${"a".repeat(preambleBytes)}\n${renderTier1Block(
		AGENTS_MD_LEAD_RULES.map((name) => ({ name, body: "x".repeat(leadBodyBytes) }))
	)}\n`;
	const leadRulesEnd = Math.max(
		...measureLeadSectionEnds(agentsMd).map(({ endByte }) => endByte ?? 0)
	);

	return { agentsMd, leadRulesEnd };
}

test("runDoctor warns that the lead rules are cut when a large preamble pushes them past the default window", async () => {
	await withTempRoots(async (roots) => {
		const { agentsMd, leadRulesEnd } = agentsMdWithLeadRules(20_000, 1_500);
		assert.ok(leadRulesEnd > 32_768);

		const { findings } = await runCodexDocLimitDoctor(roots, agentsMd, null);

		assert.equal(findings.length, 1);
		assert.equal(findings[0].severity, "warning");
		assert.match(findings[0].message, new RegExp(`end at byte ${leadRulesEnd}`));
	});
});

test("runDoctor warns that the lead rules are cut when the configured limit ends before them", async () => {
	await withTempRoots(async (roots) => {
		const { agentsMd, leadRulesEnd } = agentsMdWithLeadRules(20_000, 1_500);

		const { findings } = await runCodexDocLimitDoctor(
			roots,
			agentsMd,
			"project_doc_max_bytes = 32768\n"
		);

		assert.equal(findings.length, 1);
		assert.match(findings[0].message, new RegExp(`end at byte ${leadRulesEnd}`));
	});
});

test("runDoctor does not call the lead rules cut when they end inside the default window", async () => {
	await withTempRoots(async (roots) => {
		const { agentsMd, leadRulesEnd } = agentsMdWithLeadRules(1_000, 1_000);
		const padded = `${agentsMd}${"a".repeat(40_000)}`;
		assert.ok(leadRulesEnd < 32_768);

		const { findings } = await runCodexDocLimitDoctor(roots, padded, null);

		assert.equal(findings.length, 1);
		assert.equal(findings[0].severity, "warning");
		assert.doesNotMatch(findings[0].message, /end at byte/);
	});
});

test("runDoctor does not call the lead rules cut when the configured limit covers them but not the whole file", async () => {
	await withTempRoots(async (roots) => {
		const { agentsMd, leadRulesEnd } = agentsMdWithLeadRules(20_000, 1_500);
		const padded = `${agentsMd}${"a".repeat(40_000)}`;

		const { findings } = await runCodexDocLimitDoctor(
			roots,
			padded,
			`project_doc_max_bytes = ${leadRulesEnd + 1}\n`
		);

		assert.equal(findings.length, 1);
		assert.equal(findings[0].severity, "warning");
		assert.doesNotMatch(findings[0].message, /end at byte/);
	});
});

test("runDoctor warns when a configured limit below 32 KiB cuts an AGENTS.md that fits the default window", async () => {
	await withTempRoots(async (roots) => {
		const { agentsMd, leadRulesEnd } = agentsMdWithLeadRules(20_000, 500);
		assert.ok(agentsMd.length < 32_768 && leadRulesEnd > 16_384);

		const { report, findings } = await runCodexDocLimitDoctor(
			roots,
			agentsMd,
			"project_doc_max_bytes = 16384\n"
		);

		assert.equal(findings.length, 1);
		assert.equal(findings[0].severity, "warning");
		assert.match(findings[0].message, /sets project_doc_max_bytes = 16384/);
		assert.match(findings[0].message, new RegExp(`end at byte ${leadRulesEnd}`));
		assert.equal(report.healthy, true);
	});
});

test("runDoctor warns that the limit is unknown when the only limit line sits under a table", async () => {
	await withTempRoots(async (roots) => {
		const { report, findings } = await runCodexDocLimitDoctor(
			roots,
			40_000,
			'model = "x"\n\n[profiles.x]\nproject_doc_max_bytes = 999999\n'
		);

		assert.equal(findings.length, 1);
		assert.equal(findings[0].severity, "warning");
		assert.match(findings[0].message, /cannot place at the top level/);
		assert.match(findings[0].message, /is unknown/);
		assert.match(findings[0].message, /top-level project_doc_max_bytes line set to 131072 or more is needed/);
		assert.doesNotMatch(findings[0].message, /move the line/i);
		assert.doesNotMatch(findings[0].message, /prism update/);
		assert.match(findings[0].message, /~\/\.codex\/config\.toml/);
		assert.equal(report.healthy, true);
	});
});

test("runDoctor warns for a hidden top-level limit that a lone-value array element masks, even when AGENTS.md fits the default window", async () => {
	await withTempRoots(async (roots) => {
		const { findings } = await runCodexDocLimitDoctor(
			roots,
			30_000,
			"matrix = [\n  [1, 2],\n  [3]\n]\nproject_doc_max_bytes = 16384\n"
		);

		assert.equal(findings.length, 1);
		assert.equal(findings[0].severity, "warning");
		assert.match(findings[0].message, /AGENTS\.md \(30000 bytes\)/);
		assert.match(findings[0].message, /is unknown/);
	});
});

test("runDoctor reports no codex-doc-limit finding when a configured limit below 32 KiB still covers AGENTS.md", async () => {
	await withTempRoots(async (roots) => {
		const { findings } = await runCodexDocLimitDoctor(
			roots,
			10_000,
			"project_doc_max_bytes = 16384\n"
		);

		assert.deepEqual(findings, []);
	});
});

test("runDoctor reports no codex-doc-limit finding when Codex is not among the hosts", async () => {
	await withTempRoots(async (roots) => {
		await writeFile(
			roots.consumerRepoRoot,
			".ai-skills/config.json",
			`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, hosts: ["claude"] }, null, "\t")}\n`
		);

		const { report, findings } = await runCodexDocLimitDoctor(roots, 40_000, null);

		assert.deepEqual(findings, []);
		assert.equal(report.healthy, true);
	});
});

test("runDoctor reports no codex-doc-limit finding when AGENTS.md fits Codex's default window", async () => {
	await withTempRoots(async (roots) => {
		const { report, findings } = await runCodexDocLimitDoctor(roots, 30_000, null);

		assert.deepEqual(findings, []);
		assert.equal(report.healthy, true);
	});
});

test("runDoctor reports no codex-doc-limit finding for a never-adopted repo", async () => {
	await withTempRoots(async (roots) => {
		const { report, findings } = await runCodexDocLimitDoctor(roots, 40_000, null, {
			adopted: false,
		});

		assert.equal(report.syncState.manifest, null);
		assert.deepEqual(findings, []);
		assert.equal(report.healthy, true);
	});
});

// --- report formatting ---

test("formatDoctorReport renders findings and a trailing health line", async () => {
	await withTempRoots(
		async ({ prismSourceRoot, consumerRepoRoot }) => {
			const report = await runDoctor({
				consumerRepoRoot,
				prismSourceRoot,
				npmVersionFetcher: NEVER_FETCH,
			});

			const text = formatDoctorReport(report);
			assert.ok(text.includes("[ERROR] git-repo:"));
			assert.ok(text.includes("prism doctor: unhealthy"));
		},
		{ gitInit: false }
	);
});

// --- review-md check ---

const REVIEW_MD_MARKER_LINE =
	"<!-- prism:review — prism update refreshes this file while this line is here. Delete the line to keep your own version. -->";

/**
 * Runs doctor against a repo whose PRISM source ships `seed` as its `REVIEW.md`
 * copy and whose consumer holds `consumerReviewMd` (null leaves it absent),
 * returning the `review-md` findings. The repo has a sync manifest (has
 * adopted) unless `adopted` is false.
 */
async function runReviewMdDoctor(
	roots: { prismSourceRoot: string; consumerRepoRoot: string },
	consumerReviewMd: string | null,
	{ adopted = true }: { adopted?: boolean } = {}
) {
	if (adopted) {
		await writeConsumerManifest(path.join(roots.consumerRepoRoot, ".prism"), {});
	}

	await writeFile(
		roots.prismSourceRoot,
		"templates/install/REVIEW.md",
		`${REVIEW_MD_MARKER_LINE}\n# Review\n`
	);
	if (consumerReviewMd !== null) {
		await writeFile(roots.consumerRepoRoot, "REVIEW.md", consumerReviewMd);
	}

	const report = await runDoctor({
		consumerRepoRoot: roots.consumerRepoRoot,
		prismSourceRoot: roots.prismSourceRoot,
		npmVersionFetcher: NEVER_FETCH,
	});

	return report.findings.filter((f) => f.check === "review-md");
}

test("runDoctor warns when an adopted repo has no REVIEW.md and prescribes prism update", async () => {
	await withTempRoots(async (roots) => {
		const findings = await runReviewMdDoctor(roots, null);

		assert.equal(findings.length, 1);
		assert.equal(findings[0].severity, "warning");
		assert.match(findings[0].message, /REVIEW\.md is missing/);
		assert.match(findings[0].message, /prism update/);
	});
});

test("runDoctor reports a marked REVIEW.md that matches PRISM's copy as current", async () => {
	await withTempRoots(async (roots) => {
		const findings = await runReviewMdDoctor(roots, `${REVIEW_MD_MARKER_LINE}\n# Review\n`);

		assert.equal(findings.length, 1);
		assert.equal(findings[0].severity, "info");
		assert.match(findings[0].message, /current/);
	});
});

test("runDoctor warns that a marked REVIEW.md behind PRISM's copy needs an update", async () => {
	await withTempRoots(async (roots) => {
		const findings = await runReviewMdDoctor(roots, `${REVIEW_MD_MARKER_LINE}\n# Old review\n`);

		assert.equal(findings.length, 1);
		assert.equal(findings[0].severity, "warning");
		assert.match(findings[0].message, /differs from PRISM's current copy/);
	});
});

test("runDoctor reports a REVIEW.md with no marker line as info, because the team opted out", async () => {
	await withTempRoots(async (roots) => {
		const findings = await runReviewMdDoctor(roots, "# Our own review rules\n");

		assert.equal(findings.length, 1);
		assert.equal(findings[0].severity, "info");
		assert.match(findings[0].message, /without PRISM's marker line, so it was left alone/);
	});
});

test("runDoctor does not check REVIEW.md before the repo has adopted", async () => {
	await withTempRoots(async (roots) => {
		const findings = await runReviewMdDoctor(roots, null, { adopted: false });

		assert.deepEqual(findings, []);
	});
});

test("runDoctor reports a registration naming a brief-gate.mjs that is not on disk", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".claude/settings.json",
			`${JSON.stringify(
				{
					hooks: {
						PreToolUse: [
							{
								matcher: "Agent|Task",
								hooks: [
									{
										type: "command",
										command:
											'node "$CLAUDE_PROJECT_DIR/.claude/hooks/brief-gate.mjs" --tool=claude --event=PreToolUse',
									},
								],
							},
						],
					},
				},
				null,
				"\t"
			)}\n`
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const messages = hookFindings(report.findings);
		assert.equal(messages.length, 1);
		assert.match(messages[0], /brief-gate\.mjs, which is not on disk/);
	});
});

test("runDoctor reports a registration naming a reconcile-gate.mjs that is not on disk", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeFile(
			consumerRepoRoot,
			".claude/settings.json",
			`${JSON.stringify(
				{
					hooks: {
						SubagentStop: [
							{
								matcher: "^prism-pr-review$",
								hooks: [
									{
										type: "command",
										command:
											'node "$CLAUDE_PROJECT_DIR/.claude/hooks/reconcile-gate.mjs" --tool=claude --event=SubagentStop',
									},
								],
							},
						],
					},
				},
				null,
				"\t"
			)}\n`
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const messages = hookFindings(report.findings);
		assert.equal(messages.length, 1);
		assert.match(messages[0], /reconcile-gate\.mjs, which is not on disk/);
	});
});

test("runDoctor warns on a route to a doc holding only headings and comments", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeArchitectFixture(
			consumerRepoRoot,
			{ "src/**": "billing.md" },
			["billing.md"]
		);
		await writeFile(
			path.join(consumerRepoRoot, ".prism"),
			"architect/billing.md",
			"# Billing\n\n<!-- Describe the billing flow. -->\n\n## Data flow\n\n<!--\nTODO: fill in\n-->\n"
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		const emptyDoc = report.findings.filter(
			(f) => f.check === "architect-route" && /holds no content/.test(f.message)
		);
		assert.equal(emptyDoc.length, 1);
		assert.equal(emptyDoc[0].severity, "warning");
		assert.equal(
			emptyDoc[0].message,
			".prism/architect/billing.md is routed but holds no content besides headings and comments — write the doc or remove its route, because the write gate holds an edit until it is read."
		);
	});
});

test("runDoctor stays quiet on a route to a doc with one line of prose", async () => {
	await withTempRoots(async ({ prismSourceRoot, consumerRepoRoot }) => {
		await writeArchitectFixture(
			consumerRepoRoot,
			{ "src/**": "billing.md" },
			["billing.md"]
		);
		await writeFile(
			path.join(consumerRepoRoot, ".prism"),
			"architect/billing.md",
			"# Billing\n\n<!-- Describe the billing flow. -->\n\nInvoices are issued once a month.\n"
		);

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot,
			npmVersionFetcher: NEVER_FETCH,
		});

		assert.deepEqual(architectMessages(report.findings), []);
	});
});

// --- projected-roster check ---

/** A PRISM source with one persona skill and one utility skill, and a consumer adopted for Claude with both projected. */
async function seedProjectedRoster(roots: { prismSourceRoot: string; consumerRepoRoot: string }): Promise<void> {
	const { prismSourceRoot, consumerRepoRoot } = roots;
	await writeFile(prismSourceRoot, ".ai-skills/skills/prism-alpha/shared.md", "Alpha.\n");
	await writeFile(prismSourceRoot, ".ai-skills/skills/prism-util/shared.md", "Util.\n");
	await writeFile(
		prismSourceRoot,
		".ai-skills/definitions/roles.json",
		`${JSON.stringify(
			{ skills: [{ id: "prism-alpha", persona: "Alpha" }, { id: "prism-util", type: "utility" }] },
			null,
			"\t"
		)}\n`
	);
	await writeFile(
		consumerRepoRoot,
		".ai-skills/config.json",
		`${JSON.stringify({ ...CONSUMER_CONFIG_JSON, hosts: ["claude"] }, null, "\t")}\n`
	);
	await writeFile(
		consumerRepoRoot,
		".ai-skills/definitions/paths.json",
		`${JSON.stringify(CONSUMER_PATHS_JSON, null, "\t")}\n`
	);
	await writeConsumerManifest(path.join(consumerRepoRoot, ".prism"), {});
	await setSyncedVersion(consumerRepoRoot, "9.9.9");
	await writeFile(consumerRepoRoot, ".claude/skills/prism-alpha/SKILL.md", "# Alpha\n");
	await writeFile(consumerRepoRoot, ".claude/skills/prism-util/SKILL.md", "# Util\n");
	await writeFile(consumerRepoRoot, ".claude/agents/prism-alpha.md", "# Alpha agent\n");
}

function rosterFindings(findings: Array<{ check: string; severity: string; message: string }>) {
	return findings.filter((finding) => finding.check === "projected-roster");
}

/** Sets the PRISM version the consumer's sync manifest says it last synced. */
async function setSyncedVersion(consumerRepoRoot: string, prismVersion: string): Promise<void> {
	const manifestPath = path.join(consumerRepoRoot, ".prism", SYNC_MANIFEST_FILENAME);
	const manifest = JSON.parse(await fs.readFile(manifestPath, "utf8")) as SyncManifest;
	await fs.writeFile(manifestPath, `${JSON.stringify({ ...manifest, prismVersion }, null, "\t")}\n`);
}

/** The running package ships `prism-beta`, which the consumer's install never projected. */
async function addSkillTheInstallNeverShipped(prismSourceRoot: string): Promise<void> {
	await writeFile(prismSourceRoot, ".ai-skills/skills/prism-beta/shared.md", "Beta.\n");
}

test("runDoctor checks an install with a record against the paths its record lists, so a newer package's skill is not missing", async () => {
	await withTempRoots(async (roots) => {
		await seedProjectedRoster(roots);
		await addSkillTheInstallNeverShipped(roots.prismSourceRoot);
		const record: InstallRecord = {
			schemaVersion: 1,
			created: {
				".claude/skills/prism-alpha/SKILL.md": "sha256:a",
				".claude/skills/prism-util/SKILL.md": "sha256:b",
				".claude/agents/prism-alpha.md": "sha256:c",
			},
			createdDirs: [],
			replaced: {},
			edits: {},
			gitHooksPath: { local: null, worktree: null },
		};
		await writeInstallRecord(roots.consumerRepoRoot, record);

		assert.deepEqual(rosterFindings((await runDoctor({ ...roots, npmVersionFetcher: NEVER_FETCH })).findings), []);

		await fs.rm(path.join(roots.consumerRepoRoot, ".claude", "skills", "prism-alpha"), { recursive: true });
		const findings = rosterFindings((await runDoctor({ ...roots, npmVersionFetcher: NEVER_FETCH })).findings);
		assert.equal(findings.length, 1);
		assert.equal(findings[0]?.severity, "error");
		assert.match(findings[0]?.message ?? "", /prism-alpha\/SKILL\.md/);
		assert.doesNotMatch(findings[0]?.message ?? "", /prism-beta/);
	});
});

test("runDoctor reports no missing projection for a roster ID whose host-owned skill and agent adopt left alone", async () => {
	await withTempRoots(async (roots) => {
		await seedProjectedRoster(roots);
		await fs.rm(path.join(roots.consumerRepoRoot, ".claude", "skills", "prism-alpha"), { recursive: true });
		await fs.rm(path.join(roots.consumerRepoRoot, ".claude", "agents", "prism-alpha.md"));
		await writeFile(roots.consumerRepoRoot, ".claude/skills/prism-alpha/notes.md", "# The host's own notes\n");
		await writeInstallRecord(roots.consumerRepoRoot, {
			schemaVersion: 1,
			created: { ".claude/skills/prism-util/SKILL.md": "sha256:b" },
			createdDirs: [],
			replaced: {},
			edits: {},
			gitHooksPath: { local: null, worktree: null },
		});

		const report = await runDoctor({ ...roots, npmVersionFetcher: NEVER_FETCH });

		assert.deepEqual(rosterFindings(report.findings), []);
	});
});

test("runDoctor reports no missing projection on a record-less install for a roster ID whose unmarked host dir update leaves alone", async () => {
	await withTempRoots(async (roots) => {
		await seedProjectedRoster(roots);
		await fs.rm(path.join(roots.consumerRepoRoot, ".claude", "skills", "prism-alpha"), { recursive: true });
		await writeFile(roots.consumerRepoRoot, ".claude/skills/prism-alpha/notes.md", "# The host's own notes\n");

		const report = await runDoctor({ ...roots, npmVersionFetcher: NEVER_FETCH });

		assert.deepEqual(rosterFindings(report.findings), []);
	});
});

test("runDoctor only warns about missing projections when a record-less install was synced by another PRISM version", async () => {
	await withTempRoots(async (roots) => {
		await seedProjectedRoster(roots);
		await addSkillTheInstallNeverShipped(roots.prismSourceRoot);
		await setSyncedVersion(roots.consumerRepoRoot, "1.0.0");

		const findings = rosterFindings((await runDoctor({ ...roots, npmVersionFetcher: NEVER_FETCH })).findings);

		assert.equal(findings.length, 1);
		assert.equal(findings[0]?.severity, "warning");
		assert.match(findings[0]?.message ?? "", /1\.0\.0/);
		assert.match(findings[0]?.message ?? "", /9\.9\.9/);
	});
});

test("runDoctor reports nothing for a complete projection, and no agent file for a utility skill", async () => {
	await withTempRoots(async (roots) => {
		await seedProjectedRoster(roots);

		const report = await runDoctor({ ...roots, npmVersionFetcher: NEVER_FETCH });

		assert.deepEqual(rosterFindings(report.findings), []);
	});
});

test("runDoctor fails when an active host is missing a projected PRISM skill, naming the path", async () => {
	await withTempRoots(async (roots) => {
		await seedProjectedRoster(roots);
		await fs.rm(path.join(roots.consumerRepoRoot, ".claude", "skills", "prism-alpha"), { recursive: true });

		const report = await runDoctor({ ...roots, npmVersionFetcher: NEVER_FETCH });

		const findings = rosterFindings(report.findings);
		assert.equal(findings.length, 1);
		assert.equal(findings[0]?.severity, "error");
		assert.match(findings[0]?.message ?? "", /\.claude\/skills\/prism-alpha\/SKILL\.md/);
		assert.match(findings[0]?.message ?? "", /prism update/);
		assert.equal(report.healthy, false);
	});
});

test("runDoctor names a missing agent file for a persona skill", async () => {
	await withTempRoots(async (roots) => {
		await seedProjectedRoster(roots);
		await fs.rm(path.join(roots.consumerRepoRoot, ".claude", "agents", "prism-alpha.md"));

		const report = await runDoctor({ ...roots, npmVersionFetcher: NEVER_FETCH });

		assert.match(rosterFindings(report.findings)[0]?.message ?? "", /\.claude\/agents\/prism-alpha\.md/);
	});
});

test("runDoctor skips the projected-roster check on a never-adopted repo", async () => {
	await withTempRoots(async (roots) => {
		await seedProjectedRoster(roots);
		await fs.rm(path.join(roots.consumerRepoRoot, ".prism", SYNC_MANIFEST_FILENAME));
		await fs.rm(path.join(roots.consumerRepoRoot, ".claude", "skills"), { recursive: true });

		const report = await runDoctor({ ...roots, npmVersionFetcher: NEVER_FETCH });

		assert.deepEqual(rosterFindings(report.findings), []);
	});
});

test("runDoctor reports no projected-roster finding when the source has no skills dir or roles.json", async () => {
	await withTempRoots(async (roots) => {
		await seedProjectedRoster(roots);
		await fs.rm(path.join(roots.prismSourceRoot, ".ai-skills", "skills"), { recursive: true });
		await fs.rm(path.join(roots.prismSourceRoot, ".ai-skills", "definitions", "roles.json"));

		const report = await runDoctor({ ...roots, npmVersionFetcher: NEVER_FETCH });

		assert.deepEqual(rosterFindings(report.findings), []);
	});
});
