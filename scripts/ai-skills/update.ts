#!/usr/bin/env tsx
/**
 * Consumer-side `prism update`.
 *
 * Pulls PRISM's latest canonical content into an already-onboarded consumer
 * repo. PRISM-owned files (decided by `classifyPath`) are overwritten when the
 * consumer never diverged from the last-known PRISM base, and preserved as a
 * `.bak` snapshot when they did — consumer edits are never silently lost, and a
 * repeat divergence never clobbers an earlier snapshot (see `backupConsumerFile`).
 * Consumer-owned and unknown paths are left untouched. After the file pass the
 * consumer's `.sync-manifest.json` is rewritten to the new base hashes and the
 * platform dirs are refreshed, reading their locations from the consumer's own
 * `paths.json` so they stay in lockstep with `prism:build`.
 *
 * Source resolution order: `--prism-source <path>` CLI arg → `prismSource` in
 * the consumer's `.ai-skills/config.json` → error with guidance. The flow
 * refuses to run when the source resolves to the consumer itself — that is
 * `prism:build`, not `prism:update`.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
	collectTier1RuleBodies,
	hasTier1BlockMarkers,
	readTier1BlockInner,
	renderTier1Block,
	replaceTier1Block,
} from "./agents-md-block";
import {
	type ConsumerContentRun,
	type ReplacedContentFile,
	resolvePrismVersion,
	resolveSourceCommit,
	removeManagedContentAreas,
	syncAllPlatformContentCopies,
} from "./build";
import { CODEX_CONFIG_RELATIVE_PATH, syncCodexProjectDocLimit } from "./codex-project-doc";
import {
	buildOwnedAgentIdCheck,
	buildOwnedSkillIdCheck,
	buildRoleMap,
	generatePlatformSkills,
	GENERATED_MARKDOWN_HEADER_LINE,
	removeDeletedManagedAgentFiles,
	type RolesDefinitions,
} from "./generate-skills";
import { installGitHooks, removeGitHooksPath } from "./hooks/git-hooks/install.mjs";
import {
	buildInstallRecordScope,
	INSTALL_RECORD_FILENAME,
	type InstallRecord,
	type InstallRecordEdit,
	type InstallRecordScope,
	readInstallRecord,
	writeInstallRecord,
} from "./install-record";
import { buildContentByAnchor } from "./lib/onboarding-run";
import {
	assertInsideGitRepo,
	resolveConsumerRoot,
	parseConsumerFlag,
	parseDryRunFlag,
} from "./lib/consumer-root";
import { isDirectCliEntry } from "./lib/cli-entry";
import { fillConfigDefaults, formatConfigFillLines } from "./lib/config-defaults";
import { validateConsumerConfigAgainstSchema } from "./lib/config-schema-validate";
import { buildConfigDefaults } from "./lib/detect-git-hooks";
import { deriveOptedIn, resolveHosts, type HostName } from "./lib/hosts";
import { invertRenames, loadSeedCurationRenames } from "./lib/seed-curation";
import { deriveTokenMap, loadConfig, type PrismConfig } from "./lib/tokens";
import { runLeftoverTokenGuard } from "./literal-guard";
import { classifyPath } from "./ownership";
import {
	generateSyncManifest,
	listPrismOwnedRelativePaths,
	loadSyncManifest,
	SYNC_MANIFEST_FILENAME,
	type SyncManifest,
} from "./sync-manifest";
import {
	BACKUP_BASENAME_PATTERN,
	buildPlatformDirs,
	GENERATED_HEADER_LINE,
	hashContent,
	hashFile,
	listDirectories,
	MANAGED_MARKER,
	type PathDefinitions,
	pathExists,
	readFileIfExists,
	removeDeletedManagedSkills,
	resolveRunPathDefinitions,
} from "./utils";

/** What happened to a single file during the update pass. */
export type FileAction =
	| "written"
	| "no-op"
	| "overwritten"
	| "backed-up"
	| "removed"
	| "removed-with-backup";

export interface FileOutcome {
	relativePath: string;
	action: FileAction;
	backupPath?: string;
}

/**
 * The consumer's recorded PRISM version before this run versus the PRISM
 * source's version applied by it. `previous` is `null` on first-adopt (no
 * prior manifest) — there is nothing to delta against yet. `changed` is
 * `false` whenever `previous === current`, including the first-adopt case,
 * so callers can gate the printed delta line on a single flag.
 */
export interface VersionDelta {
	previous: string | null;
	current: string;
	changed: boolean;
}

/** Version/commit labels for the consumer manifest, resolved from the PRISM
 * package (`package.json` version, git-or-`unknown` commit) rather than any
 * shipped manifest — see plan Decision "Version metadata from package.json". */
export interface VersionMetadata {
	prismVersion: string;
	sourceCommit: string;
}

/** Outcome of the consumer AGENTS.md Tier-1 marker-pair block refresh. */
export interface AgentsMdRefreshOutcome {
	/** True when the marker pair existed and its content changed. */
	refreshed: boolean;
}

export interface UpdateSummary {
	outcomes: FileOutcome[];
	backups: string[];
	versionDelta: VersionDelta;
}

/**
 * `runUpdate`'s return shape — `UpdateSummary` (the `applyFilePass` file-pass
 * result) plus the consumer AGENTS.md refresh outcome and the `load:`
 * warning stream. Kept as an extension rather than folding these into
 * `UpdateSummary` itself: the file pass, the AGENTS.md refresh, and rule-load
 * classification are different concerns (per-file classification vs. a
 * single marker-pair block vs. a warning stream that covers base and overlay
 * rules alike), and `applyFilePass` is tested and called directly without
 * ever touching AGENTS.md or `.prism/rules/`.
 *
 * `ruleLoadWarnings` is a sibling of `agentsMdRefresh`, not a field on it —
 * it carries every undeclared-`load:` warning `scanConsumerRuleLoad` found
 * across both the base `.prism/rules/` and the `.prism/custom` overlay, and
 * the overlay by design never feeds the AGENTS.md block (see
 * `scanConsumerRuleLoad`'s doc). Nesting it under `agentsMdRefresh` would
 * misstate that relationship.
 */
export interface RunUpdateSummary extends UpdateSummary {
	agentsMdRefresh: AgentsMdRefreshOutcome;
	ruleLoadWarnings: string[];
	/** Files this run wrote that exist after it, repo-relative POSIX. Empty on a dry run. */
	writtenPaths: string[];
	/** Files under the install-record scope that exist after this run and did not before. Empty on a dry run. */
	createdPaths: string[];
	/** Directories under the install-record scope this run brought into being. Empty on a dry run. */
	createdDirs: string[];
	/** Pre-existing files this run backed up before replacing them, repo-relative POSIX. */
	replacements: { path: string; backupPath: string }[];
	/** Each shared file this run edited, keyed by repo-relative path, in the install record's shape. */
	edits: SharedFileEdits;
	/**
	 * The default keys this run added to `.ai-skills/config.json`, or would add
	 * on a dry run. Not a `FileOutcome`, because the config is consumer-owned
	 * and sits outside the content root.
	 */
	configFill: { added: string[] };
}

/** Shared-file edits keyed by repo-relative POSIX path, in the install record's shape. */
export type SharedFileEdits = Record<string, InstallRecordEdit>;

/** Lines a writer appended to a line-based file, in the install record's shape. */
export type LinesEdit = Extract<InstallRecordEdit, { kind: "lines" }>;

/** What the hook-runtime refresh reports back for the install record. */
export interface HookRuntimeCollector {
	edits: SharedFileEdits;
	replaced: ReplacedContentFile[];
}

export interface RunUpdateOptions {
	prismRepoRoot: string;
	consumerRepoRoot: string;
	prismContentRoot: string;
	consumerContentRoot: string;
	/**
	 * When true, runs the full classification pass and returns the summary a
	 * real run would produce, without writing, overwriting, or removing any
	 * file. Defaults to `false` — a real run.
	 */
	dryRun?: boolean;
}

/**
 * Hashes a file, returning `null` when it does not exist. Lets the per-file
 * branching treat "absent" and "present with hash X" uniformly.
 *
 * Exported for `eject.ts`, which reuses this alongside `applyDeletedFile` and
 * `backupConsumerFile` rather than reimplementing the same absent/present
 * hash comparison.
 */
export async function hashFileIfExists(filePath: string): Promise<string | null> {
	if (!(await pathExists(filePath))) {
		return null;
	}

	return hashFile(filePath);
}

/**
 * Resolves which `.bak` path a diverged file would land at, without writing
 * it. Shared by the real backup and the dry-run preview so both agree on the
 * same "next free `.bak`, `.bak.1`, `.bak.2`, …" name — see `backupConsumerFile`
 * for why a repeat divergence must never clobber an earlier snapshot.
 *
 * Exported so `eject.ts`'s tests can assert on the same `.bak.N` naming
 * scheme without duplicating the resolution logic.
 */
export async function resolveBackupPath(absolutePath: string, sourceHash: string): Promise<string> {
	let candidate = `${absolutePath}.bak`;
	let suffix = 0;
	while (await pathExists(candidate)) {
		if ((await hashFile(candidate)) === sourceHash) {
			return candidate;
		}

		suffix += 1;
		candidate = `${absolutePath}.bak.${suffix}`;
	}

	return candidate;
}

/**
 * Copies a consumer file to a backup before it is overwritten or removed,
 * preserving a diverged edit. Returns the backup path for the run summary.
 *
 * Never silently destroys a prior backup. `<file>.bak` is the preferred target,
 * but a repeat divergence would clobber a snapshot from an earlier run, so when
 * `<file>.bak` already exists the copy is skipped if its bytes are identical
 * (the snapshot is already preserved) and otherwise written to the next free
 * `<file>.bak.1`, `<file>.bak.2`, … name. Each diverged edit keeps its own
 * durable archive.
 *
 * `dryRun` resolves and returns the same path without touching disk — the
 * caller is previewing what `--dry-run` would do, not doing it.
 *
 * Exported for `eject.ts`, which reuses this exact backup-before-delete
 * primitive for the diverged-`.bak` guarantee rather than reimplementing it.
 */
export async function backupConsumerFile(absolutePath: string, dryRun: boolean): Promise<string> {
	const sourceHash = await hashFile(absolutePath);
	const candidate = await resolveBackupPath(absolutePath, sourceHash);

	if (dryRun || (await pathExists(candidate))) {
		return candidate;
	}

	await fs.copyFile(absolutePath, candidate);

	return candidate;
}

async function writeIncoming(
	incomingAbsolute: string,
	consumerAbsolute: string,
	dryRun: boolean
): Promise<void> {
	if (dryRun) {
		return;
	}

	await fs.mkdir(path.dirname(consumerAbsolute), { recursive: true });
	await fs.copyFile(incomingAbsolute, consumerAbsolute);
}

/**
 * Applies the per-file decision for one PRISM-owned path that exists in the
 * PRISM source.
 *
 * Branch order matters: the `no-op` equality check runs before the divergence
 * `.bak` branch. That ordering is the no-manifest decision point Winston
 * flagged — when the consumer has no manifest (a pre-manifest install),
 * `recordedHash` is `null`, so without the leading equality check every file
 * would look "diverged" and get a needless `.bak`. Comparing the consumer bytes
 * against the incoming bytes first means an already-current file is a no-op
 * regardless of whether a manifest exists. This is a documented decision point,
 * not a license to skip `.bak` — a genuinely diverged file (consumer bytes that
 * differ from incoming) is still backed up.
 *
 * `consumerRelativePath` and `sourceRelativePath` differ only for a renamed
 * seed file (e.g. source `SPEC.md.tmpl`, consumer `SPEC.md`) — every other
 * caller passes the same value for both.
 */
async function applyIncomingFile(
	consumerRelativePath: string,
	sourceRelativePath: string,
	prismContentRoot: string,
	consumerContentRoot: string,
	recordedHash: string | null,
	dryRun: boolean
): Promise<FileOutcome> {
	const incomingAbsolute = path.join(prismContentRoot, sourceRelativePath);
	const consumerAbsolute = path.join(consumerContentRoot, consumerRelativePath);

	const incomingHash = await hashFile(incomingAbsolute);
	const consumerHash = await hashFileIfExists(consumerAbsolute);

	if (consumerHash === null) {
		await writeIncoming(incomingAbsolute, consumerAbsolute, dryRun);

		return { relativePath: consumerRelativePath, action: "written" };
	}

	if (consumerHash === incomingHash) {
		return { relativePath: consumerRelativePath, action: "no-op" };
	}

	if (recordedHash !== null && consumerHash === recordedHash) {
		await writeIncoming(incomingAbsolute, consumerAbsolute, dryRun);

		return { relativePath: consumerRelativePath, action: "overwritten" };
	}

	const backupPath = await backupConsumerFile(consumerAbsolute, dryRun);
	await writeIncoming(incomingAbsolute, consumerAbsolute, dryRun);

	return { relativePath: consumerRelativePath, action: "backed-up", backupPath };
}

/**
 * Removes a consumer file that PRISM no longer ships, backing it up first when
 * the consumer diverged from the recorded base. A consumer copy that still
 * matches its recorded hash is a clean delete with no `.bak`.
 *
 * Exported for `eject.ts`, which reuses this exact delete-with-backup
 * semantics for every PRISM-owned file it removes — the diverged-`.bak`
 * guarantee is the same one `prism:update` already relies on and tests.
 */
export async function applyDeletedFile(
	relativePath: string,
	consumerContentRoot: string,
	recordedHash: string,
	dryRun: boolean
): Promise<FileOutcome> {
	const consumerAbsolute = path.join(consumerContentRoot, relativePath);
	const consumerHash = await hashFileIfExists(consumerAbsolute);

	if (consumerHash === null) {
		return { relativePath, action: "no-op" };
	}

	if (consumerHash === recordedHash) {
		if (!dryRun) {
			await fs.rm(consumerAbsolute);
		}

		return { relativePath, action: "removed" };
	}

	const backupPath = await backupConsumerFile(consumerAbsolute, dryRun);
	if (!dryRun) {
		await fs.rm(consumerAbsolute);
	}

	return { relativePath, action: "removed-with-backup", backupPath };
}

/**
 * Runs the per-file update pass and rewrites the consumer manifest to the new
 * PRISM base hashes (carrying `prismVersion`/`sourceCommit` from the PRISM
 * source manifest when present). Pure with respect to platform dirs — the
 * caller (`runUpdate`) refreshes those afterward.
 *
 * This is the engine `runUpdate` wraps: it owns only `.prism/` file movement
 * and manifest bookkeeping, so it can be unit-tested against a bare `.prism/`
 * fixture without a full consumer config or PRISM skill source.
 *
 * `runUpdate` loads the consumer manifest up front for its plausibility guard
 * and threads it in as `preloadedManifest` so the file isn't read twice per
 * call; callers that don't have it (the unit tests) omit it and the manifest is
 * loaded here.
 *
 * `dryRun` runs the full classification pass — every file still gets the same
 * `written` / `no-op` / `overwritten` / `backed-up` / `removed` /
 * `removed-with-backup` decision — but skips the `fs` calls that would carry
 * it out, including the manifest rewrite (the version delta is still computed
 * via `previewVersionDelta`, a read-only counterpart, so `--dry-run` reports
 * the same delta a real run would record). The returned `UpdateSummary` is
 * identical in shape to a real run, so callers print the same report either way.
 *
 * `seedToConsumerRenames` (seed path → consumer path, from
 * `lib/seed-curation.ts`) is threaded into `listPrismOwnedRelativePaths` and
 * `rewriteConsumerManifest` so a renamed seed file — `SPEC.md.tmpl` on disk,
 * `SPEC.md` in the consumer and the manifest — is classified, applied, and
 * recorded under its consumer name throughout the pass. Defaults to `{}` so
 * a caller with no rename map behaves as if no renames exist.
 */
export async function applyFilePass(
	prismContentRoot: string,
	consumerContentRoot: string,
	preloadedManifest?: SyncManifest | null,
	dryRun = false,
	versionMetadata?: VersionMetadata,
	seedToConsumerRenames: Record<string, string> = {}
): Promise<UpdateSummary> {
	const ownedPaths = await listPrismOwnedRelativePaths(prismContentRoot, seedToConsumerRenames);
	const incomingSet = new Set(ownedPaths.map((owned) => owned.consumerPath));

	const consumerManifest =
		preloadedManifest !== undefined
			? preloadedManifest
			: await loadSyncManifest(consumerContentRoot);
	const recordedHashes = new Map<string, string>();
	if (consumerManifest) {
		for (const [relativePath, entry] of Object.entries(
			consumerManifest.files
		)) {
			recordedHashes.set(relativePath, entry.contentHash);
		}
	}

	const outcomes: FileOutcome[] = [];

	for (const { consumerPath, sourcePath } of ownedPaths) {
		if (classifyPath(consumerPath) !== "prism") {
			continue;
		}

		outcomes.push(
			await applyIncomingFile(
				consumerPath,
				sourcePath,
				prismContentRoot,
				consumerContentRoot,
				recordedHashes.get(consumerPath) ?? null,
				dryRun
			)
		);
	}

	for (const [relativePath, recordedHash] of recordedHashes) {
		if (incomingSet.has(relativePath)) {
			continue;
		}

		if (classifyPath(relativePath) !== "prism") {
			continue;
		}

		outcomes.push(
			await applyDeletedFile(relativePath, consumerContentRoot, recordedHash, dryRun)
		);
	}

	const versionDelta = dryRun
		? await previewVersionDelta(prismContentRoot, consumerManifest, versionMetadata)
		: await rewriteConsumerManifest(
				prismContentRoot,
				consumerContentRoot,
				consumerManifest,
				versionMetadata,
				seedToConsumerRenames
			);

	const backups = outcomes
		.filter((outcome) => outcome.backupPath !== undefined)
		.map((outcome) => outcome.backupPath as string);

	return { outcomes, backups, versionDelta };
}

/**
 * Applies the per-file update pass via `applyFilePass`, then refreshes the
 * consumer's platform dirs — both the content copies and the `prism-*`
 * persona-skill roster.
 *
 * The platform refresh lives here, not in the caller, so every caller of
 * `runUpdate` gets it: `prism:update`'s `runUpdateCli` and `prism:adopt`'s `runAdopt`
 * both reach the same seam. The consumer config and `paths.json` are resolved
 * and validated up front so a bad config fails fast with nothing written,
 * instead of half-applying the file pass and throwing at the very end (see plan
 * prism-242 Decision "Adopt-path seam").
 *
 * Config schema validation and the git-repo check run before any of that
 * resolution — a hand-edited config that violates `config.schema.json`
 * (a bad `ticketPrefix` pattern, an unrecognized `techStack` entry) previously
 * passed `loadConfig`'s narrower structural check and only surfaced later as a
 * leftover-token build failure pointing at rendered platform output, nowhere
 * near the config field that caused it. Both guards name what's wrong and
 * where before touching disk.
 *
 * `dryRun` passes through to `applyFilePass` and to the platform refresh
 * steps' own `checkMode` (they already support a read-only preview for drift
 * detection) — every write in the whole `runUpdate` pipeline is guarded.
 *
 * `scanConsumerRuleLoad` classifies the consumer's `.prism/rules/` and its
 * `.prism/custom/rules/` overlay once, in `"warn"` mode — the classifier
 * hard-fails on a missing `load:` for PRISM's own build, but a consumer's
 * rules directories may still carry legacy rules that predate this
 * mechanism, and the overlay is entirely consumer-authored so it holds the
 * bulk of any legacy population. The per-file warnings print unconditionally,
 * before the AGENTS.md refresh and independent of whether the consumer has
 * an AGENTS.md at all — the ratified guarantee is about the consumer's
 * context (platform rule copies included, base and overlay alike), not just
 * the AGENTS block, so a consumer with no AGENTS.md still gets warned about
 * an undeclared rule in either directory. `refreshConsumerAgentsMdBlock`
 * reuses the scan's base-rules result to render the block rather than
 * re-reading `.prism/rules/` itself — the overlay never feeds the AGENTS.md
 * block (Tier-1 inlining is a canonical/base-rules concern only), only the
 * warning stream.
 */
export async function runUpdate(
	options: RunUpdateOptions
): Promise<RunUpdateSummary> {
	const {
		prismRepoRoot,
		consumerRepoRoot,
		prismContentRoot,
		consumerContentRoot,
		dryRun = false,
	} = options;

	assertInsideGitRepo(consumerRepoRoot);
	validateConsumerConfigAgainstSchema(consumerRepoRoot, prismRepoRoot);

	// Resolve and validate everything the platform refresh needs before the file
	// pass mutates .prism/. A bad consumer config or paths.json then fails fast
	// with nothing written.
	const consumerConfig = loadConfig(consumerRepoRoot);
	const hosts = resolveHosts(consumerConfig);
	const tokenMap = deriveTokenMap(consumerConfig);
	const consumerPathDefinitions = await resolveRunPathDefinitions(
		prismRepoRoot,
		consumerRepoRoot,
		dryRun
	);
	const allPlatformDirs = buildPlatformDirs(
		consumerRepoRoot,
		consumerPathDefinitions
	);
	const platformDirs = allPlatformDirs.filter((entry) =>
		hosts.includes(entry.host)
	);
	const droppedPlatformDirs = allPlatformDirs.filter(
		(entry) => !hosts.includes(entry.host)
	);
	const overlayContentRoot = path.join(consumerContentRoot, OVERLAY_SUBPATH);

	// Guard against a source that looks empty or mispointed before any file is
	// touched. Lives here, not in main(), so every caller — prism:update,
	// prism:adopt, and the prism CLI — passes through it. The deletion count is
	// the consumer's recorded PRISM-owned file count, which is what an empty
	// source would wipe.
	const consumerManifest = await loadSyncManifest(consumerContentRoot);
	const pendingDeletionCount = consumerManifest
		? Object.keys(consumerManifest.files).filter(
				(p) => classifyPath(p) === "prism"
			).length
		: 0;

	const seedToConsumerRenames = invertRenames(await loadSeedCurationRenames(prismRepoRoot));

	await assertSourceIsPlausible(prismContentRoot, pendingDeletionCount, seedToConsumerRenames);

	const configFill = await fillConfigDefaults(
		consumerRepoRoot,
		await buildConfigDefaults(consumerRepoRoot),
		{ dryRun }
	);

	const installRecord = await readInstallRecord(consumerRepoRoot);
	const recordScope = buildInstallRecordScope(consumerPathDefinitions);
	const scopeBefore = dryRun ? null : await listInstallScopePaths(consumerRepoRoot, recordScope);
	const edits: SharedFileEdits = {};
	const changedPaths: string[] = [];

	const versionMetadata: VersionMetadata = {
		prismVersion: await resolvePrismVersion(prismRepoRoot),
		sourceCommit: await resolveSourceCommit(prismRepoRoot),
	};

	const summary = await applyFilePass(
		prismContentRoot,
		consumerContentRoot,
		consumerManifest,
		dryRun,
		versionMetadata,
		seedToConsumerRenames
	);

	// Built from the manifest read before `applyFilePass` rewrote it, because the
	// rewritten one records every current source and would mark a host file at
	// a new source's target name as PRISM's. A replaced path counts as recorded
	// because it holds PRISM's copy, with the host's bytes already in its backup.
	const consumerContentRun: ConsumerContentRun = {
		recordedSources: consumerManifest ? new Set(Object.keys(consumerManifest.files)) : null,
		recordedTargets: installRecord
			? new Set(
					[...Object.keys(installRecord.created), ...Object.keys(installRecord.replaced)].map(
						(recordedPath) => path.join(consumerRepoRoot, ...recordedPath.split("/"))
					)
				)
			: null,
		replaced: [],
		backupFile: backupConsumerFile,
	};

	await refreshPlatformDirs(
		consumerContentRoot,
		overlayContentRoot,
		platformDirs,
		droppedPlatformDirs,
		tokenMap,
		dryRun,
		consumerContentRun,
		changedPaths
	);

	const hookOutcomes = await refreshHookRuntime(
		prismRepoRoot,
		consumerRepoRoot,
		dryRun,
		hosts,
		{ edits, replaced: consumerContentRun.replaced }
	);

	const attributesEdit = await appendReviewMissesAttribute(consumerRepoRoot, dryRun);
	if (attributesEdit !== null) {
		edits[".gitattributes"] = attributesEdit;
	}

	const reviewMd = await syncReviewMd(consumerRepoRoot, prismRepoRoot, dryRun);

	if (reviewMd.warning !== undefined) {
		console.warn(`prism:update: ${reviewMd.warning}`);
	}

	if (hosts.includes("claude") || hosts.includes("codex")) {
		const gitHooksInstall = installGitHooks(consumerRepoRoot, {
			dryRun,
			shimsDelivered: hookOutcomes.some(
				(outcome) =>
					outcome.relativePath === ".githooks/pre-commit" && outcome.action !== "removed"
			),
		});
		if (gitHooksInstall.action === "left-alone") {
			console.warn(gitHooksInstall.message);
		} else {
			console.log(gitHooksInstall.message);
		}
	}

	const ruleLoadScan = await scanConsumerRuleLoad(
		consumerContentRoot,
		overlayContentRoot,
		tokenMap
	);

	if (ruleLoadScan.warnings.length > 0) {
		console.warn(
			`prism:update: ${ruleLoadScan.warnings.length} consumer rule(s) missing a valid \`load:\` declaration — see each warning below for the preserved classification:`
		);
		for (const warning of ruleLoadScan.warnings) {
			console.warn(`  ${warning}`);
		}
	}

	await refreshPlatformSkills(
		prismRepoRoot,
		consumerRepoRoot,
		consumerPathDefinitions,
		consumerConfig,
		tokenMap,
		dryRun,
		hosts,
		consumerContentRun.replaced,
		{ changedPaths, installRecord, edits, hasManifest: consumerManifest !== null }
	);

	for (const { path: replacedPath, backupPath, removed } of consumerContentRun.replaced) {
		console.log(
			`prism:update: ${dryRun ? "would back up" : "backed up"} ${path.relative(consumerRepoRoot, replacedPath)} as ${path.relative(consumerRepoRoot, backupPath)} before ${removed ? "removing" : "replacing"} it`
		);
	}

	const { refreshed, prior: agentsMdPrior } = await refreshConsumerAgentsMdBlock(
		consumerRepoRoot,
		ruleLoadScan.rules,
		dryRun
	);
	if (agentsMdPrior !== null) {
		edits["AGENTS.md"] = { kind: "agents-md-block", prior: agentsMdPrior };
	}

	// Reported so a seeded AGENTS.md the record lists as created is rehashed to
	// this write, or eject would read PRISM's own block refresh as a user edit.
	if (refreshed && !dryRun) {
		changedPaths.push(path.join(consumerRepoRoot, "AGENTS.md"));
	}

	const agentsMdRefresh: AgentsMdRefreshOutcome = { refreshed };

	// In dry-run the refresh above writes nothing, so the limit is sized from the
	// pre-refresh AGENTS.md and the previewed action can differ from a real run's.
	const codexDocLimit = hosts.includes("codex")
		? await syncCodexProjectDocLimit(consumerRepoRoot, dryRun)
		: null;

	if (codexDocLimit?.warning !== undefined) {
		console.warn(`prism:update: ${codexDocLimit.warning}`);
	}

	if (codexDocLimit?.edit !== undefined) {
		edits[CODEX_CONFIG_RELATIVE_PATH] = {
			kind: "toml-key",
			key: "project_doc_max_bytes",
			...codexDocLimit.edit,
		};
	}

	// The hook runtime, the root REVIEW.md, and the Codex limit land outside the content root the file
	// pass walks, so their outcomes are folded in here rather than returned by
	// `applyFilePass`. Without this the seam would write into a consumer's tree
	// without appearing in the run summary or the `--dry-run` preview at all.
	const externalOutcomes = [
		...hookOutcomes,
		...(reviewMd.outcome === null ? [] : [reviewMd.outcome]),
		...(codexDocLimit === null ? [] : [codexDocLimit.outcome]),
	];

	const toRepoRelative = (absolutePath: string): string =>
		path.relative(consumerRepoRoot, absolutePath).split(path.sep).join("/");
	const replacements = [
		...summary.outcomes
			.filter((outcome) => outcome.action === "backed-up" && outcome.backupPath !== undefined)
			.map((outcome) => ({
				path: toRepoRelative(path.join(consumerContentRoot, outcome.relativePath)),
				backupPath: toRepoRelative(outcome.backupPath as string),
			})),
		...consumerContentRun.replaced
			.filter((entry) => entry.removed !== true)
			.map((entry) => ({ path: toRepoRelative(entry.path), backupPath: toRepoRelative(entry.backupPath) })),
	];
	const pathChanges =
		scopeBefore === null
			? { writtenPaths: [], createdPaths: [], createdDirs: [] }
			: await collectPathChanges(consumerRepoRoot, recordScope, scopeBefore, [
					...summary.outcomes
						.filter((outcome) => WRITE_ACTIONS.includes(outcome.action))
						.map((outcome) => toRepoRelative(path.join(consumerContentRoot, outcome.relativePath))),
					...externalOutcomes
						.filter((outcome) => WRITE_ACTIONS.includes(outcome.action))
						.map((outcome) => outcome.relativePath),
					...changedPaths.map(toRepoRelative),
				]);

	if (installRecord !== null && !dryRun) {
		await writeInstallRecord(
			consumerRepoRoot,
			await updateInstallRecord(consumerRepoRoot, installRecord, { ...pathChanges, replacements, edits })
		);
	}

	return {
		...summary,
		outcomes: [...summary.outcomes, ...externalOutcomes],
		backups: [
			...summary.backups,
			...externalOutcomes
				.filter((outcome) => outcome.backupPath !== undefined)
				.map((outcome) => outcome.backupPath as string),
		],
		agentsMdRefresh,
		ruleLoadWarnings: ruleLoadScan.warnings,
		...pathChanges,
		replacements,
		edits,
		configFill,
	};
}

const WRITE_ACTIONS: readonly FileAction[] = ["written", "overwritten", "backed-up"];

/**
 * Names that sit under the install-record scope but are never created files:
 * the sync manifest and the record itself, which eject removes by name,
 * temporary files a concurrent hook writes, and backups, which hold the
 * host's bytes and must outlive an eject.
 */
function checkIsUntrackedScopePath(relativePath: string): boolean {
	return (
		relativePath === `.prism/${SYNC_MANIFEST_FILENAME}` ||
		relativePath === `.prism/${INSTALL_RECORD_FILENAME}` ||
		relativePath.endsWith(".tmp") ||
		BACKUP_BASENAME_PATTERN.test(path.posix.basename(relativePath))
	);
}

/**
 * Lists every file and directory under the install-record scope, dot entries
 * included, because a managed marker such as `.ai-skill-generated` is a file
 * eject has to remove. Symlinks are listed but never followed, and neither
 * `.git/` nor a directory the scope excludes, such as a host tool's nested
 * `worktrees/`, is ever entered.
 *
 * Exported for `adopt.ts`, which lists the same scope around its whole run.
 */
export async function listInstallScopePaths(
	repoRoot: string,
	scope: InstallRecordScope
): Promise<{ files: Set<string>; dirs: Set<string> }> {
	const files = new Set<string>();
	const dirs = new Set<string>();

	const walk = async (relativeDir: string): Promise<void> => {
		const entries = await fs
			.readdir(path.join(repoRoot, ...relativeDir.split("/")), { withFileTypes: true })
			.catch(() => []);
		for (const entry of entries) {
			const relativePath = `${relativeDir}/${entry.name}`;
			if (scope.excluded.includes(relativePath)) {
				continue;
			}
			if (entry.isDirectory()) {
				dirs.add(relativePath);
				await walk(relativePath);
			} else if (!checkIsUntrackedScopePath(relativePath)) {
				files.add(relativePath);
			}
		}
	};

	for (const root of scope.roots) {
		const rootStat = await fs.lstat(path.join(repoRoot, ...root.split("/"))).catch(() => null);
		if (rootStat?.isDirectory()) {
			dirs.add(root);
			await walk(root);
		}
	}

	for (const file of scope.files) {
		const fileStat = await fs.lstat(path.join(repoRoot, ...file.split("/"))).catch(() => null);
		if (fileStat !== null && !fileStat.isDirectory()) {
			files.add(file);
		}
	}

	return { files, dirs };
}

/**
 * Compares the scope after a run with the listing taken before it. A path the
 * writers reported is written when it still exists, so a removal they report
 * does not read as a write.
 */
async function collectPathChanges(
	repoRoot: string,
	scope: InstallRecordScope,
	before: { files: Set<string>; dirs: Set<string> },
	reportedPaths: string[]
): Promise<{ writtenPaths: string[]; createdPaths: string[]; createdDirs: string[] }> {
	const after = await listInstallScopePaths(repoRoot, scope);
	const createdPaths = [...after.files].filter((file) => !before.files.has(file)).sort();
	const createdDirs = [...after.dirs].filter((dir) => !before.dirs.has(dir)).sort();
	const writtenPaths = [...new Set([...reportedPaths, ...createdPaths])]
		.filter((reported) => after.files.has(reported))
		.sort();

	return { writtenPaths, createdPaths, createdDirs };
}

/**
 * Folds one update's changes into the install record. A created file gains an
 * entry, a recorded file this run wrote gets its new hash, and a created
 * file, replaced file, or directory that no longer exists is dropped. Only
 * files this run wrote are rehashed, so an edit the user made to a file this
 * run left alone stays visible to eject as a divergence. A file the run
 * rewrites only in part, such as a seeded `AGENTS.md` whose block it
 * refreshes, is hashed whole, user edits included, so eject judges it by
 * PRISM's marker rather than the hash. An edit to a shared file keeps the prior
 * state the record already holds, since eject restores the state before
 * adopt, not before this update.
 *
 * Each path is recorded once, as adopt records it. A shared file this run
 * created is recorded only as its edit, whose `created` flag or null prior
 * marks it, because a created entry would make eject delete it with any hook
 * or line the user added since. A file the record already lists as created,
 * such as a seeded `AGENTS.md`, gains no edit, because eject removes it whole.
 */
async function updateInstallRecord(
	repoRoot: string,
	record: InstallRecord,
	changes: {
		writtenPaths: string[];
		createdPaths: string[];
		createdDirs: string[];
		replacements: { path: string; backupPath: string }[];
		edits: SharedFileEdits;
	}
): Promise<InstallRecord> {
	const next: InstallRecord = structuredClone(record);
	const hashRecorded = async (relativePath: string): Promise<string> =>
		hashFile(path.join(repoRoot, ...relativePath.split("/")));

	for (const replacement of changes.replacements) {
		if (next.created[replacement.path] !== undefined) {
			continue;
		}
		next.replaced[replacement.path] = {
			backup: next.replaced[replacement.path]?.backup ?? replacement.backupPath,
			hash: await hashRecorded(replacement.path),
		};
	}

	const editedPaths = new Set([...Object.keys(next.edits), ...Object.keys(changes.edits)]);
	for (const written of changes.writtenPaths) {
		if (next.replaced[written] !== undefined) {
			next.replaced[written].hash = await hashRecorded(written);
		} else if (
			next.created[written] !== undefined ||
			(changes.createdPaths.includes(written) && !editedPaths.has(written))
		) {
			next.created[written] = await hashRecorded(written);
		}
	}

	for (const entries of [next.created, next.replaced]) {
		for (const recorded of Object.keys(entries)) {
			if (!(await pathExists(path.join(repoRoot, ...recorded.split("/"))))) {
				delete entries[recorded];
			}
		}
	}

	const createdDirs = new Set([...next.createdDirs, ...changes.createdDirs]);
	for (const dir of createdDirs) {
		if (!(await pathExists(path.join(repoRoot, ...dir.split("/"))))) {
			createdDirs.delete(dir);
		}
	}
	next.createdDirs = [...createdDirs].sort();

	for (const [editedPath, edit] of Object.entries(changes.edits)) {
		if (next.created[editedPath] === undefined) {
			next.edits[editedPath] = mergeRecordedEdit(next.edits[editedPath], edit);
		}
	}

	return next;
}

/**
 * Merges a new edit into the one already recorded for the same file: lines
 * accumulate, a TOML key takes its new value, and every recorded prior state
 * stays.
 */
function mergeRecordedEdit(
	recorded: InstallRecordEdit | undefined,
	incoming: InstallRecordEdit
): InstallRecordEdit {
	if (recorded === undefined || recorded.kind !== incoming.kind) {
		return incoming;
	}

	if (recorded.kind === "lines" && incoming.kind === "lines") {
		return { ...recorded, added: [...new Set([...recorded.added, ...incoming.added])] };
	}

	if (recorded.kind === "toml-key" && incoming.kind === "toml-key") {
		return { ...recorded, value: incoming.value };
	}

	return recorded;
}

/** Rules and per-file `load:` warnings collected by `scanConsumerRuleLoad`. */
export interface ConsumerRuleLoadScan {
	/**
	 * Base-rules (`.prism/rules/`) entries declaring (or, in "warn" mode,
	 * defaulting to) `load: always`. The overlay never contributes here — see
	 * `scanConsumerRuleLoad`'s doc for why.
	 */
	rules: { name: string; body: string }[];
	/**
	 * One entry per consumer-owned rule missing a valid `load:` declaration —
	 * base and overlay alike — naming the file, the remedy, and the effective
	 * classification it was given (`always` or `paths`, per the pre-`load:`
	 * `paths:` scoping). Overlay entries are prefixed `custom/` so a warning
	 * naming `custom/team.md` is never confused with a base rule of the same
	 * filename.
	 */
	warnings: string[];
}

/**
 * Scans the consumer's `.prism/rules/` and its `.prism/custom/rules/` overlay
 * once each, classifying every rule's `load:` declaration via
 * `collectTier1RuleBodies` in `"warn"` mode. Shared by `runUpdate`'s
 * unconditional warning print and the AGENTS.md Tier-1 block refresh, so the
 * two never read the base directory twice or risk disagreeing about which
 * base rules are undeclared.
 *
 * Only the base scan's `rules` result feeds the AGENTS.md block — Tier-1
 * inlining is a canonical/base-rules concern (per `agents-md-block.ts`'s own
 * doc), and the overlay has no AGENTS.md surface of its own to inline into.
 * The overlay scan exists purely to surface warnings: `.prism/custom/` is
 * entirely consumer-authored, so it holds the real population of legacy
 * undeclared rules, and skipping it would leave the ratified "never silently
 * reclassified" guarantee uncovered for the one directory most likely to
 * carry pre-`load:` files.
 *
 * Either directory being absent scans as empty rather than erroring — an
 * update running before the consumer has a rules directory, or one with no
 * overlay at all, has nothing to scan there.
 */
async function scanConsumerRuleLoad(
	consumerContentRoot: string,
	overlayContentRoot: string,
	tokenMap: Map<string, string>
): Promise<ConsumerRuleLoadScan> {
	const rulesDir = path.join(consumerContentRoot, "rules");
	const overlayRulesDir = path.join(overlayContentRoot, "rules");

	const warnings: string[] = [];
	const rules = (await pathExists(rulesDir))
		? await collectTier1RuleBodies(rulesDir, tokenMap, "warn", warnings)
		: [];

	if (await pathExists(overlayRulesDir)) {
		await collectTier1RuleBodies(
			overlayRulesDir,
			tokenMap,
			"warn",
			warnings,
			`${OVERLAY_SUBPATH}/`
		);
	}

	return { rules, warnings };
}

/**
 * Regenerates the consumer AGENTS.md Tier-1 marker-pair block from `rules` —
 * the same `scanConsumerRuleLoad` result `runUpdate` already collected and
 * warned on, not a fresh read of `.prism/rules/`.
 *
 * Skips entirely — no write — when AGENTS.md is absent or carries no marker
 * pair. `prism update` never creates or restructures a consumer AGENTS.md;
 * seeding one (with an empty marker pair) stays `prism adopt
 * --seed-agents-md`'s job. Warning emission is not this function's concern —
 * it's a property of `scanConsumerRuleLoad`, which runs and warns
 * unconditionally in `runUpdate` regardless of what this function returns.
 */
async function refreshConsumerAgentsMdBlock(
	consumerRepoRoot: string,
	rules: { name: string; body: string }[],
	dryRun: boolean
): Promise<{ refreshed: boolean; prior: string | null }> {
	const agentsPath = path.join(consumerRepoRoot, "AGENTS.md");
	const current = await readFileIfExists(agentsPath);
	if (current === null || !hasTier1BlockMarkers(current)) {
		return { refreshed: false, prior: null };
	}

	const block = renderTier1Block(rules);
	const next = replaceTier1Block(current, block);

	if (next === current) {
		return { refreshed: false, prior: null };
	}

	if (!dryRun) {
		await fs.writeFile(agentsPath, next, "utf8");
	}

	return { refreshed: true, prior: readTier1BlockInner(current) };
}

/**
 * Compares the consumer's previously recorded `prismVersion` against the
 * resolved current PRISM version. `previous: null` on first-adopt (no prior
 * manifest) — there is nothing to delta against yet, so `changed` is `false`
 * in that case even though a version is being recorded for the first time.
 */
function computeVersionDelta(
	currentVersion: string,
	previousConsumerManifest: SyncManifest | null
): VersionDelta {
	const current = currentVersion;
	const previous = previousConsumerManifest?.prismVersion ?? null;

	return { previous, current, changed: previous !== null && previous !== current };
}

/**
 * Resolves `VersionMetadata` from the source's own `.sync-manifest.json` when
 * a caller doesn't supply one — used only by unit-test callers of
 * `applyFilePass` that omit the metadata argument. The install seed ships no
 * manifest, so `runUpdate` always resolves metadata from `package.json` and
 * passes it through explicitly; this fallback keeps the bare-fixture test seam
 * working. See plan Decision "Version metadata from package.json".
 */
async function deriveMetadataFromSourceManifest(
	prismContentRoot: string
): Promise<VersionMetadata> {
	const sm = await loadSyncManifest(prismContentRoot);
	return {
		prismVersion: sm?.prismVersion ?? "0.0.0",
		sourceCommit: sm?.sourceCommit ?? "unknown",
	};
}

/**
 * Rewrites `.prism/.sync-manifest.json` in the consumer repo to the PRISM
 * source's current base hashes. Version/commit metadata comes from the
 * resolved `versionMetadata` (package.json version, git-or-`unknown` commit),
 * falling back to the source's own manifest for callers that omit it. Returns
 * the version delta so callers (`prism update`'s summary, `prism adopt`'s
 * first-run report) can surface it without re-reading either manifest.
 *
 * Skips the write when the new manifest records the same version and file
 * hashes as the previous one, because `generatedAt` and `sourceCommit` move on
 * every run and would leave a no-op update showing a changed file in git.
 */
async function rewriteConsumerManifest(
	prismContentRoot: string,
	consumerContentRoot: string,
	previousConsumerManifest: SyncManifest | null,
	versionMetadata?: VersionMetadata,
	seedToConsumerRenames: Record<string, string> = {}
): Promise<VersionDelta> {
	const metadata =
		versionMetadata ?? (await deriveMetadataFromSourceManifest(prismContentRoot));
	const versionDelta = computeVersionDelta(metadata.prismVersion, previousConsumerManifest);

	const generated = await generateSyncManifest(
		prismContentRoot,
		{
			prismVersion: versionDelta.current,
			sourceCommit: metadata.sourceCommit,
			generatedAt: new Date().toISOString(),
		},
		seedToConsumerRenames
	);

	if (
		previousConsumerManifest !== null &&
		recordsSameContent(previousConsumerManifest, generated)
	) {
		return versionDelta;
	}

	const manifestPath = path.join(consumerContentRoot, SYNC_MANIFEST_FILENAME);
	const serialized = `${JSON.stringify(generated, null, "\t")}\n`;
	await fs.writeFile(manifestPath, serialized, "utf8");

	return versionDelta;
}

/** Compares two manifests by value on what a sync changes: the version and each file's hash. */
function recordsSameContent(previous: SyncManifest, next: SyncManifest): boolean {
	const previousPaths = Object.keys(previous.files);

	if (
		previous.prismVersion !== next.prismVersion ||
		previousPaths.length !== Object.keys(next.files).length
	) {
		return false;
	}

	return previousPaths.every(
		(relativePath) =>
			next.files[relativePath]?.contentHash === previous.files[relativePath].contentHash
	);
}

/**
 * Read-only counterpart to `rewriteConsumerManifest` for `--dry-run`: computes
 * the same delta a real run would record, without writing the manifest.
 */
async function previewVersionDelta(
	prismContentRoot: string,
	previousConsumerManifest: SyncManifest | null,
	versionMetadata?: VersionMetadata
): Promise<VersionDelta> {
	const metadata =
		versionMetadata ?? (await deriveMetadataFromSourceManifest(prismContentRoot));

	return computeVersionDelta(metadata.prismVersion, previousConsumerManifest);
}

/**
 * Resolves the consumer's persona-skill output roots from its own `paths.json`.
 *
 * Reads the same `generated.*` fields `prism:build` uses, so a consumer that
 * customized those paths gets `prism:update` writing the roster to the same
 * place `prism:build` would. Mirrors `buildPlatformDirs`, which covers the
 * content-copy dirs; this covers the per-skill / per-agent target roots and the
 * Codex config file that `generatePlatformSkills` writes.
 *
 * Exported for `eject.ts`, which walks the same target roots to find and
 * remove projected `prism-*` skills/agents on eject.
 */
export function resolveConsumerSkillTargetRoots(
	consumerRepoRoot: string,
	pathDefinitions: PathDefinitions
): {
	targetRoots: {
		claude: string;
		claudeAgents: string;
		codex: string;
		codexAgents: string;
		cursor: string;
	};
	codexConfigPath: string;
} {
	const { generated } = pathDefinitions;

	return {
		targetRoots: {
			claude: path.join(consumerRepoRoot, generated.claudeSkillsRoot),
			claudeAgents: path.join(consumerRepoRoot, generated.claudeAgentsRoot),
			codex: path.join(consumerRepoRoot, generated.codexSkillsRoot),
			codexAgents: path.join(consumerRepoRoot, generated.codexAgentsRoot),
			cursor: path.join(consumerRepoRoot, generated.cursorSkillsRoot),
		},
		codexConfigPath: path.join(consumerRepoRoot, generated.codexConfigFile),
	};
}

/**
 * Renders the `prism-*` persona-skill roster into the consumer's platform skill
 * dirs, using the PRISM source's skill bodies and `roles.json` but the
 * consumer's own token map and output paths, then runs the leftover-token guard
 * over the rendered output.
 *
 * The roster source is the PRISM checkout, not the consumer — the consumer
 * renders whatever personas PRISM ships. `checkMode` mirrors the caller's
 * `dryRun` — `false` for a real `runUpdate` write, `true` when previewing via
 * `--dry-run`, and the same flag `prism:build`'s own drift check uses. The
 * Thrive-literal guard is deliberately not run here — a consumer's output
 * legitimately contains "Thrive"-flavored words, so only the leftover-token
 * guard applies (see plan prism-242 Decision "Two guards, not one").
 *
 * `consumerConfig` supplies the anchor content (currently just
 * productDomain) substituted into the roster ahead of token substitution.
 * Anchor population happens here, in memory, on every regeneration — see
 * ADR-0075.
 */
async function refreshPlatformSkills(
	prismRepoRoot: string,
	consumerRepoRoot: string,
	consumerPathDefinitions: PathDefinitions,
	consumerConfig: PrismConfig,
	tokenMap: Map<string, string>,
	dryRun: boolean,
	hosts: HostName[],
	replaced: ReplacedContentFile[],
	recordRun: {
		changedPaths: string[];
		installRecord: InstallRecord | null;
		edits: SharedFileEdits;
		hasManifest: boolean;
	}
): Promise<void> {
	const anchorContent = buildContentByAnchor({
		productDomain: consumerConfig.productDomain ?? "",
	});
	const sourceSkillsRoot = path.join(prismRepoRoot, ".ai-skills", "skills");
	if (!(await pathExists(sourceSkillsRoot))) {
		throw new Error(
			`PRISM source has no skill directory at ${sourceSkillsRoot}.`
		);
	}

	const rolesPath = path.join(
		prismRepoRoot,
		".ai-skills",
		"definitions",
		"roles.json"
	);
	const rolesRaw = await readFileIfExists(rolesPath);
	if (rolesRaw === null) {
		throw new Error(`PRISM source has no roles definition at ${rolesPath}.`);
	}

	let roleDefinitions: RolesDefinitions;
	try {
		roleDefinitions = JSON.parse(rolesRaw) as RolesDefinitions;
	} catch (error) {
		throw new Error(
			`Invalid roles definitions JSON at ${rolesPath}: ${error instanceof Error ? error.message : String(error)}`
		);
	}

	const roleMap = buildRoleMap(roleDefinitions);
	const { targetRoots, codexConfigPath } = resolveConsumerSkillTargetRoots(
		consumerRepoRoot,
		consumerPathDefinitions
	);

	const optedIn = deriveOptedIn(hosts);
	const changedPaths = recordRun.changedPaths;
	const codexConfigRelative = path
		.relative(consumerRepoRoot, codexConfigPath)
		.split(path.sep)
		.join("/");
	const recordedCodexConfigHash =
		recordRun.installRecord?.created[codexConfigRelative] ??
		recordRun.installRecord?.replaced[codexConfigRelative]?.hash ??
		null;
	const priorCodexConfig =
		optedIn.codexConfig && (await pathExists(codexConfigPath))
			? await fs.readFile(codexConfigPath)
			: null;
	const toRepoRelative = (absolutePath: string): string =>
		path.relative(consumerRepoRoot, absolutePath).split(path.sep).join("/");
	const recordedPaths =
		recordRun.installRecord === null
			? null
			: new Set([...Object.keys(recordRun.installRecord.created), ...Object.keys(recordRun.installRecord.replaced)]);
	// With no sync manifest, as on adopt, nothing on disk is PRISM's yet. With an
	// install record, only what it lists is, because a host's own generator can
	// write the same marker and header line. An install from before the record
	// leaves the decision to that marker and header line.
	const checkMayBePrisms = (signalPath: string): boolean =>
		recordRun.hasManifest && (recordedPaths === null || recordedPaths.has(toRepoRelative(signalPath)));
	const hostOwnedTargets = await findHostOwnedTargets(
		await listDirectories(sourceSkillsRoot),
		targetRoots,
		checkMayBePrisms
	);
	const { skippedTargets } = await generatePlatformSkills({
		anchorContent,
		sourceSkillsRoot,
		targetRoots,
		codexConfigPath,
		roleMap,
		tokenMap,
		optedIn,
		checkMode: dryRun,
		changedPaths,
		consumerRun: true,
		hostOwnedTargets: new Set(hostOwnedTargets.keys()),
		checkMayBePrisms,
	});

	for (const skippedTarget of skippedTargets) {
		const owner = hostOwnedTargets.get(skippedTarget);
		console.warn(
			`prism:update: ${dryRun ? "would keep" : "kept"} your ${toRepoRelative(skippedTarget)}. PRISM's ${owner?.skillId} is not installed for ${owner?.host}; rename yours to get it.`
		);
	}

	// The render rewrote a Codex config that held other bytes. Unless the
	// install record holds those exact bytes as PRISM's, a host's generator may
	// have written them with PRISM's header line, so they are kept under a free
	// `.bak` name.
	if (
		priorCodexConfig !== null &&
		changedPaths.includes(codexConfigPath) &&
		hashContent(priorCodexConfig) !== recordedCodexConfigHash
	) {
		const backupPath = await resolveBackupPath(codexConfigPath, hashContent(priorCodexConfig));
		if (!dryRun && !(await pathExists(backupPath))) {
			await fs.writeFile(backupPath, priorCodexConfig);
		}
		if (!dryRun) {
			await ignoreBackupLikeOriginal(consumerRepoRoot, codexConfigPath, backupPath, recordRun.edits);
		}
		replaced.push({ path: codexConfigPath, backupPath });
	}

	// An empty known-id set turns each cleanup helper into a sweep of its own
	// root, limited to PRISM's IDs and the install's history because a host's
	// generator can write the same marker and header. Runs even on a dry run so
	// the preview reports what would be removed — `checkMode: dryRun` on each
	// call stops it from actually deleting anything.
	if (!optedIn.claude) {
		await removeDeletedManagedSkills(
			targetRoots.claude,
			new Set(),
			dryRun,
			changedPaths,
			buildOwnedSkillIdCheck(targetRoots.claude, checkMayBePrisms)
		);
	}
	if (!optedIn.cursor) {
		await removeDeletedManagedSkills(
			targetRoots.cursor,
			new Set(),
			dryRun,
			changedPaths,
			buildOwnedSkillIdCheck(targetRoots.cursor, checkMayBePrisms)
		);
	}
	if (!optedIn.codex) {
		await removeDeletedManagedSkills(
			targetRoots.codex,
			new Set(),
			dryRun,
			changedPaths,
			buildOwnedSkillIdCheck(targetRoots.codex, checkMayBePrisms)
		);
	}
	if (!optedIn.claudeAgents) {
		await removeDeletedManagedAgentFiles(
			targetRoots.claudeAgents,
			new Set(),
			".md",
			GENERATED_MARKDOWN_HEADER_LINE,
			dryRun,
			changedPaths,
			buildOwnedAgentIdCheck(targetRoots.claudeAgents, ".md", checkMayBePrisms)
		);
	}
	if (!optedIn.codexAgents) {
		await removeDeletedManagedAgentFiles(
			targetRoots.codexAgents,
			new Set(),
			".toml",
			GENERATED_HEADER_LINE,
			dryRun,
			changedPaths,
			buildOwnedAgentIdCheck(targetRoots.codexAgents, ".toml", checkMayBePrisms)
		);
	}
	const recordedAsCreated = recordRun.installRecord?.created[codexConfigRelative] !== undefined;
	if (!optedIn.codexConfig && recordedAsCreated && (await pathExists(codexConfigPath))) {
		// The record proves PRISM wrote this file. Bytes that changed since are
		// the user's, so they are backed up before the file goes.
		if ((await hashFile(codexConfigPath)) !== recordedCodexConfigHash) {
			const backupPath = await backupConsumerFile(codexConfigPath, dryRun);
			replaced.push({ path: codexConfigPath, backupPath, removed: true });
		}
		changedPaths.push(codexConfigPath);
		if (!dryRun) {
			await fs.rm(codexConfigPath, { force: true });
		}
	} else if (!optedIn.codexConfig) {
		const codexConfigContent = await readFileIfExists(codexConfigPath);
		if (
			codexConfigContent !== null &&
			codexConfigContent.startsWith(GENERATED_HEADER_LINE)
		) {
			console.warn(
				`prism:update: kept ${path.relative(consumerRepoRoot, codexConfigPath)} after Codex left hosts. It carries the generated header, which another generator can write too, so delete it by hand if PRISM wrote it.`
			);
		}
	}

	if (dryRun) {
		// A dry-run preview leaves the rendered roster on disk unchanged (stale or
		// absent), so scanning it for leftover tokens would report false positives
		// or miss real ones. The leftover-token guard only makes sense against
		// output this pass actually wrote.
		return;
	}

	const leftoverTokenRoots = [
		optedIn.claude ? targetRoots.claude : null,
		optedIn.claudeAgents ? targetRoots.claudeAgents : null,
		optedIn.codex ? targetRoots.codex : null,
		optedIn.codexAgents ? targetRoots.codexAgents : null,
		optedIn.cursor ? targetRoots.cursor : null,
	].filter((root): root is string => root !== null);

	// Only what this render wrote is PRISM's output. A host's own skill or agent
	// in the same roots, under its own prefix or at a roster ID the render
	// skipped, can hold a `${HOME}` that is not a token PRISM failed to substitute.
	const writtenRelative = changedPaths.map(toRepoRelative);
	const leftoverTokenViolations = (await runLeftoverTokenGuard(consumerRepoRoot, leftoverTokenRoots)).filter(
		(violation) =>
			writtenRelative.some(
				(written) => violation.relativePath === written || violation.relativePath.startsWith(`${written}/`)
			)
	);
	if (leftoverTokenViolations.length > 0) {
		const detail = leftoverTokenViolations
			.map((v) => `  ${v.relativePath}:${v.line}: ${v.match}`)
			.join("\n");
		throw new Error(
			`prism:update: ${leftoverTokenViolations.length} unresolved \${TOKEN} literal(s) in rendered persona skills:\n${detail}`
		);
	}
}

/**
 * Maps each roster skill directory and agent file that exists and is not
 * PRISM's to the skill ID and host it belongs to, so the render leaves it
 * alone. A target is PRISM's when the install's history lets its marker or
 * agent file be PRISM's (`checkMayBePrisms`) and it still carries that marker
 * or PRISM's header line.
 */
async function findHostOwnedTargets(
	skillIds: string[],
	targetRoots: ReturnType<typeof resolveConsumerSkillTargetRoots>["targetRoots"],
	checkMayBePrisms: (signalPath: string) => boolean
): Promise<Map<string, { skillId: string; host: HostName }>> {
	const checkIsPrisms = async (signalPath: string, carriesSignal: () => Promise<boolean>): Promise<boolean> =>
		checkMayBePrisms(signalPath) && carriesSignal();
	const hostOwned = new Map<string, { skillId: string; host: HostName }>();

	for (const skillId of skillIds) {
		const skillDirs: [string, HostName][] = [
			[path.join(targetRoots.claude, skillId), "claude"],
			[path.join(targetRoots.codex, skillId), "codex"],
			[path.join(targetRoots.cursor, skillId), "cursor"],
		];
		for (const [skillDir, host] of skillDirs) {
			const marker = path.join(skillDir, MANAGED_MARKER);
			if ((await pathExists(skillDir)) && !(await checkIsPrisms(marker, () => pathExists(marker)))) {
				hostOwned.set(skillDir, { skillId, host });
			}
		}

		const agentFiles: [string, string, HostName][] = [
			[path.join(targetRoots.claudeAgents, `${skillId}.md`), GENERATED_MARKDOWN_HEADER_LINE, "claude"],
			[path.join(targetRoots.codexAgents, `${skillId}.toml`), GENERATED_HEADER_LINE, "codex"],
		];
		for (const [agentFile, headerLine, host] of agentFiles) {
			const carriesHeader = async () => ((await readFileIfExists(agentFile)) ?? "").includes(headerLine);
			if ((await pathExists(agentFile)) && !(await checkIsPrisms(agentFile, carriesHeader))) {
				hostOwned.set(agentFile, { skillId, host });
			}
		}
	}

	return hostOwned;
}

/**
 * Subdir name for the `.prism/custom` overlay's source and platform output.
 *
 * Exported so `doctor.ts`'s `checkRuleLoadDeclarations` resolves the same
 * overlay rules directory `scanConsumerRuleLoad` does, rather than
 * hardcoding `"custom"` a second time and risking the two drifting apart.
 */
export const OVERLAY_SUBPATH = "custom";

/**
 * Refreshes the consumer's platform dirs after `.prism/` is updated. The token
 * map and platform dirs are resolved and validated in `runUpdate` before any
 * `.prism/` mutation, so this step never fails on a bad config after the file
 * pass has already written.
 *
 * Two passes per platform: the base `.prism/` content, then the consumer's
 * `.prism/custom` overlay. The overlay reuses the same content-copy + dialect
 * pipeline (token substitution, Cursor `.mdc` translation, Codex `paths:`
 * stripping) but emits into a `custom/` subdir per area — `.claude/rules/custom`,
 * `.cursor/rules/custom`, `.codex/rules/custom`. The subdir makes base-vs-overlay
 * collision structurally impossible, and each pass carries its own
 * `.ai-skill-generated` marker so orphan cleanup stays scoped to its own tree.
 * The overlay pass is skipped when the consumer ships no `.prism/custom`.
 *
 * `dryRun` passes straight through as `syncAllPlatformContentCopies`'s own
 * `checkModeArg` — that function already supports a read-only preview mode
 * for `prism:build`'s drift check, so no new write-guarding is needed here.
 *
 * `consumerRun` scopes the base pass's cleanup and the dropped-host sweep to
 * copies the previous sync manifest recorded, so a host's own files in those
 * dirs survive. A copy of a consumer-owned source, which the manifest never
 * records, is backed up before removal, and with no manifest neither step
 * removes one. The overlay pass stays marker-based.
 */
async function refreshPlatformDirs(
	consumerContentRoot: string,
	overlayContentRoot: string,
	platformDirs: ReturnType<typeof buildPlatformDirs>,
	droppedDirs: ReturnType<typeof buildPlatformDirs>,
	tokenMap: Map<string, string>,
	dryRun: boolean,
	consumerRun: ConsumerContentRun,
	changedPaths: string[]
): Promise<void> {
	await syncAllPlatformContentCopies(
		consumerContentRoot,
		platformDirs,
		dryRun,
		changedPaths,
		tokenMap,
		"",
		consumerRun
	);

	if (await pathExists(overlayContentRoot)) {
		await syncAllPlatformContentCopies(
			overlayContentRoot,
			platformDirs,
			dryRun,
			changedPaths,
			tokenMap,
			OVERLAY_SUBPATH
		);
	}

	for (const entry of droppedDirs) {
		await removeManagedContentAreas(entry.dir, dryRun, changedPaths, entry.dialect, consumerRun);
	}
}

/**
 * The hook runtime files delivered into a consumer's `.claude/hooks/`, named
 * relative to `scripts/ai-skills/hooks/`.
 *
 * Enumerated rather than copied as a tree. A recursive copy delivers whatever
 * happens to sit in the source directory — which today includes the `.d.mts`
 * declaration sidecars that exist for PRISM's own `tsc` run and are inert in a
 * consumer repo — and it silently overwrites whatever sits at the target path,
 * consumer-authored or not. An explicit list is also what makes
 * `pruneStaleHookRuntimeFiles` able to tell a file PRISM still ships from one a
 * past rename left behind.
 */
export const HOOK_RUNTIME_FILES = [
	"hook.mjs",
	"git-gates.mjs",
	"approve-guard.mjs",
	"secrets-gate.mjs",
	"env-keys.mjs",
	"commit-gate.mjs",
	"brief-gate.mjs",
	"commit-gate/parse.mjs",
	"commit-gate/checks.mjs",
	"commit-gate/test-guard.mjs",
	"commit-gate/tree.mjs",
	"architect-route.mjs",
	"compact-handoff.mjs",
	"harnesses.mjs",
	"lib/match.mjs",
	"lib/command.mjs",
	"lib/hook-log.mjs",
	"lib/worktree-union.mjs",
	"git-hooks/pre-commit.mjs",
	"git-hooks/pre-push.mjs",
	"git-hooks/install.mjs",
	"lib/tokenize.mjs",
	"lib/segments.mjs",
	"plan/frontmatter.mjs",
	"plan/lookup.mjs",
	"plan/tasks.mjs",
	"plan/bundles.mjs",
	"plan/commit.mjs",
	"plan/auto-approve.mjs",
	"plan/stop-paths.mjs",
	"plan/approve.mjs",
	"plan/chat-approval.mjs",
	"plan/watch-ci.mjs",
	"plan/size.mjs",
	"plan/retro-trigger.mjs",
	"patterns/ratchet.mjs",
	"review/reconcile.mjs",
	"review/ignore.mjs",
	"review/record.mjs",
	"review/post.mjs",
	"review/lines.mjs",
	"review/merge-bar.mjs",
	"verify/check-report.mjs",
	"verify/record.mjs",
	"verify/catching.mjs",
	"verify/evidence.mjs",
];

/** Entry-point files under the copied hook runtime that need the executable bit. */
const HOOK_RUNTIME_ENTRY_POINTS = [
	"hook.mjs",
	"git-gates.mjs",
	"approve-guard.mjs",
	"secrets-gate.mjs",
	"commit-gate.mjs",
	"brief-gate.mjs",
];

/**
 * The line every delivered runtime file carries near its top, identifying the
 * file as PRISM's own.
 *
 * Ownership here is content-keyed, not the hash-keyed guarantee
 * `applyIncomingFile` gives every other PRISM-owned path. `applyIncomingFile`
 * preserves a consumer's in-place *edit* to a PRISM file (the consumer bytes
 * diverge from the recorded hash, so they survive as `.bak`); the marker
 * carries no such memory. A marked file is treated as PRISM's content at
 * whatever version wrote it and is replaced without a backup, whether the
 * existing bytes are an older PRISM copy or a consumer's hand-edit of one —
 * `.claude/hooks/` sits outside the sync manifest's content root, so there is
 * no recorded hash to diff an edit against. A file that does not carry the
 * marker is the consumer's own and is backed up before being replaced.
 * Adaptations belong in a separate, unmarked wrapper file that calls into the
 * delivered runtime rather than in edits to the delivered file itself — an
 * in-place edit to a marked file does not survive the next update.
 */
export const HOOK_RUNTIME_MARKER = "@prism-hook-runtime";

/**
 * Delivers one runtime file. Absent is a write, byte-identical is a no-op, a
 * marker-carrying target is an overwrite regardless of its bytes (see
 * `HOOK_RUNTIME_MARKER`), and anything else is the consumer's and is
 * preserved as `.bak` before being replaced.
 */
async function deliverHookRuntimeFile(
	sourcePath: string,
	targetPath: string,
	relativePath: string,
	dryRun: boolean
): Promise<FileOutcome> {
	const incomingHash = await hashFile(sourcePath);
	const consumerHash = await hashFileIfExists(targetPath);

	if (consumerHash === null) {
		await writeIncoming(sourcePath, targetPath, dryRun);

		return { relativePath, action: "written" };
	}

	if (consumerHash === incomingHash) {
		return { relativePath, action: "no-op" };
	}

	const existing = await readFileIfExists(targetPath);
	if (existing !== null && existing.includes(HOOK_RUNTIME_MARKER)) {
		await writeIncoming(sourcePath, targetPath, dryRun);

		return { relativePath, action: "overwritten" };
	}

	const backupPath = await backupConsumerFile(targetPath, dryRun);
	await writeIncoming(sourcePath, targetPath, dryRun);

	return { relativePath, action: "backed-up", backupPath };
}

/**
 * Removes files under the consumer's `.claude/hooks/` that carry
 * `HOOK_RUNTIME_MARKER` but are no longer in `HOOK_RUNTIME_FILES` — the copy a
 * rename in an earlier PRISM version left behind. Without this a renamed
 * runtime file stays resident in every consumer forever.
 *
 * Only marked files are removed, so a consumer's own script sharing the
 * directory is never touched. Backups are skipped by name
 * (`BACKUP_BASENAME_PATTERN`) rather than by content: `backupConsumerFile`
 * copies its source byte for byte, so the backup of a marked file carries the
 * marker too and would re-select here on the next run, each pass backing up
 * the previous backup one suffix longer. A recovery copy is the consumer's to
 * read and delete, never PRISM's to reclaim. The marker is a content signal,
 * not a path signal — a consumer who copies a delivered file elsewhere under
 * `.claude/hooks/` to adapt it carries the marker along, so this backs up
 * before removing rather than assuming every marked file at an unrecognized
 * path is safe to discard outright.
 */
async function pruneStaleHookRuntimeFiles(
	targetDir: string,
	dryRun: boolean
): Promise<FileOutcome[]> {
	if (!(await pathExists(targetDir))) {
		return [];
	}

	const delivered = new Set(HOOK_RUNTIME_FILES);
	const entries = await fs.readdir(targetDir, {
		recursive: true,
		withFileTypes: true,
	});

	const outcomes: FileOutcome[] = [];
	for (const entry of entries) {
		if (!entry.isFile()) {
			continue;
		}

		const absolutePath = path.join(entry.parentPath, entry.name);
		const relative = path
			.relative(targetDir, absolutePath)
			.split(path.sep)
			.join("/");
		if (delivered.has(relative)) {
			continue;
		}

		if (BACKUP_BASENAME_PATTERN.test(entry.name)) {
			continue;
		}

		const contents = await readFileIfExists(absolutePath);
		if (contents === null || !contents.includes(HOOK_RUNTIME_MARKER)) {
			continue;
		}

		const backupPath = await backupConsumerFile(absolutePath, dryRun);
		if (!dryRun) {
			await fs.rm(absolutePath, { force: true });
		}

		outcomes.push({
			relativePath: `.claude/hooks/${relative}`,
			action: "removed-with-backup",
			backupPath,
		});
	}

	return outcomes;
}

/** The git hook shims PRISM delivers into a consumer's `.githooks/`, named relative to it. */
export const GIT_HOOK_SHIM_NAMES = ["pre-commit", "pre-push"];

/**
 * Delivers PRISM's git hook shims into the consumer's `.githooks/`.
 *
 * Unlike `deliverHookRuntimeFile`, an unmarked target is never backed up and
 * replaced: `.githooks/` is the one directory where a consumer's own git hooks
 * are likely to live, so a file there without `HOOK_RUNTIME_MARKER` is theirs
 * and is left byte for byte, with a warning. Only the write, no-op, and
 * overwrite outcomes are produced, so `FileOutcome` is unchanged.
 *
 * Every shim of PRISM's is chmodded on every pass, the no-op included. A
 * byte-identical shim can still have lost its mode, from being added fresh in
 * a `core.fileMode=false` clone or from a tool that drops modes, and git silently
 * skips a hook that is not executable.
 */
async function deliverGitHookShims(
	prismRepoRoot: string,
	consumerRepoRoot: string,
	dryRun: boolean
): Promise<FileOutcome[]> {
	const outcomes: FileOutcome[] = [];

	for (const name of GIT_HOOK_SHIM_NAMES) {
		const sourcePath = path.join(prismRepoRoot, ".githooks", name);
		if (!(await pathExists(sourcePath))) {
			continue;
		}

		const targetPath = path.join(consumerRepoRoot, ".githooks", name);
		const relativePath = `.githooks/${name}`;
		const consumerHash = await hashFileIfExists(targetPath);

		if (consumerHash === (await hashFile(sourcePath))) {
			outcomes.push({ relativePath, action: "no-op" });
		} else {
			const existing = consumerHash === null ? null : await readFileIfExists(targetPath);
			if (existing !== null && !existing.includes(HOOK_RUNTIME_MARKER)) {
				console.warn(`prism:update: ${relativePath} is not PRISM's; left it alone`);
				continue;
			}

			await writeIncoming(sourcePath, targetPath, dryRun);
			outcomes.push({ relativePath, action: existing === null ? "written" : "overwritten" });
		}

		if (!dryRun) {
			await fs.chmod(targetPath, 0o755);
		}
	}

	return outcomes;
}

/**
 * Removes the git hook shims PRISM delivered, for a consumer with neither
 * `claude` nor `codex` among its hosts, and `.githooks/` itself once nothing
 * else is in it. A shim without `HOOK_RUNTIME_MARKER` is the consumer's own and
 * stays, and so does `core.hooksPath` while anything is left in `.githooks/`.
 * Whenever the directory is gone, whether this pass removed it or a pulled
 * commit already had, a local `core.hooksPath` of `.githooks` is unset,
 * because it would leave git running no hooks while still skipping
 * `.git/hooks`. It stays set while another worktree of the clone still has a
 * PRISM shim, since every worktree shares the value.
 */
export async function removeDeliveredGitHookShims(
	consumerRepoRoot: string,
	dryRun: boolean
): Promise<FileOutcome[]> {
	const outcomes: FileOutcome[] = [];
	const hooksDir = path.join(consumerRepoRoot, ".githooks");

	for (const name of GIT_HOOK_SHIM_NAMES) {
		const targetPath = path.join(hooksDir, name);
		const contents = await readFileIfExists(targetPath);
		if (contents === null || !contents.includes(HOOK_RUNTIME_MARKER)) {
			continue;
		}

		if (!dryRun) {
			await fs.rm(targetPath, { force: true });
		}

		outcomes.push({ relativePath: `.githooks/${name}`, action: "removed" });
	}

	let hooksDirIsGone = !(await pathExists(hooksDir));
	if (!hooksDirIsGone) {
		const removedNames = outcomes.map((outcome) => path.posix.basename(outcome.relativePath));
		const remaining = (await fs.readdir(hooksDir)).filter((entry) => !removedNames.includes(entry));
		if (remaining.length === 0) {
			if (!dryRun) {
				await fs.rmdir(hooksDir);
			}

			hooksDirIsGone = true;
		}
	}

	// `core.hooksPath` is per-clone config, so a clone that pulled the commit
	// deleting `.githooks/` still holds the value and needs it unset here.
	if (hooksDirIsGone) {
		const unsetMessage = removeGitHooksPath(consumerRepoRoot, { dryRun });
		if (unsetMessage !== null) {
			console.log(unsetMessage);
		}
	}

	return outcomes;
}

/**
 * Keeps a backup out of `git status` when git ignores the file it copies.
 *
 * `codex-config.toml` is per-user and usually ignored by an exact-path rule
 * that a `.bak` name does not match, so its backup would show up as a file to
 * commit. The backup's path goes into `.git/info/exclude`, which is local to
 * this clone, rather than the shared `.gitignore`. Outside a git repo, or when
 * git is unavailable, nothing is written.
 */
async function ignoreBackupLikeOriginal(
	repoRoot: string,
	originalPath: string,
	backupPath: string,
	edits: SharedFileEdits
): Promise<void> {
	const checkIgnored = (absolutePath: string): boolean =>
		spawnSync("git", ["check-ignore", "-q", "--", path.relative(repoRoot, absolutePath)], {
			cwd: repoRoot,
			stdio: "ignore",
		}).status === 0;
	if (!checkIgnored(originalPath) || checkIgnored(backupPath)) {
		return;
	}

	const excludeResult = spawnSync("git", ["rev-parse", "--git-path", "info/exclude"], {
		cwd: repoRoot,
		encoding: "utf8",
	});
	if (excludeResult.status !== 0) {
		return;
	}

	const excludePath = path.resolve(repoRoot, excludeResult.stdout.trim());
	const line = `/${path.relative(repoRoot, backupPath).split(path.sep).join("/")}`;
	const current = (await readFileIfExists(excludePath)) ?? "";
	if (current.split(/\r?\n/).includes(line)) {
		return;
	}

	await fs.mkdir(path.dirname(excludePath), { recursive: true });
	const separator = current === "" || current.endsWith("\n") ? "" : "\n";
	await fs.writeFile(excludePath, `${current}${separator}${line}\n`, "utf8");

	// A linked worktree's exclude file sits in the main checkout's git dir,
	// outside this repo root, so only the repo's own one is recorded.
	const excludeRelative = path.relative(repoRoot, excludePath).split(path.sep).join("/");
	if (excludeRelative === ".git/info/exclude") {
		edits[excludeRelative] = mergeRecordedEdit(edits[excludeRelative], {
			kind: "lines",
			added: [line],
			addedSeparator: separator !== "",
			created: current === "",
		});
	}
}

/** Lines `refreshHookRuntime` appends to the consumer's `.gitignore` — the hook state-file globs, so adopting a consumer never has to git-ignore them by hand. */
export const HOOK_STATE_GITIGNORE_LINES = [
	".prism/architect-route-state.*.json",
	".prism/architect-route-state.*.json.tmp",
	".prism/git-gates-state.*.json",
	".prism/git-gates-state.*.json.tmp",
];

/**
 * The opening of the root `REVIEW.md`'s first line — the HTML comment opener
 * and the `prism:review` tag. A root file sits outside the content root, so it
 * has no sync-manifest hash, and ownership is content-keyed like the hook
 * runtime's: while the first line starts with this, `prism update` refreshes
 * the file, and deleting the line hands the file to the consumer. `doctor.ts`
 * and `eject.ts` import it so the three agree on what "marked" means.
 */
export const REVIEW_MD_MARKER_PREFIX = "<!-- prism:review";

/** Said when `syncReviewMd` leaves a consumer's own `REVIEW.md` alone. */
export const REVIEW_MD_UNMARKED_WARNING =
	"REVIEW.md exists without PRISM's marker line, so it was left alone. The review stages read it as the rulebook.";

/** The `.gitattributes` line `appendReviewMissesAttribute` adds, so two branches that each append rows to the append-only misses log merge by keeping both sides' rows. */
export const REVIEW_MISSES_GITATTRIBUTES_LINE = ".prism/metrics/review-misses.jsonl merge=union";

/**
 * Copies the zero-dependency hook runtime into the consumer's `.claude/hooks/`
 * whatever `hosts` holds, because the skills a consumer receives name the
 * plan-chain scripts and a Cursor user runs them from a terminal. Registrations,
 * the git hook shims, and the hook state-file `.gitignore` lines follow `hosts`: each host's registration merges into
 * `.claude/settings.json` or `.codex/hooks.json` (never overwriting an existing
 * registration block) only for that host. Shared by `prism:adopt` and
 * `prism:update` through this one `runUpdate` seam, so both inherit the same
 * delivery path.
 *
 * The registrations in `templates/install/.claude/settings.json` and
 * `templates/install/.codex/hooks.json` each name a path inside the
 * consumer's own repo, so the runtime has to be delivered there for either
 * registration to point at anything — without this seam the hook is a
 * silent no-op in every consumer.
 */
export async function refreshHookRuntime(
	prismRepoRoot: string,
	consumerRepoRoot: string,
	dryRun: boolean,
	hosts: HostName[],
	collector: HookRuntimeCollector = { edits: {}, replaced: [] }
): Promise<FileOutcome[]> {
	const sourceDir = path.join(prismRepoRoot, "scripts", "ai-skills", "hooks");
	if (!(await pathExists(sourceDir))) {
		return [];
	}

	const targetDir = path.join(consumerRepoRoot, ".claude", "hooks");

	const outcomes: FileOutcome[] = [];
	for (const relative of HOOK_RUNTIME_FILES) {
		const segments = relative.split("/");
		const sourcePath = path.join(sourceDir, ...segments);
		if (!(await pathExists(sourcePath))) {
			continue;
		}

		const targetPath = path.join(targetDir, ...segments);
		const outcome = await deliverHookRuntimeFile(sourcePath, targetPath, `.claude/hooks/${relative}`, dryRun);
		if (outcome.action === "backed-up" && outcome.backupPath !== undefined) {
			collector.replaced.push({ path: targetPath, backupPath: outcome.backupPath });
		}
		outcomes.push(outcome);
	}

	outcomes.push(...(await pruneStaleHookRuntimeFiles(targetDir, dryRun)));

	if (!dryRun) {
		for (const entryPoint of HOOK_RUNTIME_ENTRY_POINTS) {
			const entryPointPath = path.join(targetDir, entryPoint);
			if (await pathExists(entryPointPath)) {
				await fs.chmod(entryPointPath, 0o755);
			}
		}
	}

	// A Cursor-only install receives the runtime files above but no git hooks,
	// per git-hooks.md, so the shims follow `hosts` where the files do not.
	const runsAHookHost = hosts.includes("claude") || hosts.includes("codex");
	outcomes.push(
		...(runsAHookHost
			? await deliverGitHookShims(prismRepoRoot, consumerRepoRoot, dryRun)
			: await removeDeliveredGitHookShims(consumerRepoRoot, dryRun))
	);

	const settingsEdit = await mergeHookSettingsRegistration(
		prismRepoRoot,
		consumerRepoRoot,
		dryRun,
		hosts.includes("claude")
	);
	if (settingsEdit !== null) {
		collector.edits[".claude/settings.json"] = { kind: "hook-registration", ...settingsEdit };
	}
	const codexHooksEdit = await mergeHookCodexRegistration(
		prismRepoRoot,
		consumerRepoRoot,
		dryRun,
		hosts.includes("codex")
	);
	if (codexHooksEdit !== null) {
		collector.edits[".codex/hooks.json"] = { kind: "hook-registration", ...codexHooksEdit };
	}

	// Only a registered entry point writes a state file.
	if (runsAHookHost) {
		const gitignoreEdit = await appendHookStateGitignoreLines(consumerRepoRoot, dryRun);
		if (gitignoreEdit !== null) {
			collector.edits[".gitignore"] = gitignoreEdit;
		}
	}

	return outcomes;
}

/**
 * Matches a command string that *is* one of PRISM's own hook invocations,
 * end to end: `node "$CLAUDE_PROJECT_DIR/.claude/hooks/hook.mjs"` (or
 * `git-gates.mjs`, `approve-guard.mjs`, `secrets-gate.mjs`, `commit-gate.mjs`, `brief-gate.mjs`, or
 * `reconcile-gate.mjs`, the other entry points) followed by PRISM's `--flag=value` arguments and
 * nothing else. reconcile-gate stays in the alternation as a retired entry point, so an update
 * recognizes and drops an old registration.
 *
 * Anchored at both ends on purpose. A substring test for the entry-point path
 * also claims a command that merely mentions it — a consumer's wrapper
 * (`bash -c 'my-lint && node .claude/hooks/hook.mjs --tool=claude'`) or a
 * registration pointed at a `hook.mjs.bak` twin — and `mergeHookEventEntries`
 * drops every hook it claims, so a loose match deletes consumer-authored
 * registrations. Matching the invocation's whole shape rather than the exact
 * current command strings keeps repeat runs idempotent across versions: a
 * registration written by an older PRISM whose flags have since changed is
 * still recognized as PRISM's and replaced, instead of surviving alongside its
 * own replacement.
 */
export const PRISM_HOOK_COMMAND_PATTERN =
	/^node "\$CLAUDE_PROJECT_DIR\/\.claude\/hooks\/(?:hook|git-gates|approve-guard|secrets-gate|commit-gate|brief-gate|reconcile-gate)\.mjs"(?: --[a-zA-Z]+=[\w.-]+)*$/;

/**
 * Matches a command string that is one of PRISM's own Codex hook
 * invocations, end to end — `node ".claude/hooks/hook.mjs"` (or
 * `git-gates.mjs`, `approve-guard.mjs`, `secrets-gate.mjs`, `commit-gate.mjs`, `brief-gate.mjs`, or
 * `reconcile-gate.mjs`, the other entry points) followed by PRISM's `--flag=value` arguments and
 * nothing else. reconcile-gate stays in the alternation as a retired entry point, so an update
 * recognizes and drops an old registration.
 * Anchored at both ends for the same reason `PRISM_HOOK_COMMAND_PATTERN` is: a loose match would claim
 * (and later delete) a consumer's own wrapper around the entry point.
 */
export const PRISM_CODEX_HOOK_COMMAND_PATTERN =
	/^node "\.claude\/hooks\/(?:hook|git-gates|approve-guard|secrets-gate|commit-gate|brief-gate|reconcile-gate)\.mjs"(?: --[a-zA-Z]+=[\w.-]+)*$/;

/**
 * Reports whether one hook inside a matcher group's `hooks` array is one of
 * PRISM's own commands, as opposed to a consumer-authored hook.
 *
 * Ownership is decided per hook, not per group, because a consumer may add
 * its own hook inside a group PRISM registered.
 */
function claimsPrismHook(hook: unknown, pattern: RegExp): boolean {
	return (
		typeof hook === "object" &&
		hook !== null &&
		typeof (hook as { command?: unknown }).command === "string" &&
		pattern.test((hook as { command: string }).command)
	);
}

/**
 * Removes PRISM's own hooks from one `hooks[eventName]` matcher group and
 * returns what is left: the group unchanged when it holds no PRISM hook,
 * nothing when every hook is PRISM's, and otherwise a copy that keeps the
 * matcher and every other key with only the consumer's hooks inside.
 */
function stripPrismHooks(entry: unknown, pattern: RegExp): unknown[] {
	if (typeof entry !== "object" || entry === null) {
		return [entry];
	}

	const innerHooks = (entry as { hooks?: unknown }).hooks;
	if (!Array.isArray(innerHooks)) {
		return [entry];
	}

	const consumerHooks = innerHooks.filter((hook) => !claimsPrismHook(hook, pattern));
	if (consumerHooks.length === innerHooks.length) {
		return [entry];
	}

	if (consumerHooks.length === 0) {
		return [];
	}

	return [{ ...entry, hooks: consumerHooks }];
}

/**
 * Composes one event key's registration array: the consumer's own entries,
 * with PRISM's hooks removed from each per `stripPrismHooks`, followed by
 * PRISM's current entries for that event. Dropping the prior PRISM hooks
 * before appending the current ones is what keeps repeat runs idempotent —
 * a stale PRISM hook never survives alongside its replacement, no entry is
 * appended twice, and a consumer hook that shared a group with a PRISM hook
 * stays in that group's place under its old matcher.
 */
function mergeHookEventEntries(
	targetEntries: unknown,
	sourceEntries: unknown[],
	pattern: RegExp
): unknown[] {
	const consumerEntries = Array.isArray(targetEntries)
		? targetEntries.flatMap((entry) => stripPrismHooks(entry, pattern))
		: [];

	return [...consumerEntries, ...sourceEntries];
}

/**
 * Merges a hook registration block from `sourcePath` into the consumer's
 * `targetPath`, an ownership seam shared by every host's registration file
 * — `.claude/settings.json` and `.codex/hooks.json` both go through this one
 * function with their own source, target, and ownership pattern. The
 * top-level `hooks` key is additive: an event name the consumer hasn't
 * registered is added outright, and an event name both sides register is
 * composed within its array via `mergeHookEventEntries` rather than replaced
 * — a consumer's own matcher group on that event survives the merge instead
 * of being overwritten by PRISM's, and a consumer hook inside a PRISM group
 * is kept in a group of its own under the old matcher. Re-running this merge
 * is idempotent: `mergeHookEventEntries` drops PRISM's own prior hooks
 * (matched by `pattern`) before appending the current entries, so no entry
 * is ever duplicated.
 *
 * `deliver: false` composes each event key from the consumer's own entries
 * alone — the same `mergeHookEventEntries` call with an empty incoming set —
 * so removal is the drop half of the merge that already runs on every
 * update, not a second ownership rule that could disagree with it. When a
 * consumer never had a registration file and removal leaves nothing to merge
 * in, no file is written — a repo that never received the hook stays
 * exactly as it was.
 *
 * PRISM-owned hooks are also dropped from event keys only the target holds, so a registration the
 * source retired leaves the consumer's file.
 */
export async function mergeHookRegistration(
	sourcePath: string,
	targetPath: string,
	pattern: RegExp,
	dryRun: boolean,
	deliver = true
): Promise<{ prior: string | null } | null> {
	const sourceRaw = await readFileIfExists(sourcePath);
	if (sourceRaw === null) {
		return null;
	}

	const sourceSettings = JSON.parse(sourceRaw) as {
		hooks?: Record<string, unknown[]>;
	};
	if (!sourceSettings.hooks) {
		return null;
	}

	const targetRaw = await readFileIfExists(targetPath);
	const targetSettings = (
		targetRaw === null ? {} : JSON.parse(targetRaw)
	) as { hooks?: Record<string, unknown> };

	const mergedHooks = { ...targetSettings.hooks };
	const eventNames = new Set([
		...Object.keys(sourceSettings.hooks),
		...Object.keys(targetSettings.hooks ?? {}),
	]);
	for (const eventName of eventNames) {
		const sourceEntries = sourceSettings.hooks[eventName] ?? [];
		mergedHooks[eventName] = mergeHookEventEntries(
			targetSettings.hooks?.[eventName],
			deliver ? sourceEntries : [],
			pattern
		);
	}

	for (const [eventName, entries] of Object.entries(mergedHooks)) {
		if (Array.isArray(entries) && entries.length === 0) {
			delete mergedHooks[eventName];
		}
	}

	const merged = { ...targetSettings, hooks: mergedHooks };

	if (targetRaw !== null && JSON.stringify(JSON.parse(targetRaw)) === JSON.stringify(merged)) {
		return null;
	}

	if (targetRaw === null && Object.keys(mergedHooks).length === 0) {
		return null;
	}

	if (!dryRun) {
		await fs.mkdir(path.dirname(targetPath), { recursive: true });
		await fs.writeFile(targetPath, `${JSON.stringify(merged, null, "\t")}\n`, "utf8");
	}

	return { prior: targetRaw };
}

/**
 * Merges the hook registration block from `templates/install/.claude/settings.json`
 * into the consumer's `.claude/settings.json`. Thin wrapper over
 * `mergeHookRegistration` with the Claude source, target, and ownership
 * pattern — kept as its own named export so existing callers and tests are
 * unaffected by the generalized seam underneath it.
 */
export async function mergeHookSettingsRegistration(
	prismRepoRoot: string,
	consumerRepoRoot: string,
	dryRun: boolean,
	deliver = true
): Promise<{ prior: string | null } | null> {
	const sourcePath = path.join(
		prismRepoRoot,
		"templates",
		"install",
		".claude",
		"settings.json"
	);
	const targetPath = path.join(consumerRepoRoot, ".claude", "settings.json");

	return mergeHookRegistration(
		sourcePath,
		targetPath,
		PRISM_HOOK_COMMAND_PATTERN,
		dryRun,
		deliver
	);
}

/**
 * Merges the hook registration block from `templates/install/.codex/hooks.json`
 * into the consumer's `.codex/hooks.json`. Thin wrapper over
 * `mergeHookRegistration` with the Codex source, target, and ownership
 * pattern — the Codex twin of `mergeHookSettingsRegistration` above.
 */
export async function mergeHookCodexRegistration(
	prismRepoRoot: string,
	consumerRepoRoot: string,
	dryRun: boolean,
	deliver = true
): Promise<{ prior: string | null } | null> {
	const sourcePath = path.join(
		prismRepoRoot,
		"templates",
		"install",
		".codex",
		"hooks.json"
	);
	const targetPath = path.join(consumerRepoRoot, ".codex", "hooks.json");

	return mergeHookRegistration(
		sourcePath,
		targetPath,
		PRISM_CODEX_HOOK_COMMAND_PATTERN,
		dryRun,
		deliver
	);
}

/**
 * Appends `HOOK_STATE_GITIGNORE_LINES` to the consumer's `.gitignore`,
 * creating the file if absent. Append-only and idempotent — a line already
 * present is never duplicated, and nothing else in the file is touched.
 *
 * This is a narrow, deliberate reversal of the "PRISM does not write your
 * `.gitignore` for you" policy (`install-layout.md § Consumer overlay`,
 * corrected in the same PR stack — task C6): the hook's per-session state
 * files would otherwise dirty every consumer's working tree on first use.
 */
export async function appendHookStateGitignoreLines(
	consumerRepoRoot: string,
	dryRun: boolean
): Promise<LinesEdit | null> {
	const gitignorePath = path.join(consumerRepoRoot, ".gitignore");
	const existing = await readFileIfExists(gitignorePath);
	const current = existing ?? "";
	const existingLines = new Set(current.split("\n").map((line) => line.trim()));

	const missing = HOOK_STATE_GITIGNORE_LINES.filter(
		(line) => !existingLines.has(line)
	);
	if (missing.length === 0) {
		return null;
	}

	const separator = current.length > 0 && !current.endsWith("\n") ? "\n" : "";
	const next = `${current}${separator}${missing.join("\n")}\n`;

	if (!dryRun) {
		await fs.writeFile(gitignorePath, next, "utf8");
	}

	return { kind: "lines", added: missing, addedSeparator: separator !== "", created: existing === null };
}

/**
 * Delivers the root `REVIEW.md` rulebook from the install seed. The file is
 * written when the consumer has none. It is replaced in place, with no
 * backup, while its first line carries the marker, the way the hook runtime
 * replaces its own marked files. A backup would fire on every release that
 * changes the rulebook, because with no hash a team's edit cannot be told from
 * an older PRISM copy. Without the marker the file is the consumer's own and
 * is left alone with a warning, so a team that rewrote the rulebook keeps it.
 * A PRISM source with no seed copy has nothing to deliver.
 */
export async function syncReviewMd(
	consumerRepoRoot: string,
	prismSourceRoot: string,
	dryRun: boolean
): Promise<{ outcome: FileOutcome | null; warning?: string }> {
	const seedPath = path.join(prismSourceRoot, "templates", "install", "REVIEW.md");
	const targetPath = path.join(consumerRepoRoot, "REVIEW.md");
	const seed = await readFileIfExists(seedPath);

	if (seed === null) {
		return { outcome: null };
	}

	const existing = await readFileIfExists(targetPath);

	if (existing === null) {
		await writeIncoming(seedPath, targetPath, dryRun);

		return { outcome: { relativePath: "REVIEW.md", action: "written" } };
	}

	if (!existing.startsWith(REVIEW_MD_MARKER_PREFIX)) {
		return { outcome: null, warning: REVIEW_MD_UNMARKED_WARNING };
	}

	if (existing === seed) {
		return { outcome: { relativePath: "REVIEW.md", action: "no-op" } };
	}

	await writeIncoming(seedPath, targetPath, dryRun);

	return { outcome: { relativePath: "REVIEW.md", action: "overwritten" } };
}

/**
 * Appends `REVIEW_MISSES_GITATTRIBUTES_LINE` to the consumer's
 * `.gitattributes`, creating the file if absent. Append-only and idempotent,
 * like `appendHookStateGitignoreLines`: a line already present, compared
 * trimmed, is never duplicated, and no other line is touched. It runs on every
 * host mix because the misses log exists for every consumer, not only those
 * with hooks.
 */
export async function appendReviewMissesAttribute(
	consumerRepoRoot: string,
	dryRun: boolean
): Promise<LinesEdit | null> {
	const attributesPath = path.join(consumerRepoRoot, ".gitattributes");
	const existing = await readFileIfExists(attributesPath);
	const current = existing ?? "";
	const existingLines = new Set(current.split("\n").map((line) => line.trim()));

	if (existingLines.has(REVIEW_MISSES_GITATTRIBUTES_LINE)) {
		return null;
	}

	const separator = current.length > 0 && !current.endsWith("\n") ? "\n" : "";
	const next = `${current}${separator}${REVIEW_MISSES_GITATTRIBUTES_LINE}\n`;

	if (!dryRun) {
		await fs.writeFile(attributesPath, next, "utf8");
	}

	return {
		kind: "lines",
		added: [REVIEW_MISSES_GITATTRIBUTES_LINE],
		addedSeparator: separator !== "",
		created: existing === null,
	};
}

/**
 * Walks up the directory tree from `startFile` until it finds a directory
 * whose `package.json` has `"name": "@huntermcgrew/prism"`, then returns that
 * directory as the PRISM package root.
 *
 * Walking to the named package.json makes root resolution correct from any
 * depth: the dev path (`tsx scripts/ai-skills/update.ts`) walks up two levels
 * and finds the root; the compiled path (`node dist/cli.js`) walks up one
 * level and finds the same root. Hardcoding a depth like `../..` would break
 * for the compiled bin, where the running file sits at depth 1 instead of
 * depth 2.
 *
 * Throws when no ancestor directory contains a matching `package.json`,
 * which prevents silent wrong-root resolution.
 */
export function findPrismPackageRoot(startFile: string): string {
	const EXPECTED_NAME = "@huntermcgrew/prism";
	let dir = path.dirname(startFile);

	while (true) {
		const pkgPath = path.join(dir, "package.json");
		try {
			const raw = readFileSync(pkgPath, "utf8");
			const pkg = JSON.parse(raw) as { name?: string };
			if (pkg.name === EXPECTED_NAME) {
				return dir;
			}
		} catch {
			// package.json absent or unreadable at this level — keep walking up
		}

		const parent = path.dirname(dir);
		if (parent === dir) {
			throw new Error(
				`findPrismPackageRoot: reached filesystem root without finding a ` +
					`package.json named "${EXPECTED_NAME}" — started from ${startFile}`
			);
		}

		dir = parent;
	}
}

/**
 * Derives the PRISM package root from this module's own location. Used as the
 * last fallback in `resolvePrismSource` so a consumer running the bundled
 * `prism` CLI gets a source without passing `--prism-source`.
 *
 * Delegates to `findPrismPackageRoot` rather than hardcoding a depth, so the
 * resolution is correct both from the dev path (`scripts/ai-skills/update.ts`,
 * depth 2) and the compiled path (`dist/cli.js`, depth 1).
 */
export function resolveSelfPrismSource(): string {
	const thisFile = fileURLToPath(import.meta.url);
	return findPrismPackageRoot(thisFile);
}

/**
 * Resolves the PRISM source path, in priority order: the `--prism-source` CLI
 * arg, then the `prismSource` field in the consumer's config, then this
 * script's own location (`resolveSelfPrismSource`). The self-location fallback
 * is what lets the bundled `prism` CLI run with no path argument; explicit
 * signals still win over it.
 *
 * The `string | null` return is kept for defense-in-depth: `resolveSelfPrismSource`
 * always returns a path, so `null` is effectively unreachable today, but a future
 * caller invoking this without a script-relative source could still hit it, and
 * both `runUpdateCli` and `runAdoptCli` guard on it.
 */
export function resolvePrismSource(
	argv: string[],
	consumerRepoRoot: string
): string | null {
	const flagIndex = argv.indexOf("--prism-source");
	if (flagIndex !== -1 && argv[flagIndex + 1]) {
		return path.resolve(argv[flagIndex + 1]);
	}

	const inlineFlag = argv.find((arg) => arg.startsWith("--prism-source="));
	if (inlineFlag) {
		return path.resolve(inlineFlag.slice("--prism-source=".length));
	}

	const configured = loadConfig(consumerRepoRoot).prismSource;
	if (typeof configured === "string" && configured.length > 0) {
		return path.resolve(consumerRepoRoot, configured);
	}

	return resolveSelfPrismSource();
}

/**
 * Resolves the tree a consumer pulls canonical PRISM-owned content from: the
 * genericized install seed at `templates/install/.prism`, never PRISM's own
 * raw `.prism/` dogfooding tree. Both `prism:adopt` and `prism:update` source
 * consumer content through this one seam so they can never drift onto the raw
 * tree — which leaks PRISM-internal literals and dogfooding plans into the
 * consumer. See plan Decision "Consumer content sources from the install seed".
 */
export function resolvePrismContentRoot(prismSourceRoot: string): string {
	return path.join(prismSourceRoot, "templates", "install", ".prism");
}

/**
 * Guards against applying updates from a source that looks empty or mispointed.
 *
 * A valid PRISM source always contains PRISM-owned files under its `.prism/`
 * dir. Zero owned files means the path is wrong, the tree was accidentally
 * cleared, or the source was never built. Proceeding would treat every file in
 * the consumer's recorded manifest as "deleted by PRISM" and remove them all.
 */
export async function assertSourceIsPlausible(
	prismContentRoot: string,
	pendingDeletionCount: number,
	seedToConsumerRenames: Record<string, string> = {}
): Promise<void> {
	const ownedPaths = await listPrismOwnedRelativePaths(prismContentRoot, seedToConsumerRenames);

	if (ownedPaths.length === 0) {
		throw new Error(
			`prism:update: --prism-source looks empty (${prismContentRoot}) — refusing ${pendingDeletionCount} deletion(s)`
		);
	}
}

export async function runUpdateCli(): Promise<void> {
	const argv = process.argv.slice(2);
	const consumerRepoRoot = resolveConsumerRoot({
		explicitConsumer: parseConsumerFlag(argv),
		cwd: process.cwd(),
		selfPrismRoot: resolveSelfPrismSource(),
	});
	const prismRepoRoot = resolvePrismSource(argv, consumerRepoRoot);

	if (prismRepoRoot === null) {
		throw new Error(
			"prism:update needs a PRISM source. Pass --prism-source <path-to-prism-repo>, " +
				'or add a "prismSource" field to .ai-skills/config.json pointing at your ' +
				"local PRISM checkout."
		);
	}

	if (path.resolve(prismRepoRoot) === path.resolve(consumerRepoRoot)) {
		throw new Error(
			"prism:update refuses to run when the source is the consumer itself. " +
				"That is prism:build — run `pnpm prism:build` instead."
		);
	}

	const prismContentRoot = resolvePrismContentRoot(prismRepoRoot);
	const consumerContentRoot = path.join(consumerRepoRoot, ".prism");

	if (!(await pathExists(prismContentRoot))) {
		throw new Error(
			`PRISM install seed missing at ${prismContentRoot} — run pnpm prism:build in the PRISM source to generate it.`
		);
	}

	const dryRun = parseDryRunFlag(argv);

	const summary = await runUpdate({
		prismRepoRoot,
		consumerRepoRoot,
		prismContentRoot,
		consumerContentRoot,
		dryRun,
	});

	reportSummary(summary, dryRun);
}

/**
 * Renders the version delta line for the CLI report, or `null` when there's
 * nothing to print — first-adopt (`previous === null`) or an already-current
 * consumer (`changed === false`) both have no delta worth surfacing.
 *
 * Exported so `adopt.ts`'s `reportSummary` prints the identical line rather
 * than duplicating the wording.
 */
export function formatVersionDeltaLine(delta: VersionDelta): string | null {
	if (!delta.changed || delta.previous === null) {
		return null;
	}

	return `PRISM ${delta.previous} -> ${delta.current} — see CHANGELOG.md for what changed.`;
}

function reportSummary(summary: RunUpdateSummary, dryRun = false): void {
	const counts = summary.outcomes.reduce<Record<string, number>>(
		(acc, outcome) => {
			acc[outcome.action] = (acc[outcome.action] ?? 0) + 1;

			return acc;
		},
		{}
	);

	const parts = Object.entries(counts)
		.map(([action, count]) => `${count} ${action}`)
		.join(", ");
	console.log(
		dryRun
			? `prism:update (dry run) — would apply ${parts || "no changes"}.`
			: `prism:update complete — ${parts || "no changes"}.`
	);

	const deltaLine = formatVersionDeltaLine(summary.versionDelta);
	if (deltaLine !== null) {
		console.log(deltaLine);
	}

	if (summary.backups.length > 0) {
		console.log(
			dryRun
				? `Would preserve ${summary.backups.length} diverged file(s) as .bak:`
				: `Preserved ${summary.backups.length} diverged file(s) as .bak:`
		);
		for (const backup of summary.backups) {
			console.log(`  ${backup}`);
		}
	}

	for (const line of formatConfigFillLines(summary.configFill.added, "prism:update", dryRun)) {
		console.log(line);
	}
}

if (isDirectCliEntry("update")) {
	runUpdateCli().catch((error: unknown) => {
		console.error(error instanceof Error ? error.message : String(error));
		process.exit(1);
	});
}
