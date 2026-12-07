/**
 * Regression suite for the bifurcation's content-copy step. Catches:
 *   - happy-path copy (canonical → platform copy is byte-identical)
 *   - drift detection (changedPaths populated when copies differ)
 *   - check-mode read-only behavior (no writes)
 *   - cleanup of build copies whose canonical source was removed
 *   - protection against deleting unmanaged directories (no marker)
 */
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import test from "node:test";
import assert from "node:assert/strict";

import {
	copyContentToPlatformDir,
	removeDeletedManagedContent,
	removeManagedContentAreas,
	type ReplacedContentFile,
	syncAllPlatformContentCopies,
	syncPlatformContentCopy,
} from "./build";
import { deriveTokenMap, loadConfig, substituteTokens } from "./lib/tokens";
import { cursorRuleDialect } from "./rule-dialect";
import { verbatimRuleDialect } from "./rule-dialect";
import { backupConsumerFile } from "./update";
import { MANAGED_MARKER } from "./utils";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

async function withTempRoots(
	build: (contentRoot: string, platformDir: string) => Promise<void>,
	check: (contentRoot: string, platformDir: string) => Promise<void>
): Promise<void> {
	const tempRoot = await fs.mkdtemp(
		path.join(os.tmpdir(), "prism-content-copy-")
	);
	const contentRoot = path.join(tempRoot, "canonical");
	const platformDir = path.join(tempRoot, "platform");
	await fs.mkdir(contentRoot, { recursive: true });
	await fs.mkdir(platformDir, { recursive: true });
	try {
		await build(contentRoot, platformDir);
		await check(contentRoot, platformDir);
	} finally {
		await fs.rm(tempRoot, { force: true, recursive: true });
	}
}

test("copyContentToPlatformDir mirrors canonical files into platform dir", async () => {
	await withTempRoots(
		async (contentRoot) => {
			await fs.mkdir(path.join(contentRoot, "rules"), { recursive: true });
			await fs.writeFile(
				path.join(contentRoot, "rules", "alpha.md"),
				"# Alpha rule\n",
				"utf8"
			);
		},
		async (contentRoot, platformDir) => {
			const changedPaths: string[] = [];
			await copyContentToPlatformDir(contentRoot, platformDir, false, changedPaths, new Map());

			const copiedPath = path.join(platformDir, "rules", "alpha.md");
			const markerPath = path.join(platformDir, "rules", MANAGED_MARKER);
			const copied = await fs.readFile(copiedPath, "utf8");
			const marker = await fs.readFile(markerPath, "utf8");

			assert.equal(copied, "# Alpha rule\n");
			assert.match(marker, /Managed by/);
			assert.ok(changedPaths.includes(copiedPath));
			assert.ok(changedPaths.includes(markerPath));
		}
	);
});

test("copyContentToPlatformDir is a no-op when copies match canonical", async () => {
	await withTempRoots(
		async (contentRoot, platformDir) => {
			await fs.mkdir(path.join(contentRoot, "rules"), { recursive: true });
			await fs.writeFile(
				path.join(contentRoot, "rules", "alpha.md"),
				"# Alpha\n",
				"utf8"
			);
			const firstPass: string[] = [];
			await copyContentToPlatformDir(contentRoot, platformDir, false, firstPass, new Map());
		},
		async (contentRoot, platformDir) => {
			const secondPass: string[] = [];
			await copyContentToPlatformDir(contentRoot, platformDir, false, secondPass, new Map());
			assert.equal(secondPass.length, 0, "no changes on second pass");
		}
	);
});

test("copyContentToPlatformDir reports drift but writes nothing in check mode", async () => {
	await withTempRoots(
		async (contentRoot) => {
			await fs.mkdir(path.join(contentRoot, "rules"), { recursive: true });
			await fs.writeFile(
				path.join(contentRoot, "rules", "alpha.md"),
				"# Alpha\n",
				"utf8"
			);
		},
		async (contentRoot, platformDir) => {
			const changedPaths: string[] = [];
			await copyContentToPlatformDir(contentRoot, platformDir, true, changedPaths, new Map());

			assert.ok(changedPaths.length > 0, "drift reported");
			const copiedPath = path.join(platformDir, "rules", "alpha.md");
			let exists = true;
			try {
				await fs.access(copiedPath);
			} catch {
				exists = false;
			}
			assert.equal(exists, false, "no file written in check mode");
		}
	);
});

test("removeDeletedManagedContent cleans up orphaned platform copies", async () => {
	await withTempRoots(
		async (contentRoot, platformDir) => {
			await fs.mkdir(path.join(contentRoot, "rules"), { recursive: true });
			await fs.writeFile(
				path.join(contentRoot, "rules", "alpha.md"),
				"# Alpha\n",
				"utf8"
			);
			const initial: string[] = [];
			await copyContentToPlatformDir(contentRoot, platformDir, false, initial, new Map());

			await fs.rm(path.join(contentRoot, "rules", "alpha.md"));
		},
		async (contentRoot, platformDir) => {
			const changedPaths: string[] = [];
			await removeDeletedManagedContent(contentRoot, platformDir, false, changedPaths);

			const orphan = path.join(platformDir, "rules", "alpha.md");
			let stillExists = true;
			try {
				await fs.access(orphan);
			} catch {
				stillExists = false;
			}
			assert.equal(stillExists, false, "orphan removed");
			assert.ok(changedPaths.includes(orphan));
		}
	);
});

test("copyContentToPlatformDir copies the loose SPEC.md file", async () => {
	await withTempRoots(
		async (contentRoot) => {
			await fs.writeFile(
				path.join(contentRoot, "SPEC.md"),
				"# PRISM Spec\n\nTier 0 meta-doc.\n",
				"utf8"
			);
		},
		async (contentRoot, platformDir) => {
			const changedPaths: string[] = [];
			await copyContentToPlatformDir(contentRoot, platformDir, false, changedPaths, new Map());

			const copiedPath = path.join(platformDir, "SPEC.md");
			const copied = await fs.readFile(copiedPath, "utf8");
			assert.match(copied, /PRISM Spec/);
			assert.ok(changedPaths.includes(copiedPath));

			const idempotent: string[] = [];
			await copyContentToPlatformDir(contentRoot, platformDir, false, idempotent, new Map());
			assert.equal(idempotent.length, 0, "no changes on second pass");
		}
	);
});

test("syncPlatformContentCopy skips a platform with no managed content in check mode", async () => {
	await withTempRoots(
		async (contentRoot) => {
			await fs.mkdir(path.join(contentRoot, "rules"), { recursive: true });
			await fs.writeFile(
				path.join(contentRoot, "rules", "alpha.md"),
				"# Alpha\n",
				"utf8"
			);
		},
		async (contentRoot, platformDir) => {
			const changedPaths: string[] = [];
			await syncPlatformContentCopy(
				contentRoot,
				platformDir,
				true,
				changedPaths,
				new Map()
			);

			assert.equal(
				changedPaths.length,
				0,
				"no drift reported for platform without markers"
			);
		}
	);
});

test("syncPlatformContentCopy still skips when only an unrelated dir exists in the platform", async () => {
	await withTempRoots(
		async (contentRoot, platformDir) => {
			await fs.mkdir(path.join(contentRoot, "rules"), { recursive: true });
			await fs.writeFile(
				path.join(contentRoot, "rules", "alpha.md"),
				"# Alpha\n",
				"utf8"
			);
			await fs.mkdir(path.join(platformDir, "agents"), { recursive: true });
		},
		async (contentRoot, platformDir) => {
			const changedPaths: string[] = [];
			await syncPlatformContentCopy(
				contentRoot,
				platformDir,
				true,
				changedPaths,
				new Map()
			);

			assert.equal(
				changedPaths.length,
				0,
				"unrelated subdir is not the opt-in signal"
			);
		}
	);
});

test("syncPlatformContentCopy creates an absent platform dir in build mode", async () => {
	await withTempRoots(
		async (contentRoot) => {
			await fs.mkdir(path.join(contentRoot, "rules"), { recursive: true });
			await fs.writeFile(
				path.join(contentRoot, "rules", "alpha.md"),
				"# Alpha\n",
				"utf8"
			);
		},
		async (contentRoot, platformDir) => {
			await fs.rm(platformDir, { force: true, recursive: true });

			const changedPaths: string[] = [];
			await syncPlatformContentCopy(
				contentRoot,
				platformDir,
				false,
				changedPaths,
				new Map()
			);

			const copiedPath = path.join(platformDir, "rules", "alpha.md");
			const copied = await fs.readFile(copiedPath, "utf8");
			assert.equal(copied, "# Alpha\n");
			assert.ok(changedPaths.includes(copiedPath));
		}
	);
});

test("syncPlatformContentCopy drift-checks an existing platform dir in check mode", async () => {
	await withTempRoots(
		async (contentRoot, platformDir) => {
			await fs.mkdir(path.join(contentRoot, "rules"), { recursive: true });
			await fs.writeFile(
				path.join(contentRoot, "rules", "alpha.md"),
				"# Alpha\n",
				"utf8"
			);
			const initial: string[] = [];
			await syncPlatformContentCopy(contentRoot, platformDir, false, initial, new Map());

			await fs.writeFile(
				path.join(contentRoot, "rules", "alpha.md"),
				"# Alpha edited\n",
				"utf8"
			);
		},
		async (contentRoot, platformDir) => {
			const changedPaths: string[] = [];
			await syncPlatformContentCopy(
				contentRoot,
				platformDir,
				true,
				changedPaths,
				new Map()
			);
			assert.ok(changedPaths.length > 0, "drift reported for existing platform dir");
		}
	);
});

test("cursor dialect emits .mdc rule copies with globs:/alwaysApply: frontmatter", async () => {
	await withTempRoots(
		async (contentRoot) => {
			await fs.mkdir(path.join(contentRoot, "rules"), { recursive: true });
			await fs.writeFile(
				path.join(contentRoot, "rules", "scoped.md"),
				'---\nload: paths\npaths:\n  - "**/*.tsx"\n---\n\n# Scoped rule\n',
				"utf8"
			);
			await fs.writeFile(
				path.join(contentRoot, "rules", "universal.md"),
				"# Universal rule\n",
				"utf8"
			);
		},
		async (contentRoot, platformDir) => {
			const changedPaths: string[] = [];
			await copyContentToPlatformDir(
				contentRoot,
				platformDir,
				false,
				changedPaths,
				new Map(),
				cursorRuleDialect
			);

			const scoped = await fs.readFile(
				path.join(platformDir, "rules", "scoped.mdc"),
				"utf8"
			);
			const universal = await fs.readFile(
				path.join(platformDir, "rules", "universal.mdc"),
				"utf8"
			);

			assert.match(scoped, /globs:/);
			assert.doesNotMatch(scoped, /paths:/);
			assert.match(universal, /alwaysApply: true/);

			let mdExists = true;
			try {
				await fs.access(path.join(platformDir, "rules", "scoped.md"));
			} catch {
				mdExists = false;
			}
			assert.equal(mdExists, false, "no verbatim .md copy alongside the .mdc");
		}
	);
});

test("cursor dialect cleanup removes a stale .md copy once .mdc is emitted", async () => {
	await withTempRoots(
		async (contentRoot, platformDir) => {
			await fs.mkdir(path.join(contentRoot, "rules"), { recursive: true });
			await fs.writeFile(
				path.join(contentRoot, "rules", "alpha.md"),
				"# Alpha\n",
				"utf8"
			);
			// Simulate a pre-dialect build: a verbatim .md copy plus the area
			// marker, the exact state #73 inherited.
			await fs.mkdir(path.join(platformDir, "rules"), { recursive: true });
			await fs.writeFile(
				path.join(platformDir, "rules", "alpha.md"),
				"# Alpha\n",
				"utf8"
			);
			await fs.writeFile(
				path.join(platformDir, "rules", MANAGED_MARKER),
				"Managed by scripts/ai-skills/build.ts\n",
				"utf8"
			);
		},
		async (contentRoot, platformDir) => {
			const changedPaths: string[] = [];
			await removeDeletedManagedContent(
				contentRoot,
				platformDir,
				false,
				changedPaths,
				cursorRuleDialect
			);

			let staleExists = true;
			try {
				await fs.access(path.join(platformDir, "rules", "alpha.md"));
			} catch {
				staleExists = false;
			}
			assert.equal(staleExists, false, "stale .md copy removed");
			assert.ok(
				changedPaths.includes(path.join(platformDir, "rules", "alpha.md"))
			);
		}
	);
});

test("copyContentToPlatformDir excludes a load: skill rule from the platform copy entirely", async () => {
	await withTempRoots(
		async (contentRoot) => {
			await fs.mkdir(path.join(contentRoot, "rules"), { recursive: true });
			await fs.writeFile(
				path.join(contentRoot, "rules", "skill-only.md"),
				"---\nload: skill\n---\n\n# Skill-only rule\n",
				"utf8"
			);
			await fs.writeFile(
				path.join(contentRoot, "rules", "always.md"),
				"---\nload: always\n---\n\n# Always rule\n",
				"utf8"
			);
		},
		async (contentRoot, platformDir) => {
			const changedPaths: string[] = [];
			await copyContentToPlatformDir(contentRoot, platformDir, false, changedPaths, new Map());

			let skillOnlyExists = true;
			try {
				await fs.access(path.join(platformDir, "rules", "skill-only.md"));
			} catch {
				skillOnlyExists = false;
			}
			assert.equal(skillOnlyExists, false, "load: skill rule never reaches the platform copy");

			const alwaysCopied = await fs.readFile(
				path.join(platformDir, "rules", "always.md"),
				"utf8"
			);
			assert.match(alwaysCopied, /# Always rule/);
		}
	);
});

test("copyContentToPlatformDir copies a rule missing load: (legacy consumer rule) — never silently drops it", async () => {
	await withTempRoots(
		async (contentRoot) => {
			await fs.mkdir(path.join(contentRoot, "rules"), { recursive: true });
			await fs.writeFile(
				path.join(contentRoot, "rules", "legacy.md"),
				"# Legacy rule\n\nNo load: key.\n",
				"utf8"
			);
		},
		async (contentRoot, platformDir) => {
			const changedPaths: string[] = [];
			await copyContentToPlatformDir(contentRoot, platformDir, false, changedPaths, new Map());

			const copied = await fs.readFile(path.join(platformDir, "rules", "legacy.md"), "utf8");
			assert.match(copied, /# Legacy rule/);
		}
	);
});

test("removeDeletedManagedContent sweeps a stale platform copy once its source is reclassified to load: skill", async () => {
	await withTempRoots(
		async (contentRoot, platformDir) => {
			await fs.mkdir(path.join(contentRoot, "rules"), { recursive: true });
			await fs.writeFile(
				path.join(contentRoot, "rules", "reclassified.md"),
				"---\nload: always\n---\n\n# Reclassified rule\n",
				"utf8"
			);
			const initial: string[] = [];
			await copyContentToPlatformDir(contentRoot, platformDir, false, initial, new Map());

			// The rule is reclassified to load: skill after the platform copy already
			// exists — its source file survives, only its declared load: changes.
			await fs.writeFile(
				path.join(contentRoot, "rules", "reclassified.md"),
				"---\nload: skill\n---\n\n# Reclassified rule\n",
				"utf8"
			);
		},
		async (contentRoot, platformDir) => {
			const changedPaths: string[] = [];
			await removeDeletedManagedContent(contentRoot, platformDir, false, changedPaths);

			let staleExists = true;
			try {
				await fs.access(path.join(platformDir, "rules", "reclassified.md"));
			} catch {
				staleExists = false;
			}
			assert.equal(
				staleExists,
				false,
				"stale copy removed even though the canonical source still exists"
			);
			assert.ok(
				changedPaths.includes(path.join(platformDir, "rules", "reclassified.md"))
			);
		}
	);
});

test("removeDeletedManagedContent refuses to delete from a directory missing the marker", async () => {
	await withTempRoots(
		async (contentRoot, platformDir) => {
			await fs.mkdir(path.join(platformDir, "rules"), { recursive: true });
			await fs.writeFile(
				path.join(platformDir, "rules", "hand-authored.md"),
				"# Hand-authored — never managed\n",
				"utf8"
			);
		},
		async (contentRoot, platformDir) => {
			const changedPaths: string[] = [];
			await removeDeletedManagedContent(contentRoot, platformDir, false, changedPaths);

			const handAuthored = path.join(platformDir, "rules", "hand-authored.md");
			const stillThere = await fs.readFile(handAuthored, "utf8");
			assert.match(stillThere, /Hand-authored/);
			assert.equal(changedPaths.length, 0);
		}
	);
});

/**
 * Builds a consumer's platform dirs as they stand after an earlier adopt:
 * marked areas holding PRISM's copies of `rules/alpha.md` and `rules/beta.md`
 * beside the host's own rule files, plus a marked `review/` area whose source
 * area the consumer no longer has. `beta.md`'s source is gone.
 */
async function buildAdoptedConsumer(tempRoot: string): Promise<{
	contentRoot: string;
	claudeDir: string;
	cursorDir: string;
}> {
	const contentRoot = path.join(tempRoot, ".prism");
	const claudeDir = path.join(tempRoot, ".claude");
	const cursorDir = path.join(tempRoot, ".cursor");
	const files: Record<string, string> = {
		[path.join(contentRoot, "rules", "alpha.md")]: "# Alpha\n",
		[path.join(claudeDir, "rules", MANAGED_MARKER)]: "Managed\n",
		[path.join(claudeDir, "rules", "alpha.md")]: "# Alpha\n",
		[path.join(claudeDir, "rules", "beta.md")]: "# Beta\n",
		[path.join(claudeDir, "rules", "host-own.md")]: "# Host rule\n",
		[path.join(claudeDir, "review", MANAGED_MARKER)]: "Managed\n",
		[path.join(claudeDir, "review", "host-pass.md")]: "# Host pass\n",
		[path.join(cursorDir, "rules", MANAGED_MARKER)]: "Managed\n",
		[path.join(cursorDir, "rules", "alpha.mdc")]: "---\nalwaysApply: true\n---\n# Alpha\n",
		[path.join(cursorDir, "rules", "beta.mdc")]: "---\nalwaysApply: true\n---\n# Beta\n",
		[path.join(cursorDir, "rules", "next-image.mdc")]: "# Host cursor rule\n",
	};
	for (const [filePath, content] of Object.entries(files)) {
		await fs.mkdir(path.dirname(filePath), { recursive: true });
		await fs.writeFile(filePath, content, "utf8");
	}

	return { contentRoot, claudeDir, cursorDir };
}

async function withTempDir(run: (tempRoot: string) => Promise<void>): Promise<void> {
	const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "prism-content-consumer-"));
	try {
		await run(tempRoot);
	} finally {
		await fs.rm(tempRoot, { force: true, recursive: true });
	}
}

async function checkExists(filePath: string): Promise<boolean> {
	try {
		await fs.access(filePath);
		return true;
	} catch {
		return false;
	}
}

const RECORDED_ALPHA_AND_BETA = new Set(["rules/alpha.md", "rules/beta.md"]);

test("a consumer content sync keeps the host's own rule files and removes a recorded copy whose source is gone", async () => {
	await withTempDir(async (tempRoot) => {
		const { contentRoot, claudeDir, cursorDir } = await buildAdoptedConsumer(tempRoot);
		const replaced: ReplacedContentFile[] = [];

		await syncAllPlatformContentCopies(
			contentRoot,
			[
				{ dir: claudeDir, dialect: verbatimRuleDialect },
				{ dir: cursorDir, dialect: cursorRuleDialect },
			],
			false,
			[],
			new Map(),
			"",
			{ recordedSources: RECORDED_ALPHA_AND_BETA, replaced, backupFile: backupConsumerFile }
		);

		assert.equal(await fs.readFile(path.join(claudeDir, "rules", "host-own.md"), "utf8"), "# Host rule\n");
		assert.equal(await fs.readFile(path.join(claudeDir, "review", "host-pass.md"), "utf8"), "# Host pass\n");
		assert.equal(
			await fs.readFile(path.join(cursorDir, "rules", "next-image.mdc"), "utf8"),
			"# Host cursor rule\n"
		);
		assert.equal(await checkExists(path.join(claudeDir, "rules", "beta.md")), false);
		assert.equal(await checkExists(path.join(cursorDir, "rules", "beta.mdc")), false);
		assert.equal(await checkExists(path.join(claudeDir, "rules", "alpha.md")), true);
		assert.deepEqual(replaced, []);
	});
});

test("removeManagedContentAreas on a consumer run removes only recorded copies, then the marker and emptied dirs", async () => {
	await withTempDir(async (tempRoot) => {
		const { claudeDir, cursorDir } = await buildAdoptedConsumer(tempRoot);
		const templatesArea = path.join(claudeDir, "templates");
		await fs.mkdir(path.join(templatesArea, "nested"), { recursive: true });
		await fs.writeFile(path.join(templatesArea, MANAGED_MARKER), "Managed\n", "utf8");
		await fs.writeFile(path.join(templatesArea, "nested", "plan.md"), "# Plan\n", "utf8");
		const consumerRun = {
			recordedSources: new Set([...RECORDED_ALPHA_AND_BETA, "templates/nested/plan.md"]),
			replaced: [],
			backupFile: backupConsumerFile,
		};

		await removeManagedContentAreas(claudeDir, false, [], verbatimRuleDialect, consumerRun);
		await removeManagedContentAreas(cursorDir, false, [], cursorRuleDialect, consumerRun);

		assert.equal(await fs.readFile(path.join(claudeDir, "rules", "host-own.md"), "utf8"), "# Host rule\n");
		assert.equal(await fs.readFile(path.join(claudeDir, "review", "host-pass.md"), "utf8"), "# Host pass\n");
		assert.equal(
			await fs.readFile(path.join(cursorDir, "rules", "next-image.mdc"), "utf8"),
			"# Host cursor rule\n"
		);
		assert.equal(await checkExists(path.join(claudeDir, "rules", "alpha.md")), false);
		assert.equal(await checkExists(path.join(cursorDir, "rules", "alpha.mdc")), false);
		assert.equal(await checkExists(path.join(claudeDir, "rules", MANAGED_MARKER)), false);
		assert.equal(await checkExists(templatesArea), false);
	});
});

test("a consumer content sync backs up a host file at a target name before PRISM's copy replaces it", async () => {
	await withTempDir(async (tempRoot) => {
		const contentRoot = path.join(tempRoot, ".prism");
		const claudeDir = path.join(tempRoot, ".claude");
		await fs.mkdir(path.join(contentRoot, "rules"), { recursive: true });
		await fs.mkdir(path.join(claudeDir, "rules"), { recursive: true });
		await fs.writeFile(path.join(contentRoot, "rules", "alpha.md"), "# Alpha\n", "utf8");
		await fs.writeFile(path.join(contentRoot, "rules", "same.md"), "# Same\n", "utf8");
		const target = path.join(claudeDir, "rules", "alpha.md");
		await fs.writeFile(target, "# The host's alpha\n", "utf8");
		await fs.writeFile(path.join(claudeDir, "rules", "same.md"), "# Same\n", "utf8");
		const replaced: ReplacedContentFile[] = [];

		await syncAllPlatformContentCopies(
			contentRoot,
			[{ dir: claudeDir, dialect: verbatimRuleDialect }],
			false,
			[],
			new Map(),
			"",
			{ recordedSources: null, replaced, backupFile: backupConsumerFile }
		);

		assert.equal(await fs.readFile(`${target}.bak`, "utf8"), "# The host's alpha\n");
		assert.equal(await fs.readFile(target, "utf8"), "# Alpha\n");
		assert.deepEqual(replaced, [{ path: target, backupPath: `${target}.bak` }]);
		assert.equal(await checkExists(path.join(claudeDir, "rules", "same.md.bak")), false);
	});
});

test("a consumer content sync rewrites its own recorded copy without a backup", async () => {
	await withTempDir(async (tempRoot) => {
		const contentRoot = path.join(tempRoot, ".prism");
		const claudeDir = path.join(tempRoot, ".claude");
		await fs.mkdir(path.join(contentRoot, "rules"), { recursive: true });
		await fs.mkdir(path.join(claudeDir, "rules"), { recursive: true });
		await fs.writeFile(path.join(contentRoot, "rules", "alpha.md"), "# Alpha v2\n", "utf8");
		const target = path.join(claudeDir, "rules", "alpha.md");
		await fs.writeFile(target, "# Alpha v1\n", "utf8");
		const replaced: ReplacedContentFile[] = [];

		await syncAllPlatformContentCopies(
			contentRoot,
			[{ dir: claudeDir, dialect: verbatimRuleDialect }],
			false,
			[],
			new Map(),
			"",
			{ recordedSources: new Set(["rules/alpha.md"]), replaced, backupFile: backupConsumerFile }
		);

		assert.equal(await fs.readFile(target, "utf8"), "# Alpha v2\n");
		assert.equal(await checkExists(`${target}.bak`), false);
		assert.deepEqual(replaced, []);
	});
});

test("with a previous manifest, a consumer content sync backs up a host file only at a new PRISM-owned source's name", async () => {
	await withTempDir(async (tempRoot) => {
		const contentRoot = path.join(tempRoot, ".prism");
		const claudeDir = path.join(tempRoot, ".claude");
		const files: Record<string, string> = {
			[path.join(contentRoot, "rules", "new-rule.md")]: "# New rule\n",
			[path.join(contentRoot, "architect", "manifest.json")]: '{"routes":[]}\n',
			[path.join(claudeDir, "rules", "new-rule.md")]: "# The host's rule\n",
			[path.join(claudeDir, "architect", "manifest.json")]: '{"routes":["old"]}\n',
		};
		for (const [filePath, content] of Object.entries(files)) {
			await fs.mkdir(path.dirname(filePath), { recursive: true });
			await fs.writeFile(filePath, content, "utf8");
		}
		const replaced: ReplacedContentFile[] = [];

		await syncAllPlatformContentCopies(
			contentRoot,
			[{ dir: claudeDir, dialect: verbatimRuleDialect }],
			false,
			[],
			new Map(),
			"",
			{ recordedSources: new Set(["rules/other.md"]), replaced, backupFile: backupConsumerFile }
		);

		const ruleTarget = path.join(claudeDir, "rules", "new-rule.md");
		const manifestTarget = path.join(claudeDir, "architect", "manifest.json");
		assert.equal(await fs.readFile(`${ruleTarget}.bak`, "utf8"), "# The host's rule\n");
		assert.equal(await checkExists(`${manifestTarget}.bak`), false);
		assert.equal(await fs.readFile(manifestTarget, "utf8"), '{"routes":[]}\n');
		assert.deepEqual(replaced, [{ path: ruleTarget, backupPath: `${ruleTarget}.bak` }]);
	});
});

/**
 * Builds a consumer whose `.prism/architect/` held a flat product doc,
 * `payments.md`, that PRISM copied into all three hosts. The sync manifest
 * never records a consumer-owned source, and each host also has its own
 * unrecorded rule file.
 */
async function buildConsumerWithFlatArchitectDoc(tempRoot: string): Promise<{
	contentRoot: string;
	platformDirs: { dir: string; dialect: typeof verbatimRuleDialect }[];
}> {
	const contentRoot = path.join(tempRoot, ".prism");
	const platformDirs = [
		{ dir: path.join(tempRoot, ".claude"), dialect: verbatimRuleDialect },
		{ dir: path.join(tempRoot, ".codex"), dialect: verbatimRuleDialect },
		{ dir: path.join(tempRoot, ".cursor"), dialect: cursorRuleDialect },
	];
	await fs.mkdir(path.join(contentRoot, "architect", "_toolkit"), { recursive: true });
	await fs.writeFile(path.join(contentRoot, "architect", "_toolkit", "kept.md"), "# Kept\n", "utf8");
	for (const { dir } of platformDirs) {
		const ruleName = dir.endsWith(".cursor") ? "host-own.mdc" : "host-own.md";
		const files: Record<string, string> = {
			[path.join(dir, "architect", MANAGED_MARKER)]: "Managed\n",
			[path.join(dir, "architect", "payments.md")]: "# Payments\n",
			[path.join(dir, "architect", "_toolkit", "kept.md")]: "# Kept\n",
			[path.join(dir, "rules", MANAGED_MARKER)]: "Managed\n",
			[path.join(dir, "rules", ruleName)]: "# Host rule\n",
		};
		for (const [filePath, content] of Object.entries(files)) {
			await fs.mkdir(path.dirname(filePath), { recursive: true });
			await fs.writeFile(filePath, content, "utf8");
		}
	}

	return { contentRoot, platformDirs };
}

test("a consumer content sync removes every host's copy of a flat architect doc the consumer deleted, and keeps each host's own rule file", async () => {
	await withTempDir(async (tempRoot) => {
		const { contentRoot, platformDirs } = await buildConsumerWithFlatArchitectDoc(tempRoot);

		await syncAllPlatformContentCopies(contentRoot, platformDirs, false, [], new Map(), "", {
			recordedSources: new Set(["architect/_toolkit/kept.md"]),
			replaced: [],
			backupFile: backupConsumerFile,
		});

		for (const { dir } of platformDirs) {
			const ruleName = dir.endsWith(".cursor") ? "host-own.mdc" : "host-own.md";
			assert.equal(await checkExists(path.join(dir, "architect", "payments.md")), false, dir);
			assert.equal(await checkExists(path.join(dir, "architect", "_toolkit", "kept.md")), true, dir);
			assert.equal(await fs.readFile(path.join(dir, "rules", ruleName), "utf8"), "# Host rule\n");
		}
	});
});

test("removeManagedContentAreas on a consumer run backs up and removes a copy of a consumer-owned source whose source still exists", async () => {
	await withTempDir(async (tempRoot) => {
		const { contentRoot, platformDirs } = await buildConsumerWithFlatArchitectDoc(tempRoot);
		await fs.writeFile(path.join(contentRoot, "architect", "payments.md"), "# Payments\n", "utf8");
		const [claude] = platformDirs;

		await removeManagedContentAreas(claude.dir, false, [], claude.dialect, {
			recordedSources: new Set(["architect/_toolkit/kept.md"]),
			replaced: [],
			backupFile: backupConsumerFile,
		});

		const copy = path.join(claude.dir, "architect", "payments.md");
		assert.equal(await checkExists(copy), false);
		assert.equal(await fs.readFile(`${copy}.bak`, "utf8"), "# Payments\n");
		assert.equal(await checkExists(path.join(claude.dir, "architect", "_toolkit")), false);
		assert.equal(await fs.readFile(path.join(claude.dir, "rules", "host-own.md"), "utf8"), "# Host rule\n");
	});
});

/**
 * Builds a consumer on its first sync: no previous manifest, and a host whose
 * own `.claude/architect/` holds `host-notes.md` beside an area adopt marked.
 * The note's path classifies `consumer` as a flat architect doc, though PRISM
 * never copied it.
 */
async function buildHostWithOwnArchitectNote(tempRoot: string): Promise<{
	contentRoot: string;
	claudeDir: string;
	hostNote: string;
}> {
	const contentRoot = path.join(tempRoot, ".prism");
	const claudeDir = path.join(tempRoot, ".claude");
	const hostNote = path.join(claudeDir, "architect", "host-notes.md");
	const files: Record<string, string> = {
		[path.join(contentRoot, "architect", "_toolkit", "kept.md")]: "# Kept\n",
		[path.join(claudeDir, "architect", MANAGED_MARKER)]: "Managed\n",
		[hostNote]: "# Host notes\n",
	};
	for (const [filePath, content] of Object.entries(files)) {
		await fs.mkdir(path.dirname(filePath), { recursive: true });
		await fs.writeFile(filePath, content, "utf8");
	}

	return { contentRoot, claudeDir, hostNote };
}

test("a first consumer content sync keeps a host file whose path classifies consumer", async () => {
	await withTempDir(async (tempRoot) => {
		const { contentRoot, claudeDir, hostNote } = await buildHostWithOwnArchitectNote(tempRoot);

		await syncAllPlatformContentCopies(
			contentRoot,
			[{ dir: claudeDir, dialect: verbatimRuleDialect }],
			false,
			[],
			new Map(),
			"",
			{ recordedSources: null, replaced: [], backupFile: backupConsumerFile }
		);

		assert.equal(await fs.readFile(hostNote, "utf8"), "# Host notes\n");
		assert.equal(await checkExists(`${hostNote}.bak`), false);
	});
});

test("removeManagedContentAreas with no previous manifest keeps a host file whose path classifies consumer", async () => {
	await withTempDir(async (tempRoot) => {
		const { claudeDir, hostNote } = await buildHostWithOwnArchitectNote(tempRoot);

		await removeManagedContentAreas(claudeDir, false, [], verbatimRuleDialect, {
			recordedSources: null,
			replaced: [],
			backupFile: backupConsumerFile,
		});

		assert.equal(await fs.readFile(hostNote, "utf8"), "# Host notes\n");
		assert.equal(await checkExists(path.join(claudeDir, "architect", MANAGED_MARKER)), false);
	});
});

test("with a previous manifest, consumer cleanup backs up an unrecorded consumer-classified file before removing it", async () => {
	await withTempDir(async (tempRoot) => {
		const { contentRoot, claudeDir, hostNote } = await buildHostWithOwnArchitectNote(tempRoot);
		const recordedSources = new Set(["architect/_toolkit/kept.md"]);
		const replaced: ReplacedContentFile[] = [];

		await syncAllPlatformContentCopies(
			contentRoot,
			[{ dir: claudeDir, dialect: verbatimRuleDialect }],
			false,
			[],
			new Map(),
			"",
			{ recordedSources, replaced, backupFile: backupConsumerFile }
		);

		assert.equal(await checkExists(hostNote), false);
		assert.equal(await fs.readFile(`${hostNote}.bak`, "utf8"), "# Host notes\n");
		assert.deepEqual(replaced, [{ path: hostNote, backupPath: `${hostNote}.bak`, removed: true }]);
	});
});

test("removeManagedContentAreas with a previous manifest backs up an unrecorded consumer-classified file before removing it", async () => {
	await withTempDir(async (tempRoot) => {
		const { claudeDir, hostNote } = await buildHostWithOwnArchitectNote(tempRoot);
		const replaced: ReplacedContentFile[] = [];

		await removeManagedContentAreas(claudeDir, false, [], verbatimRuleDialect, {
			recordedSources: new Set(["architect/_toolkit/kept.md"]),
			replaced,
			backupFile: backupConsumerFile,
		});

		assert.equal(await checkExists(hostNote), false);
		assert.equal(await fs.readFile(`${hostNote}.bak`, "utf8"), "# Host notes\n");
		assert.deepEqual(replaced, [{ path: hostNote, backupPath: `${hostNote}.bak`, removed: true }]);
	});
});

test("with an install record, consumer cleanup keeps an unrecorded consumer-classified file in place with no backup", async () => {
	await withTempDir(async (tempRoot) => {
		const { contentRoot, claudeDir, hostNote } = await buildHostWithOwnArchitectNote(tempRoot);
		const replaced: ReplacedContentFile[] = [];

		await syncAllPlatformContentCopies(
			contentRoot,
			[{ dir: claudeDir, dialect: verbatimRuleDialect }],
			false,
			[],
			new Map(),
			"",
			{
				recordedSources: new Set(["architect/_toolkit/kept.md"]),
				recordedTargets: new Set([path.join(claudeDir, "architect", "_toolkit", "kept.md")]),
				replaced,
				backupFile: backupConsumerFile,
			}
		);

		assert.equal(await fs.readFile(hostNote, "utf8"), "# Host notes\n");
		assert.equal(await checkExists(`${hostNote}.bak`), false);
		assert.deepEqual(replaced, []);
	});
});

test("removeManagedContentAreas with an install record removes only the copies the record or the manifest lists", async () => {
	await withTempDir(async (tempRoot) => {
		const { contentRoot, platformDirs } = await buildConsumerWithFlatArchitectDoc(tempRoot);
		await fs.writeFile(path.join(contentRoot, "architect", "payments.md"), "# Payments\n", "utf8");
		const [claude] = platformDirs;
		const recordedCopy = path.join(claude.dir, "architect", "payments.md");
		const hostNote = path.join(claude.dir, "architect", "host-notes.md");
		await fs.writeFile(hostNote, "# Host notes\n", "utf8");
		const replaced: ReplacedContentFile[] = [];

		await removeManagedContentAreas(claude.dir, false, [], claude.dialect, {
			recordedSources: new Set(["architect/_toolkit/kept.md"]),
			recordedTargets: new Set([recordedCopy]),
			replaced,
			backupFile: backupConsumerFile,
		});

		assert.equal(await checkExists(recordedCopy), false);
		assert.equal(await checkExists(`${recordedCopy}.bak`), false);
		assert.equal(await checkExists(path.join(claude.dir, "architect", "_toolkit", "kept.md")), false);
		assert.equal(await fs.readFile(hostNote, "utf8"), "# Host notes\n");
		assert.equal(await checkExists(`${hostNote}.bak`), false);
		assert.deepEqual(replaced, []);
		assert.equal(await fs.readFile(path.join(claude.dir, "rules", "host-own.md"), "utf8"), "# Host rule\n");
	});
});

test("copyContentToPlatformDir resolves every token across the real install seed without throwing", async () => {
	// The adopt-path content-copy step runs substituteTokens over each seeded
	// file. A seed file carrying a non-resolvable example literal (a bare
	// `${UPPER_SNAKE}` that isn't a real token) makes substituteTokens fail-fast
	// with Unknown token, breaking prism:adopt. This exercises the real seed tree
	// with a real consumer tokenMap so any such literal surfaces as a test
	// failure here rather than at adopt time.
	const seedRoot = path.join(repoRoot, "templates", "install", ".prism");
	const tokenMap = deriveTokenMap(loadConfig(repoRoot));
	const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), "prism-adopt-seed-"));

	try {
		await assert.doesNotReject(
			copyContentToPlatformDir(seedRoot, outputDir, false, [], tokenMap),
			"adopt content-copy over the real install seed must not throw on any token"
		);
	} finally {
		await fs.rm(outputDir, { force: true, recursive: true });
	}
});

/**
 * Recursively lists every file under `dir` as a path relative to `dir`.
 */
async function listFilesRecursive(
	dir: string,
	base = ""
): Promise<string[]> {
	const entries = await fs.readdir(dir, { withFileTypes: true });
	const out: string[] = [];

	for (const entry of entries) {
		const relPath = base ? `${base}/${entry.name}` : entry.name;

		if (entry.isDirectory()) {
			out.push(...(await listFilesRecursive(path.join(dir, entry.name), relPath)));
		} else {
			out.push(relPath);
		}
	}

	return out;
}

test("no seed spec/ file silently substitutes a real-token literal that its canonical counterpart preserves", async () => {
	// The throw-class regression above (Unknown token) only catches seed files
	// carrying a *non-resolvable* literal. A seed file carrying a *real* token
	// literal in prose meant to show the literal — e.g. ADR-0032 illustrating
	// `Thrive` -> `${PROJECT}` — substitutes silently on the adopt content-copy
	// path, corrupting the very illustration the ADR exists to explain. No throw
	// fires, so the throw-only test misses it. Canonical dodges the corruption by
	// writing such illustrations in the `${...}` form, which the substitution
	// pattern does not match. This drives the whole seed spec/ tree through the
	// real substitution engine and asserts every substitution that fires in a
	// seed file also fires in its canonical counterpart — a substitution present
	// in the seed output but absent from canonical is exactly the corruption.
	// Sentinel token values make a fired substitution detectable in the output.
	const seedRoot = path.join(repoRoot, "templates", "install", ".prism", "spec");
	const canonicalRoot = path.join(repoRoot, ".prism", "spec");

	const sentinelMap = new Map(deriveTokenMap(loadConfig(repoRoot)));
	const sentinels: Record<string, string> = {
		PROJECT: "ZZSENTINELPROJECT",
		PROJECT_LOWERCASE: "zzsentinelproject",
		ORG: "ZZSENTINELORG",
		TICKET_PREFIX: "ZZSENTINELPREFIX",
		TICKET_PREFIX_LOWERCASE: "zzsentinelprefix",
		GITHUB_OWNER: "zz-sentinel-owner",
		GITHUB_OWNER_LOWERCASE: "zz-sentinel-owner",
		GITHUB_REPO: "zz-sentinel-repo",
	};
	for (const [token, value] of Object.entries(sentinels)) {
		if (sentinelMap.has(token)) {
			sentinelMap.set(token, value);
		}
	}
	const sentinelValues = [...new Set(Object.values(sentinels))];

	const corruptions: string[] = [];

	for (const relPath of await listFilesRecursive(seedRoot)) {
		const canonicalPath = path.join(canonicalRoot, relPath);

		let canonicalRaw: string;
		try {
			canonicalRaw = await fs.readFile(canonicalPath, "utf8");
		} catch {
			// Seed files with no canonical counterpart can't be compared; the seed
			// tree is a subset of canonical today, so this branch is a guard, not an
			// expected path.
			continue;
		}

		const seedSubstituted = substituteTokens(
			await fs.readFile(path.join(seedRoot, relPath), "utf8"),
			sentinelMap
		);
		const canonicalSubstituted = substituteTokens(canonicalRaw, sentinelMap);

		for (const value of sentinelValues) {
			if (seedSubstituted.includes(value) && !canonicalSubstituted.includes(value)) {
				corruptions.push(`${relPath} (introduces ${value})`);
			}
		}
	}

	assert.deepEqual(
		corruptions,
		[],
		`seed spec/ files corrupt an intended-literal illustration via token substitution: ${corruptions.join(", ")}`
	);
});
