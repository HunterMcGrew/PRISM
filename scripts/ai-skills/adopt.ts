#!/usr/bin/env tsx
/**
 * Consumer-side `pnpm prism:adopt`.
 *
 * First-contact install entry for a repo that has never had PRISM. Seeds
 * `.prism/` from the install surface (`templates/install/.prism/`), writing
 * only paths the consumer does not already have, then delegates to `runUpdate`
 * to apply PRISM-owned files and write the steady-state baseline manifest via
 * `rewriteConsumerManifest`. After one `prism:adopt` run the repo uses
 * `prism update` for all future syncs.
 *
 * Source resolution mirrors `prism:update`: `--prism-source <path>` CLI arg →
 * `prismSource` in the consumer's config → error. The flow refuses to run when
 * a `.sync-manifest.json` already exists — that is `prism:update`, not
 * `prism:adopt`.
 */
import fs from "node:fs/promises";
import path from "node:path";

import {
	ADOPTING_GUIDE_URL,
	hasTier1BlockMarkers,
	renderSeededAgentsMd,
} from "./agents-md-block";
import {
	assertInsideGitRepo,
	resolveConsumerRoot,
	parseConsumerFlag,
	parseDryRunFlag,
	parseSeedAgentsMdFlag,
} from "./lib/consumer-root";
import { readGitHooksState } from "./hooks/git-hooks/install.mjs";
import {
	buildInstallRecordScope,
	type InstallRecord,
	type InstallRecordScope,
	writeInstallRecord,
} from "./install-record";
import { isDirectCliEntry } from "./lib/cli-entry";
import { formatConfigFillLines } from "./lib/config-defaults";
import { validateConsumerConfigAgainstSchema } from "./lib/config-schema-validate";
import { invertRenames, loadSeedCurationRenames } from "./lib/seed-curation";
import { loadSyncManifest } from "./sync-manifest";
import {
	formatVersionDeltaLine,
	listInstallScopePaths,
	resolvePrismContentRoot,
	resolvePrismSource,
	resolveSelfPrismSource,
	runUpdate,
	type RunUpdateSummary,
	type UpdateSummary,
} from "./update";
import {
	ensureConsumerPathDefinitions,
	ensureDirectory,
	hashFile,
	pathExists,
	type PathDefinitionsMergeResult,
	readFileIfExists,
	resolveRunPathDefinitions,
} from "./utils";

export interface SeedSummary {
	written: string[];
	skipped: string[];
}

export interface AdoptSummary {
	pathDefinitions: PathDefinitionsMergeResult;
	seed: SeedSummary;
	update: RunUpdateSummary;
	rootFileNotices: string[];
	agentsMdSeeded: boolean;
}

/**
 * Recursively copies every file under `installSeedRoot` into `consumerContentRoot`,
 * skipping any path that already exists in the consumer. Never overwrites an
 * existing consumer file — mirrors the `consumerHash === null → written` posture
 * from `applyIncomingFile` in `update.ts`.
 *
 * Returns a summary listing which paths were written and which were skipped so
 * the caller can surface the result to the user.
 *
 * `dryRun` still walks the full seed tree and classifies every path as
 * written or skipped, but never touches the consumer filesystem — the same
 * "compute the outcome, then guard the write" split `update.ts` uses.
 *
 * `seedToConsumerRenames` maps a seed-relative path to the consumer-relative
 * path it should land at (e.g. `architect/manifest.stub.json` →
 * `architect/manifest.json`) — the install-direction inverse of
 * `seed-curation.json`'s `renames` table. A path absent from the map copies
 * under its own name, same as before.
 */
export async function seedConsumerContentRoot(
	installSeedRoot: string,
	consumerContentRoot: string,
	dryRun = false,
	seedToConsumerRenames: Record<string, string> = {}
): Promise<SeedSummary> {
	const written: string[] = [];
	const skipped: string[] = [];

	await walkAndSeed(
		installSeedRoot,
		installSeedRoot,
		consumerContentRoot,
		written,
		skipped,
		dryRun,
		seedToConsumerRenames
	);

	return { written, skipped };
}

async function walkAndSeed(
	seedRoot: string,
	currentDir: string,
	consumerContentRoot: string,
	written: string[],
	skipped: string[],
	dryRun: boolean,
	seedToConsumerRenames: Record<string, string>
): Promise<void> {
	const entries = await fs.readdir(currentDir, { withFileTypes: true });

	for (const entry of entries) {
		const seedAbsolute = path.join(currentDir, entry.name);
		const seedRelativePath = path.relative(seedRoot, seedAbsolute).split(path.sep).join("/");
		const consumerRelativePath = seedToConsumerRenames[seedRelativePath] ?? seedRelativePath;
		const consumerAbsolute = path.join(consumerContentRoot, consumerRelativePath);

		if (entry.isDirectory()) {
			await walkAndSeed(
				seedRoot,
				seedAbsolute,
				consumerContentRoot,
				written,
				skipped,
				dryRun,
				seedToConsumerRenames
			);
		} else if (entry.isFile()) {
			if (await pathExists(consumerAbsolute)) {
				skipped.push(consumerRelativePath);
			} else {
				if (!dryRun) {
					await ensureDirectory(path.dirname(consumerAbsolute));
					await fs.copyFile(seedAbsolute, consumerAbsolute);
				}
				written.push(consumerRelativePath);
			}
		}
	}
}

/**
 * Checks the consumer's root `AGENTS.md` for the Codex-reach gap adopt leaves
 * open without `--seed-agents-md`. An absent file means PRISM's always-on
 * Tier-1 rules never reach Codex-based agents (Codex auto-loads only
 * `AGENTS.md`). A present file is never edited outside its marker pair. When
 * it carries the pair, adopt's own sync fills the block between them, so
 * the notice says so; without the pair, the notice says how to add it.
 *
 * `CLAUDE.md` gets no notice in either state — adopt never creates or touches
 * it, and Claude-based agents load `.prism/rules/` directly, so there is no
 * gap to surface.
 */
async function collectRootFileNotices(consumerRepoRoot: string): Promise<string[]> {
	const agentsMdPath = path.join(consumerRepoRoot, "AGENTS.md");

	if (!(await pathExists(agentsMdPath))) {
		return [
			`prism adopt: no AGENTS.md found at repo root — PRISM's always-on rules are not reaching Codex-based agents (Codex auto-loads only AGENTS.md). Claude-based agents are unaffected (they load .prism/rules/ directly). prism adopt --seed-agents-md writes one on a repo's first adopt. Once a repo is adopted, create AGENTS.md by hand and follow ${ADOPTING_GUIDE_URL}#when-you-already-have-an-agentsmd.`,
		];
	}

	if (hasTier1BlockMarkers(await fs.readFile(agentsMdPath, "utf8"))) {
		return [
			"prism adopt: existing AGENTS.md carries PRISM's marker lines — the sync fills the block between them with PRISM's always-on rules, and prism update keeps it current.",
		];
	}

	return [
		`prism adopt: existing AGENTS.md left untouched — to give Codex-based agents PRISM's always-on rules, add PRISM's begin and end marker lines to it, then run prism update, which fills the block between them. See ${ADOPTING_GUIDE_URL}#when-you-already-have-an-agentsmd.`,
	];
}

/**
 * Guards against calling `prism:adopt` on a repo that already has a PRISM
 * baseline. If a `.sync-manifest.json` is present, the repo is already in
 * steady-state and the consumer should use `prism update`.
 */
export async function assertConsumerIsEstablished(
	consumerContentRoot: string
): Promise<void> {
	const manifest = await loadSyncManifest(consumerContentRoot);

	if (manifest !== null) {
		throw new Error(
			"prism:adopt: this repo already has a PRISM baseline — run prism update for steady-state."
		);
	}
}

/**
 * Orchestrates the first-contact install: seeds `.prism/` from the install
 * surface, then runs the PRISM-owned file sync (which writes the baseline
 * manifest as a byproduct via `rewriteConsumerManifest`). After this one run
 * the consumer uses `prism update` for all future syncs.
 *
 * Refuses when a `.sync-manifest.json` already exists — that is `prism:update`
 * territory, not `prism:adopt`. The guard lives here (not only in `main()`) so
 * any caller of `runAdopt` gets the safety invariant, not just the CLI path.
 *
 * The git-repo check and config schema validation run before any write —
 * including the seed pass, which happens before `runUpdate` is even called.
 * `runUpdate` re-validates both on its own path too (so a direct `runUpdate`
 * caller is protected), but adopt's seed writes land first in this function's
 * own sequence, so adopt needs its own upfront guard rather than relying on
 * `runUpdate` to catch it later.
 *
 * `dryRun` threads through every write in the sequence — path-definitions
 * provisioning, the seed pass, and the delegated `runUpdate` — so the whole
 * `runAdopt` orchestration can be previewed with nothing written.
 */
export async function runAdopt(options: {
	prismSourceRoot: string;
	consumerRepoRoot: string;
	dryRun?: boolean;
	seedAgentsMd?: boolean;
}): Promise<AdoptSummary> {
	const { prismSourceRoot, consumerRepoRoot, dryRun = false, seedAgentsMd = false } = options;

	const installSeedRoot = path.join(prismSourceRoot, "templates", "install", ".prism");
	const consumerContentRoot = path.join(consumerRepoRoot, ".prism");
	const prismContentRoot = resolvePrismContentRoot(prismSourceRoot);

	const configPath = path.join(consumerRepoRoot, ".ai-skills", "config.json");
	let configExists: boolean;
	try {
		await fs.access(configPath);
		configExists = true;
	} catch {
		configExists = false;
	}

	if (!configExists) {
		throw new Error(
			"prism adopt: no .ai-skills/config.json found. Run 'npx @huntermcgrew/prism init' first to create it, then re-run adopt."
		);
	}

	assertInsideGitRepo(consumerRepoRoot);
	validateConsumerConfigAgainstSchema(consumerRepoRoot, prismSourceRoot);

	await assertConsumerIsEstablished(consumerContentRoot);

	// The prior state the install record keeps is read before anything writes.
	// The scope comes from the merged paths.json the run will use, computed in
	// memory because the file itself is not merged yet.
	const recordScope = dryRun
		? null
		: buildInstallRecordScope(await resolveRunPathDefinitions(prismSourceRoot, consumerRepoRoot, true));
	const scopeBefore = recordScope === null ? null : await listInstallScopePaths(consumerRepoRoot, recordScope);
	const priorHooksPath = readGitHooksState(consumerRepoRoot).scopes;
	const priorPathsJson = await readFileIfExists(path.join(consumerRepoRoot, PATHS_JSON_RELATIVE_PATH));

	const pathDefinitions = await ensureConsumerPathDefinitions(
		prismSourceRoot,
		consumerRepoRoot,
		dryRun
	);

	const seedToConsumerRenames = invertRenames(await loadSeedCurationRenames(prismSourceRoot));
	const seed = await seedConsumerContentRoot(
		installSeedRoot,
		consumerContentRoot,
		dryRun,
		seedToConsumerRenames
	);

	const agentsMdPath = path.join(consumerRepoRoot, "AGENTS.md");
	const agentsMdSeeded = seedAgentsMd && !(await pathExists(agentsMdPath));

	// The seed lands before the sync so the sync's AGENTS.md block refresh, and
	// the Codex doc-limit sizing after it, see the file and fill it in this run.
	if (agentsMdSeeded && !dryRun) {
		await fs.writeFile(agentsMdPath, renderSeededAgentsMd(), "utf8");
	}

	const update = await runUpdate({
		prismRepoRoot: prismSourceRoot,
		consumerRepoRoot,
		prismContentRoot,
		consumerContentRoot,
		dryRun,
	});

	if (dryRun && installSeedRoot === prismContentRoot) {
		predictSeededFilesAsCurrent(update, seed);
	}

	if (recordScope !== null && scopeBefore !== null) {
		await writeInstallRecord(
			consumerRepoRoot,
			await buildAdoptInstallRecord(consumerRepoRoot, recordScope, scopeBefore, {
				update,
				pathDefinitions,
				priorPathsJson,
				gitHooksPath: { local: priorHooksPath.local, worktree: priorHooksPath.worktree },
			})
		);
	}

	const rootFileNotices = agentsMdSeeded ? [] : await collectRootFileNotices(consumerRepoRoot);

	return { pathDefinitions, seed, update, rootFileNotices, agentsMdSeeded };
}

const PATHS_JSON_RELATIVE_PATH = ".ai-skills/definitions/paths.json";

/**
 * Builds the install record from a listing of the scope before and after the
 * run, the sync's own report, and the prior state read up front.
 *
 * A shared file is recorded once: as an edit when a writer changed it, with
 * the edit's `created` flag when the writer brought it into being, and not
 * also as a created file. `AGENTS.md` is the exception, because a seeded file
 * is PRISM's whole and eject removes it rather than reversing its block.
 */
async function buildAdoptInstallRecord(
	repoRoot: string,
	scope: InstallRecordScope,
	before: { files: Set<string>; dirs: Set<string> },
	state: {
		update: RunUpdateSummary;
		pathDefinitions: PathDefinitionsMergeResult;
		priorPathsJson: string | null;
		gitHooksPath: InstallRecord["gitHooksPath"];
	}
): Promise<InstallRecord> {
	const after = await listInstallScopePaths(repoRoot, scope);
	const hashRelative = (relativePath: string): Promise<string> =>
		hashFile(path.join(repoRoot, ...relativePath.split("/")));
	const edits = { ...state.update.edits };
	const replaced: InstallRecord["replaced"] = {};

	for (const replacement of state.update.replacements) {
		replaced[replacement.path] = { backup: replacement.backupPath, hash: await hashRelative(replacement.path) };
	}

	const { pathDefinitions, priorPathsJson } = state;
	if (pathDefinitions.backupPath !== null) {
		replaced[PATHS_JSON_RELATIVE_PATH] = {
			backup: path.relative(repoRoot, pathDefinitions.backupPath).split(path.sep).join("/"),
			hash: await hashRelative(PATHS_JSON_RELATIVE_PATH),
		};
	} else if (priorPathsJson !== null && Object.keys(pathDefinitions.added).length > 0) {
		edits[PATHS_JSON_RELATIVE_PATH] = { kind: "json-keys", added: pathDefinitions.added, prior: priorPathsJson };
	}

	const created: InstallRecord["created"] = {};
	for (const file of [...after.files].sort()) {
		const isEditedSharedFile = edits[file] !== undefined && file !== "AGENTS.md";
		if (before.files.has(file) || isEditedSharedFile || replaced[file] !== undefined) {
			continue;
		}
		created[file] = await hashRelative(file);
	}

	if (created["AGENTS.md"] !== undefined) {
		delete edits["AGENTS.md"];
	}

	return {
		schemaVersion: 1,
		created,
		createdDirs: [...after.dirs].filter((dir) => !before.dirs.has(dir)).sort(),
		replaced,
		edits,
		gitHooksPath: state.gitHooksPath,
	};
}

/**
 * Reclassifies, on a dry run, each file the seed would have written from
 * `written` to `no-op`.
 *
 * A dry run skips the seed, so the file pass finds those paths absent. A real
 * run seeds first from the same directory the file pass reads, so each one is
 * byte-equal to its incoming copy and counts as a no-op. The caller checks
 * that the two roots are the same directory, which is what makes this true.
 */
function predictSeededFilesAsCurrent(update: UpdateSummary, seed: SeedSummary): void {
	const seeded = new Set(seed.written);
	update.outcomes = update.outcomes.map((outcome) =>
		outcome.action === "written" && seeded.has(outcome.relativePath)
			? { ...outcome, action: "no-op" }
			: outcome
	);
}

/**
 * The lines adopt prints about `.ai-skills/definitions/paths.json`: whether it
 * was provisioned or merged, any unparseable file it backed up, and one line
 * per required key the host holds with another value: a string PRISM keeps and
 * uses, or a value PRISM cannot read and replaced, naming the backup.
 */
export function formatPathDefinitionsLines(
	result: PathDefinitionsMergeResult,
	dryRun: boolean
): string[] {
	const prefix = dryRun ? "prism:adopt (dry run)" : "prism:adopt";
	const file = ".ai-skills/definitions/paths.json";
	const lines: string[] = [];
	const backup =
		result.backupPath === null ? null : `${file}${path.basename(result.backupPath).slice("paths.json".length)}`;
	const replacedConflicts = result.conflicts.filter((conflict) => !conflict.kept);

	if (backup !== null && replacedConflicts.length === 0) {
		lines.push(
			`${prefix} ${dryRun ? "would back up" : "backed up"} ${file}, which did not parse as a JSON object, as ${backup} and ${dryRun ? "would provision" : "provisioned"} PRISM's copy.`
		);
	} else if (result.created) {
		lines.push(`${prefix} ${dryRun ? "would provision" : "provisioned"} ${file}.`);
	}

	const addedKeys = Object.keys(result.added);
	if (addedKeys.length > 0) {
		lines.push(
			`${prefix} ${dryRun ? "would add" : "added"} ${addedKeys.length} key(s) PRISM needs to ${file}: ${addedKeys.join(", ")}.`
		);
	}

	for (const conflict of result.conflicts) {
		lines.push(
			conflict.kept
				? `${prefix} ${file} keeps your ${conflict.key} ("${conflict.hostValue}"), so PRISM uses ${conflict.hostValue} instead of its default ${conflict.prismValue}.`
				: `${prefix} ${dryRun ? "would replace" : "replaced"} your ${conflict.key} (${conflict.hostValue}), which is not a value PRISM can read, with its default ${conflict.prismValue}. Your file ${dryRun ? "would be" : "is"} backed up as ${backup}.`
		);
	}

	return lines;
}

export async function runAdoptCli(): Promise<void> {
	const argv = process.argv.slice(2);
	const consumerRepoRoot = resolveConsumerRoot({
		explicitConsumer: parseConsumerFlag(argv),
		cwd: process.cwd(),
		selfPrismRoot: resolveSelfPrismSource(),
	});
	const prismRepoRoot = resolvePrismSource(argv, consumerRepoRoot);

	if (prismRepoRoot === null) {
		throw new Error(
			"prism:adopt needs a PRISM source. Pass --prism-source <path-to-prism-repo>, " +
				'or add a "prismSource" field to .ai-skills/config.json pointing at your ' +
				"local PRISM checkout."
		);
	}

	const dryRun = parseDryRunFlag(argv);
	const seedAgentsMd = parseSeedAgentsMdFlag(argv);

	// The manifest-exists guard lives in runAdopt so every caller is protected,
	// not just this CLI path. runAdoptCli relies on runAdopt's guard.
	const summary = await runAdopt({
		prismSourceRoot: prismRepoRoot,
		consumerRepoRoot,
		dryRun,
		seedAgentsMd,
	});

	reportSummary(summary, dryRun);
}

function reportSummary(summary: AdoptSummary, dryRun = false): void {
	const { pathDefinitions, seed, update, rootFileNotices, agentsMdSeeded } = summary;
	const prefix = dryRun ? "prism:adopt (dry run)" : "prism:adopt";

	for (const line of formatPathDefinitionsLines(pathDefinitions, dryRun)) {
		console.log(line);
	}

	if (seed.written.length > 0) {
		console.log(
			dryRun
				? `${prefix} would seed ${seed.written.length} file(s) from install surface.`
				: `${prefix} seeded ${seed.written.length} file(s) from install surface.`
		);
	}

	if (seed.skipped.length > 0) {
		console.log(
			`${prefix} skipped ${seed.skipped.length} existing file(s) during seed.`
		);
	}

	const counts = update.outcomes.reduce<Record<string, number>>(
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
			? `${prefix} sync would apply ${parts || "no changes"}.`
			: `${prefix} sync complete — ${parts || "no changes"}.`
	);

	const deltaLine = formatVersionDeltaLine(update.versionDelta);
	if (deltaLine !== null) {
		console.log(deltaLine);
	}

	if (update.backups.length > 0) {
		console.log(
			dryRun
				? `Would preserve ${update.backups.length} diverged file(s) as .bak:`
				: `Preserved ${update.backups.length} diverged file(s) as .bak:`
		);
		for (const backup of update.backups) {
			console.log(`  ${backup}`);
		}
	}

	for (const line of formatConfigFillLines(update.configFill.added, "prism:adopt", dryRun)) {
		console.log(line);
	}

	for (const notice of rootFileNotices) {
		console.log(notice);
	}

	if (agentsMdSeeded) {
		console.log(
			dryRun
				? `${prefix} would seed a minimal AGENTS.md and fill its Tier-1 rules block — prism update keeps it current.`
				: `${prefix} seeded a minimal AGENTS.md and filled its Tier-1 rules block — prism update keeps it current.`
		);
	}
}

if (isDirectCliEntry("adopt")) {
	runAdoptCli().catch((error: unknown) => {
		console.error(error instanceof Error ? error.message : String(error));
		process.exit(1);
	});
}
