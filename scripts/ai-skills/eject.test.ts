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
import { writeInstallRecord } from "./install-record";
import { PRISM_HOOK_COMMAND_PATTERN } from "./update";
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
	options: HostRepoOptions,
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
		await runAdopt({ prismSourceRoot: PRISM_SOURCE_ROOT, consumerRepoRoot: repoRoot });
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
	test(`adopt then eject returns ${label} to its pre-adopt tree and core.hooksPath`, async () => {
		await withAdoptedHostRepo(options, async (repoRoot, statusBefore) => {
			const hooksPathBefore = options.hooksPathUnset ? null : ".githooks";

			const report = await ejectHostRepo(repoRoot);

			assert.equal(gitStatusIgnored(repoRoot), statusBefore);
			assert.equal(readHooksPath(repoRoot), hooksPathBefore);
			assert.deepEqual(report.refused, []);
			assert.equal(await fileExists(path.join(repoRoot, ".prism", ".install-record.json")), false);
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
		assert.match(formatEjectReport(report), /Unattributed/);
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
