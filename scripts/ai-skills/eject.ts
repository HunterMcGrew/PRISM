#!/usr/bin/env -S npx tsx
/**
 * `prism eject` — cleanly removes a PRISM install from a consumer repo.
 *
 * Deletes every PRISM-owned `.prism/` file (per `classifyPath`), every
 * projected PRISM-owned skill/agent (`checkIsPrismSkillId`) whose
 * `.ai-skill-generated` marker, or generated header line for a flat agent
 * adapter, confirms PRISM authored it, then the sync manifest and the install
 * record, while preserving consumer-owned content, unknown paths, and every
 * diverged file's `.bak` snapshot. Existing for an evaluation-minded team that
 * wants a clean way to back out without PRISM reading as lock-in.
 *
 * With an install record, the record decides every path outside `.prism/`:
 * eject reverses each recorded edit, removes created files the passes above
 * did not claim, and puts back replaced files. Without one, a fallback pass
 * removes what carries a PRISM marker or command pattern and lists what it
 * cannot attribute. The `.prism/` and roster passes reuse primitives
 * `prism:update` and `prism:build` already ship and test:
 * `applyDeletedFile`/`backupConsumerFile` (delete-with-`.bak`, from
 * `update.ts`), the `.ai-skill-generated` marker gate
 * (`removeDeletedManagedSkills`, from `utils.ts`), and the generated-header
 * gate for flat agent adapters (`removeDeletedManagedAgentFiles`, from
 * `generate-skills.ts`).
 *
 * Two exported entry points, matching `doctor.ts`'s shape:
 * - `runEject` — the testable core. Takes resolved roots and confirmation
 *   flags, returns an `EjectReport`. No process.exit, no console output.
 * - `runEjectCli` — the CLI wrapper. Resolves roots from argv, parses
 *   `--yes` / `--dry-run`, calls `runEject`, prints the report, sets exit code.
 *
 * `--yes` is required to actually delete anything — without it, `prism eject`
 * is dry-run-by-default. `--dry-run` is an explicit preview synonym and wins
 * even when `--yes` is also passed. A single `previewOnly` boolean gates every
 * `fs` mutation in this file, mirroring `applyFilePass`'s `dryRun` param.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";

import {
	AGENTS_MD_BLOCK_BEGIN,
	AGENTS_MD_BLOCK_END,
	AGENTS_MD_SEEDED_MARKER,
	readTier1BlockInner,
} from "./agents-md-block";
import { type ConsumerContentRun, removeManagedContentAreas } from "./build";
import {
	CODEX_CONFIG_RELATIVE_PATH,
	mergeProjectDocMaxBytes,
	readProjectDocMaxBytes,
} from "./codex-project-doc";
import {
	GENERATED_MARKDOWN_HEADER_LINE,
	removeDeletedManagedAgentFiles,
} from "./generate-skills";
import {
	assertInsideGitRepo,
	parseConfirmFlag,
	parseConsumerFlag,
	parseDryRunFlag,
	resolveConsumerRoot,
} from "./lib/consumer-root";
import { readGitHooksState } from "./hooks/git-hooks/install.mjs";
import {
	buildInstallRecordScope,
	type InstallRecord,
	type InstallRecordEdit,
	type InstallRecordScope,
	readInstallRecord,
	resolveInstallRecordPath,
	resolveRecordedPath,
} from "./install-record";
import { isDirectCliEntry } from "./lib/cli-entry";
import { checkIsPrismSkillId, classifyPath } from "./ownership";
import {
	loadSyncManifest,
	SYNC_MANIFEST_FILENAME,
	type SyncManifest,
} from "./sync-manifest";
import {
	applyDeletedFile,
	backupConsumerFile,
	HOOK_RUNTIME_FILES,
	HOOK_RUNTIME_MARKER,
	HOOK_STATE_GITIGNORE_LINES,
	mergeHookRegistration,
	PRISM_CODEX_HOOK_COMMAND_PATTERN,
	PRISM_HOOK_COMMAND_PATTERN,
	removeDeliveredGitHookShims,
	REVIEW_MD_MARKER_PREFIX,
	REVIEW_MISSES_GITATTRIBUTES_LINE,
	resolveConsumerSkillTargetRoots,
	resolveSelfPrismSource,
} from "./update";
import {
	buildPlatformDirs,
	GENERATED_HEADER_LINE,
	hashFile,
	loadPathDefinitions,
	MANAGED_MARKER,
	type PathDefinitions,
	pathExists,
	readFileIfExists,
	removeDeletedManagedSkills,
} from "./utils";

/** The subset of `FileAction` that `applyDeletedFile`'s delete-path branches can produce. */
const DELETE_PATH_ACTIONS = new Set(["no-op", "removed", "removed-with-backup"]);

/**
 * Narrows `applyDeletedFile`'s return action to the delete-path subset eject
 * cares about. `applyDeletedFile` is typed against the broader `FileAction`
 * union shared with the update-path branches (`written`, `overwritten`,
 * `backed-up`), but its own delete-only code path never produces those —
 * this guard makes that invariant explicit instead of widening
 * `EjectFileOutcome`'s action union to match.
 */
function isDeletePathAction(
	action: string
): action is "no-op" | "removed" | "removed-with-backup" {
	return DELETE_PATH_ACTIONS.has(action);
}

export interface EjectFileOutcome {
	relativePath: string;
	action: "removed" | "removed-with-backup" | "preserved" | "no-op";
	backupPath?: string;
	ownership: "prism" | "consumer" | "unknown";
}

export interface EjectSkillOutcome {
	path: string;
	action: "removed" | "skipped-no-marker" | "skipped-not-prism" | "skipped-not-recorded";
}

export interface EjectReport {
	fileOutcomes: EjectFileOutcome[];
	skillOutcomes: EjectSkillOutcome[];
	manifestRemoved: boolean;
	emptyDirsRemoved: string[];
	preservedNotices: string[];
	confirmed: boolean;
	dryRun: boolean;
	/** True when the install record decided the paths outside `.prism/`. */
	usedRecord: boolean;
	/** Repo-relative files removed outside the manifest pass, with the backup of any the user changed. */
	removed: { path: string; backupPath?: string }[];
	/** Pre-existing files put back from the backup adopt made. */
	restored: string[];
	/** Shared files whose recorded edit was reversed. */
	reverted: string[];
	/** What PRISM changed and the user changed again, so eject kept it, one line each. */
	kept: string[];
	/** What carries a PRISM signal but no record attributes, so eject left it. Filled only without a record. */
	unattributed: string[];
	/** Recorded paths refused before any `fs` call, with the reason. */
	refused: { path: string; reason: string }[];
}

/** The lists the record and fallback passes fill, shared so each pass stays a plain function of its inputs. */
type OutsideReport = Pick<EjectReport, "removed" | "restored" | "reverted" | "kept" | "unattributed" | "refused">;

export interface RunEjectOptions {
	consumerRepoRoot: string;
	consumerContentRoot: string;
	pathDefinitions: PathDefinitions;
	confirmed: boolean;
	dryRun: boolean;
}

/**
 * Runs the PRISM-owned file-removal pass over every path recorded in the
 * manifest. Consumer-owned and unknown paths are never touched — they are
 * recorded as `preserved` so the completeness report accounts for every
 * recorded path, but no `fs` call ever targets them.
 *
 * Reuses `applyDeletedFile`'s exact semantics: a clean consumer copy (bytes
 * match the recorded hash) is a plain `removed`; a diverged copy is backed up
 * to `.bak` first (never clobbering an existing `.bak` sibling) and then
 * removed as `removed-with-backup`; an already-absent file is a `no-op`.
 */
async function runFileRemovalPass(
	manifest: SyncManifest,
	consumerContentRoot: string,
	previewOnly: boolean
): Promise<{ fileOutcomes: EjectFileOutcome[]; preservedNotices: string[] }> {
	const fileOutcomes: EjectFileOutcome[] = [];
	const preservedNotices: string[] = [];
	let consumerContentNoticeAdded = false;

	for (const [relativePath, entry] of Object.entries(manifest.files)) {
		const ownership = classifyPath(relativePath);

		if (ownership !== "prism") {
			fileOutcomes.push({ relativePath, action: "preserved", ownership });

			if (ownership === "consumer" && !consumerContentNoticeAdded) {
				consumerContentNoticeAdded = true;
				preservedNotices.push(
					"Preserved consumer-owned content: plans/, lessons.md, custom/, flat architect docs, flat spec/adrs docs."
				);
			}

			continue;
		}

		const outcome = await applyDeletedFile(
			relativePath,
			consumerContentRoot,
			entry.contentHash,
			previewOnly
		);

		if (!isDeletePathAction(outcome.action)) {
			throw new Error(
				`eject: applyDeletedFile returned unexpected action "${outcome.action}" for ${relativePath} — expected a delete-path outcome.`
			);
		}

		fileOutcomes.push({ relativePath, action: outcome.action, backupPath: outcome.backupPath, ownership });
	}

	return { fileOutcomes, preservedNotices };
}

/**
 * Runs the projected-skill/agent removal pass across every platform skill and
 * agent root. Every gate must pass before a candidate is removed:
 *
 * 1. **Ownership** — only PRISM-owned names (`checkIsPrismSkillId`: `prism-*`
 *    plus the bare IDs PRISM ships) are candidates at all. A consumer's own
 *    `custom-*` or org-token skill is never even considered.
 * 2. **Marker** — the candidate must carry PRISM's authored-by-us signal: the
 *    `.ai-skill-generated` marker file for skill directories
 *    (`removeDeletedManagedSkills`), or the generated header line for flat
 *    agent adapter files (`removeDeletedManagedAgentFiles`). A PRISM-owned
 *    name without that signal is a consumer's hand-authored work and is never
 *    deleted.
 * 3. **Record** — with an install record, the marker file or agent file must
 *    also be one the record lists as created. A host's own generator can write
 *    the same marker and header line into a skill or agent at a PRISM ID, and
 *    adopt leaves that one alone, so only the record can say PRISM wrote it.
 *
 * Reuses `removeDeletedManagedSkills`/`removeDeletedManagedAgentFiles` with an
 * empty valid-set so every marker-confirmed PRISM-owned entry is treated as an
 * orphan — that is exactly eject's intent. The ownership filter is applied first
 * by pre-scanning each root and only including PRISM-owned entries in the
 * tracked outcome list; the reused functions still walk the whole directory,
 * but they only ever delete a marker-confirmed entry, so a marked skill
 * that is not PRISM-owned (if one ever existed) stays untouched by
 * construction.
 *
 * With no install record, `unattributed` receives a `codex-config.toml` that
 * carries the generated header (`collectCodexConfigOutcome`). With a record,
 * it is null, because the record decides that file.
 */
async function runSkillRemovalPass(
	consumerRepoRoot: string,
	pathDefinitions: PathDefinitions,
	previewOnly: boolean,
	record: InstallRecord | null,
	unattributed: string[] | null
): Promise<{ outcomes: EjectSkillOutcome[]; targetRoots: string[] }> {
	const { targetRoots, codexConfigPath } = resolveConsumerSkillTargetRoots(
		consumerRepoRoot,
		pathDefinitions
	);

	const outcomes: EjectSkillOutcome[] = [];
	const checkIsRecorded = (absolutePath: string): boolean =>
		record === null || record.created[toRepoRelative(consumerRepoRoot, absolutePath)] !== undefined;

	await collectSkillDirOutcomes(targetRoots.claude, previewOnly, checkIsRecorded, outcomes);
	await collectSkillDirOutcomes(targetRoots.codex, previewOnly, checkIsRecorded, outcomes);
	await collectSkillDirOutcomes(targetRoots.cursor, previewOnly, checkIsRecorded, outcomes);
	await collectAgentFileOutcomes(
		targetRoots.codexAgents,
		".toml",
		GENERATED_HEADER_LINE,
		previewOnly,
		checkIsRecorded,
		outcomes
	);
	await collectAgentFileOutcomes(
		targetRoots.claudeAgents,
		".md",
		GENERATED_MARKDOWN_HEADER_LINE,
		previewOnly,
		checkIsRecorded,
		outcomes
	);
	if (unattributed !== null) {
		await collectCodexConfigOutcome(consumerRepoRoot, codexConfigPath, outcomes, unattributed);
	}

	return {
		outcomes,
		targetRoots: [
			targetRoots.claude,
			targetRoots.codex,
			targetRoots.cursor,
			targetRoots.codexAgents,
			targetRoots.claudeAgents,
		],
	};
}

/**
 * Lists a `codex-config.toml` that carries the generated header as
 * unattributed, and one without it as the consumer's own. Another generator can write the same header line, so without
 * an install record that lists the file as created, the header alone never
 * removes it.
 */
async function collectCodexConfigOutcome(
	consumerRepoRoot: string,
	codexConfigPath: string,
	outcomes: EjectSkillOutcome[],
	unattributed: string[]
): Promise<void> {
	const content = await readFileIfExists(codexConfigPath);
	if (content === null) {
		return;
	}

	if (!content.includes(GENERATED_HEADER_LINE)) {
		outcomes.push({ path: codexConfigPath, action: "skipped-no-marker" });
		return;
	}

	unattributed.push(
		`${toRepoRelative(consumerRepoRoot, codexConfigPath)} (carries the generated header, which another generator can write too)`
	);
}

/**
 * Scans one skill-directory root (Claude/Codex/Cursor PRISM-owned skill dirs),
 * records a `skipped-not-prism` / `skipped-no-marker` / `removed` outcome for
 * every entry, then delegates the actual deletion to
 * `removeDeletedManagedSkills`. Every entry name that is not PRISM-owned is passed back
 * in as a "valid" (keep) skill ID — `removeDeletedManagedSkills` only orphans
 * entries absent from that set, so this is the ownership filter applied ahead of
 * the marker gate: a marked skill that isn't PRISM-owned is protected by construction, not by
 * convention.
 */
async function collectSkillDirOutcomes(
	outputRoot: string,
	previewOnly: boolean,
	checkIsRecorded: (absolutePath: string) => boolean,
	outcomes: EjectSkillOutcome[]
): Promise<void> {
	if (!(await pathExists(outputRoot))) {
		return;
	}

	const entries = await fs.readdir(outputRoot, { withFileTypes: true });
	const keepIds = new Set<string>();

	for (const entry of entries) {
		if (!entry.isDirectory() || entry.name.startsWith(".")) {
			continue;
		}

		const entryPath = path.join(outputRoot, entry.name);

		if (!checkIsPrismSkillId(entry.name)) {
			keepIds.add(entry.name);
			outcomes.push({ path: entryPath, action: "skipped-not-prism" });
			continue;
		}

		const markerPath = path.join(entryPath, MANAGED_MARKER);
		if (!(await pathExists(markerPath))) {
			keepIds.add(entry.name);
			outcomes.push({ path: entryPath, action: "skipped-no-marker" });
			continue;
		}

		if (!checkIsRecorded(markerPath)) {
			keepIds.add(entry.name);
			outcomes.push({ path: entryPath, action: "skipped-not-recorded" });
			continue;
		}

		outcomes.push({ path: entryPath, action: "removed" });
	}

	const changedPaths: string[] = [];
	await removeDeletedManagedSkills(outputRoot, keepIds, previewOnly, changedPaths);
}

/**
 * Scans one flat agent-adapter root (Codex `.toml` / Claude `.md`), records an
 * outcome per PRISM-owned file, then delegates deletion to
 * `removeDeletedManagedAgentFiles`. Every file whose skill ID is not
 * PRISM-owned is passed back in as "valid" (keep) — same
 * ownership-filter-ahead-of-the-marker-gate shape as `collectSkillDirOutcomes`,
 * so a file that is not PRISM-owned is protected by construction even if it
 * somehow carried the generated header line. A PRISM-owned `.toml` or `.md`
 * adapter is removed only when it also carries the header — the sibling-marker
 * convention `removeDeletedManagedAgentFiles` already enforces for flat files
 * that have no directory to hold a marker.
 */
async function collectAgentFileOutcomes(
	outputRoot: string,
	extension: string,
	headerLine: string,
	previewOnly: boolean,
	checkIsRecorded: (absolutePath: string) => boolean,
	outcomes: EjectSkillOutcome[]
): Promise<void> {
	if (!(await pathExists(outputRoot))) {
		return;
	}

	const entries = await fs.readdir(outputRoot, { withFileTypes: true });
	const keepIds = new Set<string>();

	for (const entry of entries) {
		if (!entry.isFile() || !entry.name.endsWith(extension) || entry.name.startsWith(".")) {
			continue;
		}

		const skillId = entry.name.slice(0, -extension.length);

		if (!checkIsPrismSkillId(skillId)) {
			keepIds.add(skillId);
			continue;
		}

		const entryPath = path.join(outputRoot, entry.name);
		const content = (await readFileIfExists(entryPath)) ?? "";

		if (!content.includes(headerLine)) {
			keepIds.add(skillId);
			outcomes.push({ path: entryPath, action: "skipped-no-marker" });
			continue;
		}

		if (!checkIsRecorded(entryPath)) {
			keepIds.add(skillId);
			outcomes.push({ path: entryPath, action: "skipped-not-recorded" });
			continue;
		}

		outcomes.push({ path: entryPath, action: "removed" });
	}

	const changedPaths: string[] = [];
	await removeDeletedManagedAgentFiles(outputRoot, keepIds, extension, headerLine, previewOnly, changedPaths);
}

/**
 * Prunes now-empty directories under `root` bottom-up. A directory that still
 * holds preserved content (e.g. `.prism/plans/`, a consumer's own skill dir)
 * is never removed — only directories with zero files and zero non-empty
 * subdirectories qualify.
 *
 * Two things keep preview and real accounting in agreement here:
 *
 * 1. In preview mode (`previewOnly`), no directory is ever actually `rmdir`'d,
 *    so a real run and a preview run would otherwise disagree the moment
 *    pruning is more than one level deep: a parent directory only becomes
 *    empty *after* its child is removed, and in preview mode the child never
 *    leaves disk. `walk` returns whether `dir` itself is now empty instead of
 *    re-reading it after the loop, so a just-pruned child's emptiness carries
 *    up to its parent regardless of whether the child was actually `rmdir`'d.
 * 2. `virtuallyRemovedFiles` is the set of paths an earlier pass already
 *    decided to remove, such as `runFileRemovalPass`'s `removed` /
 *    `removed-with-backup` outcomes and the install record's created files —
 *    in preview mode those files are still physically on disk too. Without
 *    treating them as absent, a directory whose only content was one of these
 *    files would never read as empty under preview, even though a real run
 *    empties it by deleting the file first.
 */
async function pruneEmptyDirs(
	root: string,
	previewOnly: boolean,
	virtuallyRemovedFiles: ReadonlySet<string>
): Promise<string[]> {
	if (!(await pathExists(root))) {
		return [];
	}

	const removed: string[] = [];

	async function walk(dir: string): Promise<boolean> {
		const entries = await fs.readdir(dir, { withFileTypes: true });
		let hasRemainingEntry = false;

		for (const entry of entries) {
			const entryPath = path.join(dir, entry.name);

			if (!entry.isDirectory()) {
				if (!virtuallyRemovedFiles.has(entryPath)) {
					hasRemainingEntry = true;
				}
				continue;
			}

			const childIsNowEmpty = await walk(entryPath);

			if (childIsNowEmpty) {
				removed.push(entryPath);
				if (!previewOnly) {
					await fs.rmdir(entryPath);
				}
			} else {
				hasRemainingEntry = true;
			}
		}

		return !hasRemainingEntry;
	}

	await walk(root);

	return removed;
}

/**
 * Prunes one projected skill/agent root (e.g. `.claude/skills`,
 * `.codex/agents`) if it is now empty, after `runSkillRemovalPass` has
 * removed every marker-confirmed PRISM-owned entry from it. Deliberately
 * shallow — unlike `pruneEmptyDirs`, this never recurses into a surviving
 * entry's own subdirectories, because a surviving entry here is always a
 * consumer's own skill or agent file, and its internal contents are consumer
 * content this pass must never touch. Only the root itself, having zero
 * entries left of any kind, qualifies.
 *
 * `virtuallyRemovedEntries` is the set of entry paths `runSkillRemovalPass`
 * already decided to remove — in preview mode those entries are still
 * physically on disk (the same preview-accounting gap `pruneEmptyDirs`
 * documents), so a raw `readdir` would never see the root as empty. Skip
 * those "still on disk but already claimed" entries instead of trusting
 * `readdir` alone.
 */
async function pruneEmptySkillRoot(
	root: string,
	previewOnly: boolean,
	virtuallyRemovedEntries: ReadonlySet<string>
): Promise<string | null> {
	if (!(await pathExists(root))) {
		return null;
	}

	const entries = await fs.readdir(root);
	const remainingEntries = entries.filter(
		(entryName) => !virtuallyRemovedEntries.has(path.join(root, entryName))
	);
	if (remainingEntries.length > 0) {
		return null;
	}

	if (!previewOnly) {
		await fs.rmdir(root);
	}

	return root;
}

/**
 * Removes a PRISM-seeded root `AGENTS.md` — one carrying
 * `AGENTS_MD_SEEDED_MARKER`, written by `prism adopt --seed-agents-md`. A root
 * `AGENTS.md` without the marker is consumer-authored (or had the marker line
 * deleted on purpose) and is never removed. Returns the notice describing what
 * happened, or null when there is no seeded file to act on.
 */
async function removeSeededAgentsMd(
	consumerRepoRoot: string,
	previewOnly: boolean
): Promise<{ removed: boolean; notice: string } | null> {
	const agentsMdPath = path.join(consumerRepoRoot, "AGENTS.md");
	const content = await readFileIfExists(agentsMdPath);

	if (content === null || !content.includes(AGENTS_MD_SEEDED_MARKER)) {
		return null;
	}

	if (!previewOnly) {
		await fs.rm(agentsMdPath);
	}

	return {
		removed: true,
		notice: previewOnly
			? "Would remove PRISM-seeded AGENTS.md (carries the prism:seeded-agents-md marker)."
			: "Removed PRISM-seeded AGENTS.md (carried the prism:seeded-agents-md marker).",
	};
}

/**
 * Removes a root `REVIEW.md` whose first line starts with
 * `REVIEW_MD_MARKER_PREFIX`, the marker `prism update` refreshes the file
 * under. A `REVIEW.md` without it is the consumer's own, or had the marker line
 * deleted on purpose, and is never removed. Returns the notice describing what
 * happened, or null when there is no marked file to act on.
 */
async function removeMarkedReviewMd(
	consumerRepoRoot: string,
	previewOnly: boolean
): Promise<{ removed: boolean; notice: string } | null> {
	const reviewMdPath = path.join(consumerRepoRoot, "REVIEW.md");
	const content = await readFileIfExists(reviewMdPath);

	if (content === null || !content.startsWith(REVIEW_MD_MARKER_PREFIX)) {
		return null;
	}

	if (!previewOnly) {
		await fs.rm(reviewMdPath);
	}

	return {
		removed: true,
		notice: previewOnly
			? "Would remove PRISM-delivered REVIEW.md (its first line carries the prism:review marker)."
			: "Removed PRISM-delivered REVIEW.md (its first line carried the prism:review marker).",
	};
}

/**
 * Reports PRISM's contribution to AGENTS.md (the injected Tier-1 block, if
 * present) and notes a present CLAUDE.md, without modifying either file.
 */
async function collectRootFileNotices(consumerRepoRoot: string): Promise<string[]> {
	const notices: string[] = [];

	const agentsMdPath = path.join(consumerRepoRoot, "AGENTS.md");
	const agentsMd = await readFileIfExists(agentsMdPath);
	if (agentsMd !== null && agentsMd.includes(AGENTS_MD_BLOCK_BEGIN)) {
		notices.push(
			`AGENTS.md contains a PRISM-generated block — delete everything between "${AGENTS_MD_BLOCK_BEGIN}" and "${AGENTS_MD_BLOCK_END}" to remove it by hand.`
		);
	}

	const claudeMdPath = path.join(consumerRepoRoot, "CLAUDE.md");
	if (await pathExists(claudeMdPath)) {
		notices.push(
			"CLAUDE.md is present but was not created by PRISM — review manually before deleting."
		);
	}

	return notices;
}

/**
 * Runs the full eject pass. `previewOnly = !confirmed || dryRun` gates every
 * `fs` mutation, and a preview computes the report a real run would produce.
 *
 * The order is what keeps the two in agreement. Shared-file edits are reversed
 * first, because they can fail on one file and a stop before any removal leaves
 * a rerun everything to do. The manifest, skill, and root-file passes decide
 * next, from a tree nothing has removed from yet. The install record's created
 * files come after them and skip every path those passes claimed, so the
 * record never removes what an ownership or marker check kept, and a preview
 * never reports a path twice. Every pruning step then reads the claimed paths
 * as gone, since a preview leaves them on disk.
 */
export async function runEject(options: RunEjectOptions): Promise<EjectReport> {
	const { consumerRepoRoot, consumerContentRoot, pathDefinitions, confirmed, dryRun } = options;

	assertInsideGitRepo(consumerRepoRoot);

	const manifest = await loadSyncManifest(consumerContentRoot);
	const outside: OutsideReport = {
		removed: [],
		restored: [],
		reverted: [],
		kept: [],
		unattributed: [],
		refused: [],
	};
	if (manifest === null) {
		return {
			fileOutcomes: [],
			skillOutcomes: [],
			manifestRemoved: false,
			emptyDirsRemoved: [],
			preservedNotices: [`No ${SYNC_MANIFEST_FILENAME} found — nothing to eject.`],
			confirmed,
			dryRun,
			usedRecord: false,
			...outside,
		};
	}

	const previewOnly = !confirmed || dryRun;
	const record = await readInstallRecord(consumerRepoRoot);
	const recordScope = buildInstallRecordScope(pathDefinitions);

	if (record !== null) {
		await reverseRecordedEdits(consumerRepoRoot, record, recordScope, previewOnly, outside);
	} else {
		await runFallbackPass(consumerRepoRoot, consumerContentRoot, manifest, pathDefinitions, previewOnly, outside);
	}

	const rootFileNotices = await collectRootFileNotices(consumerRepoRoot);

	const { fileOutcomes, preservedNotices } = await runFileRemovalPass(
		manifest,
		consumerContentRoot,
		previewOnly
	);

	const { outcomes: skillOutcomes, targetRoots: skillTargetRoots } = await runSkillRemovalPass(
		consumerRepoRoot,
		pathDefinitions,
		previewOnly,
		record,
		record === null ? outside.unattributed : null
	);

	const seededAgentsMdResult = await removeSeededAgentsMd(consumerRepoRoot, previewOnly);
	const reviewMdResult = await removeMarkedReviewMd(consumerRepoRoot, previewOnly);

	// Every path a pass removed, or in a preview would remove, so later steps read it as gone.
	const gone = new Set<string>([
		...fileOutcomes
			.filter((outcome) => outcome.action === "removed" || outcome.action === "removed-with-backup")
			.map((outcome) => path.join(consumerContentRoot, outcome.relativePath)),
		...skillOutcomes.filter((outcome) => outcome.action === "removed").map((outcome) => outcome.path),
		...(seededAgentsMdResult === null ? [] : [path.join(consumerRepoRoot, "AGENTS.md")]),
		...(reviewMdResult === null ? [] : [path.join(consumerRepoRoot, "REVIEW.md")]),
	]);

	if (record !== null) {
		await reverseRecordedFiles(consumerRepoRoot, record, recordScope, skillOutcomes, gone, previewOnly, outside);
	}

	const emptyDirsRemoved = await pruneEmptyDirs(consumerContentRoot, previewOnly, gone);
	for (const prunedDir of emptyDirsRemoved) {
		gone.add(prunedDir);
	}

	// Deduped so a misconfigured `paths.json` mapping two of the five projected
	// roots to the same directory can't double-prune (and double-count) it —
	// not reachable with shipped defaults, but the loop below assumes distinct
	// paths.
	const uniqueSkillTargetRoots = [...new Set(skillTargetRoots)];
	for (const skillRoot of uniqueSkillTargetRoots) {
		const prunedRoot = await pruneEmptySkillRoot(skillRoot, previewOnly, gone);
		if (prunedRoot !== null) {
			emptyDirsRemoved.push(prunedRoot);
			gone.add(prunedRoot);
		}
	}

	if (record !== null) {
		emptyDirsRemoved.push(
			...(await removeCreatedDirs(consumerRepoRoot, record, recordScope, gone, previewOnly, outside))
		);
		restoreGitHooksPath(consumerRepoRoot, record, previewOnly, outside);
	}

	const manifestPath = path.join(consumerContentRoot, SYNC_MANIFEST_FILENAME);
	const manifestRemoved = await pathExists(manifestPath);
	if (manifestRemoved && !previewOnly) {
		await fs.rm(manifestPath);
	}

	if (seededAgentsMdResult !== null) {
		// The block notice asks for a hand edit to a file this run removes.
		const blockNoticeIndex = rootFileNotices.findIndex((notice) => notice.startsWith("AGENTS.md contains"));
		if (blockNoticeIndex !== -1) {
			rootFileNotices.splice(blockNoticeIndex, 1);
		}
		rootFileNotices.unshift(seededAgentsMdResult.notice);
	}

	if (reviewMdResult !== null) {
		rootFileNotices.unshift(reviewMdResult.notice);
	}

	// The record goes last, so an eject that stops partway can run again from it.
	if (record !== null && !previewOnly) {
		await fs.rm(resolveInstallRecordPath(consumerRepoRoot), { force: true });
		await removeEmptyDir(consumerContentRoot);
	}

	return {
		fileOutcomes,
		skillOutcomes,
		manifestRemoved,
		emptyDirsRemoved,
		preservedNotices: [...preservedNotices, ...rootFileNotices],
		confirmed,
		dryRun,
		usedRecord: record !== null,
		...outside,
	};
}

// --- Install record pass ---

/**
 * Reverses each shared-file edit the install record lists. A file eject
 * cannot read or write, such as `.git/info/exclude` in a linked worktree where
 * `.git` is a file, is reported and skipped, so one unreachable file never
 * stops the eject.
 */
async function reverseRecordedEdits(
	repoRoot: string,
	record: InstallRecord,
	scope: InstallRecordScope,
	previewOnly: boolean,
	report: OutsideReport
): Promise<void> {
	for (const [recordedPath, edit] of Object.entries(record.edits).sort()) {
		const absolutePath = await resolveForReport(repoRoot, recordedPath, scope, report);
		if (absolutePath === null) {
			continue;
		}

		const fileAncestor = await findFileAncestor(repoRoot, recordedPath);
		if (fileAncestor !== null) {
			report.kept.push(`${recordedPath} could not be reached because ${fileAncestor} is a file, so PRISM's edit stays in it.`);
			continue;
		}

		try {
			const content = await readFileIfExists(absolutePath);
			if (content === null) {
				continue;
			}

			const reversal = reverseEdit(recordedPath, content, edit);
			report.kept.push(...reversal.kept);
			if (reversal.next === content) {
				continue;
			}

			if (!previewOnly) {
				if (reversal.next === null) {
					await fs.rm(absolutePath, { force: true });
				} else {
					await fs.writeFile(absolutePath, reversal.next, "utf8");
				}
			}
			report.reverted.push(recordedPath);
		} catch (error) {
			const code = readErrorCode(error);
			if (code === null) {
				throw error;
			}
			report.kept.push(`${recordedPath} could not be reached (${code}), so PRISM's edit stays in it.`);
		}
	}
}

/**
 * Removes the files the install record lists as created and puts back the
 * ones it lists as replaced.
 *
 * A created path in `gone` was already claimed by the manifest, skill, or
 * root-file pass, which reported it. Any other created file is removed, after
 * a backup when the user changed it, unless an ownership or marker check says
 * it is the user's now (`findCreatedKeepReason`).
 */
async function reverseRecordedFiles(
	repoRoot: string,
	record: InstallRecord,
	scope: InstallRecordScope,
	skillOutcomes: EjectSkillOutcome[],
	gone: Set<string>,
	previewOnly: boolean,
	report: OutsideReport
): Promise<void> {
	for (const [recordedPath, recordedHash] of Object.entries(record.created).sort()) {
		const absolutePath = await resolveForReport(repoRoot, recordedPath, scope, report);
		if (absolutePath === null || checkIsGone(gone, absolutePath) || !(await pathExists(absolutePath))) {
			continue;
		}

		const matchesRecord = (await hashFile(absolutePath)) === recordedHash;
		const keepReason = await findCreatedKeepReason(recordedPath, absolutePath, matchesRecord, skillOutcomes);
		if (keepReason !== null) {
			report.kept.push(`${recordedPath} ${keepReason}, so it stays.`);
			continue;
		}

		const backupPath = matchesRecord
			? undefined
			: toRepoRelative(repoRoot, await backupConsumerFile(absolutePath, previewOnly));
		if (!previewOnly) {
			await fs.rm(absolutePath, { force: true });
		}
		gone.add(absolutePath);
		report.removed.push(backupPath === undefined ? { path: recordedPath } : { path: recordedPath, backupPath });
	}

	for (const [recordedPath, { backup, hash }] of Object.entries(record.replaced).sort()) {
		const absolutePath = await resolveForReport(repoRoot, recordedPath, scope, report);
		const backupPath = await resolveForReport(repoRoot, backup, scope, report);
		if (absolutePath === null || backupPath === null) {
			continue;
		}

		// The manifest pass removes a replaced `.prism/` file before this loop,
		// after backing it up if it changed, so a claimed path takes its
		// original back. A preview leaves it on disk, so `gone` decides for both.
		const claimed = gone.has(absolutePath);
		const stillPrisms =
			claimed || ((await pathExists(absolutePath)) && (await hashFile(absolutePath)) === hash);
		const backupExists = await pathExists(backupPath);
		if (claimed && !backupExists) {
			report.kept.push(`${recordedPath} is removed, and ${backup}, which held the original, is gone.`);
			continue;
		}
		if (!stillPrisms || !backupExists) {
			report.kept.push(`${recordedPath} changed after adopt, so it stays and ${backup} still holds the original.`);
			continue;
		}

		if (!previewOnly) {
			await fs.rename(backupPath, absolutePath);
		}
		gone.delete(absolutePath);
		report.restored.push(recordedPath);
	}
}

/**
 * Why a created file now belongs to the user, or null when it is still
 * PRISM's to remove. These are the checks the passes without a record apply:
 * a skill or agent entry the skill pass kept, a file that dropped the marker
 * PRISM writes into it, and a consumer-owned `.prism/` file the user changed.
 */
async function findCreatedKeepReason(
	recordedPath: string,
	absolutePath: string,
	matchesRecord: boolean,
	skillOutcomes: EjectSkillOutcome[]
): Promise<string | null> {
	const keptEntry = skillOutcomes.find(
		(outcome) =>
			outcome.action !== "removed" &&
			(absolutePath === outcome.path || absolutePath.startsWith(`${outcome.path}${path.sep}`))
	);
	if (keptEntry !== undefined) {
		return keptEntry.action === "skipped-no-marker"
			? "belongs to a skill or agent that no longer carries PRISM's marker"
			: "belongs to a skill or agent PRISM does not own";
	}

	const contentRelative = recordedPath.startsWith(".prism/") ? recordedPath.slice(".prism/".length) : null;
	if (contentRelative !== null) {
		return !matchesRecord && classifyPath(contentRelative) !== "prism" ? "is yours and changed after adopt" : null;
	}

	// The marker decides even when the hash matches: update rehashes a file it
	// rewrites in part, such as AGENTS.md's block, so the hash can absorb a
	// user's edit, marker removal included.
	const carriesMarker = resolveMarkerCheck(recordedPath);
	if (carriesMarker === null) {
		return null;
	}

	return carriesMarker(await fs.readFile(absolutePath, "utf8")) ? null : "no longer carries PRISM's marker";
}

/** The test for the marker PRISM writes into a file at `recordedPath`, or null when it writes none there. */
function resolveMarkerCheck(recordedPath: string): ((content: string) => boolean) | null {
	if (recordedPath === "REVIEW.md") {
		return (content) => content.startsWith(REVIEW_MD_MARKER_PREFIX);
	}

	if (recordedPath === "AGENTS.md") {
		return (content) => content.includes(AGENTS_MD_SEEDED_MARKER);
	}

	if (recordedPath.startsWith(".claude/hooks/") || recordedPath.startsWith(".githooks/")) {
		return (content) => content.includes(HOOK_RUNTIME_MARKER);
	}

	return null;
}

/** Resolves a recorded path, or records it as refused and returns null. */
async function resolveForReport(
	repoRoot: string,
	recordedPath: string,
	scope: InstallRecordScope,
	report: OutsideReport
): Promise<string | null> {
	const result = await resolveRecordedPath(repoRoot, recordedPath, scope);
	if (!result.ok) {
		report.refused.push({ path: recordedPath, reason: result.reason });

		return null;
	}

	return result.absolutePath;
}

/** Whether `absolutePath`, or a directory above it, is in `gone`. */
function checkIsGone(gone: ReadonlySet<string>, absolutePath: string): boolean {
	for (let current = absolutePath; ; current = path.dirname(current)) {
		if (gone.has(current)) {
			return true;
		}
		if (path.dirname(current) === current) {
			return false;
		}
	}
}

/**
 * The first directory a recorded path runs through that is a file, such as
 * `.git` in a linked worktree, or null when every one is a directory or absent.
 *
 * Checked before reading because the error for such a path differs by OS:
 * Linux reports ENOTDIR, while Windows reports ENOENT, which reads the same as
 * a file the user deleted.
 */
async function findFileAncestor(repoRoot: string, recordedPath: string): Promise<string | null> {
	const segments = recordedPath.split("/").slice(0, -1);
	for (let index = 1; index <= segments.length; index++) {
		const ancestor = segments.slice(0, index);
		const stat = await fs.stat(path.join(repoRoot, ...ancestor)).catch(() => null);
		if (stat === null) {
			return null;
		}
		if (!stat.isDirectory()) {
			return ancestor.join("/");
		}
	}

	return null;
}

/** The `code` of a Node system error, such as `ENOTDIR`, or null for any other error. */
function readErrorCode(error: unknown): string | null {
	return error instanceof Error && "code" in error && typeof error.code === "string" ? error.code : null;
}

/**
 * The content a shared file returns to once its recorded edit is reversed, or
 * `null` to delete a file adopt created that now holds nothing else. Anything
 * PRISM added that the user changed since stays, with a line saying so.
 */
function reverseEdit(
	recordedPath: string,
	content: string,
	edit: InstallRecordEdit
): { next: string | null; kept: string[] } {
	switch (edit.kind) {
		case "lines":
			return { next: removeAddedLines(content, edit.added, edit.addedSeparator, edit.created), kept: [] };
		case "hook-registration":
			return reverseHookRegistration(recordedPath, content, edit.prior);
		case "toml-key":
			return reverseTomlKey(recordedPath, content, edit);
		case "json-keys":
			return reverseJsonKeys(recordedPath, content, edit);
		case "agents-md-block": {
			const inner = readTier1BlockInner(content);

			return {
				next:
					inner === null
						? content
						: content.replace(
								`${AGENTS_MD_BLOCK_BEGIN}${inner}${AGENTS_MD_BLOCK_END}`,
								() => `${AGENTS_MD_BLOCK_BEGIN}${edit.prior}${AGENTS_MD_BLOCK_END}`
							),
				kept: [],
			};
		}
	}
}

/**
 * Removes the last occurrence of each added line, then the newline adopt put
 * before them when the file lacked a final one. That newline goes only when
 * nothing follows PRISM's lines, because a line the user appended after them
 * needs it. A file adopt created is deleted once nothing else is left in it.
 */
function removeAddedLines(
	content: string,
	added: string[],
	addedSeparator: boolean,
	created: boolean
): string | null {
	const lines = content.split("\n");
	let firstRemovedIndex = -1;
	for (const addedLine of added) {
		const index = lines.map((line) => line.trim()).lastIndexOf(addedLine);
		if (index !== -1) {
			lines.splice(index, 1);
			firstRemovedIndex = firstRemovedIndex === -1 ? index : Math.min(firstRemovedIndex, index);
		}
	}

	if (firstRemovedIndex === -1) {
		return content;
	}

	let next = lines.join("\n");
	const nothingFollows = lines.length === firstRemovedIndex + 1 && lines[firstRemovedIndex] === "";
	if (addedSeparator && nothingFollows) {
		next = next.slice(0, -1);
	}

	return created && next.trim() === "" ? null : next;
}

/**
 * Strips PRISM's hook entries by command pattern, then restores the prior
 * bytes when what is left parses equal to them, so formatting returns too.
 */
function reverseHookRegistration(
	recordedPath: string,
	content: string,
	prior: string | null
): { next: string | null; kept: string[] } {
	const pattern = recordedPath === ".codex/hooks.json" ? PRISM_CODEX_HOOK_COMMAND_PATTERN : PRISM_HOOK_COMMAND_PATTERN;
	let parsed: { hooks?: Record<string, unknown> } & Record<string, unknown>;
	try {
		parsed = JSON.parse(content) as typeof parsed;
	} catch {
		return { next: content, kept: [`${recordedPath} does not parse, so PRISM's hook entries were left in it.`] };
	}

	const hooks: Record<string, unknown> = {};
	for (const [eventName, groups] of Object.entries(parsed.hooks ?? {})) {
		if (!Array.isArray(groups)) {
			hooks[eventName] = groups;
			continue;
		}

		const keptGroups = groups.flatMap((group: unknown) => {
			const stripped = stripPrismHookGroup(group, pattern);

			return stripped === null ? [] : [stripped.group];
		});
		if (keptGroups.length > 0) {
			hooks[eventName] = keptGroups;
		}
	}

	const stripped: Record<string, unknown> = { ...parsed, hooks };
	if (Object.keys(hooks).length === 0 && (prior === null || !("hooks" in safeParse(prior)))) {
		delete stripped.hooks;
	}

	if (prior !== null && isDeepStrictEqual(stripped, safeParse(prior))) {
		return { next: prior, kept: [] };
	}

	if (prior === null && Object.keys(stripped).length === 0) {
		return { next: null, kept: [] };
	}

	const next = `${JSON.stringify(stripped, null, "\t")}\n`;

	return { next: isDeepStrictEqual(stripped, parsed) ? content : next, kept: [] };
}

/**
 * One matcher group with PRISM's hooks removed, or null when none of its hooks
 * are left. A group that is not an object holds no PRISM hook, so it stays as
 * it is.
 */
function stripPrismHookGroup(group: unknown, pattern: RegExp): { group: unknown } | null {
	if (typeof group !== "object" || group === null || Array.isArray(group)) {
		return { group };
	}

	const groupObject = group as Record<string, unknown>;
	const hooks = Array.isArray(groupObject.hooks) ? groupObject.hooks : [];
	const keptHooks = hooks.filter((hook: unknown) => {
		const command = (hook as { command?: unknown } | null)?.command;

		return !(typeof command === "string" && pattern.test(command));
	});

	return keptHooks.length === 0 ? null : { group: { ...groupObject, hooks: keptHooks } };
}

function reverseTomlKey(
	recordedPath: string,
	content: string,
	edit: Extract<InstallRecordEdit, { kind: "toml-key" }>
): { next: string | null; kept: string[] } {
	const setting = readProjectDocMaxBytes(content);
	if (setting.kind !== "set") {
		return { next: content, kept: [] };
	}

	if (setting.value !== edit.value) {
		return { next: content, kept: [`${recordedPath} sets ${edit.key} to ${setting.value}, which you changed after adopt, so it stays.`] };
	}

	if (edit.prior !== null) {
		return { next: mergeProjectDocMaxBytes(content, setting, edit.prior), kept: [] };
	}

	if (content === mergeProjectDocMaxBytes(null, { kind: "absent" }, edit.value)) {
		return { next: edit.created ? null : "", kept: [] };
	}

	const eol = content.includes("\r\n") ? "\r\n" : "\n";
	const probe = `x${eol}`;
	const addedPrefix = mergeProjectDocMaxBytes(probe, { kind: "absent" }, edit.value).slice(0, -probe.length);
	if (!content.startsWith(addedPrefix)) {
		return { next: content, kept: [`${recordedPath} no longer has ${edit.key} where PRISM added it, so it stays.`] };
	}

	const next = content.slice(addedPrefix.length);

	return { next: edit.created && next.trim() === "" ? null : next, kept: [] };
}

function reverseJsonKeys(
	recordedPath: string,
	content: string,
	edit: Extract<InstallRecordEdit, { kind: "json-keys" }>
): { next: string | null; kept: string[] } {
	let parsed: Record<string, unknown>;
	try {
		parsed = JSON.parse(content) as Record<string, unknown>;
	} catch {
		return { next: content, kept: [`${recordedPath} does not parse, so PRISM's keys were left in it.`] };
	}

	const kept: string[] = [];
	for (const [dottedKey, value] of Object.entries(edit.added)) {
		const segments = dottedKey.split(".");
		const parent = segments
			.slice(0, -1)
			.reduce<unknown>((node, segment) => (node as Record<string, unknown> | undefined)?.[segment], parsed) as
			| Record<string, unknown>
			| undefined;
		const leaf = segments[segments.length - 1];
		if (parent === undefined || typeof parent !== "object" || !(leaf in parent)) {
			continue;
		}
		if (parent[leaf] !== value) {
			kept.push(`${recordedPath} key ${dottedKey} changed after adopt, so it stays.`);
			continue;
		}
		delete parent[leaf];
		removeEmptiedParents(parsed, safeParse(edit.prior), segments.slice(0, -1));
	}

	if (isDeepStrictEqual(parsed, safeParse(edit.prior))) {
		return { next: edit.prior, kept };
	}

	return { next: `${JSON.stringify(parsed, null, "\t")}\n`, kept };
}

/**
 * Deletes each object on `segments`, deepest first, that a key removal left
 * empty and the prior file did not have, since adopt created it to hold the
 * key.
 */
function removeEmptiedParents(
	root: Record<string, unknown>,
	prior: Record<string, unknown>,
	segments: string[]
): void {
	const lookup = (node: unknown, keys: string[]): unknown =>
		keys.reduce<unknown>((current, key) => (current as Record<string, unknown> | undefined)?.[key], node);

	for (let depth = segments.length; depth > 0; depth -= 1) {
		const keys = segments.slice(0, depth);
		const node = lookup(root, keys);
		const isEmptyObject = typeof node === "object" && node !== null && Object.keys(node).length === 0;
		if (!isEmptyObject || lookup(prior, keys) !== undefined) {
			return;
		}
		delete (lookup(root, keys.slice(0, -1)) as Record<string, unknown>)[keys[keys.length - 1]];
	}
}

/**
 * Removes each recorded created directory left empty, deepest first. An entry
 * in `gone` counts as absent, so a preview, which removes nothing, reports the
 * directories a real run empties.
 */
async function removeCreatedDirs(
	repoRoot: string,
	record: InstallRecord,
	scope: InstallRecordScope,
	gone: Set<string>,
	previewOnly: boolean,
	report: OutsideReport
): Promise<string[]> {
	const removed: string[] = [];
	const deepestFirst = [...record.createdDirs].sort((a, b) => b.split("/").length - a.split("/").length);
	for (const recordedDir of deepestFirst) {
		const absoluteDir = await resolveForReport(repoRoot, recordedDir, scope, report);
		if (absoluteDir === null || gone.has(absoluteDir)) {
			continue;
		}

		const entries = await fs.readdir(absoluteDir).catch(() => null);
		const remaining = entries?.filter((entry) => !gone.has(path.join(absoluteDir, entry)));
		if (remaining === undefined || remaining.length > 0) {
			continue;
		}

		if (!previewOnly) {
			await fs.rmdir(absoluteDir);
		}
		gone.add(absoluteDir);
		removed.push(recordedDir);
	}

	return removed;
}

/**
 * Puts `core.hooksPath` back to the value recorded before adopt, at local and
 * worktree scope, only while each still holds what adopt left: `.githooks`
 * locally, and nothing at worktree scope, which the installer clears. A value
 * changed since is the user's and stays.
 *
 * A recorded value outside the repo is refused, because git runs whatever
 * hooks that path names, and a hand-edited record could otherwise point every
 * later commit at a script outside the repo.
 */
function restoreGitHooksPath(
	repoRoot: string,
	record: InstallRecord,
	previewOnly: boolean,
	report: OutsideReport
): void {
	const current = readGitHooksState(repoRoot).scopes;
	const scopes = [
		{ flag: "--local", prior: record.gitHooksPath.local, now: current.local, adoptLeft: ".githooks" },
		{ flag: "--worktree", prior: record.gitHooksPath.worktree, now: current.worktree, adoptLeft: null },
	] as const;

	for (const { flag, prior, now, adoptLeft } of scopes) {
		const label = `core.hooksPath (${flag.slice(2)})`;
		if (now === prior) {
			continue;
		}

		if (now !== adoptLeft) {
			report.kept.push(`${label} is ${now ?? "unset"}, set after adopt, so it stays.`);
			continue;
		}

		if (prior !== null && !checkIsInsideRepo(prior)) {
			report.refused.push({ path: label, reason: `records ${prior}, which is not a path inside the repo` });
			continue;
		}

		if (!previewOnly) {
			const args = prior === null ? [flag, "--unset", "core.hooksPath"] : [flag, "core.hooksPath", prior];
			const result = spawnSync("git", ["config", ...args], { cwd: repoRoot, stdio: "ignore" });
			if (result.status !== 0) {
				report.kept.push(`${label} could not be set back to ${prior ?? "unset"}, so it stays ${now ?? "unset"}.`);
				continue;
			}
		}
		report.reverted.push(label);
	}
}

/** Whether a repo-relative path stays inside the repo: not absolute, no `~`, and no `..` segment. */
function checkIsInsideRepo(value: string): boolean {
	return (
		value.trim() !== "" &&
		!value.startsWith("~") &&
		!path.posix.isAbsolute(value) &&
		!path.win32.isAbsolute(value) &&
		!value.split(/[\\/]/).includes("..")
	);
}

// --- Fallback pass, for an install with no record ---

/**
 * Removes what carries a PRISM signal when no record exists: PRISM's hook
 * entries and known ignore lines, marked hook runtime files, marked git hook
 * shims, and platform copies of sources the sync manifest recorded. What it
 * cannot attribute it lists and leaves, such as a copy of a consumer-owned
 * source, which may be the host's own file in a dir adopt marked. The edits
 * run before any removal, so an edit that fails leaves a rerun everything to
 * do.
 */
async function runFallbackPass(
	repoRoot: string,
	consumerContentRoot: string,
	manifest: SyncManifest,
	pathDefinitions: PathDefinitions,
	previewOnly: boolean,
	report: OutsideReport
): Promise<void> {
	const selfSource = resolveSelfPrismSource();
	for (const [relativePath, pattern, sourceRelative] of [
		[".claude/settings.json", PRISM_HOOK_COMMAND_PATTERN, "templates/install/.claude/settings.json"],
		[".codex/hooks.json", PRISM_CODEX_HOOK_COMMAND_PATTERN, "templates/install/.codex/hooks.json"],
	] as const) {
		const changed = await mergeHookRegistration(
			path.join(selfSource, ...sourceRelative.split("/")),
			path.join(repoRoot, ...relativePath.split("/")),
			pattern,
			previewOnly,
			false
		);
		if (changed !== null) {
			report.reverted.push(relativePath);
		}
	}

	for (const [relativePath, lines] of [
		[".gitignore", HOOK_STATE_GITIGNORE_LINES],
		[".gitattributes", [REVIEW_MISSES_GITATTRIBUTES_LINE]],
	] as const) {
		const filePath = path.join(repoRoot, relativePath);
		const content = await readFileIfExists(filePath);
		const next = content === null ? null : removeAddedLines(content, [...lines], false, false);
		if (content === null || next === null || next === content) {
			continue;
		}

		if (!previewOnly) {
			await fs.writeFile(filePath, next, "utf8");
		}
		report.reverted.push(relativePath);
	}

	for (const relative of HOOK_RUNTIME_FILES) {
		const runtimePath = path.join(repoRoot, ".claude", "hooks", ...relative.split("/"));
		const content = await readFileIfExists(runtimePath);
		if (content === null || !content.includes(HOOK_RUNTIME_MARKER)) {
			continue;
		}

		if (!previewOnly) {
			await fs.rm(runtimePath, { force: true });
		}
		report.removed.push({ path: `.claude/hooks/${relative}` });
	}
	if (!previewOnly) {
		await removeEmptyDirTree(path.join(repoRoot, ".claude", "hooks"));
	}

	for (const outcome of await removeDeliveredGitHookShims(repoRoot, previewOnly)) {
		report.removed.push({ path: outcome.relativePath });
	}

	const recordedSources = new Set(Object.keys(manifest.files).filter((key) => classifyPath(key) === "prism"));
	const specSource = recordedSources.has("SPEC.md")
		? await readFileIfExists(path.join(consumerContentRoot, "SPEC.md"))
		: null;
	for (const platformDir of buildPlatformDirs(repoRoot, pathDefinitions)) {
		// The dry pass names the copies of consumer-owned sources, which it
		// would back up and remove, since any of them may be the host's own
		// file. The real sweep counts no path as recorded, so it removes only
		// copies of sources the manifest recorded and leaves those in place.
		const unattributedCopies: ConsumerContentRun["replaced"] = [];
		await removeManagedContentAreas(platformDir.dir, true, [], platformDir.dialect, {
			recordedSources,
			replaced: unattributedCopies,
			backupFile: backupConsumerFile,
		});
		report.unattributed.push(
			...unattributedCopies.map(
				(copy) => `${toRepoRelative(repoRoot, copy.path)} (a copy of a consumer-owned source, or the host's own file)`
			)
		);

		const changedPaths: string[] = [];
		await removeManagedContentAreas(platformDir.dir, previewOnly, changedPaths, platformDir.dialect, {
			recordedSources,
			recordedTargets: new Set(),
			replaced: [],
			backupFile: backupConsumerFile,
		});
		report.removed.push(...changedPaths.map((changed) => ({ path: toRepoRelative(repoRoot, changed) })));

		const specCopyPath = path.join(platformDir.dir, "SPEC.md");
		const specCopy = specSource === null ? null : await readFileIfExists(specCopyPath);
		if (specCopy === null) {
			continue;
		}

		if (specCopy !== specSource) {
			report.unattributed.push(`${toRepoRelative(repoRoot, specCopyPath)} (differs from .prism/SPEC.md)`);
			continue;
		}

		if (!previewOnly) {
			await fs.rm(specCopyPath, { force: true });
		}
		report.removed.push({ path: toRepoRelative(repoRoot, specCopyPath) });
	}

	if (await pathExists(path.join(repoRoot, ".ai-skills", "definitions", "paths.json"))) {
		report.unattributed.push(".ai-skills/definitions/paths.json (keys PRISM may have added are kept)");
	}
	const codexProjectConfig = await readFileIfExists(path.join(repoRoot, ...CODEX_CONFIG_RELATIVE_PATH.split("/")));
	if (codexProjectConfig !== null && readProjectDocMaxBytes(codexProjectConfig).kind !== "absent") {
		report.unattributed.push(`${CODEX_CONFIG_RELATIVE_PATH} (project_doc_max_bytes)`);
	}
}

// --- Shared helpers ---

function toRepoRelative(repoRoot: string, absolutePath: string): string {
	return path.relative(repoRoot, absolutePath).split(path.sep).join("/");
}

function safeParse(raw: string): Record<string, unknown> {
	try {
		const parsed: unknown = JSON.parse(raw);

		return typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : {};
	} catch {
		return {};
	}
}

async function removeEmptyDir(directory: string): Promise<void> {
	const entries = await fs.readdir(directory).catch(() => null);
	if (entries !== null && entries.length === 0) {
		await fs.rmdir(directory);
	}
}

/** Removes every directory under `root`, and `root` itself, that holds nothing. */
async function removeEmptyDirTree(root: string): Promise<void> {
	const entries = await fs.readdir(root, { withFileTypes: true }).catch(() => null);
	if (entries === null) {
		return;
	}

	for (const entry of entries) {
		if (entry.isDirectory()) {
			await removeEmptyDirTree(path.join(root, entry.name));
		}
	}
	await removeEmptyDir(root);
}

/** Renders an `EjectReport` as human-readable lines, in the order `runEjectCli` prints them. */
export function formatEjectReport(report: EjectReport): string {
	const lines: string[] = [];

	const previewOnly = !report.confirmed || report.dryRun;
	const headerMode = report.dryRun ? "dry run" : !report.confirmed ? "preview — no --yes" : null;
	lines.push(headerMode !== null ? `prism eject (${headerMode})` : "prism eject");

	const removed = report.fileOutcomes.filter((o) => o.action === "removed");
	const removedWithBackup = report.fileOutcomes.filter((o) => o.action === "removed-with-backup");
	const preserved = report.fileOutcomes.filter((o) => o.action === "preserved");
	const skillsRemoved = report.skillOutcomes.filter((o) => o.action === "removed");
	const skillsSkipped = report.skillOutcomes.filter((o) => o.action !== "removed");

	lines.push(`${removed.length} PRISM-owned file(s) removed.`);
	lines.push(`${removedWithBackup.length} PRISM-owned file(s) removed-with-backup.`);
	if (removedWithBackup.length > 0) {
		for (const outcome of removedWithBackup) {
			lines.push(`  ${outcome.backupPath}`);
		}
	}
	lines.push(`${preserved.length} consumer-owned/unknown file(s) preserved.`);
	lines.push(`${skillsRemoved.length} skill(s)/agent(s) removed.`);
	lines.push(`${skillsSkipped.length} skill(s)/agent(s) skipped.`);
	for (const outcome of skillsSkipped) {
		lines.push(`  ${outcome.path} (${outcome.action})`);
	}
	lines.push(`${report.emptyDirsRemoved.length} empty director(y/ies) removed.`);
	lines.push(`Manifest removed: ${report.manifestRemoved ? "yes" : "no"}.`);
	lines.push(`${report.removed.length} file(s) outside .prism/ removed.`);
	for (const entry of report.removed.filter((removed) => removed.backupPath !== undefined)) {
		lines.push(`  ${entry.path} changed after adopt; backed up as ${entry.backupPath}`);
	}
	for (const [label, entries] of [
		["Restored from backup", report.restored],
		["Reverted", report.reverted],
		["Kept", report.kept],
	] as const) {
		if (entries.length > 0) {
			lines.push(`${label}:`);
			lines.push(...entries.map((entry) => `  ${entry}`));
		}
	}
	if (!report.usedRecord) {
		lines.push(`Unattributed (${report.unattributed.length}), left in place:`);
		lines.push(...report.unattributed.map((entry) => `  ${entry}`));
	}
	if (report.refused.length > 0) {
		lines.push("Refused install-record entries:");
		lines.push(...report.refused.map((entry) => `  ${entry.path}: ${entry.reason}`));
	}

	if (report.preservedNotices.length > 0) {
		lines.push("");
		for (const notice of report.preservedNotices) {
			lines.push(notice);
		}
	}

	lines.push("");
	lines.push(
		previewOnly
			? "Re-run with --yes to perform the eject."
			: `prism eject complete — PRISM removed. Preserved ${preserved.length} consumer file(s) and ${removedWithBackup.length} .bak snapshot(s).`
	);

	return lines.join("\n");
}

export async function runEjectCli(): Promise<void> {
	const argv = process.argv.slice(2);
	const consumerRepoRoot = resolveConsumerRoot({
		explicitConsumer: parseConsumerFlag(argv),
		cwd: process.cwd(),
		selfPrismRoot: resolveSelfPrismSource(),
	});
	const consumerContentRoot = path.join(consumerRepoRoot, ".prism");

	const confirmed = parseConfirmFlag(argv);
	const dryRun = parseDryRunFlag(argv);

	const pathDefinitions = await loadPathDefinitions(consumerRepoRoot);

	const report = await runEject({
		consumerRepoRoot,
		consumerContentRoot,
		pathDefinitions,
		confirmed,
		dryRun,
	});

	console.log(formatEjectReport(report));
}

if (isDirectCliEntry("eject")) {
	runEjectCli().catch((error: unknown) => {
		console.error(error instanceof Error ? error.message : String(error));
		process.exit(1);
	});
}
