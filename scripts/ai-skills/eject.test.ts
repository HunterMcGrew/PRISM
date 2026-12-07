/**
 * Coverage for `prism eject` (issue #377): the delete-with-backup and
 * marker-gate logic are reused, tested code paths from `update.ts` and
 * `generate-skills.ts` — this file focuses on eject's own composition: the
 * manifest-driven delete set, the diverged-`.bak` guarantee, consumer-content
 * preservation, marker-safety on projected skills, and the `--yes` /
 * `--dry-run` preview posture.
 *
 * Fixture shape mirrors `update.test.ts` and `doctor.test.ts`: a temp
 * consumer repo with `.prism/`, a `.sync-manifest.json`, and (for the
 * skill-removal tests) skill/agent target roots under `.claude` / `.agents` /
 * `.codex` / `.cursor`, matching `generate-skills.test.ts`'s target-root
 * shape.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import test from "node:test";
import assert from "node:assert/strict";

import {
	AGENTS_MD_BLOCK_BEGIN,
	AGENTS_MD_BLOCK_END,
	AGENTS_MD_SEEDED_MARKER,
	renderSeededAgentsMd,
} from "./agents-md-block";
import { formatEjectReport, runEject, type EjectReport } from "./eject";
import { buildHostRepo, type HostRepoOptions } from "./__fixtures__/host-repo/build-host-repo";
import { runAdopt } from "./adopt";
import { mergeProjectDocMaxBytes } from "./codex-project-doc";
import { type InstallRecord, readInstallRecord, writeInstallRecord } from "./install-record";
import {
	HOOK_RUNTIME_MARKER,
	PRISM_HOOK_COMMAND_PATTERN,
	resolvePrismContentRoot,
	REVIEW_MD_MARKER_PREFIX,
	runUpdate,
} from "./update";
import { loadPathDefinitions } from "./utils";
import { GENERATED_MARKDOWN_HEADER_LINE } from "./generate-skills";
import {
	SYNC_MANIFEST_FILENAME,
	type SyncManifest,
} from "./sync-manifest";
import { GENERATED_HEADER_LINE, hashContent, MANAGED_MARKER, type PathDefinitions } from "./utils";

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

const PATH_DEFINITIONS: PathDefinitions = {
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

async function withTempConsumerRoot(
	body: (roots: { consumerRepoRoot: string; consumerContentRoot: string }) => Promise<void>,
	options: { gitInit?: boolean } = {}
): Promise<void> {
	const { gitInit: shouldGitInit = true } = options;
	const consumerRepoRoot = await fs.mkdtemp(path.join(os.tmpdir(), "prism-eject-"));
	const consumerContentRoot = path.join(consumerRepoRoot, ".prism");
	await fs.mkdir(consumerContentRoot, { recursive: true });

	if (shouldGitInit) {
		gitInit(consumerRepoRoot);
	}

	try {
		await body({ consumerRepoRoot, consumerContentRoot });
	} finally {
		await fs.rm(consumerRepoRoot, { force: true, recursive: true });
	}
}

async function writeFile(root: string, relativePath: string, content: string): Promise<void> {
	const absolutePath = path.join(root, relativePath);
	await fs.mkdir(path.dirname(absolutePath), { recursive: true });
	await fs.writeFile(absolutePath, content, "utf8");
}

async function fileExists(filePath: string): Promise<boolean> {
	try {
		await fs.access(filePath);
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

/** Writes a marker-confirmed `prism-*` skill directory under one platform skill root. */
async function writeMarkedSkillDir(consumerRepoRoot: string, root: string, skillId: string): Promise<void> {
	await writeFile(consumerRepoRoot, path.join(root, skillId, "SKILL.md"), `# ${skillId}\n`);
	await writeFile(consumerRepoRoot, path.join(root, skillId, MANAGED_MARKER), "Managed by scripts/ai-skills/build.ts\n");
}

function snapshotFileOutcome(report: EjectReport, relativePath: string) {
	const outcome = report.fileOutcomes.find((o) => o.relativePath === relativePath);
	assert.ok(outcome, `expected a file outcome for ${relativePath}`);
	return outcome;
}

// --- full eject (clean install) ---

test("runEject removes every PRISM-owned file, marked skill, and the manifest on a clean install", async () => {
	await withTempConsumerRoot(async ({ consumerRepoRoot, consumerContentRoot }) => {
		await writeFile(consumerContentRoot, "rules/a.md", "# A\n");
		await writeFile(consumerContentRoot, "templates/b.md", "# B\n");
		await writeConsumerManifest(consumerContentRoot, {
			"rules/a.md": "# A\n",
			"templates/b.md": "# B\n",
		});

		await writeMarkedSkillDir(consumerRepoRoot, ".claude/skills", "prism-sample");
		await writeFile(
			consumerRepoRoot,
			".codex/agents/prism-sample.toml",
			`${GENERATED_HEADER_LINE}\n[agent]\n`
		);

		const report = await runEject({
			consumerRepoRoot,
			consumerContentRoot,
			pathDefinitions: PATH_DEFINITIONS,
			confirmed: true,
			dryRun: false,
		});

		assert.equal(snapshotFileOutcome(report, "rules/a.md").action, "removed");
		assert.equal(snapshotFileOutcome(report, "templates/b.md").action, "removed");
		assert.equal(await fileExists(path.join(consumerContentRoot, "rules/a.md")), false);
		assert.equal(await fileExists(path.join(consumerContentRoot, "templates/b.md")), false);

		assert.equal(
			await fileExists(path.join(consumerRepoRoot, ".claude/skills/prism-sample")),
			false
		);
		assert.equal(
			await fileExists(path.join(consumerRepoRoot, ".codex/agents/prism-sample.toml")),
			false
		);

		assert.equal(report.manifestRemoved, true);
		assert.equal(
			await fileExists(path.join(consumerContentRoot, SYNC_MANIFEST_FILENAME)),
			false
		);
	});
});

// --- diverged files preserve .bak ---

test("runEject backs up a diverged PRISM-owned file before removing it, and never clobbers an existing .bak", async () => {
	await withTempConsumerRoot(async ({ consumerRepoRoot, consumerContentRoot }) => {
		await writeFile(consumerContentRoot, "rules/diverged.md", "# hand-edited\n");
		await writeFile(consumerContentRoot, "rules/diverged.md.bak", "# prior backup\n");
		await writeConsumerManifest(consumerContentRoot, {
			"rules/diverged.md": "# original base\n",
		});

		const report = await runEject({
			consumerRepoRoot,
			consumerContentRoot,
			pathDefinitions: PATH_DEFINITIONS,
			confirmed: true,
			dryRun: false,
		});

		const outcome = snapshotFileOutcome(report, "rules/diverged.md");
		assert.equal(outcome.action, "removed-with-backup");
		assert.ok(outcome.backupPath, "expected a backupPath on the outcome");

		// The pre-existing .bak was not clobbered — the new backup landed at .bak.1.
		assert.equal(path.basename(outcome.backupPath as string), "diverged.md.bak.1");
		assert.equal(
			await fs.readFile(path.join(consumerContentRoot, "rules/diverged.md.bak"), "utf8"),
			"# prior backup\n"
		);
		assert.equal(
			await fs.readFile(outcome.backupPath as string, "utf8"),
			"# hand-edited\n"
		);
		assert.equal(await fileExists(path.join(consumerContentRoot, "rules/diverged.md")), false);
	});
});

// --- consumer-owned content preserved ---

test("runEject preserves consumer-owned content and reports it", async () => {
	await withTempConsumerRoot(async ({ consumerRepoRoot, consumerContentRoot }) => {
		await writeFile(consumerContentRoot, "plans/foo.md", "# plan\n");
		await writeFile(consumerContentRoot, "lessons.md", "# lessons\n");
		await writeFile(consumerContentRoot, "custom/bar.md", "# custom\n");
		await writeFile(consumerContentRoot, "architect/baz.md", "# baz\n");
		await writeConsumerManifest(consumerContentRoot, {
			"plans/foo.md": "# plan\n",
			"lessons.md": "# lessons\n",
			"custom/bar.md": "# custom\n",
			"architect/baz.md": "# baz\n",
		});

		const report = await runEject({
			consumerRepoRoot,
			consumerContentRoot,
			pathDefinitions: PATH_DEFINITIONS,
			confirmed: true,
			dryRun: false,
		});

		for (const relativePath of ["plans/foo.md", "lessons.md", "custom/bar.md", "architect/baz.md"]) {
			assert.equal(snapshotFileOutcome(report, relativePath).action, "preserved");
			assert.equal(await fileExists(path.join(consumerContentRoot, relativePath)), true);
		}

		assert.ok(
			report.preservedNotices.some((n) => n.includes("consumer-owned content")),
			"expected a preservedNotices entry naming consumer-owned content"
		);
	});
});

// --- --yes safety / dry-run parity ---

test("runEject with confirmed: false leaves the filesystem byte-identical but computes the same report shape", async () => {
	await withTempConsumerRoot(async ({ consumerRepoRoot, consumerContentRoot }) => {
		await writeFile(consumerContentRoot, "rules/a.md", "# A\n");
		await writeConsumerManifest(consumerContentRoot, { "rules/a.md": "# A\n" });
		await writeMarkedSkillDir(consumerRepoRoot, ".claude/skills", "prism-sample");

		const previewReport = await runEject({
			consumerRepoRoot,
			consumerContentRoot,
			pathDefinitions: PATH_DEFINITIONS,
			confirmed: false,
			dryRun: false,
		});

		assert.equal(await fileExists(path.join(consumerContentRoot, "rules/a.md")), true);
		assert.equal(
			await fileExists(path.join(consumerRepoRoot, ".claude/skills/prism-sample")),
			true
		);
		assert.equal(
			await fileExists(path.join(consumerContentRoot, SYNC_MANIFEST_FILENAME)),
			true
		);

		const realReport = await runEject({
			consumerRepoRoot,
			consumerContentRoot,
			pathDefinitions: PATH_DEFINITIONS,
			confirmed: true,
			dryRun: false,
		});

		assert.equal(snapshotFileOutcome(previewReport, "rules/a.md").action, "removed");
		assert.equal(snapshotFileOutcome(realReport, "rules/a.md").action, "removed");
		assert.deepEqual(
			previewReport.fileOutcomes.map((o) => ({ relativePath: o.relativePath, action: o.action })),
			realReport.fileOutcomes.map((o) => ({ relativePath: o.relativePath, action: o.action }))
		);
	});
});

test("runEject with dryRun: true leaves the filesystem untouched even when confirmed: true", async () => {
	await withTempConsumerRoot(async ({ consumerRepoRoot, consumerContentRoot }) => {
		await writeFile(consumerContentRoot, "rules/a.md", "# A\n");
		await writeConsumerManifest(consumerContentRoot, { "rules/a.md": "# A\n" });

		const report = await runEject({
			consumerRepoRoot,
			consumerContentRoot,
			pathDefinitions: PATH_DEFINITIONS,
			confirmed: true,
			dryRun: true,
		});

		assert.equal(snapshotFileOutcome(report, "rules/a.md").action, "removed");
		assert.equal(await fileExists(path.join(consumerContentRoot, "rules/a.md")), true);
		assert.equal(
			await fileExists(path.join(consumerContentRoot, SYNC_MANIFEST_FILENAME)),
			true
		);
	});
});

// --- marker safety ---

test("runEject never deletes a prism-prefixed skill without the managed marker, or a marked non-prism skill", async () => {
	await withTempConsumerRoot(async ({ consumerRepoRoot, consumerContentRoot }) => {
		await writeConsumerManifest(consumerContentRoot, {});

		// Hand-authored prism-* skill: no marker file.
		await writeFile(
			consumerRepoRoot,
			".claude/skills/prism-handauthored/SKILL.md",
			"# hand-authored\n"
		);

		// A marked skill that is not prism-* (org/custom-owned) — must survive too.
		await writeFile(
			consumerRepoRoot,
			".claude/skills/custom-foo/SKILL.md",
			"# custom\n"
		);
		await writeFile(
			consumerRepoRoot,
			".claude/skills/custom-foo/" + MANAGED_MARKER,
			"Managed by scripts/ai-skills/build.ts\n"
		);

		const report = await runEject({
			consumerRepoRoot,
			consumerContentRoot,
			pathDefinitions: PATH_DEFINITIONS,
			confirmed: true,
			dryRun: false,
		});

		assert.equal(
			await fileExists(path.join(consumerRepoRoot, ".claude/skills/prism-handauthored")),
			true
		);
		assert.equal(
			await fileExists(path.join(consumerRepoRoot, ".claude/skills/custom-foo")),
			true
		);

		const handAuthored = report.skillOutcomes.find((o) =>
			o.path.includes("prism-handauthored")
		);
		assert.equal(handAuthored?.action, "skipped-no-marker");

		const customFoo = report.skillOutcomes.find((o) => o.path.includes("custom-foo"));
		assert.equal(customFoo?.action, "skipped-not-prism");
	});
});

test("runEject removes a marker-confirmed bare PRISM skill and keeps one without the marker", async () => {
	await withTempConsumerRoot(async ({ consumerRepoRoot, consumerContentRoot }) => {
		await writeConsumerManifest(consumerContentRoot, {});

		await writeMarkedSkillDir(consumerRepoRoot, ".claude/skills", "tdd");
		await writeFile(consumerRepoRoot, ".cursor/skills/tdd/SKILL.md", "# hand-authored\n");

		const report = await runEject({
			consumerRepoRoot,
			consumerContentRoot,
			pathDefinitions: PATH_DEFINITIONS,
			confirmed: true,
			dryRun: false,
		});

		assert.equal(await fileExists(path.join(consumerRepoRoot, ".claude/skills/tdd")), false);
		assert.equal(await fileExists(path.join(consumerRepoRoot, ".cursor/skills/tdd")), true);
		assert.equal(
			report.skillOutcomes.find((o) => o.path.endsWith(path.join(".cursor", "skills", "tdd")))?.action,
			"skipped-no-marker"
		);
	});
});

test("runEject removes a marker-confirmed prism-* Claude agent .md adapter and skips one without the header", async () => {
	await withTempConsumerRoot(async ({ consumerRepoRoot, consumerContentRoot }) => {
		await writeConsumerManifest(consumerContentRoot, {});

		await writeFile(
			consumerRepoRoot,
			".claude/agents/prism-sample.md",
			`---\nname: prism-sample\n---\n\n${GENERATED_MARKDOWN_HEADER_LINE}\n\nBody.\n`
		);
		await writeFile(
			consumerRepoRoot,
			".claude/agents/prism-handauthored.md",
			"# hand-authored, no generated header\n"
		);

		const report = await runEject({
			consumerRepoRoot,
			consumerContentRoot,
			pathDefinitions: PATH_DEFINITIONS,
			confirmed: true,
			dryRun: false,
		});

		assert.equal(
			await fileExists(path.join(consumerRepoRoot, ".claude/agents/prism-sample.md")),
			false
		);
		assert.equal(
			await fileExists(path.join(consumerRepoRoot, ".claude/agents/prism-handauthored.md")),
			true
		);

		const handAuthored = report.skillOutcomes.find((o) =>
			o.path.includes("prism-handauthored")
		);
		assert.equal(handAuthored?.action, "skipped-no-marker");
	});
});

// --- codex-config.toml removal ---

test("runEject keeps a generated .codex/codex-config.toml without a record and lists it as unattributed", async () => {
	await withTempConsumerRoot(async ({ consumerRepoRoot, consumerContentRoot }) => {
		await writeConsumerManifest(consumerContentRoot, {});
		await writeFile(
			consumerRepoRoot,
			".codex/codex-config.toml",
			`${GENERATED_HEADER_LINE}\n[agents]\nmax_threads = 6\n`
		);

		const report = await runEject({
			consumerRepoRoot,
			consumerContentRoot,
			pathDefinitions: PATH_DEFINITIONS,
			confirmed: true,
			dryRun: false,
		});

		assert.equal(
			await fileExists(path.join(consumerRepoRoot, ".codex/codex-config.toml")),
			true,
			"another generator can write the same header, so the header alone never removes the file"
		);
		assert.ok(report.unattributed.some((entry) => entry.includes(".codex/codex-config.toml")));
	});
});

test("runEject preview and dry run keep .codex/codex-config.toml and list it as unattributed", async () => {
	await withTempConsumerRoot(async ({ consumerRepoRoot, consumerContentRoot }) => {
		await writeConsumerManifest(consumerContentRoot, {});
		await writeFile(
			consumerRepoRoot,
			".codex/codex-config.toml",
			`${GENERATED_HEADER_LINE}\n[agents]\nmax_threads = 6\n`
		);

		for (const flags of [
			{ confirmed: false, dryRun: false },
			{ confirmed: true, dryRun: true },
		]) {
			const report = await runEject({
				consumerRepoRoot,
				consumerContentRoot,
				pathDefinitions: PATH_DEFINITIONS,
				...flags,
			});
			assert.equal(
				await fileExists(path.join(consumerRepoRoot, ".codex/codex-config.toml")),
				true
			);
			assert.ok(report.unattributed.some((entry) => entry.includes(".codex/codex-config.toml")));
		}
	});
});

test("runEject preserves a .codex/codex-config.toml that lacks the generated header line", async () => {
	await withTempConsumerRoot(async ({ consumerRepoRoot, consumerContentRoot }) => {
		await writeConsumerManifest(consumerContentRoot, {});
		await writeFile(
			consumerRepoRoot,
			".codex/codex-config.toml",
			"[agents]\nmax_threads = 2\n"
		);

		const report = await runEject({
			consumerRepoRoot,
			consumerContentRoot,
			pathDefinitions: PATH_DEFINITIONS,
			confirmed: true,
			dryRun: false,
		});

		assert.equal(
			await fileExists(path.join(consumerRepoRoot, ".codex/codex-config.toml")),
			true
		);
		assert.equal(
			report.skillOutcomes.find((o) => o.path.includes("codex-config.toml"))?.action,
			"skipped-no-marker"
		);
	});
});

// --- no manifest ---

test("runEject against a repo with no sync manifest deletes nothing and reports nothing to eject", async () => {
	await withTempConsumerRoot(async ({ consumerRepoRoot, consumerContentRoot }) => {
		await writeFile(consumerContentRoot, "rules/a.md", "# A\n");

		const report = await runEject({
			consumerRepoRoot,
			consumerContentRoot,
			pathDefinitions: PATH_DEFINITIONS,
			confirmed: true,
			dryRun: false,
		});

		assert.equal(report.fileOutcomes.length, 0);
		assert.equal(report.manifestRemoved, false);
		assert.ok(report.preservedNotices.some((n) => n.includes("nothing to eject")));
		assert.equal(await fileExists(path.join(consumerContentRoot, "rules/a.md")), true);
	});
});

// --- AGENTS.md / CLAUDE.md reporting ---

test("runEject leaves AGENTS.md and CLAUDE.md in place and names PRISM's contribution", async () => {
	await withTempConsumerRoot(async ({ consumerRepoRoot, consumerContentRoot }) => {
		await writeConsumerManifest(consumerContentRoot, {});
		await writeFile(
			consumerRepoRoot,
			"AGENTS.md",
			`# AGENTS\n\n${AGENTS_MD_BLOCK_BEGIN}\n\nGenerated content.\n\n${AGENTS_MD_BLOCK_END}\n`
		);
		await writeFile(consumerRepoRoot, "CLAUDE.md", "# CLAUDE.md\nSee AGENTS.md.\n");

		const report = await runEject({
			consumerRepoRoot,
			consumerContentRoot,
			pathDefinitions: PATH_DEFINITIONS,
			confirmed: true,
			dryRun: false,
		});

		assert.equal(await fileExists(path.join(consumerRepoRoot, "AGENTS.md")), true);
		assert.equal(await fileExists(path.join(consumerRepoRoot, "CLAUDE.md")), true);
		assert.ok(report.preservedNotices.some((n) => n.includes("AGENTS.md") && n.includes(AGENTS_MD_BLOCK_BEGIN)));
		assert.ok(
			report.preservedNotices.some(
				(n) => n === "CLAUDE.md is present but was not created by PRISM — review manually before deleting."
			)
		);
	});
});

test("runEject removes a PRISM-seeded AGENTS.md and names it in the report", async () => {
	await withTempConsumerRoot(async ({ consumerRepoRoot, consumerContentRoot }) => {
		await writeConsumerManifest(consumerContentRoot, {});
		await writeFile(consumerRepoRoot, "AGENTS.md", renderSeededAgentsMd());

		const report = await runEject({
			consumerRepoRoot,
			consumerContentRoot,
			pathDefinitions: PATH_DEFINITIONS,
			confirmed: true,
			dryRun: false,
		});

		assert.equal(
			await fileExists(path.join(consumerRepoRoot, "AGENTS.md")),
			false,
			"seeded AGENTS.md is removed"
		);
		assert.ok(
			report.preservedNotices.some(
				(n) => n === "Removed PRISM-seeded AGENTS.md (carried the prism:seeded-agents-md marker)."
			)
		);
	});
});

test("runEject preserves an AGENTS.md whose seeded marker was deleted (disown-to-keep)", async () => {
	await withTempConsumerRoot(async ({ consumerRepoRoot, consumerContentRoot }) => {
		await writeConsumerManifest(consumerContentRoot, {});
		const disowned = renderSeededAgentsMd().replace(`${AGENTS_MD_SEEDED_MARKER}\n\n`, "");
		assert.ok(
			!disowned.includes(AGENTS_MD_SEEDED_MARKER),
			"test fixture must not carry the marker after disowning"
		);
		await writeFile(consumerRepoRoot, "AGENTS.md", disowned);

		const report = await runEject({
			consumerRepoRoot,
			consumerContentRoot,
			pathDefinitions: PATH_DEFINITIONS,
			confirmed: true,
			dryRun: false,
		});

		assert.equal(
			await fileExists(path.join(consumerRepoRoot, "AGENTS.md")),
			true,
			"marker-deleted AGENTS.md is preserved, not removed"
		);
		assert.ok(
			report.preservedNotices.some(
				(n) => n.includes("AGENTS.md") && n.includes(AGENTS_MD_BLOCK_BEGIN)
			)
		);
	});
});

test("runEject preview leaves a PRISM-seeded AGENTS.md in place and reports it would be removed", async () => {
	await withTempConsumerRoot(async ({ consumerRepoRoot, consumerContentRoot }) => {
		await writeConsumerManifest(consumerContentRoot, {});
		await writeFile(consumerRepoRoot, "AGENTS.md", renderSeededAgentsMd());

		const report = await runEject({
			consumerRepoRoot,
			consumerContentRoot,
			pathDefinitions: PATH_DEFINITIONS,
			confirmed: false,
			dryRun: false,
		});

		assert.equal(
			await fileExists(path.join(consumerRepoRoot, "AGENTS.md")),
			true,
			"preview must not remove the seeded file"
		);
		assert.ok(
			report.preservedNotices.some(
				(n) => n === "Would remove PRISM-seeded AGENTS.md (carries the prism:seeded-agents-md marker)."
			)
		);
	});
});

// --- REVIEW.md ---

const REVIEW_MD_MARKER_LINE =
	"<!-- prism:review — prism update refreshes this file while this line is here. Delete the line to keep your own version. -->";

test("runEject removes a REVIEW.md that carries the prism:review marker and names it in the report", async () => {
	await withTempConsumerRoot(async ({ consumerRepoRoot, consumerContentRoot }) => {
		await writeConsumerManifest(consumerContentRoot, {});
		await writeFile(consumerRepoRoot, "REVIEW.md", `${REVIEW_MD_MARKER_LINE}\n# Review\n`);

		const report = await runEject({
			consumerRepoRoot,
			consumerContentRoot,
			pathDefinitions: PATH_DEFINITIONS,
			confirmed: true,
			dryRun: false,
		});

		assert.equal(await fileExists(path.join(consumerRepoRoot, "REVIEW.md")), false);
		assert.ok(
			report.preservedNotices.some((n) => n.startsWith("Removed PRISM-delivered REVIEW.md"))
		);
	});
});

test("runEject keeps a REVIEW.md whose marker line was deleted", async () => {
	await withTempConsumerRoot(async ({ consumerRepoRoot, consumerContentRoot }) => {
		await writeConsumerManifest(consumerContentRoot, {});
		await writeFile(consumerRepoRoot, "REVIEW.md", "# Our own review rules\n");

		const report = await runEject({
			consumerRepoRoot,
			consumerContentRoot,
			pathDefinitions: PATH_DEFINITIONS,
			confirmed: true,
			dryRun: false,
		});

		assert.equal(await fileExists(path.join(consumerRepoRoot, "REVIEW.md")), true);
		assert.ok(!report.preservedNotices.some((n) => n.includes("REVIEW.md")));
	});
});

test("runEject preview leaves a marked REVIEW.md in place and reports it would be removed", async () => {
	await withTempConsumerRoot(async ({ consumerRepoRoot, consumerContentRoot }) => {
		await writeConsumerManifest(consumerContentRoot, {});
		await writeFile(consumerRepoRoot, "REVIEW.md", `${REVIEW_MD_MARKER_LINE}\n# Review\n`);

		const report = await runEject({
			consumerRepoRoot,
			consumerContentRoot,
			pathDefinitions: PATH_DEFINITIONS,
			confirmed: false,
			dryRun: false,
		});

		assert.equal(await fileExists(path.join(consumerRepoRoot, "REVIEW.md")), true);
		assert.ok(
			report.preservedNotices.some((n) => n.startsWith("Would remove PRISM-delivered REVIEW.md"))
		);
	});
});

// --- empty dir cleanup ---

test("runEject prunes now-empty directories but keeps directories still holding preserved content", async () => {
	await withTempConsumerRoot(async ({ consumerRepoRoot, consumerContentRoot }) => {
		await writeFile(consumerContentRoot, "rules/a.md", "# A\n");
		await writeFile(consumerContentRoot, "plans/foo.md", "# plan\n");
		await writeConsumerManifest(consumerContentRoot, {
			"rules/a.md": "# A\n",
			"plans/foo.md": "# plan\n",
		});

		const report = await runEject({
			consumerRepoRoot,
			consumerContentRoot,
			pathDefinitions: PATH_DEFINITIONS,
			confirmed: true,
			dryRun: false,
		});

		assert.equal(await fileExists(path.join(consumerContentRoot, "rules")), false);
		assert.equal(await fileExists(path.join(consumerContentRoot, "plans")), true);
		assert.equal(
			report.emptyDirsRemoved.includes(path.join(consumerContentRoot, "rules")),
			true
		);
	});
});

test("runEject preview and real runs agree on nested empty-dir pruning (issue #397)", async () => {
	await withTempConsumerRoot(async ({ consumerRepoRoot, consumerContentRoot }) => {
		// `rules/nested/a.md` is the only file under `rules/` — once it's removed,
		// `rules/nested` becomes empty, and only then does `rules` itself become
		// empty. A preview run must report both levels exactly as a real run would.
		await writeFile(consumerContentRoot, "rules/nested/a.md", "# A\n");
		await writeConsumerManifest(consumerContentRoot, {
			"rules/nested/a.md": "# A\n",
		});

		const previewReport = await runEject({
			consumerRepoRoot,
			consumerContentRoot,
			pathDefinitions: PATH_DEFINITIONS,
			confirmed: false,
			dryRun: false,
		});

		const nestedPath = path.join(consumerContentRoot, "rules", "nested");
		const rulesPath = path.join(consumerContentRoot, "rules");

		assert.equal(previewReport.emptyDirsRemoved.includes(nestedPath), true);
		assert.equal(previewReport.emptyDirsRemoved.includes(rulesPath), true);
		assert.equal(await fileExists(nestedPath), true, "preview must not touch the filesystem");

		const realReport = await runEject({
			consumerRepoRoot,
			consumerContentRoot,
			pathDefinitions: PATH_DEFINITIONS,
			confirmed: true,
			dryRun: false,
		});

		assert.equal(realReport.emptyDirsRemoved.includes(nestedPath), true);
		assert.equal(realReport.emptyDirsRemoved.includes(rulesPath), true);
		assert.equal(await fileExists(nestedPath), false);
		assert.equal(await fileExists(rulesPath), false);

		assert.deepEqual(
			[...previewReport.emptyDirsRemoved].sort(),
			[...realReport.emptyDirsRemoved].sort(),
			"preview and real emptyDirsRemoved must agree exactly"
		);
	});
});

test("runEject prunes a projected skill root that becomes empty after removing its only prism-* skill", async () => {
	await withTempConsumerRoot(async ({ consumerRepoRoot, consumerContentRoot }) => {
		await writeConsumerManifest(consumerContentRoot, {});
		await writeMarkedSkillDir(consumerRepoRoot, ".claude/skills", "prism-sample");

		const skillRootPath = path.join(consumerRepoRoot, ".claude", "skills");

		const report = await runEject({
			consumerRepoRoot,
			consumerContentRoot,
			pathDefinitions: PATH_DEFINITIONS,
			confirmed: true,
			dryRun: false,
		});

		assert.equal(await fileExists(skillRootPath), false, "empty skill root must be pruned");
		assert.equal(report.emptyDirsRemoved.includes(skillRootPath), true);
	});
});

test("runEject preserves a projected skill root that still holds a consumer-owned skill after removal", async () => {
	await withTempConsumerRoot(async ({ consumerRepoRoot, consumerContentRoot }) => {
		await writeConsumerManifest(consumerContentRoot, {});
		await writeMarkedSkillDir(consumerRepoRoot, ".claude/skills", "prism-sample");
		await writeFile(consumerRepoRoot, ".claude/skills/custom-foo/SKILL.md", "# custom\n");

		const skillRootPath = path.join(consumerRepoRoot, ".claude", "skills");

		const report = await runEject({
			consumerRepoRoot,
			consumerContentRoot,
			pathDefinitions: PATH_DEFINITIONS,
			confirmed: true,
			dryRun: false,
		});

		assert.equal(await fileExists(skillRootPath), true, "root still holds a consumer skill");
		assert.equal(
			await fileExists(path.join(skillRootPath, "custom-foo", "SKILL.md")),
			true,
			"consumer skill contents must be untouched"
		);
		assert.equal(report.emptyDirsRemoved.includes(skillRootPath), false);
	});
});

test("runEject preview reports a would-be-pruned skill root without touching the filesystem", async () => {
	await withTempConsumerRoot(async ({ consumerRepoRoot, consumerContentRoot }) => {
		await writeConsumerManifest(consumerContentRoot, {});
		await writeMarkedSkillDir(consumerRepoRoot, ".claude/skills", "prism-sample");

		const skillRootPath = path.join(consumerRepoRoot, ".claude", "skills");

		const previewReport = await runEject({
			consumerRepoRoot,
			consumerContentRoot,
			pathDefinitions: PATH_DEFINITIONS,
			confirmed: false,
			dryRun: false,
		});

		assert.equal(previewReport.emptyDirsRemoved.includes(skillRootPath), true);
		assert.equal(await fileExists(skillRootPath), true, "preview must not remove the root");
	});
});

test("runEject counts a duplicated projected skill root once even if two path-definition keys resolve to it", async () => {
	await withTempConsumerRoot(async ({ consumerRepoRoot, consumerContentRoot }) => {
		await writeConsumerManifest(consumerContentRoot, {});
		await writeMarkedSkillDir(consumerRepoRoot, ".claude/skills", "prism-sample");

		const skillRootPath = path.join(consumerRepoRoot, ".claude", "skills");

		// Misconfigured `paths.json` mapping two of the five projected roots to
		// the same directory — not reachable with shipped defaults, but the
		// dedup must hold if a consumer ever does this (issue #397 review follow-up).
		const duplicateRootPathDefinitions: PathDefinitions = {
			...PATH_DEFINITIONS,
			generated: {
				...PATH_DEFINITIONS.generated,
				codexSkillsRoot: PATH_DEFINITIONS.generated.claudeSkillsRoot,
			},
		};

		const report = await runEject({
			consumerRepoRoot,
			consumerContentRoot,
			pathDefinitions: duplicateRootPathDefinitions,
			confirmed: true,
			dryRun: false,
		});

		assert.equal(
			report.emptyDirsRemoved.filter((removedPath) => removedPath === skillRootPath).length,
			1,
			"a duplicated root must only be counted once in emptyDirsRemoved"
		);
	});
});

// --- report formatting ---

test("formatEjectReport prints preview-mode header and the re-run hint when not confirmed", async () => {
	await withTempConsumerRoot(async ({ consumerRepoRoot, consumerContentRoot }) => {
		await writeFile(consumerContentRoot, "rules/a.md", "# A\n");
		await writeConsumerManifest(consumerContentRoot, { "rules/a.md": "# A\n" });

		const report = await runEject({
			consumerRepoRoot,
			consumerContentRoot,
			pathDefinitions: PATH_DEFINITIONS,
			confirmed: false,
			dryRun: false,
		});

		const text = formatEjectReport(report);
		assert.ok(text.includes("preview — no --yes"));
		assert.ok(text.includes("Re-run with --yes to perform the eject."));
	});
});

test("formatEjectReport prints the completion line and lists .bak paths on a real run", async () => {
	await withTempConsumerRoot(async ({ consumerRepoRoot, consumerContentRoot }) => {
		await writeFile(consumerContentRoot, "rules/diverged.md", "# hand-edited\n");
		await writeConsumerManifest(consumerContentRoot, {
			"rules/diverged.md": "# original\n",
		});

		const report = await runEject({
			consumerRepoRoot,
			consumerContentRoot,
			pathDefinitions: PATH_DEFINITIONS,
			confirmed: true,
			dryRun: false,
		});

		const text = formatEjectReport(report);
		assert.ok(text.includes("prism eject complete"));
		assert.ok(text.includes("diverged.md.bak"));
	});
});

// --- non-git dir guard ---

test("runEject refuses to run outside a git repository", async () => {
	await withTempConsumerRoot(
		async ({ consumerRepoRoot, consumerContentRoot }) => {
			await writeConsumerManifest(consumerContentRoot, {});

			await assert.rejects(
				() =>
					runEject({
						consumerRepoRoot,
						consumerContentRoot,
						pathDefinitions: PATH_DEFINITIONS,
						confirmed: true,
						dryRun: false,
					}),
				/not inside a git repository/
			);
		},
		{ gitInit: false }
	);
});

// --- install record reversal (adopt, then eject, on the host fixture) ---

const PRISM_SOURCE_ROOT = process.cwd();

async function withAdoptedHostRepo(
	options: HostRepoOptions & { seedAgentsMd?: boolean },
	body: (repoRoot: string, statusBefore: string) => Promise<void>
): Promise<void> {
	const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "prism-eject-host-"));
	const originalWarn = console.warn;
	const originalLog = console.log;
	console.warn = () => {};
	console.log = () => {};
	try {
		const repoRoot = await buildHostRepo(tempRoot, options);
		const statusBefore = gitStatusIgnored(repoRoot);
		await runAdopt({ prismSourceRoot: PRISM_SOURCE_ROOT, consumerRepoRoot: repoRoot, seedAgentsMd: options.seedAgentsMd });
		await body(repoRoot, statusBefore);
	} finally {
		console.warn = originalWarn;
		console.log = originalLog;
		await fs.rm(tempRoot, { force: true, recursive: true });
	}
}

function gitStatusIgnored(repoRoot: string): string {
	return execFileSync("git", ["status", "--porcelain", "--ignored", "--untracked-files=all"], {
		cwd: repoRoot,
		encoding: "utf8",
	});
}

function readHooksPath(repoRoot: string, scope: "--local" | "--worktree" = "--local"): string | null {
	try {
		return execFileSync("git", ["config", scope, "--get", "core.hooksPath"], { cwd: repoRoot, encoding: "utf8" }).trim();
	} catch {
		return null;
	}
}

async function ejectHostRepo(repoRoot: string): Promise<EjectReport> {
	return runEject({
		consumerRepoRoot: repoRoot,
		consumerContentRoot: path.join(repoRoot, ".prism"),
		pathDefinitions: await loadPathDefinitions(repoRoot),
		confirmed: true,
		dryRun: false,
	});
}

function commandsIn(settingsRaw: string): string[] {
	const settings = JSON.parse(settingsRaw) as { hooks?: Record<string, Array<{ hooks?: Array<{ command?: string }> }>> };
	return Object.values(settings.hooks ?? {}).flatMap((groups) =>
		groups.flatMap((group) => (group.hooks ?? []).map((hook) => hook.command ?? ""))
	);
}

for (const [label, options] of [
	["the host fixture", {}],
	["a host with no shared files and core.hooksPath unset", { withoutSharedFiles: true, hooksPathUnset: true }],
] as const) {
	test(`adopt then eject returns ${label} to its pre-adopt tree and core.hooksPath, keeping the config keys the fill added`, async () => {
		await withAdoptedHostRepo(options, async (repoRoot, statusBefore) => {
			const hooksPathBefore = options.hooksPathUnset ? null : ".githooks";

			const record = await readInstallRecord(repoRoot);
			assert.ok(record !== null && record.createdDirs.length > 0);

			const report = await ejectHostRepo(repoRoot);

			// Eject keeps the consumer-owned config, so the defaults adopt filled stay in it.
			const configFillLine = " M .ai-skills/config.json\n";
			const statusAfter = gitStatusIgnored(repoRoot);
			assert.ok(statusAfter.includes(configFillLine));
			assert.equal(statusAfter.replace(configFillLine, ""), statusBefore);
			const config = JSON.parse(
				await fs.readFile(path.join(repoRoot, ".ai-skills", "config.json"), "utf8")
			) as Record<string, unknown>;
			const committedConfig = JSON.parse(
				execFileSync("git", ["show", "HEAD:.ai-skills/config.json"], { cwd: repoRoot, encoding: "utf8" })
			) as Record<string, unknown>;
			assert.ok(config.hooks !== undefined && committedConfig.hooks === undefined);
			const commands = config.commands as Record<string, unknown>;
			const committedCommands = committedConfig.commands as Record<string, unknown> | undefined;
			assert.equal(commands.patterns, "node .claude/hooks/patterns/ratchet.mjs");
			assert.equal(committedCommands?.patterns, undefined);
			delete config.hooks;
			delete config.gitHooks;
			if (Object.keys(commands).length === 1) {
				delete config.commands;
			} else {
				delete commands.patterns;
			}
			assert.deepEqual(config, committedConfig);
			assert.equal(readHooksPath(repoRoot), hooksPathBefore);
			assert.deepEqual(report.refused, []);
			assert.equal(await fileExists(path.join(repoRoot, ".prism", ".install-record.json")), false);
			for (const createdDir of record.createdDirs) {
				assert.equal(await fileExists(path.join(repoRoot, createdDir)), false, `${createdDir} is removed`);
			}
		});
	});
}

test("eject keeps a user's own hook entry and .gitignore line added after adopt (AC-3)", async () => {
	await withAdoptedHostRepo({}, async (repoRoot) => {
		const settingsPath = path.join(repoRoot, ".claude", "settings.json");
		const settings = JSON.parse(await fs.readFile(settingsPath, "utf8")) as {
			hooks: Record<string, unknown[]>;
		};
		settings.hooks.Stop = [{ hooks: [{ type: "command", command: "echo user-stop" }] }];
		await fs.writeFile(settingsPath, `${JSON.stringify(settings, null, "\t")}\n`);
		await fs.appendFile(path.join(repoRoot, ".gitignore"), "user-cache/\n");

		await ejectHostRepo(repoRoot);

		const commands = commandsIn(await fs.readFile(settingsPath, "utf8"));
		assert.ok(commands.includes("echo user-stop"));
		assert.equal(commands.some((command) => PRISM_HOOK_COMMAND_PATTERN.test(command)), false);
		const gitignore = await fs.readFile(path.join(repoRoot, ".gitignore"), "utf8");
		assert.match(gitignore, /^user-cache\/$/m);
		assert.doesNotMatch(gitignore, /git-gates-state/);
	});
});

test("eject backs up a created file the user changed and names it (AC-4)", async () => {
	await withAdoptedHostRepo({}, async (repoRoot) => {
		const editedPath = path.join(repoRoot, ".claude", "hooks", "hook.mjs");
		await fs.appendFile(editedPath, "// user edit\n");
		const edited = await fs.readFile(editedPath, "utf8");

		const report = await ejectHostRepo(repoRoot);

		assert.equal(await fileExists(editedPath), false);
		assert.equal(await fs.readFile(`${editedPath}.bak`, "utf8"), edited);
		assert.deepEqual(
			report.removed.filter((entry) => entry.backupPath !== undefined),
			[{ path: ".claude/hooks/hook.mjs", backupPath: ".claude/hooks/hook.mjs.bak" }]
		);
		assert.match(formatEjectReport(report), /\.claude\/hooks\/hook\.mjs\.bak/);
	});
});

test("eject without a record removes PRISM's hooks by marker and pattern and lists what it cannot attribute (AC-5)", async () => {
	await withAdoptedHostRepo({}, async (repoRoot) => {
		await fs.rm(path.join(repoRoot, ".prism", ".install-record.json"));

		const report = await ejectHostRepo(repoRoot);

		for (const prismPath of [".claude/hooks/hook.mjs", ".githooks/pre-commit", ".claude/skills/prism-implement"]) {
			assert.equal(await fileExists(path.join(repoRoot, prismPath)), false, `${prismPath} is removed`);
		}
		const commands = commandsIn(await fs.readFile(path.join(repoRoot, ".claude", "settings.json"), "utf8"));
		assert.equal(commands.some((command) => PRISM_HOOK_COMMAND_PATTERN.test(command)), false);
		assert.ok(commands.length > 0, "the fixture's own hook entries remain");
		for (const hostPath of [".claude/skills/acme-build/SKILL.md", ".githooks/post-checkout", ".cursor/rules/next-image.mdc"]) {
			assert.equal(await fileExists(path.join(repoRoot, hostPath)), true, `${hostPath} survives`);
		}
		assert.equal(await fileExists(path.join(repoRoot, ".codex", "codex-config.toml")), true);
		assert.ok(report.unattributed.some((entry) => entry.includes(".codex/codex-config.toml")));
		assert.ok(report.unattributed.some((entry) => entry.includes(".ai-skills/definitions/paths.json")));
		for (const specCopy of [".claude/SPEC.md", ".codex/SPEC.md", ".cursor/SPEC.md"]) {
			assert.equal(await fileExists(path.join(repoRoot, specCopy)), false, `${specCopy} is removed`);
		}
		assert.match(formatEjectReport(report), /Unattributed/);
	});
});

test("eject without a record keeps a platform SPEC.md that differs from .prism/SPEC.md and lists it", async () => {
	await withAdoptedHostRepo({}, async (repoRoot) => {
		await fs.rm(path.join(repoRoot, ".prism", ".install-record.json"));
		const specCopyPath = path.join(repoRoot, ".claude", "SPEC.md");
		const ownSpec = `${await fs.readFile(specCopyPath, "utf8")}\n## Our own section\n`;
		await fs.writeFile(specCopyPath, ownSpec);

		const report = await ejectHostRepo(repoRoot);

		assert.equal(await fs.readFile(specCopyPath, "utf8"), ownSpec);
		assert.ok(report.unattributed.some((entry) => entry.includes(".claude/SPEC.md")));
		assert.equal(await fileExists(path.join(repoRoot, ".codex", "SPEC.md")), false, "a matching copy is removed");
	});
});

test("eject without a record keeps a host file in a marked platform area in place and lists it as unattributed (AC-5)", async () => {
	const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "prism-eject-host-"));
	const originalWarn = console.warn;
	const originalLog = console.log;
	console.warn = () => {};
	console.log = () => {};
	try {
		const repoRoot = await buildHostRepo(tempRoot, {});
		await writeFile(repoRoot, ".claude/architect/host-notes.md", "host notes\n");
		execFileSync("git", ["add", "-A"], { cwd: repoRoot });
		execFileSync("git", ["commit", "-qm", "host notes"], { cwd: repoRoot });
		await runAdopt({ prismSourceRoot: PRISM_SOURCE_ROOT, consumerRepoRoot: repoRoot });
		await fs.rm(path.join(repoRoot, ".prism", ".install-record.json"));

		const report = await ejectHostRepo(repoRoot);

		const notesPath = path.join(repoRoot, ".claude", "architect", "host-notes.md");
		assert.equal(await fs.readFile(notesPath, "utf8"), "host notes\n");
		assert.equal(await fileExists(`${notesPath}.bak`), false, "an unattributed host file gets no backup");
		assert.ok(report.unattributed.some((entry) => entry.includes(".claude/architect/host-notes.md")));
		assert.ok(!report.removed.some((entry) => entry.path.includes("host-notes")));
	} finally {
		console.warn = originalWarn;
		console.log = originalLog;
		await fs.rm(tempRoot, { force: true, recursive: true });
	}
});

// --- what the user changed after adopt stays ---

test("eject keeps a replaced file, an added paths.json key, and core.hooksPath the user changed after adopt, and reports each", async () => {
	await withAdoptedHostRepo({ hooksPathUnset: true }, async (repoRoot) => {
		const record = await readInstallRecord(repoRoot);
		const pathsEdit = record?.edits[".ai-skills/definitions/paths.json"];
		assert.ok(pathsEdit?.kind === "json-keys" && Object.keys(pathsEdit.added).length > 0);
		const [addedKey] = Object.keys(pathsEdit.added);

		const codexConfigPath = path.join(repoRoot, ".codex", "codex-config.toml");
		await fs.writeFile(codexConfigPath, "# my own config now\n");
		const pathsJsonPath = path.join(repoRoot, ".ai-skills", "definitions", "paths.json");
		const pathsJson = JSON.parse(await fs.readFile(pathsJsonPath, "utf8")) as Record<string, Record<string, unknown>>;
		const [section, leaf] = addedKey.split(".");
		pathsJson[section][leaf] = "my/own/root";
		await fs.writeFile(pathsJsonPath, `${JSON.stringify(pathsJson, null, "\t")}\n`);
		execFileSync("git", ["config", "--local", "core.hooksPath", ".husky"], { cwd: repoRoot });

		const report = await ejectHostRepo(repoRoot);

		assert.equal(await fs.readFile(codexConfigPath, "utf8"), "# my own config now\n");
		assert.equal(await fileExists(`${codexConfigPath}.bak`), true, "the host's original stays in its backup");
		const pathsAfter = JSON.parse(await fs.readFile(pathsJsonPath, "utf8")) as Record<string, Record<string, unknown>>;
		assert.equal(pathsAfter[section][leaf], "my/own/root");
		assert.equal(readHooksPath(repoRoot), ".husky");
		for (const subject of [".codex/codex-config.toml", addedKey, "core.hooksPath"]) {
			assert.ok(report.kept.some((line) => line.includes(subject)), `kept names ${subject}`);
		}
	});
});

test("eject keeps a consumer-owned .prism file the user changed after adopt, with no backup", async () => {
	await withAdoptedHostRepo({}, async (repoRoot) => {
		const manifestPath = path.join(repoRoot, ".prism", "architect", "manifest.json");
		const routes = JSON.parse(await fs.readFile(manifestPath, "utf8")) as Record<string, unknown>;
		routes["src/**"] = "my-doc.md";
		const customized = `${JSON.stringify(routes, null, "\t")}\n`;
		await fs.writeFile(manifestPath, customized);

		const report = await ejectHostRepo(repoRoot);

		assert.equal(await fs.readFile(manifestPath, "utf8"), customized);
		assert.equal(await fileExists(`${manifestPath}.bak`), false);
		assert.ok(!report.removed.some((entry) => entry.path === ".prism/architect/manifest.json"));
		assert.ok(report.kept.some((line) => line.includes(".prism/architect/manifest.json")));
	});
});

test("eject keeps REVIEW.md, a hook runtime file, and a prism skill whose PRISM marker the user removed", async () => {
	await withAdoptedHostRepo({}, async (repoRoot) => {
		const reviewPath = path.join(repoRoot, "REVIEW.md");
		const review = await fs.readFile(reviewPath, "utf8");
		assert.ok(review.startsWith(REVIEW_MD_MARKER_PREFIX));
		const ownReview = review.slice(review.indexOf("\n") + 1);
		await fs.writeFile(reviewPath, ownReview);
		const hookPath = path.join(repoRoot, ".claude", "hooks", "hook.mjs");
		const ownHook = (await fs.readFile(hookPath, "utf8")).replaceAll(HOOK_RUNTIME_MARKER, "my own hook");
		await fs.writeFile(hookPath, ownHook);
		const skillDir = path.join(repoRoot, ".claude", "skills", "prism-implement");
		await fs.rm(path.join(skillDir, MANAGED_MARKER));
		const skillBody = await fs.readFile(path.join(skillDir, "SKILL.md"), "utf8");

		const report = await ejectHostRepo(repoRoot);

		assert.equal(await fs.readFile(reviewPath, "utf8"), ownReview);
		assert.equal(await fileExists(`${reviewPath}.bak`), false);
		assert.equal(await fs.readFile(hookPath, "utf8"), ownHook);
		assert.equal(await fileExists(`${hookPath}.bak`), false);
		assert.equal(await fs.readFile(path.join(skillDir, "SKILL.md"), "utf8"), skillBody);
		for (const subject of ["REVIEW.md", ".claude/hooks/hook.mjs", ".claude/skills/prism-implement/SKILL.md"]) {
			assert.ok(report.kept.some((line) => line.includes(subject)), `kept names ${subject}`);
		}
	});
});

test("eject keeps a seeded AGENTS.md the user disowned even after update rehashed it", async () => {
	await withAdoptedHostRepo({ seedAgentsMd: true }, async (repoRoot) => {
		const agentsPath = path.join(repoRoot, "AGENTS.md");
		const seeded = await fs.readFile(agentsPath, "utf8");
		assert.ok(seeded.includes(AGENTS_MD_SEEDED_MARKER));
		const blockStart = seeded.indexOf(AGENTS_MD_BLOCK_BEGIN) + AGENTS_MD_BLOCK_BEGIN.length;
		const staleBlock = `${seeded.slice(0, blockStart)}\n\nan older PRISM's block\n\n${seeded.slice(seeded.indexOf(AGENTS_MD_BLOCK_END))}`;
		await fs.writeFile(agentsPath, `${staleBlock.replace(AGENTS_MD_SEEDED_MARKER, "")}\n## Our own agent notes\n`);

		const contentRoot = path.join(repoRoot, ".prism");
		await runUpdate({
			prismRepoRoot: PRISM_SOURCE_ROOT,
			consumerRepoRoot: repoRoot,
			prismContentRoot: resolvePrismContentRoot(PRISM_SOURCE_ROOT),
			consumerContentRoot: contentRoot,
		});
		const disowned = await fs.readFile(agentsPath, "utf8");
		assert.equal((await readInstallRecord(repoRoot))?.created["AGENTS.md"], hashContent(disowned), "update rehashed the file");

		const report = await ejectHostRepo(repoRoot);

		assert.equal(await fs.readFile(agentsPath, "utf8"), disowned);
		assert.ok(report.kept.some((line) => line.includes("AGENTS.md")), "kept names AGENTS.md");
	});
});

/** A host's own skills and agent at PRISM roster IDs, one of them marked by the host's generator. */
const HOST_ROSTER_FILES: Record<string, string> = {
	".claude/skills/tdd/SKILL.md": "# Our own TDD skill\n",
	".claude/skills/tdd/checklist.md": "- red\n- green\n",
	".claude/agents/prism-implement.md": "# Our implement agent\n",
	".cursor/skills/prism-review/SKILL.md": "# Our review skill\n",
	".cursor/skills/prism-review/.ai-skill-generated": "acme generator\n",
};

const HOST_ROSTER_TARGETS = [".claude/skills/tdd", ".claude/agents/prism-implement.md", ".cursor/skills/prism-review"];

test("adopt leaves a host's own skill and agent at a PRISM roster ID alone, records none of it, and eject keeps it", async () => {
	const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "prism-eject-roster-"));
	const originalWarn = console.warn;
	const originalLog = console.log;
	const lines: string[] = [];
	console.warn = (...args: unknown[]) => lines.push(args.join(" "));
	console.log = (...args: unknown[]) => lines.push(args.join(" "));
	try {
		const repoRoot = await buildHostRepo(tempRoot);
		for (const [relativePath, content] of Object.entries(HOST_ROSTER_FILES)) {
			await writeFile(repoRoot, relativePath, content);
		}

		await runAdopt({ prismSourceRoot: PRISM_SOURCE_ROOT, consumerRepoRoot: repoRoot });

		for (const [relativePath, content] of Object.entries(HOST_ROSTER_FILES)) {
			assert.equal(await fs.readFile(path.join(repoRoot, relativePath), "utf8"), content, `adopt left ${relativePath}`);
		}
		assert.equal(await fileExists(path.join(repoRoot, ".claude", "skills", "tdd", MANAGED_MARKER)), false);
		const record = await readInstallRecord(repoRoot);
		assert.ok(record !== null);
		const recordedPaths = [...Object.keys(record.created), ...Object.keys(record.replaced)];
		for (const target of HOST_ROSTER_TARGETS) {
			assert.ok(
				lines.some((line) => line.includes(`kept your ${target}`)),
				`adopt says it kept ${target}`
			);
			assert.equal(
				recordedPaths.some((recorded) => recorded === target || recorded.startsWith(`${target}/`)),
				false,
				`${target} is not recorded`
			);
		}

		await ejectHostRepo(repoRoot);

		for (const [relativePath, content] of Object.entries(HOST_ROSTER_FILES)) {
			assert.equal(await fs.readFile(path.join(repoRoot, relativePath), "utf8"), content, `eject left ${relativePath}`);
		}
	} finally {
		console.warn = originalWarn;
		console.log = originalLog;
		await fs.rm(tempRoot, { force: true, recursive: true });
	}
});

/** Runs adopt over a host repo the caller has seeded with extra files, with adopt's output silenced. */
async function withAdoptedOverHostFiles(
	hostFiles: Record<string, string>,
	body: (repoRoot: string) => Promise<void>
): Promise<void> {
	const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "prism-eject-hostfiles-"));
	const originalWarn = console.warn;
	const originalLog = console.log;
	console.warn = () => {};
	console.log = () => {};
	try {
		const repoRoot = await buildHostRepo(tempRoot);
		for (const [relativePath, content] of Object.entries(hostFiles)) {
			await writeFile(repoRoot, relativePath, content);
		}
		await runAdopt({ prismSourceRoot: PRISM_SOURCE_ROOT, consumerRepoRoot: repoRoot });
		await body(repoRoot);
	} finally {
		console.warn = originalWarn;
		console.log = originalLog;
		await fs.rm(tempRoot, { force: true, recursive: true });
	}
}

test("adopt records a host's .prism file it backed up, and eject's preview and real run both put the host's bytes back", async () => {
	const hostRule = "# Our own code comments rule\n";
	await withAdoptedOverHostFiles({ ".prism/rules/code-comments.md": hostRule }, async (repoRoot) => {
		const rulePath = path.join(repoRoot, ".prism", "rules", "code-comments.md");
		assert.notEqual(await fs.readFile(rulePath, "utf8"), hostRule, "adopt wrote PRISM's rule");
		const record = await readInstallRecord(repoRoot);
		assert.deepEqual(record?.replaced[".prism/rules/code-comments.md"]?.backup, ".prism/rules/code-comments.md.bak");

		const options = {
			consumerRepoRoot: repoRoot,
			consumerContentRoot: path.join(repoRoot, ".prism"),
			pathDefinitions: await loadPathDefinitions(repoRoot),
		};
		const preview = await runEject({ ...options, confirmed: false, dryRun: false });
		const real = await runEject({ ...options, confirmed: true, dryRun: false });

		assert.ok(preview.restored.includes(".prism/rules/code-comments.md"));
		assert.deepEqual(real.restored, preview.restored);
		assert.equal(await fs.readFile(rulePath, "utf8"), hostRule);
		assert.equal(await fileExists(`${rulePath}.bak`), false);
	});
});

test("adopt mirrors no .prism backup into a platform dir, and eject puts each host file back from its own backup", async () => {
	const hostRule = "# Our own code comments rule\n";
	const hostClaudeRule = "# Our Claude copy of the rule\n";
	await withAdoptedOverHostFiles(
		{ ".prism/rules/code-comments.md": hostRule, ".claude/rules/code-comments.md": hostClaudeRule },
		async (repoRoot) => {
			assert.equal(await fs.readFile(path.join(repoRoot, ".prism", "rules", "code-comments.md.bak"), "utf8"), hostRule);
			for (const platformDir of [".codex", ".cursor"]) {
				assert.deepEqual(
					(await fs.readdir(path.join(repoRoot, platformDir, "rules"))).filter((name) => /\.bak(\.\d+)?$/.test(name)),
					[],
					`${platformDir}/rules holds no backup`
				);
			}
			assert.equal(
				await fs.readFile(path.join(repoRoot, ".claude", "rules", "code-comments.md.bak"), "utf8"),
				hostClaudeRule
			);

			await ejectHostRepo(repoRoot);

			assert.equal(await fs.readFile(path.join(repoRoot, ".prism", "rules", "code-comments.md"), "utf8"), hostRule);
			assert.equal(await fs.readFile(path.join(repoRoot, ".claude", "rules", "code-comments.md"), "utf8"), hostClaudeRule);
		}
	);
});

test("eject preview reports exactly what the real run then does", async () => {
	await withAdoptedHostRepo({}, async (repoRoot) => {
		const manifestPath = path.join(repoRoot, ".prism", "architect", "manifest.json");
		await fs.writeFile(manifestPath, `${await fs.readFile(manifestPath, "utf8")}\n`);
		const options = {
			consumerRepoRoot: repoRoot,
			consumerContentRoot: path.join(repoRoot, ".prism"),
			pathDefinitions: await loadPathDefinitions(repoRoot),
		};
		const comparable = (report: EjectReport) => ({
			...report,
			confirmed: null,
			dryRun: null,
			preservedNotices: report.preservedNotices.map((notice) =>
				notice.replace(/^Would remove/, "Removed").replace(/carries/g, "carried")
			),
		});

		const preview = await runEject({ ...options, confirmed: false, dryRun: false });
		const real = await runEject({ ...options, confirmed: true, dryRun: false });

		assert.deepEqual(comparable(preview), comparable(real));
	});
});

test("eject in a linked worktree reports an exclude-file edit it cannot reach and finishes", async () => {
	await withTempConsumerRoot(async ({ consumerRepoRoot }) => {
		await writeFile(consumerRepoRoot, "README.md", "# repo\n");
		execFileSync("git", ["add", "-A"], { cwd: consumerRepoRoot });
		execFileSync("git", ["commit", "-qm", "init"], { cwd: consumerRepoRoot });
		const worktreeRoot = path.join(consumerRepoRoot, "linked");
		execFileSync("git", ["worktree", "add", "-q", worktreeRoot], { cwd: consumerRepoRoot });
		const worktreeContentRoot = path.join(worktreeRoot, ".prism");
		await writeConsumerManifest(worktreeContentRoot, {});
		await writeFile(worktreeRoot, ".claude/hooks/hook.mjs", `// ${HOOK_RUNTIME_MARKER}\n`);
		await writeInstallRecord(worktreeRoot, {
			...EMPTY_RECORD,
			created: { ".claude/hooks/hook.mjs": hashContent(`// ${HOOK_RUNTIME_MARKER}\n`) },
			edits: {
				".git/info/exclude": { kind: "lines", added: [".prism/*.bak"], addedSeparator: false, created: false },
			},
		});

		const report = await runEject({
			consumerRepoRoot: worktreeRoot,
			consumerContentRoot: worktreeContentRoot,
			pathDefinitions: PATH_DEFINITIONS,
			confirmed: true,
			dryRun: false,
		});

		assert.deepEqual(
			report.kept.filter((line) => line.includes(".git/info/exclude")),
			[".git/info/exclude could not be reached because .git is a file, so PRISM's edit stays in it."]
		);
		assert.equal(await fileExists(path.join(worktreeRoot, ".claude", "hooks", "hook.mjs")), false);
		assert.equal(await fileExists(path.join(worktreeContentRoot, ".install-record.json")), false);
	});
});

test("eject passes over a recorded exclude file the user deleted, with nothing to report", async () => {
	await withTempConsumerRoot(async ({ consumerRepoRoot, consumerContentRoot }) => {
		await fs.rm(path.join(consumerRepoRoot, ".git", "info", "exclude"), { force: true });

		const report = await ejectWithRecord(consumerRepoRoot, consumerContentRoot, {
			edits: {
				".git/info/exclude": { kind: "lines", added: [".prism/*.bak"], addedSeparator: false, created: false },
			},
		});

		assert.equal(report.kept.some((line) => line.includes(".git/info/exclude")), false);
		assert.equal(report.reverted.includes(".git/info/exclude"), false);
		assert.equal(await fileExists(path.join(consumerRepoRoot, ".git", "info", "exclude")), false);
		assert.equal(await fileExists(path.join(consumerContentRoot, ".install-record.json")), false);
	});
});

// --- each recorded edit reverses to the host's own bytes ---

const EMPTY_RECORD: InstallRecord = {
	schemaVersion: 1,
	created: {},
	createdDirs: [],
	replaced: {},
	edits: {},
	gitHooksPath: { local: null, worktree: null },
};

async function ejectWithRecord(
	consumerRepoRoot: string,
	consumerContentRoot: string,
	record: Partial<InstallRecord>
): Promise<EjectReport> {
	await writeConsumerManifest(consumerContentRoot, {});
	await writeInstallRecord(consumerRepoRoot, { ...EMPTY_RECORD, ...record });

	return runEject({
		consumerRepoRoot,
		consumerContentRoot,
		pathDefinitions: PATH_DEFINITIONS,
		confirmed: true,
		dryRun: false,
	});
}

test("eject deletes a .codex/config.toml adopt created that holds only PRISM's key", async () => {
	await withTempConsumerRoot(async ({ consumerRepoRoot, consumerContentRoot }) => {
		await writeFile(consumerRepoRoot, ".codex/config.toml", mergeProjectDocMaxBytes(null, { kind: "absent" }, 131072));

		await ejectWithRecord(consumerRepoRoot, consumerContentRoot, {
			edits: {
				".codex/config.toml": { kind: "toml-key", key: "project_doc_max_bytes", value: 131072, prior: null, created: true },
			},
		});

		assert.equal(await fileExists(path.join(consumerRepoRoot, ".codex", "config.toml")), false);
	});
});

test("eject removes the project_doc_max_bytes lines adopt prepended and keeps the host's own config", async () => {
	await withTempConsumerRoot(async ({ consumerRepoRoot, consumerContentRoot }) => {
		const hostConfig = 'model = "x"\n';
		await writeFile(
			consumerRepoRoot,
			".codex/config.toml",
			mergeProjectDocMaxBytes(hostConfig, { kind: "absent" }, 131072)
		);

		await ejectWithRecord(consumerRepoRoot, consumerContentRoot, {
			edits: {
				".codex/config.toml": { kind: "toml-key", key: "project_doc_max_bytes", value: 131072, prior: null, created: false },
			},
		});

		assert.equal(await fs.readFile(path.join(consumerRepoRoot, ".codex", "config.toml"), "utf8"), hostConfig);
	});
});

test("eject puts back a hook registration file's own formatting once PRISM's entries are out", async () => {
	await withTempConsumerRoot(async ({ consumerRepoRoot, consumerContentRoot }) => {
		const userHook = { matcher: "Bash", hooks: [{ type: "command", command: "echo mine" }] };
		const prior = `${JSON.stringify({ hooks: { PreToolUse: [userHook] } }, null, 2)}\n`;
		const prismHook = {
			matcher: "Write",
			hooks: [{ type: "command", command: 'node "$CLAUDE_PROJECT_DIR/.claude/hooks/hook.mjs" --tool=claude --event=PreToolUse' }],
		};
		assert.ok(PRISM_HOOK_COMMAND_PATTERN.test(prismHook.hooks[0].command));
		await writeFile(
			consumerRepoRoot,
			".claude/settings.json",
			`${JSON.stringify({ hooks: { PreToolUse: [userHook, prismHook] } }, null, "\t")}\n`
		);

		await ejectWithRecord(consumerRepoRoot, consumerContentRoot, {
			edits: { ".claude/settings.json": { kind: "hook-registration", prior } },
		});

		assert.equal(await fs.readFile(path.join(consumerRepoRoot, ".claude", "settings.json"), "utf8"), prior);
	});
});

test("eject puts the AGENTS.md block back to its text before adopt", async () => {
	await withTempConsumerRoot(async ({ consumerRepoRoot, consumerContentRoot }) => {
		const block = (inner: string) => `# Mine\n\n${AGENTS_MD_BLOCK_BEGIN}${inner}${AGENTS_MD_BLOCK_END}\n`;
		await writeFile(consumerRepoRoot, "AGENTS.md", block("\nPRISM's rules\n"));

		await ejectWithRecord(consumerRepoRoot, consumerContentRoot, {
			edits: { "AGENTS.md": { kind: "agents-md-block", prior: "\nthe host's older text\n" } },
		});

		assert.equal(await fs.readFile(path.join(consumerRepoRoot, "AGENTS.md"), "utf8"), block("\nthe host's older text\n"));
	});
});

test("eject removes the separator adopt added only when nothing follows PRISM's lines", async () => {
	await withTempConsumerRoot(async ({ consumerRepoRoot, consumerContentRoot }) => {
		await writeFile(consumerRepoRoot, ".gitignore", "dist\n.prism/state.json\nuser-cache/\n");

		await ejectWithRecord(consumerRepoRoot, consumerContentRoot, {
			edits: { ".gitignore": { kind: "lines", added: [".prism/state.json"], addedSeparator: true, created: false } },
		});

		assert.equal(await fs.readFile(path.join(consumerRepoRoot, ".gitignore"), "utf8"), "dist\nuser-cache/\n");
	});
});

test("eject restores a worktree-scope core.hooksPath and unsets the local one adopt set", async () => {
	await withTempConsumerRoot(async ({ consumerRepoRoot, consumerContentRoot }) => {
		execFileSync("git", ["config", "extensions.worktreeConfig", "true"], { cwd: consumerRepoRoot });
		execFileSync("git", ["config", "--local", "core.hooksPath", ".githooks"], { cwd: consumerRepoRoot });

		const report = await ejectWithRecord(consumerRepoRoot, consumerContentRoot, {
			gitHooksPath: { local: null, worktree: "tools/hooks" },
		});

		assert.equal(readHooksPath(consumerRepoRoot, "--worktree"), "tools/hooks");
		assert.equal(readHooksPath(consumerRepoRoot), null);
		assert.deepEqual(report.refused, []);
	});
});

test("eject refuses a recorded core.hooksPath outside the repo and leaves the current value", async () => {
	await withTempConsumerRoot(async ({ consumerRepoRoot, consumerContentRoot }) => {
		execFileSync("git", ["config", "--local", "core.hooksPath", ".githooks"], { cwd: consumerRepoRoot });

		const report = await ejectWithRecord(consumerRepoRoot, consumerContentRoot, {
			gitHooksPath: { local: "/tmp/elsewhere-hooks", worktree: null },
		});

		assert.equal(readHooksPath(consumerRepoRoot), ".githooks");
		assert.ok(report.refused.some((entry) => entry.path.includes("core.hooksPath")));
	});
});

test("eject refuses a recorded path outside the repo and leaves the target intact (AC-6)", async () => {
	await withTempConsumerRoot(async ({ consumerRepoRoot, consumerContentRoot }) => {
		const outsideDir = path.join(path.dirname(consumerRepoRoot), `${path.basename(consumerRepoRoot)}-outside`);
		await fs.mkdir(outsideDir, { recursive: true });
		const sentinel = path.join(outsideDir, "sentinel");
		await fs.writeFile(sentinel, "keep");
		try {
			await writeConsumerManifest(consumerContentRoot, {});
			const outsideRelative = `../${path.basename(outsideDir)}/sentinel`;
			await writeInstallRecord(consumerRepoRoot, {
				schemaVersion: 1,
				created: { [outsideRelative]: hashContent("keep") },
				createdDirs: [],
				replaced: {},
				edits: {},
				gitHooksPath: { local: null, worktree: null },
			});

			const report = await runEject({
				consumerRepoRoot,
				consumerContentRoot,
				pathDefinitions: PATH_DEFINITIONS,
				confirmed: true,
				dryRun: false,
			});

			assert.equal(await fs.readFile(sentinel, "utf8"), "keep");
			assert.deepEqual(report.refused.map((entry) => entry.path), [outsideRelative]);
			assert.match(formatEjectReport(report), /sentinel/);
		} finally {
			await fs.rm(outsideDir, { force: true, recursive: true });
		}
	});
});

test("eject puts back a host's project_doc_max_bytes that adopt raised", async () => {
	await withTempConsumerRoot(async ({ consumerRepoRoot, consumerContentRoot }) => {
		await writeConsumerManifest(consumerContentRoot, {});
		await writeFile(consumerRepoRoot, ".codex/config.toml", 'model = "x"\nproject_doc_max_bytes = 131072\n');
		await writeInstallRecord(consumerRepoRoot, {
			schemaVersion: 1,
			created: {},
			createdDirs: [],
			replaced: {},
			edits: {
				".codex/config.toml": { kind: "toml-key", key: "project_doc_max_bytes", value: 131072, prior: 40000, created: false },
			},
			gitHooksPath: { local: null, worktree: null },
		});

		await runEject({
			consumerRepoRoot,
			consumerContentRoot,
			pathDefinitions: PATH_DEFINITIONS,
			confirmed: true,
			dryRun: false,
		});

		assert.equal(
			await fs.readFile(path.join(consumerRepoRoot, ".codex", "config.toml"), "utf8"),
			'model = "x"\nproject_doc_max_bytes = 40000\n'
		);
	});
});

test("eject keeps a recorded key whose value the user changed and reports it", async () => {
	await withTempConsumerRoot(async ({ consumerRepoRoot, consumerContentRoot }) => {
		await writeConsumerManifest(consumerContentRoot, {});
		await writeFile(consumerRepoRoot, ".codex/config.toml", "project_doc_max_bytes = 999999\n");
		await writeInstallRecord(consumerRepoRoot, {
			schemaVersion: 1,
			created: {},
			createdDirs: [],
			replaced: {},
			edits: {
				".codex/config.toml": { kind: "toml-key", key: "project_doc_max_bytes", value: 131072, prior: null, created: false },
			},
			gitHooksPath: { local: null, worktree: null },
		});

		const report = await runEject({
			consumerRepoRoot,
			consumerContentRoot,
			pathDefinitions: PATH_DEFINITIONS,
			confirmed: true,
			dryRun: false,
		});

		assert.equal(
			await fs.readFile(path.join(consumerRepoRoot, ".codex", "config.toml"), "utf8"),
			"project_doc_max_bytes = 999999\n"
		);
		assert.ok(report.kept.some((line) => line.includes(".codex/config.toml")));
	});
});
