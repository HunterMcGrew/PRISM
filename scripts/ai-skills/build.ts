#!/usr/bin/env tsx
/**
 * PRISM canonical-source build.
 *
 * Reads `.ai-skills/skills/<id>/{frontmatter.yml, shared.md, claude.md, codex.md, cursor.md}`
 * and generates platform-specific outputs:
 *   - .claude/skills/<id>/SKILL.md
 *   - .agents/skills/<id>/SKILL.md (Codex)
 *   - .codex/agents/<id>.toml (Codex agent adapter)
 *   - .cursor/skills/<id>/SKILL.md (Cursor)
 *   - .codex/codex-config.toml
 *
 * Run `pnpm prism:build` to regenerate, or `pnpm prism:check` to fail on drift.
 *
 * Ported from TracTru/thrive#1758's scripts/ai-skills/sync.ts. Renamed to
 * build.ts to free up "sync" for the future Phase 2 consumer-side install flow.
 */
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import {
	collectTier1RuleBodies,
	measureLeadSectionEnds,
	renderTier1Block,
	replaceTier1Block,
} from "./agents-md-block";
import {
	CODEX_DEFAULT_PROJECT_DOC_MAX_BYTES,
	syncCodexProjectDocLimit,
} from "./codex-project-doc";
import { compileMatcher } from "./hooks/lib/match.mjs";
import { deriveTokenMap, loadConfig, substituteTokens } from "./lib/tokens";
import { isDirectCliEntry } from "./lib/cli-entry";
import { runBomGuard } from "./bom-guard";
import {
	runConsumerSeedLiteralGuard,
	runLeftoverTokenGuard,
	runLiteralGuard,
} from "./literal-guard";
import { runPathGuard } from "./path-guard";
import {
	ALWAYS_ON_WORD_CEILING,
	assertRuleBudget,
	measureAlwaysOnRules,
	type RuleBudget,
} from "./rule-budget";
import { classifyPath } from "./ownership";
import { isSkillLoadRuleFile, validateCanonicalRuleLoadDeclarations } from "./rule-load";
import { generateSyncManifest, writeSyncManifest } from "./sync-manifest";
import {
	codexRuleDialect,
	cursorRuleDialect,
	type RuleDialect,
	verbatimRuleDialect,
} from "./rule-dialect";
import {
	buildRoleMap,
	generatePlatformSkills,
	GENERATED_MARKDOWN_HEADER_LINE,
	type RolesDefinitions,
} from "./generate-skills";
import {
	BACKUP_BASENAME_PATTERN,
	buildPlatformDirs,
	ensureDirectory,
	filesAreEqual,
	GENERATED_HEADER_LINE,
	listRelativeDirectoryEntries,
	loadPathDefinitions,
	MANAGED_MARKER,
	pathExists,
	readFileIfExists,
	writeFileIfChanged,
} from "./utils";

export {
	buildClaudeAgentMarkdown,
	buildCodexAgentToml,
	buildRoleMap,
	CLAUDE_AGENT_EFFORT_DEFAULTS,
	CLAUDE_AGENT_MODEL_DEFAULTS,
	type RoleDefinition,
	type RolesDefinitions,
} from "./generate-skills";
export { listRelativeDirectoryEntries } from "./utils";

export interface SeedCuration {
	excluded: string[];
	curated: string[];
	/**
	 * Files that ship to consumers with their seed twin kept byte-identical to
	 * canonical. `curated` also ships, but its twin is the author's to maintain
	 * and the build neither writes nor compares it — so a canonical edit to a
	 * `curated` file leaves the consumer copy frozen at its old content.
	 * `mirrored` is the bucket for a file that must not drift: the build writes
	 * the twin on every run and `prism:check` fails when the two differ. An
	 * entry that also appears in `renames` is compared against its renamed seed
	 * path, which is how a renamed twin earns a content gate without forcing
	 * one on `architect/manifest.stub.json`, whose divergence is intentional.
	 */
	mirrored?: string[];
	seedOnly: string[];
	renames: Record<string, string>;
}

/**
 * A host file a consumer content sync replaced, or removed when `removed` is
 * set, and the backup holding its bytes.
 */
export interface ReplacedContentFile {
	path: string;
	backupPath: string;
	removed?: true;
}

/**
 * Scopes a consumer's base content sync to the copies PRISM wrote.
 *
 * A consumer's platform dirs can hold the host's own files beside PRISM's
 * copies, and adopt marks a host's existing `rules/` dir as managed, so the
 * area marker no longer proves PRISM wrote a file. The previous sync manifest
 * does: a copy is PRISM's when the manifest recorded its source. A copy of a
 * consumer-owned source is never recorded, so cleanup backs it up before
 * removing it. PRISM's own build passes no run and keeps its marker-based
 * cleanup.
 */
export interface ConsumerContentRun {
	/**
	 * Content-root-relative POSIX source paths in the previous sync manifest,
	 * read before the file pass rewrites it, or null when there is none yet.
	 */
	recordedSources: ReadonlySet<string> | null;
	/**
	 * Absolute paths of the copies the install record lists as PRISM's, or
	 * null or absent when the repo has no record, as on an install from before
	 * it.
	 */
	recordedTargets?: ReadonlySet<string> | null;
	/** Receives each host file a copy replaced. */
	replaced: ReplacedContentFile[];
	/**
	 * Copies a file to a free `.bak` name and returns it. `update.ts` passes
	 * `backupConsumerFile`, which this module cannot import without a cycle.
	 */
	backupFile: (absolutePath: string, dryRun: boolean) => Promise<string>;
}

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = process.env.PRISM_REPO_ROOT
	? path.resolve(process.env.PRISM_REPO_ROOT)
	: path.resolve(scriptDirectory, "../..");

const checkMode = process.argv.includes("--check");
const changedPaths: string[] = [];

async function loadJsonFile<T>(
	relativePath: string,
	fileLabel: string
): Promise<T> {
	const absolutePath = path.join(repoRoot, relativePath);
	if (!(await pathExists(absolutePath))) {
		throw new Error(`Missing ${fileLabel}: ${absolutePath}`);
	}

	try {
		return JSON.parse(await fs.readFile(absolutePath, "utf8")) as T;
	} catch (error) {
		throw new Error(
			`Invalid ${fileLabel} JSON at ${absolutePath}: ${error instanceof Error ? error.message : String(error)}`
		);
	}
}

/**
 * Areas under the canonical contentRoot (.prism/) that get mirrored to every
 * platform copy directory. Agent-written areas (plans/, lessons.md) are
 * deliberately excluded — those live only at canonical.
 */
export const COPIED_CONTENT_AREAS = [
	"rules",
	"architect",
	"spec",
	"templates",
	"references",
	"review",
] as const;
const COPIED_LOOSE_FILES = ["SPEC.md"] as const;

/**
 * Builds the lookup for `seed-curation.json`'s `excluded` list. An entry is an
 * exact path, or a glob when it holds a `*`, so a whole consumer-owned folder
 * such as `review/stack/**` is excluded without listing each file.
 */
export function buildExcludedMatcher(excluded: readonly string[]): (relPath: string) => boolean {
	const exact = new Set(excluded.filter((entry) => !entry.includes("*")));
	const globs = excluded.filter((entry) => entry.includes("*")).map((entry) => compileMatcher(entry));

	return (relPath) => exact.has(relPath) || globs.some((matches) => matches(relPath));
}

/** The `COPIED_CONTENT_AREAS` entry whose files carry `load:` frontmatter semantics. */
const RULES_AREA_NAME = "rules";

/**
 * Copies all managed content areas from `contentRoot` into `platformDir`,
 * applying token substitution and dialect transformation per file.
 *
 * `targetSubpath` controls where within each area dir the output lands:
 * `""` (default) writes directly into `<platformDir>/<area>/` (base pass);
 * `"custom"` writes into `<platformDir>/<area>/custom/` (overlay pass).
 *
 * Within the `rules` area, a file declaring `load: skill` is skipped entirely
 * — Tier-3 rules never reach any platform's always-on rules surface; they
 * exist only under the canonical (or consumer) `.prism/rules/`. The check
 * reads `load:` in `"warn"` mode so a legacy rule with no declaration copies
 * as before rather than being silently dropped (the ratified consumer-facing
 * default), regardless of which caller (PRISM's own build or a consumer's
 * `prism update`) is running this pass.
 *
 * A backup (`BACKUP_BASENAME_PATTERN`) is never copied. It holds a host's
 * bytes, and a mirrored one could take the place of the backup a host's own
 * platform file gets at the same name.
 *
 * With `consumerRun`, a host file at a target name is backed up before PRISM's
 * copy replaces it (see `checkIsHostOwnedTarget`).
 */
export async function copyContentToPlatformDir(
	contentRoot: string,
	platformDir: string,
	checkModeArg: boolean,
	changedPathsArg: string[],
	tokenMap: Map<string, string>,
	dialect: RuleDialect = verbatimRuleDialect,
	targetSubpath = "",
	consumerRun?: ConsumerContentRun
): Promise<void> {
	for (const area of COPIED_CONTENT_AREAS) {
		const sourceArea = path.join(contentRoot, area);
		const targetArea = path.join(platformDir, area, targetSubpath);
		if (!(await pathExists(sourceArea))) {
			continue;
		}

		const entries = await listRelativeDirectoryEntries(sourceArea);
		for (const entry of entries) {
			if (entry.kind !== "file" || BACKUP_BASENAME_PATTERN.test(path.basename(entry.relativePath))) {
				continue;
			}
			const sourcePath = path.join(sourceArea, entry.relativePath);
			if (area === RULES_AREA_NAME && (await isSkillLoadRuleFile(sourcePath))) {
				continue;
			}
			const targetRelativePath = dialect.mapTargetRelativePath(
				area,
				entry.relativePath
			);
			const targetPath = path.join(targetArea, targetRelativePath);
			await copyContentFileWithSubstitution(
				sourcePath,
				targetPath,
				checkModeArg,
				changedPathsArg,
				tokenMap,
				(content) => dialect.transformContent(area, content),
				consumerRun && { run: consumerRun, sourceKey: toSourceKey(area, entry.relativePath) }
			);
		}

		await writeFileIfChanged(
			path.join(targetArea, MANAGED_MARKER),
			"Managed by scripts/ai-skills/build.ts\n",
			checkModeArg,
			changedPathsArg
		);
	}

	// Loose files (SPEC.md) belong to the base content pass only. The overlay
	// (.prism/custom) mirrors the area dirs, not the loose top-level files, so
	// it never carries a SPEC.md to copy. Skip them when emitting into a subpath.
	if (targetSubpath !== "") {
		return;
	}

	for (const looseFile of COPIED_LOOSE_FILES) {
		const sourcePath = path.join(contentRoot, looseFile);
		const targetPath = path.join(platformDir, looseFile);
		if (!(await pathExists(sourcePath))) {
			continue;
		}
		await copyContentFileWithSubstitution(
			sourcePath,
			targetPath,
			checkModeArg,
			changedPathsArg,
			tokenMap,
			undefined,
			consumerRun && { run: consumerRun, sourceKey: looseFile }
		);
	}
}

/** The sync manifest's key for a file under a copied area: POSIX, relative to the content root. */
function toSourceKey(area: string, sourceRelativePath: string): string {
	return [area, ...sourceRelativePath.split(path.sep)].join("/");
}

/**
 * Whether an existing target belongs to the host rather than to an earlier
 * PRISM sync.
 *
 * With no previous manifest, nothing on disk is PRISM's yet. With one, a copy
 * of a recorded source is PRISM's. A copy of a consumer-owned source, such as
 * `architect/manifest.json`, is never recorded, but PRISM has copied it on
 * every sync since the manifest was written, so only an unrecorded
 * PRISM-owned source (new in this version) can land on a host file.
 */
function checkIsHostOwnedTarget(run: ConsumerContentRun, sourceKey: string): boolean {
	if (run.recordedSources === null) {
		return true;
	}

	return !run.recordedSources.has(sourceKey) && classifyPath(sourceKey) === "prism";
}

/**
 * Reads a canonical-content file, substitutes tokens against the build's
 * token map, and writes the substituted form to its platform-copy target.
 * Drift detection compares the on-disk target against the substituted output,
 * so `prism:check` operates on the post-substitution form — what consumers
 * actually load — not on the canonical-with-token-literals source.
 *
 * `consumer` backs up a host-owned target before the copy replaces it.
 */
async function copyContentFileWithSubstitution(
	sourcePath: string,
	targetPath: string,
	checkModeArg: boolean,
	changedPathsArg: string[],
	tokenMap: Map<string, string>,
	transformContent: (content: string) => string = (content) => content,
	consumer?: { run: ConsumerContentRun; sourceKey: string }
): Promise<void> {
	const sourceContent = await fs.readFile(sourcePath, "utf8");
	const substituted = transformContent(substituteTokens(sourceContent, tokenMap));

	if (consumer && checkIsHostOwnedTarget(consumer.run, consumer.sourceKey)) {
		const existing = await readFileIfExists(targetPath);
		if (existing !== null && existing !== substituted) {
			const backupPath = await consumer.run.backupFile(targetPath, checkModeArg);
			consumer.run.replaced.push({ path: targetPath, backupPath });
			changedPathsArg.push(backupPath);
		}
	}

	await writeFileIfChanged(
		targetPath,
		substituted,
		checkModeArg,
		changedPathsArg
	);
}

/**
 * Wraps the per-platform copy + cleanup so platforms without managed content
 * are treated as opt-out in check mode rather than reported as drift. The
 * signal is the area-level managed marker — if no copied area carries it,
 * `prism:build` has never run for this platform and a fresh clone shouldn't
 * fail `prism:check` over it. Once any area is built, the marker is present
 * and drift detection picks the platform up on subsequent checks.
 *
 * Plain "does the platform dir exist" isn't a strong enough signal because
 * `ensureDirectory(targetRoots.codexAgents)` materializes `.codex/` early in
 * main() for the skill-output side of the build, even when no content copy
 * has happened.
 *
 * `consumerRun` applies to the base pass only. The overlay's `custom/` subdir
 * is written by nothing but PRISM's overlay pass, and its sources under
 * `.prism/custom/` are never in the sync manifest, so its cleanup stays
 * marker-based.
 */
export async function syncPlatformContentCopy(
	contentRoot: string,
	platformDir: string,
	checkModeArg: boolean,
	changedPathsArg: string[],
	tokenMap: Map<string, string>,
	dialect: RuleDialect = verbatimRuleDialect,
	targetSubpath = "",
	consumerRun?: ConsumerContentRun
): Promise<void> {
	if (
		checkModeArg &&
		!(await platformHasManagedContent(platformDir, targetSubpath))
	) {
		return;
	}

	const baseRun = targetSubpath === "" ? consumerRun : undefined;
	await copyContentToPlatformDir(
		contentRoot,
		platformDir,
		checkModeArg,
		changedPathsArg,
		tokenMap,
		dialect,
		targetSubpath,
		baseRun
	);
	await removeDeletedManagedContent(
		contentRoot,
		platformDir,
		checkModeArg,
		changedPathsArg,
		dialect,
		targetSubpath,
		baseRun
	);
}

/**
 * Runs `syncPlatformContentCopy` for every platform dir, each with its own rule
 * dialect. Both `main()` (PRISM's own build) and the consumer-side
 * `pnpm prism:update` flow call this after `.prism/` is in its final state, so
 * the loop lives here once rather than being duplicated across the two entry
 * points.
 */
export async function syncAllPlatformContentCopies(
	contentRoot: string,
	platformDirs: { dir: string; dialect: RuleDialect }[],
	checkModeArg: boolean,
	changedPathsArg: string[],
	tokenMap: Map<string, string>,
	targetSubpath = "",
	consumerRun?: ConsumerContentRun
): Promise<void> {
	for (const { dir, dialect } of platformDirs) {
		await syncPlatformContentCopy(
			contentRoot,
			dir,
			checkModeArg,
			changedPathsArg,
			tokenMap,
			dialect,
			targetSubpath,
			consumerRun
		);
	}
}

async function platformHasManagedContent(
	platformDir: string,
	targetSubpath = ""
): Promise<boolean> {
	for (const area of COPIED_CONTENT_AREAS) {
		if (
			await pathExists(path.join(platformDir, area, targetSubpath, MANAGED_MARKER))
		) {
			return true;
		}
	}
	return false;
}

async function skillsRootHasManagedContent(
	skillsRoot: string
): Promise<boolean> {
	if (!(await pathExists(skillsRoot))) {
		return false;
	}
	const entries = await fs.readdir(skillsRoot, { withFileTypes: true });
	for (const entry of entries) {
		if (!entry.isDirectory() || entry.name.startsWith(".")) {
			continue;
		}
		if (await pathExists(path.join(skillsRoot, entry.name, MANAGED_MARKER))) {
			return true;
		}
	}
	return false;
}

async function codexAgentsRootHasManagedContent(
	agentsRoot: string
): Promise<boolean> {
	if (!(await pathExists(agentsRoot))) {
		return false;
	}
	const entries = await fs.readdir(agentsRoot, { withFileTypes: true });
	for (const entry of entries) {
		if (
			!entry.isFile() ||
			!entry.name.endsWith(".toml") ||
			entry.name.startsWith(".")
		) {
			continue;
		}
		const content =
			(await readFileIfExists(path.join(agentsRoot, entry.name))) ?? "";
		if (content.startsWith(GENERATED_HEADER_LINE)) {
			return true;
		}
	}
	return false;
}

async function claudeAgentsRootHasManagedContent(
	agentsRoot: string
): Promise<boolean> {
	if (!(await pathExists(agentsRoot))) {
		return false;
	}
	const entries = await fs.readdir(agentsRoot, { withFileTypes: true });
	for (const entry of entries) {
		if (
			!entry.isFile() ||
			!entry.name.endsWith(".md") ||
			entry.name.startsWith(".")
		) {
			continue;
		}
		const content =
			(await readFileIfExists(path.join(agentsRoot, entry.name))) ?? "";
		if (content.includes(GENERATED_MARKDOWN_HEADER_LINE)) {
			return true;
		}
	}
	return false;
}

/**
 * Removes managed build-copy files under `<platformDir>/<area>/` whose
 * canonical source no longer exists. Detects the build copy by the presence of
 * the area-level managed marker; refuses to delete files in directories that
 * lack the marker.
 *
 * With `consumerRun`, only a copy `resolveCleanupAction` accepts is a
 * candidate, and an area whose source is gone loses only those copies and its
 * marker, because a marked area can hold the host's own files.
 */
export async function removeDeletedManagedContent(
	contentRoot: string,
	platformDir: string,
	checkModeArg: boolean,
	changedPathsArg: string[],
	dialect: RuleDialect = verbatimRuleDialect,
	targetSubpath = "",
	consumerRun?: ConsumerContentRun
): Promise<void> {
	for (const area of COPIED_CONTENT_AREAS) {
		const targetArea = path.join(platformDir, area, targetSubpath);
		const sourceArea = path.join(contentRoot, area);
		const markerPath = path.join(targetArea, MANAGED_MARKER);
		if (!(await pathExists(targetArea)) || !(await pathExists(markerPath))) {
			continue;
		}

		const entries = await listRelativeDirectoryEntries(targetArea);
		for (const entry of entries) {
			if (entry.kind !== "file") {
				continue;
			}
			if (entry.relativePath === MANAGED_MARKER) {
				continue;
			}
			// Scope the base pass to its own files: when no subpath is set, the
			// overlay's custom/ subtree is a separate managed tree with its own
			// marker. Its files have no canonical source under the base area, so
			// the base cleanup would otherwise treat every overlay file as an
			// orphan and delete it. Base and overlay cleanup never cross.
			if (targetSubpath === "" && entry.relativePath.startsWith(`custom${path.sep}`)) {
				continue;
			}
			const sourceRelativePath = dialect.mapSourceRelativePath(
				area,
				entry.relativePath
			);
			const targetPath = path.join(targetArea, entry.relativePath);
			const cleanupAction = consumerRun
				? resolveCleanupAction(consumerRun, area, sourceRelativePath, targetPath)
				: "remove";
			if (cleanupAction === null) {
				continue;
			}
			const sourcePath = path.join(sourceArea, sourceRelativePath);
			// A target is live only when its canonical source exists AND that
			// source maps forward to this exact target name. The forward check
			// catches stale verbatim copies left behind when the dialect renames
			// (e.g. a pre-existing `.cursor/rules/foo.md` once the Cursor dialect
			// began emitting `foo.mdc`): the source `foo.md` still exists, but it
			// now maps to `foo.mdc`, so the old `.md` copy is an orphan.
			const sourceExists = await pathExists(sourcePath);
			const sourceMapsBack =
				dialect.mapTargetRelativePath(area, sourceRelativePath) ===
				entry.relativePath;
			// A rule reclassified to `load: skill` keeps its canonical source file
			// but must stop appearing on every platform's always-on surface — treat
			// it the same as a deleted source so the stale copy is swept.
			const sourceIsSkillRule =
				sourceExists &&
				area === RULES_AREA_NAME &&
				(await isSkillLoadRuleFile(sourcePath));
			if (sourceExists && sourceMapsBack && !sourceIsSkillRule) {
				continue;
			}
			await removeCleanupCandidate(
				targetPath,
				cleanupAction,
				consumerRun,
				checkModeArg,
				changedPathsArg
			);
		}

		if (!(await pathExists(sourceArea))) {
			if (consumerRun) {
				await removeMarkerAndEmptyDirs(targetArea, checkModeArg, changedPathsArg);
				continue;
			}

			// A base pass must not recursively remove an area whose overlay
			// subtree (custom/) is still managed — that subtree has its own
			// source under .prism/custom and its own cleanup pass. Removing the
			// area wholesale here would cross into the overlay's lane.
			const overlayMarkerPath = path.join(
				targetArea,
				"custom",
				MANAGED_MARKER
			);
			if (targetSubpath === "" && (await pathExists(overlayMarkerPath))) {
				continue;
			}

			changedPathsArg.push(targetArea);
			if (!checkModeArg) {
				await fs.rm(targetArea, { force: true, recursive: true });
			}
		}
	}
}

/**
 * Removes every managed content area under one platform dir — the sweep for
 * a host a consumer has dropped from `hosts`.
 *
 * Gated on the area's own `MANAGED_MARKER`, so an area PRISM never wrote is
 * never removed and a consumer's own file that happens to sit under the
 * platform dir is untouched. `removeDeletedManagedContent` answers a
 * narrower question — which entries under a still-managed area have lost
 * their canonical source — and cannot express "this whole area is no longer
 * wanted."
 *
 * With `consumerRun`, a marked area loses only the copies
 * `resolveCleanupAction` accepts, whether or not their source still exists,
 * then its marker and any directory left empty, because adopt marks a host's
 * existing `rules/` dir too. `dialect`
 * maps a copy's name back to its source, such as Cursor's `.mdc` to `.md`.
 */
export async function removeManagedContentAreas(
	platformDir: string,
	checkModeArg: boolean,
	changedPathsArg: string[],
	dialect: RuleDialect = verbatimRuleDialect,
	consumerRun?: ConsumerContentRun
): Promise<void> {
	for (const area of COPIED_CONTENT_AREAS) {
		const targetArea = path.join(platformDir, area);
		const overlayArea = path.join(targetArea, "custom");

		if (await pathExists(path.join(overlayArea, MANAGED_MARKER))) {
			changedPathsArg.push(overlayArea);
			if (!checkModeArg) {
				await fs.rm(overlayArea, { force: true, recursive: true });
			}
		}

		if (!(await pathExists(path.join(targetArea, MANAGED_MARKER)))) {
			continue;
		}

		if (consumerRun) {
			for (const entry of await listRelativeDirectoryEntries(targetArea)) {
				if (entry.kind !== "file" || entry.relativePath.startsWith(`custom${path.sep}`)) {
					continue;
				}
				const sourceRelativePath = dialect.mapSourceRelativePath(area, entry.relativePath);
				const targetPath = path.join(targetArea, entry.relativePath);
				const cleanupAction = resolveCleanupAction(consumerRun, area, sourceRelativePath, targetPath);
				if (cleanupAction === null) {
					continue;
				}
				await removeCleanupCandidate(
					targetPath,
					cleanupAction,
					consumerRun,
					checkModeArg,
					changedPathsArg
				);
			}
			await removeMarkerAndEmptyDirs(targetArea, checkModeArg, changedPathsArg);
			continue;
		}

		changedPathsArg.push(targetArea);
		if (!checkModeArg) {
			await fs.rm(targetArea, { force: true, recursive: true });
		}
	}
}

type CleanupAction = "remove" | "back-up-and-remove";

/**
 * How a consumer run may clean up a copy, or null to keep it.
 *
 * A copy whose source the previous sync manifest recorded is PRISM's and is
 * removed. The manifest never records a consumer-owned source such as a flat
 * `architect/*.md`, yet every sync copies it, so a consumer who deletes one
 * would otherwise keep a stale copy in every host. Such a path can also be the
 * host's own file in a dir adopt marked. With an install record, the record
 * says which copies PRISM wrote, so a copy it lists is removed and any other
 * is kept. With no record, such a copy is backed up before removal. With no
 * manifest, nothing on disk is known to be PRISM's, so nothing goes.
 */
function resolveCleanupAction(
	run: ConsumerContentRun,
	area: string,
	sourceRelativePath: string,
	targetPath: string
): CleanupAction | null {
	if (run.recordedSources === null) {
		return null;
	}

	const sourceKey = toSourceKey(area, sourceRelativePath);
	if (run.recordedSources.has(sourceKey)) {
		return "remove";
	}

	if (run.recordedTargets) {
		return run.recordedTargets.has(targetPath) ? "remove" : null;
	}

	return classifyPath(sourceKey) === "consumer" ? "back-up-and-remove" : null;
}

/** Removes one cleanup candidate, first backing it up when the action asks. */
async function removeCleanupCandidate(
	targetPath: string,
	action: CleanupAction,
	consumerRun: ConsumerContentRun | undefined,
	checkModeArg: boolean,
	changedPathsArg: string[]
): Promise<void> {
	if (action === "back-up-and-remove" && consumerRun) {
		const backupPath = await consumerRun.backupFile(targetPath, checkModeArg);
		consumerRun.replaced.push({ path: targetPath, backupPath, removed: true });
		changedPathsArg.push(backupPath);
	}

	changedPathsArg.push(targetPath);
	if (!checkModeArg) {
		await fs.rm(targetPath, { force: true });
	}
}

/**
 * Removes an area's marker, then every directory under it, itself included,
 * that holds nothing, so an area that held only PRISM's copies disappears and
 * one holding a host file stays.
 */
async function removeMarkerAndEmptyDirs(
	targetArea: string,
	checkModeArg: boolean,
	changedPathsArg: string[]
): Promise<void> {
	const markerPath = path.join(targetArea, MANAGED_MARKER);
	if (await pathExists(markerPath)) {
		changedPathsArg.push(markerPath);
	}

	if (checkModeArg) {
		return;
	}

	await fs.rm(markerPath, { force: true });
	await removeEmptyDirs(targetArea);
}

// Not eject's pruneEmptyDirs, which is private to eject.ts and takes a preview
// flag and the files a preview treats as gone. This runs only for real.
async function removeEmptyDirs(dir: string): Promise<void> {
	if (!(await pathExists(dir))) {
		return;
	}

	for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
		if (entry.isDirectory()) {
			await removeEmptyDirs(path.join(dir, entry.name));
		}
	}

	if ((await fs.readdir(dir)).length === 0) {
		await fs.rmdir(dir);
	}
}

/**
 * Inlines the Tier-1 rule bodies into AGENTS.md's generated block.
 *
 * Codex auto-loads only AGENTS.md; the generated block ensures every Tier-1
 * rule body (rules with no `paths:` frontmatter) is present in Codex sessions.
 * When AGENTS.md is absent the function returns `null` early — lazy, no
 * creation. Otherwise it returns the file content after replacement and the
 * summed byte size of the always-on rule bodies, for the size report in `main()`.
 * Follows the same check-mode / changedPaths contract as `writeFileIfChanged`.
 */
export async function syncAgentsMdTier1Block(
	repoRootArg: string,
	checkModeArg: boolean,
	changedPathsArg: string[],
	tokenMap: Map<string, string>
): Promise<{ content: string; alwaysOnBytes: number } | null> {
	const agentsPath = path.join(repoRootArg, "AGENTS.md");

	if (!(await pathExists(agentsPath))) {
		return null;
	}

	const current = await fs.readFile(agentsPath, "utf8");
	const rules = await collectTier1RuleBodies(
		path.join(repoRootArg, ".prism", "rules"),
		tokenMap
	);
	const block = renderTier1Block(rules);
	const next = replaceTier1Block(current, block);
	const alwaysOnBytes = rules.reduce((sum, rule) => sum + Buffer.byteLength(rule.body, "utf8"), 0);

	if (next !== current) {
		changedPathsArg.push(agentsPath);

		if (!checkModeArg) {
			await fs.writeFile(agentsPath, next, "utf8");
		}
	}

	return { content: next, alwaysOnBytes };
}

/**
 * Fails the build when a canonical path lands in more than one of the
 * shipping-behavior buckets. `excluded`, `curated`, and `mirrored` each ask the
 * seed writer for something different, and the writer resolves an overlap by
 * whichever branch it happens to reach first — so an overlap reads as a working
 * classification while silently doing only one of the two things its author
 * asked for. `renames` is deliberately not in the check: it names a seed
 * filename, and pairing it with `mirrored` is how a renamed twin gets compared.
 */
export function assertSeedCurationBucketsAreDisjoint(curation: SeedCuration): void {
	const buckets: [string, string[]][] = [
		["excluded", curation.excluded],
		["curated", curation.curated],
		["mirrored", curation.mirrored ?? []],
		["seedOnly", curation.seedOnly],
	];

	const owner = new Map<string, string>();

	for (const [bucketName, paths] of buckets) {
		for (const relPath of paths) {
			const previousBucket = owner.get(relPath);
			if (previousBucket !== undefined) {
				throw new Error(
					`Invalid seed-curation.json: "${relPath}" is listed in both "${previousBucket}" and "${bucketName}" — each path belongs to exactly one bucket.`
				);
			}
			owner.set(relPath, bucketName);
		}
	}
}

/**
 * Checks for drift between the canonical content root and the install seed
 * (`templates/install/.prism/`). Check-mode only — never writes, moves, or
 * deletes any file.
 *
 * Compares raw unsubstituted bytes per ADR-0030: the seed ships tokens as
 * literals; substitution happens at install time, not at seed-write time.
 * Calling substituteTokens() here would produce false-positive drift on every
 * token-bearing file.
 */
export async function checkSeedDrift(
	contentRoot: string,
	seedRoot: string,
	curation: SeedCuration,
	changedPathsArg: string[]
): Promise<void> {
	if (!(await pathExists(seedRoot))) {
		return;
	}

	const isExcluded = buildExcludedMatcher(curation.excluded);
	const curatedSet = new Set(curation.curated);
	const mirroredSet = new Set(curation.mirrored ?? []);
	const seedOnlySet = new Set(curation.seedOnly);
	const renames = curation.renames;
	const renameValues = new Set(Object.values(renames));

	for (const area of COPIED_CONTENT_AREAS) {
		const sourceArea = path.join(contentRoot, area);
		if (!(await pathExists(sourceArea))) {
			continue;
		}

		const entries = await listRelativeDirectoryEntries(sourceArea);
		for (const entry of entries) {
			if (entry.kind !== "file") {
				continue;
			}

			const relPath = path.posix.join(area, entry.relativePath.replace(/\\/g, "/"));

			if (isExcluded(relPath)) {
				const seedPath = path.join(seedRoot, relPath);
				if (await pathExists(seedPath)) {
					changedPathsArg.push(`seed contains excluded file: ${relPath}`);
				}
				continue;
			}

			if (mirroredSet.has(relPath)) {
				const twinRelPath = renames[relPath] ?? relPath;
				const twinSeedPath = path.join(seedRoot, twinRelPath);
				if (!(await pathExists(twinSeedPath))) {
					changedPathsArg.push(
						`seed drift: ${relPath} (mirrored file missing from seed as ${twinRelPath})`
					);
					continue;
				}

				if (!(await filesAreEqual(path.join(sourceArea, entry.relativePath), twinSeedPath))) {
					changedPathsArg.push(`seed drift: ${relPath} (mirrored twin ${twinRelPath} differs)`);
				}

				continue;
			}

			if (relPath in renames) {
				const renamedRelPath = renames[relPath];
				const renamedSeedPath = path.join(seedRoot, renamedRelPath);
				if (!(await pathExists(renamedSeedPath))) {
					changedPathsArg.push(`seed drift: ${relPath} (expected renamed as ${renamedRelPath})`);
				}
				continue;
			}

			if (curatedSet.has(relPath)) {
				const seedPath = path.join(seedRoot, relPath);
				if (!(await pathExists(seedPath))) {
					changedPathsArg.push(`seed drift: ${relPath} (curated file missing from seed)`);
				}
				continue;
			}

			const seedPath = path.join(seedRoot, relPath);
			if (!(await pathExists(seedPath))) {
				changedPathsArg.push(`seed drift: ${relPath}`);
				continue;
			}

			if (!(await filesAreEqual(path.join(sourceArea, entry.relativePath), seedPath))) {
				changedPathsArg.push(`seed drift: ${relPath}`);
			}
		}
	}

	for (const looseFile of COPIED_LOOSE_FILES) {
		const relPath = looseFile;
		const sourcePath = path.join(contentRoot, looseFile);

		if (mirroredSet.has(relPath)) {
			if (!(await pathExists(sourcePath))) {
				continue;
			}

			const twinRelPath = renames[relPath] ?? relPath;
			const twinSeedPath = path.join(seedRoot, twinRelPath);
			if (!(await pathExists(twinSeedPath))) {
				changedPathsArg.push(
					`seed drift: ${relPath} (mirrored file missing from seed as ${twinRelPath})`
				);
				continue;
			}

			if (!(await filesAreEqual(sourcePath, twinSeedPath))) {
				changedPathsArg.push(`seed drift: ${relPath} (mirrored twin ${twinRelPath} differs)`);
			}

			continue;
		}

		if (isExcluded(relPath) || seedOnlySet.has(relPath) || curatedSet.has(relPath)) {
			continue;
		}

		if (relPath in renames) {
			const renamedRelPath = renames[relPath];
			const renamedSeedPath = path.join(seedRoot, renamedRelPath);
			if (!(await pathExists(renamedSeedPath))) {
				changedPathsArg.push(`seed drift: ${relPath} (expected renamed as ${renamedRelPath})`);
			}
			continue;
		}

		const seedPath = path.join(seedRoot, looseFile);
		if (!(await pathExists(sourcePath))) {
			continue;
		}
		if (!(await pathExists(seedPath))) {
			changedPathsArg.push(`seed drift: ${relPath}`);
			continue;
		}
		if (!(await filesAreEqual(sourcePath, seedPath))) {
			changedPathsArg.push(`seed drift: ${relPath}`);
		}
	}

	for (const area of COPIED_CONTENT_AREAS) {
		const seedArea = path.join(seedRoot, area);
		if (!(await pathExists(seedArea))) {
			continue;
		}

		const seedEntries = await listRelativeDirectoryEntries(seedArea);
		for (const seedEntry of seedEntries) {
			if (seedEntry.kind !== "file") {
				continue;
			}

			const relPath = path.posix.join(area, seedEntry.relativePath.replace(/\\/g, "/"));

			if (curatedSet.has(relPath) || seedOnlySet.has(relPath) || renameValues.has(relPath)) {
				continue;
			}

			const canonicalPath = path.join(contentRoot, relPath);
			if (!(await pathExists(canonicalPath))) {
				changedPathsArg.push(`seed orphan: ${relPath}`);
			}
		}
	}
}

/**
 * Writes non-curated canonical files to the install seed so prism:build is the
 * single command that keeps templates/install/.prism/ in parity. The build-mode
 * inverse of checkSeedDrift: same classification (excluded / renames / curated
 * skipped), but writes the raw canonical bytes instead of comparing them. A
 * `mirrored` file is written too — to its renamed seed name when it has one —
 * so the twin checkSeedDrift byte-compares is the one this pass produced.
 *
 * Raw bytes, not substituted: the seed ships tokens as literals (ADR-0030), and
 * checkSeedDrift compares raw bytes — so the write path must NOT call
 * substituteTokens or copyContentFileWithSubstitution. Use writeFileIfChanged
 * with fs.readFile output directly. Idempotent: writeFileIfChanged is a no-op
 * when the seed already matches, so a second prism:build produces no git diff.
 *
 * unclassifiedMirrored collects non-curated files that are absent from every
 * tier in seed-curation.json — main() warns on these so a forgotten curation
 * decision surfaces at build time (see Decision: unclassified-file handling).
 */
export async function writeSeedMirror(
	contentRoot: string,
	seedRoot: string,
	curation: SeedCuration,
	checkModeArg: boolean,
	changedPathsArg: string[],
	unclassifiedMirrored: string[]
): Promise<void> {
	const isExcluded = buildExcludedMatcher(curation.excluded);
	const curatedSet = new Set(curation.curated);
	const mirroredSet = new Set(curation.mirrored ?? []);
	const renames = curation.renames;

	for (const area of COPIED_CONTENT_AREAS) {
		const sourceArea = path.join(contentRoot, area);
		if (!(await pathExists(sourceArea))) {
			continue;
		}

		const entries = await listRelativeDirectoryEntries(sourceArea);
		for (const entry of entries) {
			if (entry.kind !== "file") {
				continue;
			}

			const relPath = path.posix.join(area, entry.relativePath.replace(/\\/g, "/"));

			if (isExcluded(relPath)) {
				continue;
			}

			if (mirroredSet.has(relPath)) {
				const twinRelPath = renames[relPath] ?? relPath;
				const raw = await fs.readFile(path.join(sourceArea, entry.relativePath), "utf8");
				await writeFileIfChanged(
					path.join(seedRoot, twinRelPath),
					raw,
					checkModeArg,
					changedPathsArg
				);
				continue;
			}

			if (relPath in renames) {
				continue;
			}

			if (curatedSet.has(relPath)) {
				continue;
			}

			const seedFilePath = path.join(seedRoot, relPath);
			const seedFileIsNew = !(await pathExists(seedFilePath));
			const raw = await fs.readFile(path.join(sourceArea, entry.relativePath), "utf8");
			await writeFileIfChanged(seedFilePath, raw, checkModeArg, changedPathsArg);
			if (seedFileIsNew) {
				unclassifiedMirrored.push(relPath);
			}
		}
	}

	for (const looseFile of COPIED_LOOSE_FILES) {
		const relPath = looseFile;
		const seedOnlySet = new Set(curation.seedOnly);
		const sourcePath = path.join(contentRoot, looseFile);

		if (mirroredSet.has(relPath)) {
			if (!(await pathExists(sourcePath))) {
				continue;
			}

			const twinRelPath = renames[relPath] ?? relPath;
			const raw = await fs.readFile(sourcePath, "utf8");
			await writeFileIfChanged(
				path.join(seedRoot, twinRelPath),
				raw,
				checkModeArg,
				changedPathsArg
			);
			continue;
		}

		if (isExcluded(relPath) || seedOnlySet.has(relPath) || curatedSet.has(relPath)) {
			continue;
		}

		if (relPath in renames) {
			continue;
		}

		if (!(await pathExists(sourcePath))) {
			continue;
		}

		const seedFilePath = path.join(seedRoot, looseFile);
		const seedFileIsNew = !(await pathExists(seedFilePath));
		const raw = await fs.readFile(sourcePath, "utf8");
		await writeFileIfChanged(seedFilePath, raw, checkModeArg, changedPathsArg);
		if (seedFileIsNew) {
			unclassifiedMirrored.push(relPath);
		}
	}
}

const execFileAsync = promisify(execFile);

/**
 * Mirrors the root `REVIEW.md` byte for byte into `templates/install/REVIEW.md`,
 * the copy `prism adopt` and `prism update` deliver to a consumer. A root file
 * sits outside the `.prism/` content root, so the seed mirror never reaches it.
 * In check mode a difference is reported naming both paths, and nothing is
 * written. A repo with no root `REVIEW.md` has nothing to mirror.
 */
export async function syncReviewMdSeed(
	repoRootArg: string,
	installRoot: string,
	checkMode: boolean,
	changedPaths: string[]
): Promise<void> {
	const source = await readFileIfExists(path.join(repoRootArg, "REVIEW.md"));
	if (source === null) {
		return;
	}

	const seedPath = path.join(installRoot, "REVIEW.md");
	if (checkMode) {
		if ((await readFileIfExists(seedPath)) !== source) {
			changedPaths.push(
				`REVIEW.md differs from ${path.relative(repoRootArg, seedPath).split(path.sep).join("/")}`
			);
		}
		return;
	}

	await writeFileIfChanged(seedPath, source, false, changedPaths);
}

/**
 * Reads the `version` field from the repo-root `package.json`, falling back to
 * `"0.0.0"` when the field is missing so manifest generation never throws on a
 * malformed package file.
 */
export async function resolvePrismVersion(repoRootArg: string): Promise<string> {
	const packageJsonPath = path.join(repoRootArg, "package.json");
	const raw = await readFileIfExists(packageJsonPath);
	if (raw === null) {
		return "0.0.0";
	}

	try {
		const parsed = JSON.parse(raw) as { version?: unknown };
		return typeof parsed.version === "string" ? parsed.version : "0.0.0";
	} catch {
		return "0.0.0";
	}
}

/**
 * Resolves the current commit SHA via `git rev-parse HEAD`, returning
 * `"unknown"` when git is unavailable or the repo root is not a git checkout
 * (e.g. a tarball install) so the manifest still generates.
 */
export async function resolveSourceCommit(repoRootArg: string): Promise<string> {
	try {
		const { stdout } = await execFileAsync("git", ["rev-parse", "HEAD"], {
			cwd: repoRootArg,
		});
		return stdout.trim() || "unknown";
	} catch {
		return "unknown";
	}
}

async function main(): Promise<void> {
	const pathDefinitions = await loadPathDefinitions(repoRoot);
	const roleDefinitions = await loadJsonFile<RolesDefinitions>(
		".ai-skills/definitions/roles.json",
		"roles definitions"
	);
	const seedCuration = await loadJsonFile<SeedCuration>(
		".ai-skills/definitions/seed-curation.json",
		"seed curation manifest"
	);
	assertSeedCurationBucketsAreDisjoint(seedCuration);
	const config = loadConfig(repoRoot);
	const tokenMap = deriveTokenMap(config);

	const sourceSkillsRoot = path.join(
		repoRoot,
		pathDefinitions.canonical.skillsRoot
	);
	if (!(await pathExists(sourceSkillsRoot))) {
		throw new Error(
			`Missing canonical skill source directory: ${sourceSkillsRoot}`
		);
	}

	const targetRoots = {
		claude: path.join(repoRoot, pathDefinitions.generated.claudeSkillsRoot),
		claudeAgents: path.join(
			repoRoot,
			pathDefinitions.generated.claudeAgentsRoot
		),
		codex: path.join(repoRoot, pathDefinitions.generated.codexSkillsRoot),
		codexAgents: path.join(repoRoot, pathDefinitions.generated.codexAgentsRoot),
		cursor: path.join(repoRoot, pathDefinitions.generated.cursorSkillsRoot),
	};
	const codexConfigPath = path.join(
		repoRoot,
		pathDefinitions.generated.codexConfigFile
	);

	const optedIn = {
		claude:
			!checkMode || (await skillsRootHasManagedContent(targetRoots.claude)),
		// `.agents/` is gitignored (the per-user Codex skills root), so a branch
		// checkout leaves prior-branch content in place. In check mode that stale
		// content would make skillsRootHasManagedContent return true, causing
		// drift against the freshly-generated output — a false positive. Build
		// mode still writes `.agents/` normally.
		codex: !checkMode,
		cursor:
			!checkMode || (await skillsRootHasManagedContent(targetRoots.cursor)),
		codexAgents:
			!checkMode ||
			(await codexAgentsRootHasManagedContent(targetRoots.codexAgents)),
		claudeAgents:
			!checkMode ||
			(await claudeAgentsRootHasManagedContent(targetRoots.claudeAgents)),
		// `.codex/codex-config.toml` is gitignored (per-user), so a branch
		// checkout leaves prior-branch content on disk. Skipping the pathExists
		// check in check mode prevents stale presence from being treated as drift.
		codexConfig: !checkMode,
	};

	if (!checkMode) {
		for (const targetRoot of Object.values(targetRoots)) {
			await ensureDirectory(targetRoot);
		}
	}

	const roleMap = buildRoleMap(roleDefinitions);

	await generatePlatformSkills({
		sourceSkillsRoot,
		targetRoots,
		codexConfigPath,
		roleMap,
		tokenMap,
		optedIn,
		checkMode,
		changedPaths,
	});

	const contentRoot = path.join(repoRoot, pathDefinitions.canonical.contentRoot);
	const templatesContentRoot = path.join(
		repoRoot,
		pathDefinitions.canonical.templatesContentRoot
	);

	const guardedRoots: { absolutePath: string; relativeLabel: string }[] = [
		{
			absolutePath: contentRoot,
			relativeLabel: pathDefinitions.canonical.contentRoot,
		},
		{
			absolutePath: templatesContentRoot,
			relativeLabel: pathDefinitions.canonical.templatesContentRoot,
		},
	];
	let totalViolations = 0;
	for (const guardedRoot of guardedRoots) {
		if (!(await pathExists(guardedRoot.absolutePath))) {
			continue;
		}
		const violations = await runPathGuard(guardedRoot.absolutePath);
		if (violations.length === 0) {
			continue;
		}
		for (const violation of violations) {
			console.error(
				`path-guard: ${guardedRoot.relativeLabel}/${violation.relativePath}:${violation.line}: ${violation.text}`
			);
		}
		console.error(
			`path-guard: ${violations.length} violation(s) found in ${guardedRoot.relativeLabel}/. Canonical content must reference .prism/<area>/ paths, not platform-dir build copies.`
		);
		totalViolations += violations.length;
	}
	if (totalViolations > 0) {
		process.exit(1);
	}

	let alwaysOnBudget: RuleBudget | null = null;

	if (await pathExists(contentRoot)) {
		// Validates every canonical rule's `load:` declaration before any platform
		// copy is written — unconditionally, independent of whether AGENTS.md
		// exists (syncAgentsMdTier1Block's own validation only fires when it does,
		// which is not a strong enough guarantee to gate the platform-copy path).
		// A missing or invalid declaration throws here, naming the file, and the
		// build fails before any copy work happens.
		const rulesDir = path.join(contentRoot, "rules");
		if (await pathExists(rulesDir)) {
			await validateCanonicalRuleLoadDeclarations(rulesDir);
			alwaysOnBudget = await measureAlwaysOnRules(rulesDir);
			assertRuleBudget(alwaysOnBudget);
		}

		const platformDirs = buildPlatformDirs(repoRoot, pathDefinitions);
		await syncAllPlatformContentCopies(
			contentRoot,
			platformDirs,
			checkMode,
			changedPaths,
			tokenMap
		);

		// The manifest carries per-build volatile fields (sourceCommit,
		// generatedAt), so it is a build-mode-only output and gitignored — not a
		// drift target. Skipping it in check mode keeps prism:check stable across
		// commits instead of reporting drift on every new SHA.
		if (!checkMode) {
			const syncManifest = await generateSyncManifest(contentRoot, {
				prismVersion: await resolvePrismVersion(repoRoot),
				sourceCommit: await resolveSourceCommit(repoRoot),
				generatedAt: new Date().toISOString(),
			});
			await writeSyncManifest(contentRoot, syncManifest, false, changedPaths);
		}
	}

	const unclassifiedMirrored: string[] = [];
	if (!checkMode && (await pathExists(contentRoot))) {
		await writeSeedMirror(
			contentRoot,
			templatesContentRoot,
			seedCuration,
			checkMode,
			changedPaths,
			unclassifiedMirrored
		);
	}

	await syncReviewMdSeed(repoRoot, path.dirname(templatesContentRoot), checkMode, changedPaths);

	if (await pathExists(templatesContentRoot)) {
		const seedViolations = await runConsumerSeedLiteralGuard(
			repoRoot,
			templatesContentRoot
		);
		if (seedViolations.length > 0) {
			for (const violation of seedViolations) {
				console.error(
					`seed-literal-guard: ${violation.relativePath}:${violation.line}: ${violation.match}`
				);
			}
			console.error(
				`seed-literal-guard: ${seedViolations.length} dogfooding literal(s) in the install seed — consumers receive this content verbatim. Genericize the canonical source, or allowlist the file in .ai-skills/definitions/literal-allowlist.json.`
			);
			process.exit(1);
		}
	}

	const agentsMdSync = await syncAgentsMdTier1Block(repoRoot, checkMode, changedPaths, tokenMap);

	if (agentsMdSync !== null) {
		const leadEnds = measureLeadSectionEnds(agentsMdSync.content)
			.map((entry) => entry.endByte)
			.filter((endByte): endByte is number => endByte !== null);
		const leadClause =
			leadEnds.length > 0
				? `its lead sections end at byte ${Math.max(...leadEnds)} of the ${CODEX_DEFAULT_PROJECT_DOC_MAX_BYTES} Codex reads by default`
				: "no lead section was found";

		const wordClause =
			alwaysOnBudget !== null
				? ` and ${alwaysOnBudget.total} of the ${ALWAYS_ON_WORD_CEILING} words they may hold`
				: "";

		console.log(
			`${checkMode ? "prism:check" : "prism:build"}: AGENTS.md is ${Buffer.byteLength(agentsMdSync.content, "utf8")} bytes; ${leadClause}; the always-on rules total ${agentsMdSync.alwaysOnBytes} bytes${wordClause}.`
		);

		const codexDocLimit = await syncCodexProjectDocLimit(repoRoot, checkMode);

		if (codexDocLimit !== null && codexDocLimit.outcome.action !== "no-op") {
			changedPaths.push(path.join(repoRoot, ".codex", "config.toml"));
		}

		if (codexDocLimit?.warning !== undefined) {
			console.warn(codexDocLimit.warning);
		}
	}

	// Skill-content roots: shared base for both Thrive-literal and leftover-token scanning.
	const skillContentRoots = [
		targetRoots.claude,
		targetRoots.claudeAgents,
		targetRoots.codex,
		targetRoots.cursor,
		targetRoots.codexAgents,
		path.join(repoRoot, pathDefinitions.generated.platformContentCopies.claude),
		path.join(repoRoot, pathDefinitions.generated.platformContentCopies.codex),
		path.join(repoRoot, pathDefinitions.generated.platformContentCopies.cursor),
	];

	const literalGuardRoots = skillContentRoots;
	const leftoverTokenGuardRoots = skillContentRoots;

	const bomViolations = await runBomGuard(repoRoot);
	if (bomViolations.length > 0) {
		for (const violation of bomViolations) {
			console.error(
				`bom-guard: ${violation.relativePath}: UTF-8 BOM detected at byte offset(s) ${violation.byteOffsets.join(", ")}`
			);
		}
		console.error(
			`bom-guard: ${bomViolations.length} canonical source file(s) contain a UTF-8 BOM. Re-save as UTF-8 without BOM.`
		);
		process.exit(1);
	}

	const literalViolations = await runLiteralGuard(repoRoot, literalGuardRoots);
	if (literalViolations.length > 0) {
		for (const violation of literalViolations) {
			console.error(
				`literal-guard: ${violation.relativePath}:${violation.line}: ${violation.match}`
			);
		}
		console.error(
			`literal-guard: ${literalViolations.length} non-allowlisted Thrive-flavored literal(s) found in platform outputs. Tokenize the canonical source or add the file to .ai-skills/definitions/literal-allowlist.json.`
		);
		process.exit(1);
	}

	const leftoverTokenViolations = await runLeftoverTokenGuard(
		repoRoot,
		leftoverTokenGuardRoots
	);
	if (leftoverTokenViolations.length > 0) {
		for (const violation of leftoverTokenViolations) {
			console.error(
				`leftover-token-guard: ${violation.relativePath}:${violation.line}: ${violation.match}`
			);
		}
		console.error(
			`leftover-token-guard: ${leftoverTokenViolations.length} unresolved \${TOKEN} literal(s) found in platform outputs. Add the token to the build's token map or fix the canonical source.`
		);
		process.exit(1);
	}

	if (checkMode) {
		await checkSeedDrift(contentRoot, templatesContentRoot, seedCuration, changedPaths);

		if (changedPaths.length > 0) {
			console.error("prism:check failed. These files are out of sync:");
			for (const changedPath of changedPaths) {
				const displayPath = path.isAbsolute(changedPath)
					? path.relative(repoRoot, changedPath)
					: changedPath;
				console.error(` - ${displayPath}`);
			}
			process.exit(1);
		}

		console.log("prism:check passed. Generated outputs are in sync.");
		return;
	}

	if (unclassifiedMirrored.length > 0) {
		console.warn(
			`prism:build auto-mirrored ${unclassifiedMirrored.length} unclassified file(s) to the install seed as non-curated:`
		);
		for (const relPath of unclassifiedMirrored) {
			console.warn(` - ${relPath}`);
		}
		console.warn(
			"If any of these should be curated (consumer-facing simplified) or excluded (dogfood-only), add them to .ai-skills/definitions/seed-curation.json and rebuild."
		);
	}

	if (changedPaths.length === 0) {
		console.log("prism:build completed. No changes needed.");
		return;
	}

	console.log(`prism:build completed. Updated ${changedPaths.length} file(s):`);
	for (const changedPath of changedPaths) {
		console.log(` - ${path.relative(repoRoot, changedPath)}`);
	}
}

if (isDirectCliEntry("build")) {
	main().catch((error) => {
		console.error(error instanceof Error ? error.message : String(error));
		process.exit(1);
	});
}
