#!/usr/bin/env -S npx tsx
/**
 * `prism doctor` — reports install health for a consumer repo in one pass.
 *
 * A bad `.ai-skills/config.json` field, a target that isn't a git repo, or a
 * `.prism/` tree that's drifted from its recorded sync manifest currently
 * surfaces late and far from the cause — the first visible symptom is often an
 * opaque leftover-token build failure pointing at rendered platform output.
 * `doctor` runs the same checks `adopt`/`update` run before writing, plus a
 * sync-state and version report, and prints every finding in one pass instead
 * of failing fast on the first problem.
 *
 * Two exported entry points, matching the `init.ts` / `update.ts` shape:
 * - `runDoctor` — the testable core. Takes a resolved consumer root and PRISM
 *   source root, returns a `DoctorReport`. No process.exit, no console output.
 * - `runDoctorCli` — the CLI wrapper. Resolves roots from argv, calls
 *   `runDoctor`, prints the report, and sets the process exit code.
 *
 * Unlike `adopt`/`update`, `doctor` never writes to disk and never throws on a
 * bad finding — throwing would stop at the first problem, defeating the point
 * of a single command that reports everything wrong at once. Each check is
 * independently wrapped so one failure doesn't prevent the others from running.
 */
import fs from "node:fs/promises";
import path from "node:path";

import { measureLeadSectionEnds } from "./agents-md-block";
import { COPIED_CONTENT_AREAS } from "./build";
import {
	CODEX_CONFIG_RELATIVE_PATH,
	CODEX_DEFAULT_PROJECT_DOC_MAX_BYTES,
	computeProjectDocMaxBytes,
	readLimitInForce,
	readProjectDocMaxBytes,
} from "./codex-project-doc";
import { GENERATED_MARKDOWN_HEADER_LINE, type RolesDefinitions } from "./generate-skills";
import { checkIsPrismSkillId } from "./ownership";
import { validateConsumerConfigAgainstSchema } from "./lib/config-schema-validate";
import { deriveOptedIn, resolveHosts, type HostName } from "./lib/hosts";
import {
	classifyHooksPath,
	describeForeignHooks,
	isRunnableShim,
	readGitHooksState,
} from "./hooks/git-hooks/install.mjs";
import { listManifestRoutes } from "./hooks/lib/match.mjs";
import { findBraceGlobKeys, findCatchAllKeys } from "./lib/manifest-routes";
import { assertInsideGitRepo, parseConsumerFlag, resolveConsumerRoot } from "./lib/consumer-root";
import { isDirectCliEntry } from "./lib/cli-entry";
import { classifyPath } from "./ownership";
import { parseRuleLoad } from "./rule-load";
import { loadSeedCurationRenames } from "./lib/seed-curation";
import {
	HOOK_RUNTIME_MARKER,
	OVERLAY_SUBPATH,
	PRISM_CODEX_HOOK_COMMAND_PATTERN,
	PRISM_HOOK_COMMAND_PATTERN,
	REVIEW_MD_MARKER_PREFIX,
	REVIEW_MD_UNMARKED_WARNING,
	resolveConsumerSkillTargetRoots,
	resolvePrismSource,
	resolveSelfPrismSource,
} from "./update";
import { loadSyncManifest, SYNC_MANIFEST_FILENAME, type SyncManifest } from "./sync-manifest";
import { readInstallRecord } from "./install-record";
import {
	buildPlatformDirs,
	GENERATED_HEADER_LINE,
	hashFile,
	listDirectories,
	loadPathDefinitions,
	MANAGED_MARKER,
	type PathDefinitions,
	pathExists,
	readFileIfExists,
} from "./utils";

const NPM_REGISTRY_URL = "https://registry.npmjs.org/@huntermcgrew/prism";
const NPM_FETCH_TIMEOUT_MS = 3000;

/** The push-gate warning text, shared so the commands warning can tell when it already fired. */
const PUSH_GATE_EMPTY_MESSAGE =
	"hooks.pushVerification is on but commands.lint and commands.format are both unset — the push gate can never deny.";

/** A single named health finding. `check` identifies which section produced it. */
export interface DoctorFinding {
	check:
		| "config"
		| "git-repo"
		| "sync-manifest"
		| "seed-delivery"
		| "version"
		| "rule-load"
		| "architect-route"
		| "hook-registration"
		| "host-output"
		| "codex-doc-limit"
		| "review-md"
		| "projected-roster";
	severity: "error" | "warning" | "info";
	message: string;
}

export interface SyncStateReport {
	/** `null` when no `.sync-manifest.json` exists — a pre-adopt or pre-manifest install. */
	manifest: {
		prismOwnedCount: number;
		consumerOwnedCount: number;
		divergedFiles: Array<{ relativePath: string; backups: string[] }>;
		missingFiles: string[];
	} | null;
}

export interface VersionReport {
	installed: string;
	/** `null` when the npm lookup could not complete — network, timeout, 404, or unpublished. */
	latest: string | null;
	/** True when both versions parse and the installed one is genuinely older. */
	outOfDate: boolean;
}

export interface DoctorReport {
	findings: DoctorFinding[];
	syncState: SyncStateReport;
	version: VersionReport;
	/** True when `findings` contains no `error`-severity entry. */
	healthy: boolean;
}

/**
 * Resolves the PRISM source root the same way `resolvePrismSource` does, but
 * never throws. `resolvePrismSource` falls through to `loadConfig` when no
 * `--prism-source` flag is passed, and `loadConfig` throws synchronously on a
 * missing `.ai-skills/config.json`, invalid JSON, a missing required
 * top-level key, or a non-string `org`/`project`/`ticketPrefix` — exactly the
 * bad-install states `doctor` exists to diagnose. A throw here previously
 * propagated out of `runDoctorCli` before any of `runDoctor`'s own
 * try/catch-wrapped checks ran, defeating the "report everything in one pass"
 * contract for that entire class of bad config.
 *
 * On failure, falls back to `resolveSelfPrismSource()` so `checkConfigSchema`
 * and `checkVersion` still have a real schema and `package.json` to read —
 * the resolution failure itself becomes a `config` finding, and the other
 * checks proceed against the caller's own PRISM installation instead of the
 * (broken) consumer-configured one.
 */
export function resolvePrismSourceOrFinding(
	argv: string[],
	consumerRepoRoot: string
): { prismSourceRoot: string; finding: DoctorFinding | null } {
	try {
		const resolved = resolvePrismSource(argv, consumerRepoRoot);

		if (resolved !== null) {
			return { prismSourceRoot: resolved, finding: null };
		}
	} catch (error) {
		return {
			prismSourceRoot: resolveSelfPrismSource(),
			finding: {
				check: "config",
				severity: "error",
				message: error instanceof Error ? error.message : String(error),
			},
		};
	}

	return {
		prismSourceRoot: resolveSelfPrismSource(),
		finding: {
			check: "config",
			severity: "error",
			message:
				"prism doctor needs a PRISM source. Pass --prism-source <path-to-prism-repo>, " +
				'or add a "prismSource" field to .ai-skills/config.json pointing at your ' +
				"local PRISM checkout.",
		},
	};
}

/**
 * Validates `.ai-skills/config.json` against `config.schema.json`, reusing
 * L376's schema validator. Catches rather than lets the error propagate — a
 * single bad field should be one finding among several, not a thrown
 * exception that stops every other check from running.
 */
async function checkConfigSchema(
	consumerRepoRoot: string,
	prismSourceRoot: string
): Promise<DoctorFinding[]> {
	try {
		validateConsumerConfigAgainstSchema(consumerRepoRoot, prismSourceRoot);

		return [];
	} catch (error) {
		return [
			{
				check: "config",
				severity: "error",
				message: error instanceof Error ? error.message : String(error),
			},
		];
	}
}

/**
 * Confirms the target is inside a git repository, reusing L376's guard.
 * Catches rather than lets the error propagate, for the same reason as
 * `checkConfigSchema`.
 */
function checkGitRepo(consumerRepoRoot: string): DoctorFinding[] {
	try {
		assertInsideGitRepo(consumerRepoRoot);

		return [];
	} catch (error) {
		return [
			{
				check: "git-repo",
				severity: "error",
				message: error instanceof Error ? error.message : String(error),
			},
		];
	}
}

/**
 * Reports a consumer `.prism/` missing a file `seed-curation.json` renames on
 * the seed side (`architect/manifest.json`, `SPEC.md`). A repo adopted before
 * `prism adopt`/`prism update` learned to invert that rename copied the seed
 * file verbatim under its seed name — the consumer has
 * `architect/manifest.stub.json` or `SPEC.md.tmpl` on disk and never got the
 * file it was told it had. `prism adopt` refuses to re-run on an established
 * repo (`assertConsumerIsEstablished`), and `architect/manifest.json` is
 * consumer-owned so `prism update` never writes it either — this check is the
 * only path that surfaces the `architect/manifest.json` gap for an
 * already-adopted repo. `SPEC.md` is prism-owned, so a stale `SPEC.md.tmpl`
 * self-clears on the next `prism update`; this check still flags it in the
 * meantime so the gap doesn't sit silent until then.
 *
 * Never writes — `doctor` reports, it doesn't repair (see file header). When
 * the stray seed-named copy is still on disk, the remedy is a plain rename;
 * when even that's gone, the remedy points at the seed's own copy in the
 * PRISM source.
 *
 * `runDoctor` only calls this once `checkSyncManifest` confirms a sync
 * manifest exists — a consumer with no manifest has never run `prism adopt`
 * and has no renamed file to be missing yet, so there is nothing this check
 * should report for it (mirrors `checkSyncManifest`'s own null-manifest
 * gate).
 */
async function checkSeedDelivery(
	consumerContentRoot: string,
	prismSourceRoot: string
): Promise<DoctorFinding[]> {
	let renames: Record<string, string>;
	try {
		renames = await loadSeedCurationRenames(prismSourceRoot);
	} catch (error) {
		return [
			{
				check: "seed-delivery",
				severity: "warning",
				message: `Could not check renamed seed files: ${error instanceof Error ? error.message : String(error)}`,
			},
		];
	}

	const findings: DoctorFinding[] = [];

	for (const [canonicalPath, seedPath] of Object.entries(renames)) {
		if (await pathExists(path.join(consumerContentRoot, canonicalPath))) {
			continue;
		}

		const staleSeedAbsolute = path.join(consumerContentRoot, seedPath);
		if (await pathExists(staleSeedAbsolute)) {
			findings.push({
				check: "seed-delivery",
				severity: "error",
				message: `.prism/${canonicalPath} is missing — this repo adopted before prism:adopt inverted seed renames. Repair: mv .prism/${seedPath} .prism/${canonicalPath}.`,
			});
			continue;
		}

		findings.push({
			check: "seed-delivery",
			severity: "error",
			message: `.prism/${canonicalPath} is missing and no seed copy (.prism/${seedPath}) was found either. Copy it from ${path.join(prismSourceRoot, "templates", "install", ".prism", seedPath)} as .prism/${canonicalPath}, then re-run npx @huntermcgrew/prism update.`,
		});
	}

	return findings;
}

/**
 * Resolves every `.bak` / `.bak.N` sibling that already exists next to
 * `absolutePath`, matching the naming scheme `update.ts`'s `resolveBackupPath`
 * writes to (`<file>.bak`, then `<file>.bak.1`, `<file>.bak.2`, …).
 */
async function findBackupSiblings(absolutePath: string): Promise<string[]> {
	const siblings: string[] = [];

	const base = `${absolutePath}.bak`;
	if (await pathExists(base)) {
		siblings.push(base);
	}

	let suffix = 1;
	while (await pathExists(`${base}.${suffix}`)) {
		siblings.push(`${base}.${suffix}`);
		suffix += 1;
	}

	return siblings;
}

/**
 * Reports sync state from `.prism/.sync-manifest.json`: how many recorded
 * files are PRISM-owned vs consumer-owned per `classifyPath`, which
 * PRISM-owned files have diverged from their recorded hash (paired with any
 * `.bak` siblings already on disk), and which recorded PRISM-owned files are
 * missing entirely.
 *
 * Returns `manifest: null` when no manifest exists — a pre-adopt repo, or one
 * that predates the manifest — which `runDoctor` turns into an informational
 * finding rather than an error, since a fresh `prism adopt` target legitimately
 * has none yet.
 */
async function checkSyncManifest(consumerContentRoot: string): Promise<{
	findings: DoctorFinding[];
	syncState: SyncStateReport;
}> {
	const manifest: SyncManifest | null = await loadSyncManifest(consumerContentRoot);

	if (manifest === null) {
		return {
			findings: [
				{
					check: "sync-manifest",
					severity: "info",
					message: `No ${SYNC_MANIFEST_FILENAME} found — this repo has not run \`prism adopt\` yet, or predates the sync manifest.`,
				},
			],
			syncState: { manifest: null },
		};
	}

	let prismOwnedCount = 0;
	let consumerOwnedCount = 0;
	const divergedFiles: Array<{ relativePath: string; backups: string[] }> = [];
	const missingFiles: string[] = [];

	for (const [relativePath, entry] of Object.entries(manifest.files)) {
		const ownership = classifyPath(relativePath);
		if (ownership === "consumer") {
			consumerOwnedCount += 1;
			continue;
		}
		if (ownership !== "prism") {
			continue;
		}

		prismOwnedCount += 1;

		const absolutePath = path.join(consumerContentRoot, relativePath);
		if (!(await pathExists(absolutePath))) {
			missingFiles.push(relativePath);
			continue;
		}

		const currentHash = await hashFile(absolutePath);
		if (currentHash !== entry.contentHash) {
			divergedFiles.push({
				relativePath,
				backups: await findBackupSiblings(absolutePath),
			});
		}
	}

	const findings: DoctorFinding[] = [];
	if (missingFiles.length > 0) {
		findings.push({
			check: "sync-manifest",
			severity: "error",
			message: `${missingFiles.length} PRISM-owned file(s) recorded in the manifest are missing on disk: ${missingFiles.join(", ")}`,
		});
	}
	if (divergedFiles.length > 0) {
		findings.push({
			check: "sync-manifest",
			severity: "warning",
			message: `${divergedFiles.length} PRISM-owned file(s) have diverged from the recorded PRISM base: ${divergedFiles.map((f) => f.relativePath).join(", ")}`,
		});
	}

	return {
		findings,
		syncState: {
			manifest: { prismOwnedCount, consumerOwnedCount, divergedFiles, missingFiles },
		},
	};
}

/**
 * Reports every rule under one rules directory missing a valid `load:`
 * declaration. Reuses `parseRuleLoad`'s `"warn"` mode — the returned warning
 * already carries the file name and the one-line remedy, so `doctor` nags on
 * every run until the rule declares `load:`, matching the ratified
 * legacy-rule default (`prism update`/`doctor` degrade the rule to the
 * pre-`load:` discriminator — `paths:` present stays path-scoped, absent
 * falls back to always-on — rather than excluding it, but they no longer do
 * so silently). Returns no findings when `rulesDir` is absent.
 *
 * `fileLabelPrefix` is threaded straight into `parseRuleLoad`'s `fileLabel`,
 * so `checkRuleLoadDeclarations` can call this once per rules directory
 * (base, then overlay) and still produce a warning that names which one a
 * finding came from.
 */
async function checkRulesDirLoadDeclarations(
	rulesDir: string,
	fileLabelPrefix: string
): Promise<DoctorFinding[]> {
	if (!(await pathExists(rulesDir))) {
		return [];
	}

	const entries = await fs.readdir(rulesDir);
	const findings: DoctorFinding[] = [];

	for (const name of entries.filter((e) => e.endsWith(".md")).sort()) {
		const content = await readFileIfExists(path.join(rulesDir, name));
		if (content === null) {
			continue;
		}

		const { warning } = parseRuleLoad(content, `${fileLabelPrefix}${name}`, "warn");
		if (warning !== null) {
			findings.push({ check: "rule-load", severity: "warning", message: warning });
		}
	}

	return findings;
}

/**
 * Reports every consumer rule missing a valid `load:` declaration, across
 * both `.prism/rules/` and the `.prism/custom/` overlay. The overlay is
 * entirely consumer-authored, so it holds the real population of legacy
 * rules that predate this mechanism — checking only the base directory would
 * leave `doctor` silent on exactly the rules most likely to need the nag.
 * Overlay findings are labeled `custom/<name>` (via `OVERLAY_SUBPATH`,
 * shared with `update.ts`'s `scanConsumerRuleLoad` so the two never diverge
 * on the overlay path) so a finding never reads ambiguously against a
 * same-named base rule.
 */
async function checkRuleLoadDeclarations(
	consumerContentRoot: string
): Promise<DoctorFinding[]> {
	const rulesDir = path.join(consumerContentRoot, "rules");
	const overlayRulesDir = path.join(consumerContentRoot, OVERLAY_SUBPATH, "rules");

	return [
		...(await checkRulesDirLoadDeclarations(rulesDir, "")),
		...(await checkRulesDirLoadDeclarations(overlayRulesDir, `${OVERLAY_SUBPATH}/`)),
	];
}

/**
 * Lists every `.md` file under `dir`, as paths relative to `dir` with `/`
 * separators.
 *
 * The `.md` filter is also what keeps the routing tables themselves out of the
 * orphan scan — `manifest.json` and `manifest.base.json` are routing tables,
 * not routable documents, and neither is Markdown.
 */
async function listMarkdownFilesRelative(dir: string): Promise<string[]> {
	const found: string[] = [];

	async function walk(current: string, prefix: string): Promise<void> {
		const entries = await fs.readdir(current, { withFileTypes: true });

		for (const entry of entries) {
			const relative = prefix === "" ? entry.name : `${prefix}/${entry.name}`;

			if (entry.isDirectory()) {
				await walk(path.join(current, entry.name), relative);
				continue;
			}

			if (entry.name.endsWith(".md")) {
				found.push(relative);
			}
		}
	}

	await walk(dir, "");

	return found.sort();
}

/**
 * The toolkit's base routing table, relative to `.prism/architect/`.
 *
 * An install receives two routing tables, and a doc named by either one is
 * reachable. Reading only `manifest.json` would report every doc the base
 * table routes as an orphan, and would also let a dead base route pass — the
 * same split that made `ship-closure` miss a routing surface.
 */
const TOOLKIT_BASE_MANIFEST_RELATIVE = "_toolkit/manifest.base.json";

/** Collects every doc path a manifest routes to, flattening single-string and array values. */
function collectRoutedDocs(manifest: Record<string, unknown>): Set<string> {
	const routed = new Set<string>();

	for (const [, value] of listManifestRoutes(manifest)) {
		for (const doc of Array.isArray(value) ? value : [value]) {
			if (typeof doc === "string") {
				routed.add(doc);
			}
		}
	}

	return routed;
}

/**
 * The structural faults in one manifest's route keys — a route anchored to
 * nothing, or one written with a brace glob that compiles to a literal.
 *
 * `error`, not `warning`, because an unanchored route matches every path in
 * the repo and so makes the write-time deny gate unconditional rather than
 * scoped: every edit in the tree is denied until its docs are read.
 * `pnpm prism:check` rejects both faults, but that gate is a development
 * script and never runs in a consumer's repo, where the manifest is the
 * consumer's own file to edit.
 */
function findStructuralRouteFaults(
	relativePath: string,
	manifest: Record<string, unknown>
): DoctorFinding[] {
	return [...findCatchAllKeys(manifest), ...findBraceGlobKeys(manifest)].map(
		(message) => ({
			check: "architect-route" as const,
			severity: "error" as const,
			message: `${relativePath}: ${message}`,
		})
	);
}

/**
 * Reports both halves of architect-route integrity: docs on disk that no
 * manifest route names (orphans), and routes naming a doc that is not on disk
 * (dead routes). It also warns on a doc the live manifest routes that holds
 * only headings and comments, because the write gate holds an edit until a
 * routed doc is read and such a doc gives the reader nothing.
 *
 * The two directions together are what replaces per-doc frontmatter as the
 * route-integrity mechanism. Without the orphan half, a doc can be authored
 * and never routed, so nothing ever loads it; without the dead-route half,
 * adding a route at authoring time is aspirational rather than verifiable —
 * a typo'd route reads as healthy.
 *
 * "Routed" means named by either shipped table — `manifest.json` or the
 * toolkit's `_toolkit/manifest.base.json` — so both directions agree with
 * `ship-closure`, which seeds its roots from the same pair.
 *
 * Returns no findings when the architect tree or its manifest is absent.
 * `checkSeedDelivery` already reports a missing `architect/manifest.json`
 * with the remedy attached, so reporting it here too would double-count one
 * problem.
 */
async function checkArchitectRoutes(consumerContentRoot: string): Promise<DoctorFinding[]> {
	const architectDir = path.join(consumerContentRoot, "architect");
	const manifestPath = path.join(architectDir, "manifest.json");

	if (!(await pathExists(architectDir)) || !(await pathExists(manifestPath))) {
		return [];
	}

	let manifest: Record<string, unknown>;
	try {
		manifest = JSON.parse(await fs.readFile(manifestPath, "utf8")) as Record<string, unknown>;
	} catch (error) {
		return [
			{
				check: "architect-route",
				severity: "error",
				message: `.prism/architect/manifest.json is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
			},
		];
	}

	const routed = collectRoutedDocs(manifest);
	const structural: DoctorFinding[] = findStructuralRouteFaults(
		".prism/architect/manifest.json",
		manifest
	);

	const baseRaw = await readFileIfExists(path.join(architectDir, TOOLKIT_BASE_MANIFEST_RELATIVE));
	if (baseRaw !== null) {
		let base: Record<string, unknown>;
		try {
			base = JSON.parse(baseRaw) as Record<string, unknown>;
		} catch (error) {
			return [
				{
					check: "architect-route",
					severity: "error",
					message: `.prism/architect/${TOOLKIT_BASE_MANIFEST_RELATIVE} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
				},
			];
		}

		for (const doc of collectRoutedDocs(base)) {
			routed.add(doc);
		}

		structural.push(
			...findStructuralRouteFaults(
				`.prism/architect/${TOOLKIT_BASE_MANIFEST_RELATIVE}`,
				base
			)
		);
	}

	const onDisk = await listMarkdownFilesRelative(architectDir);
	const onDiskSet = new Set(onDisk);

	const findings: DoctorFinding[] = [...structural];

	const orphans = onDisk.filter((doc) => !routed.has(doc));
	if (orphans.length > 0) {
		findings.push({
			check: "architect-route",
			severity: "warning",
			message: `${orphans.length} architect doc(s) on disk are named by no manifest route, so nothing loads them: ${orphans.join(", ")}`,
		});
	}

	const deadRoutes = [...routed].filter((doc) => !onDiskSet.has(doc)).sort();
	if (deadRoutes.length > 0) {
		findings.push({
			check: "architect-route",
			severity: "warning",
			message: `${deadRoutes.length} manifest route(s) name an architect doc that is not on disk: ${deadRoutes.join(", ")}`,
		});
	}

	for (const doc of [...collectRoutedDocs(manifest)].sort()) {
		if (!onDiskSet.has(doc)) {
			continue;
		}

		const withoutComments = (await fs.readFile(path.join(architectDir, doc), "utf8")).replace(
			/<!--[\s\S]*?-->/g,
			""
		);
		const holdsOnlyHeadings = withoutComments
			.split("\n")
			.every((line) => line.trim() === "" || line.trim().startsWith("#"));

		if (holdsOnlyHeadings) {
			findings.push({
				check: "architect-route",
				severity: "warning",
				message: `.prism/architect/${doc} is routed but holds no content besides headings and comments — write the doc or remove its route, because the write gate holds an edit until it is read.`,
			});
		}
	}

	return findings;
}

/**
 * Matches any `hook.mjs`, `git-gates.mjs`, `approve-guard.mjs`, `secrets-gate.mjs`, `commit-gate.mjs`, `brief-gate.mjs`, or `reconcile-gate.mjs` path inside a parsed hook command string.
 *
 * reconcile-gate stays as a retired entry point, so doctor reports a leftover registration whose file is gone.
 */
export const HOOK_COMMAND_PATH_RE =/(\S*(?:hook|git-gates|approve-guard|secrets-gate|commit-gate|brief-gate|reconcile-gate)\.mjs)/g;

/**
 * Resolves one hook path as written in a hook command string to an absolute
 * path. Strips the `$CLAUDE_PROJECT_DIR` prefix, which expands to the repo
 * root, and the quotes that wrap a path with spaces.
 *
 * The command arrives from `JSON.parse`, so its escapes are already resolved
 * and only surrounding quotes remain. A bare backslash survives: it is a
 * Windows path separator, and stripping those collapsed such a registration
 * into one token that could never match a file on disk.
 */
function resolveHookCommandPath(rawPath: string, consumerRepoRoot: string): string {
	const unquoted = rawPath.replace(/["']/g, "");
	const withoutProjectDir = unquoted
		.replace(/^\$\{?CLAUDE_PROJECT_DIR\}?\//, "")
		.replace(/^\$\{?CLAUDE_PROJECT_DIR\}?/, "");

	return path.resolve(consumerRepoRoot, withoutProjectDir);
}

/**
 * Collects every `command` string under a parsed `settings.json`'s `hooks`
 * block, across every event and every matcher group.
 *
 * Walking the parsed shape rather than scanning the file text keeps a hook
 * path that appears in some unrelated string field out of the count, and
 * leaves the escape handling to the parser.
 */
function collectHookCommands(settings: Record<string, unknown>): string[] {
	const hooks = settings.hooks;
	if (typeof hooks !== "object" || hooks === null) {
		return [];
	}

	const commands: string[] = [];

	for (const matchers of Object.values(hooks as Record<string, unknown>)) {
		for (const matcher of Array.isArray(matchers) ? matchers : []) {
			const entries = (matcher as { hooks?: unknown })?.hooks;

			for (const entry of Array.isArray(entries) ? entries : []) {
				const command = (entry as { command?: unknown })?.command;

				if (typeof command === "string") {
					commands.push(command);
				}
			}
		}
	}

	return commands;
}

/**
 * Reads the consumer's config for the fields `doctor` branches on, degrading
 * to `null` on any failure. A config that cannot be read or parsed already
 * produces its own `config` finding, and `doctor` never throws — so the
 * host-mix branch falls back to `resolveHosts`'s all-hosts default rather
 * than turning one bad field into a missing check.
 */
async function readConsumerConfigSafely(
	consumerRepoRoot: string
): Promise<{
	hosts?: unknown;
	hooks?: unknown;
	commands?: unknown;
	gitHooks?: unknown;
} | null> {
	const configPath = path.join(consumerRepoRoot, ".ai-skills", "config.json");
	const raw = await readFileIfExists(configPath);
	if (raw === null) {
		return null;
	}

	try {
		return JSON.parse(raw) as {
			hosts?: unknown;
			hooks?: unknown;
			commands?: unknown;
			gitHooks?: unknown;
		};
	} catch {
		return null;
	}
}

/** A config field that is a non-empty string, or `unset` — how the git-gates info line renders a command slot. */
function describeCommandSlot(commands: unknown, slot: string): string {
	const value =
		typeof commands === "object" && commands !== null
			? (commands as Record<string, unknown>)[slot]
			: undefined;

	return typeof value === "string" && value.trim().length > 0 ? value : "unset";
}

/**
 * The git-gates findings for a consumer whose `hosts` includes `claude`: one
 * `info` line saying whether the gates are on, and a `warning` when the push
 * gate is on with nothing to run. The gates ride the same delivery as the
 * write gate, so their state is worth a line wherever the write gate's is.
 */
function describeGitGates(
	config: { hooks?: unknown; commands?: unknown } | null
): DoctorFinding[] {
	const hooks =
		typeof config?.hooks === "object" && config.hooks !== null
			? (config.hooks as Record<string, unknown>)
			: null;

	if (hooks === null) {
		return [
			{
				check: "hook-registration",
				severity: "info",
				message:
					"Git gates are delivered and off — add a hooks block to .ai-skills/config.json (commitCleanupPass, pushVerification) to enable them.",
			},
		];
	}

	const lint = describeCommandSlot(config?.commands, "lint");
	const format = describeCommandSlot(config?.commands, "format");
	const findings: DoctorFinding[] = [
		{
			check: "hook-registration",
			severity: "info",
			message: `Git gates: commit cleanup pass ${hooks.commitCleanupPass === true ? "on" : "off"}, push verification ${hooks.pushVerification === true ? "on" : "off"} (lint: ${lint}, format: ${format}).`,
		},
	];

	if (hooks.pushVerification === true && lint === "unset" && format === "unset") {
		findings.push({
			check: "hook-registration",
			severity: "warning",
			message: PUSH_GATE_EMPTY_MESSAGE,
		});
	}

	return findings;
}

/**
 * Warns when `.ai-skills/config.json` sets no `commands` slot, because the
 * verify stage then records every check as not configured.
 *
 * Silent when the config is absent or doesn't parse, since the schema check
 * already reports that, and when the push-gate warning already fired, so one
 * cause gets one warning. Reuses the `config` check id so the exported
 * `DoctorFinding` union does not widen.
 */
async function checkCommandsConfigured(
	consumerRepoRoot: string,
	findings: readonly DoctorFinding[]
): Promise<DoctorFinding[]> {
	const config = await readConsumerConfigSafely(consumerRepoRoot);
	if (config === null || typeof config !== "object" || Array.isArray(config)) {
		return [];
	}

	if (findings.some((f) => f.message === PUSH_GATE_EMPTY_MESSAGE)) {
		return [];
	}

	// The config fill writes `commands.patterns` into every install, and it checks
	// nothing until the team writes a registry, so it never counts as a set slot.
	const commands =
		typeof config.commands === "object" && config.commands !== null
			? Object.entries(config.commands as Record<string, unknown>)
					.filter(([slot]) => slot !== "patterns")
					.map(([, value]) => value)
			: [];
	if (commands.some((value) => typeof value === "string" && value.trim().length > 0)) {
		return [];
	}

	return [
		{
			check: "config",
			severity: "warning",
			message:
				"no commands slot is set in .ai-skills/config.json — the verify stage will check nothing. Set commands.typecheck, test, lint, format, or build.",
		},
	];
}

/**
 * Reports whether PRISM's git hooks are active in this clone.
 *
 * Silent unless the repo carries PRISM's own `.githooks/pre-commit` (marked
 * with `HOOK_RUNTIME_MARKER`): a repo not yet adopted, a Cursor-only consumer,
 * and a consumer whose own `.githooks` holds only their hooks have nothing of
 * PRISM's to be installed. Another hooks setup the installer would leave alone
 * (`describeForeignHooks`, the same search the installer runs) is `info`,
 * because the repo is set up correctly in its own way. "Delivered but not
 * installed" and a marked shim without its executable bit are `warning`s,
 * which leave `healthy` true. Reuses the `hook-registration` check id so the
 * exported `DoctorFinding` union does not widen.
 */
async function checkGitHooks(consumerRepoRoot: string): Promise<DoctorFinding[]> {
	const shim = await readFileIfExists(path.join(consumerRepoRoot, ".githooks", "pre-commit"));
	if (shim === null || !shim.includes(HOOK_RUNTIME_MARKER)) {
		return [];
	}

	const config = await readConsumerConfigSafely(consumerRepoRoot);
	const gitHooks =
		typeof config?.gitHooks === "object" && config.gitHooks !== null
			? (config.gitHooks as Record<string, unknown>)
			: {};
	const commandsUnset =
		describeCommandSlot(gitHooks.preCommit, "command") === "unset" &&
		describeCommandSlot(gitHooks.prePush, "command") === "unset";
	const unsetNote = commandsUnset
		? " gitHooks.preCommit.command and gitHooks.prePush.command are unset in .ai-skills/config.json, so the hooks skip until you set them."
		: "";

	const state = readGitHooksState(consumerRepoRoot);
	if (classifyHooksPath(state.effective, consumerRepoRoot) !== "ours") {
		const foreignHooks = describeForeignHooks(consumerRepoRoot, state.scopes);
		if (foreignHooks !== null) {
			return [
				{
					check: "hook-registration",
					severity: "info",
					message: `PRISM's git hooks are not active: ${foreignHooks}. Compose them with your hooks by hand.`,
				},
			];
		}

		return [
			{
				check: "hook-registration",
				severity: "warning",
				message: `PRISM's git hooks are delivered but not installed in this clone. Run npx @huntermcgrew/prism hooks install, or node .claude/hooks/git-hooks/install.mjs.${unsetNote}`,
			},
		];
	}

	const notExecutable: string[] = [];
	for (const name of ["pre-commit", "pre-push"]) {
		const shimPath = path.join(consumerRepoRoot, ".githooks", name);
		const contents = await readFileIfExists(shimPath);
		if (contents !== null && contents.includes(HOOK_RUNTIME_MARKER) && !isRunnableShim(shimPath)) {
			notExecutable.push(`.githooks/${name}`);
		}
	}

	if (notExecutable.length > 0) {
		const files = notExecutable.join(" ");

		return [
			{
				check: "hook-registration",
				severity: "warning",
				message: `Git hooks are installed, but git skips a hook file without the executable bit: ${files}. Run npx @huntermcgrew/prism update to restore it, or chmod +x ${files}.`,
			},
		];
	}

	return [
		{
			check: "hook-registration",
			severity: "info",
			message: `Git hooks are installed (core.hooksPath → .githooks).${unsetNote}`,
		},
	];
}

/**
 * The hook entry points both hosts register, each with what goes inert when
 * its registration is missing. `hook.mjs` and `git-gates.mjs` stay outside the
 * list because their findings differ per host.
 */
const GATE_ENTRY_POINTS = [
	{ file: "approve-guard.mjs", disables: "chat approval and the approval guard are" },
	{ file: "secrets-gate.mjs", disables: "the secrets gate is" },
	{ file: "commit-gate.mjs", disables: "the commit gate is" },
	{ file: "brief-gate.mjs", disables: "the brief gate is" },
] as const;

/**
 * Reports a hook runtime that is present but unregistered, and a registration
 * that points at a file which is not there — the dead-registration half runs
 * regardless of the consumer's `hosts`, since a command naming a missing
 * file is wrong on every host mix, not only on Claude Code.
 *
 * The write gate cannot prevent its own removal — deleting the runtime or its
 * registration disables it, and neither is prevented (ADR-0072). Visibility is
 * the compensating control the ADR names, and this check delivers the half of
 * it that is decidable from the consumer tree alone: each side reports the
 * other's absence.
 *
 * Removing both halves is silent for a consumer who runs Claude Code or
 * Codex: nothing on disk distinguishes one who deleted the gate from one who
 * never received it, so reporting it would fire on installs that are correct
 * as they stand.
 *
 * What is decidable is the host mix. `hosts` in the consumer's config says
 * which hosts they run, and `refreshHookRuntime` registers a host's hooks only
 * for a host that is listed — so a registration for a host the consumer no
 * longer lists means an update has not run since they changed the key. The
 * runtime files themselves reach every install, so their presence says nothing
 * about `hosts`.
 */
async function checkHookRegistration(consumerRepoRoot: string): Promise<DoctorFinding[]> {
	const hookRuntimePath = path.join(consumerRepoRoot, ".claude", "hooks", "hook.mjs");
	const gitGatesRuntimePath = path.join(consumerRepoRoot, ".claude", "hooks", "git-gates.mjs");
	const gateRuntimes = GATE_ENTRY_POINTS.map((gate) => ({
		...gate,
		runtimePath: path.join(consumerRepoRoot, ".claude", "hooks", gate.file),
	}));
	const settingsPath = path.join(consumerRepoRoot, ".claude", "settings.json");
	const codexHooksPath = path.join(consumerRepoRoot, ".codex", "hooks.json");
	const settingsRaw = await readFileIfExists(settingsPath);
	const codexHooksRaw = await readFileIfExists(codexHooksPath);

	const registeredPaths = new Set<string>();
	const claudeRegisteredPaths = new Set<string>();
	const codexRegisteredPaths = new Set<string>();
	let settings: Record<string, unknown> | null = null;
	let codexHooks: Record<string, unknown> | null = null;
	// A parse failure reports its own error finding rather than returning
	// early — the dead-registration loop, the other host's reachability
	// checks, and describeGitGates all read state this host's parse failure
	// does not touch, and an early return here dropped every one of them for
	// a consumer whose only mistake was a stray comma in one file. The flag
	// guards only this host's own per-host arm below, where a parse failure
	// would otherwise read as "genuinely unregistered" and produce a
	// misleading inert/installed message on top of the real error finding.
	let claudeParseFailed = false;
	let codexParseFailed = false;
	const findings: DoctorFinding[] = [];

	if (settingsRaw !== null) {
		try {
			settings = JSON.parse(settingsRaw) as Record<string, unknown>;
		} catch (error) {
			claudeParseFailed = true;
			findings.push({
				check: "hook-registration",
				severity: "error",
				message: `.claude/settings.json is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
			});
		}

		if (settings !== null) {
			for (const command of collectHookCommands(settings)) {
				for (const match of command.matchAll(HOOK_COMMAND_PATH_RE)) {
					const resolved = resolveHookCommandPath(match[1], consumerRepoRoot);
					registeredPaths.add(resolved);
					claudeRegisteredPaths.add(resolved);
				}
			}
		}
	}

	if (codexHooksRaw !== null) {
		try {
			codexHooks = JSON.parse(codexHooksRaw) as Record<string, unknown>;
		} catch (error) {
			codexParseFailed = true;
			findings.push({
				check: "hook-registration",
				severity: "error",
				message: `.codex/hooks.json is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
			});
		}

		if (codexHooks !== null) {
			for (const command of collectHookCommands(codexHooks)) {
				for (const match of command.matchAll(HOOK_COMMAND_PATH_RE)) {
					const resolved = resolveHookCommandPath(match[1], consumerRepoRoot);
					registeredPaths.add(resolved);
					codexRegisteredPaths.add(resolved);
				}
			}
		}
	}

	const config = await readConsumerConfigSafely(consumerRepoRoot);
	const hosts = resolveHosts(config);
	const claudeIsRegistered =
		settings !== null &&
		collectHookCommands(settings).some((command) => PRISM_HOOK_COMMAND_PATTERN.test(command));
	const codexIsRegistered =
		codexHooks !== null &&
		collectHookCommands(codexHooks).some((command) =>
			PRISM_CODEX_HOOK_COMMAND_PATTERN.test(command)
		);

	// Each registration gates on its own host, independent of the runtime and
	// of the other registration — dropping one host takes only that host's
	// registration back out. These pushes are additive too: a stale
	// registration for one host must not suppress the dead-registration loop
	// or the other, still-declared host's own reachability findings below.
	if (!hosts.includes("claude") && claudeIsRegistered) {
		findings.push({
			check: "hook-registration",
			severity: "warning",
			message: `hosts does not list "claude", but PRISM's hook registration in .claude/settings.json is still present. This repo has not been updated since hosts changed — run npx @huntermcgrew/prism update to remove PRISM's hook delivery.`,
		});
	}

	if (!hosts.includes("codex") && codexIsRegistered) {
		findings.push({
			check: "hook-registration",
			severity: "warning",
			message: `hosts does not list "codex", but PRISM's hook registration in .codex/hooks.json is still present. This repo has not been updated since hosts changed — run npx @huntermcgrew/prism update to remove PRISM's hook delivery.`,
		});
	}

	// A registered command pointing at a file that is not on disk is wrong on
	// every host mix — a hand-edited registration whose command no longer
	// matches PRISM_HOOK_COMMAND_PATTERN or PRISM_CODEX_HOOK_COMMAND_PATTERN
	// survives the removal branch in update.ts (it is not claimed as PRISM's
	// own), so this has to run here too, not only inside the per-host
	// branches below. It runs unconditionally, alongside whatever the
	// stale-delivery checks above already pushed — those checks and this one
	// name different registered paths and neither should suppress the other.
	for (const registered of [...registeredPaths].sort()) {
		if (!(await pathExists(registered))) {
			const sourceFiles = [
				claudeRegisteredPaths.has(registered) ? ".claude/settings.json" : null,
				codexRegisteredPaths.has(registered) ? ".codex/hooks.json" : null,
			].filter((file): file is string => file !== null);

			findings.push({
				check: "hook-registration",
				severity: "warning",
				message: `${sourceFiles.join(" and ")} registers a hook command pointing at ${path.relative(consumerRepoRoot, registered)}, which is not on disk — the registration fails silently on every matching tool call.`,
			});
		}
	}

	// Each host that is in `hosts` either produces its own finding or stays
	// silent. The two report different things (an inert or reachable runtime
	// vs. a registration pointing at nothing) and neither should suppress
	// the other — a dead registration for one host and an inert runtime for
	// the other, or an unrelated dead registration, are both real findings.
	// Each branch below checks its own host's registered-path set
	// (`claudeRegisteredPaths` / `codexRegisteredPaths`), never the merged
	// `registeredPaths` the dead-registration loop above uses — the merged
	// set goes true when either host's file names the path, so a Claude
	// `settings.json` that registers only `git-gates.mjs` would otherwise
	// borrow a Codex-only `hook.mjs` registration and report Claude's write
	// gate as reachable when it never actually fires. A host declared but
	// genuinely never delivered (pre-first-update) is outside what this
	// check can see, so it says nothing rather than guessing. The catch-all
	// "not delivered" message below fires only when neither host is
	// declared at all.
	const runtimePresent = await pathExists(hookRuntimePath);

	if (hosts.includes("claude") && !claudeParseFailed) {
		const hookInert = runtimePresent && !claudeRegisteredPaths.has(hookRuntimePath);
		if (hookInert) {
			findings.push({
				check: "hook-registration",
				severity: "warning",
				message:
					".claude/hooks/hook.mjs is present but .claude/settings.json registers no hook command pointing at it — the architect-context hook is inert. Repair: re-run npx @huntermcgrew/prism update, or restore the hooks block in .claude/settings.json.",
			});
		}

		const gitGatesInert =
			(await pathExists(gitGatesRuntimePath)) && !claudeRegisteredPaths.has(gitGatesRuntimePath);
		if (gitGatesInert) {
			findings.push({
				check: "hook-registration",
				severity: "warning",
				message:
					".claude/hooks/git-gates.mjs is present but .claude/settings.json registers no hook command pointing at it — the git gates are inert. Repair: re-run npx @huntermcgrew/prism update, or restore the hooks block in .claude/settings.json.",
			});
		}

		let anyGateInert = false;
		for (const gate of gateRuntimes) {
			if ((await pathExists(gate.runtimePath)) && !claudeRegisteredPaths.has(gate.runtimePath)) {
				anyGateInert = true;
				findings.push({
					check: "hook-registration",
					severity: "warning",
					message: `.claude/hooks/${gate.file} is present but .claude/settings.json registers no hook command pointing at it — ${gate.disables} inert. Repair: re-run npx @huntermcgrew/prism update, or restore the hooks block in .claude/settings.json.`,
				});
			}
		}

		// Gated on `gitGatesInert` and `anyGateInert` too — the runtime
		// being installed and registered is not a clean bill of health when
		// another entry point of the same delivery is inert, so the messages
		// never coexist.
		if (
			!gitGatesInert &&
			!anyGateInert &&
			runtimePresent &&
			claudeRegisteredPaths.has(hookRuntimePath)
		) {
			findings.push({
				check: "hook-registration",
				severity: "info",
				message:
					"The hook runtime is installed and registered for Claude Code.",
			});
		}

		if (claudeRegisteredPaths.has(gitGatesRuntimePath)) {
			findings.push(...describeGitGates(config));
		}
	}

	if (hosts.includes("codex") && !codexParseFailed) {
		const codexHookInert = runtimePresent && !codexRegisteredPaths.has(hookRuntimePath);
		if (codexHookInert) {
			findings.push({
				check: "hook-registration",
				severity: "warning",
				message:
					".claude/hooks/hook.mjs is present but .codex/hooks.json registers no hook command pointing at it — the architect-context hook is inert for Codex. Repair: re-run npx @huntermcgrew/prism update, or restore the hooks block in .codex/hooks.json.",
			});
		}

		const codexGitGatesInert =
			(await pathExists(gitGatesRuntimePath)) && !codexRegisteredPaths.has(gitGatesRuntimePath);

		let anyCodexGateInert = false;
		for (const gate of gateRuntimes) {
			if ((await pathExists(gate.runtimePath)) && !codexRegisteredPaths.has(gate.runtimePath)) {
				anyCodexGateInert = true;
				findings.push({
					check: "hook-registration",
					severity: "warning",
					message: `.claude/hooks/${gate.file} is present but .codex/hooks.json registers no hook command pointing at it — ${gate.disables} inert for Codex. Repair: re-run npx @huntermcgrew/prism update, or restore the hooks block in .codex/hooks.json.`,
				});
			}
		}

		// Gated on `codexGitGatesInert` and `anyCodexGateInert` too,
		// mirroring the Claude arm above — installed-and-registered is not a
		// clean bill of health when another Codex entry point is inert. No
		// Codex git-gates info/warning message exists yet (issue-488 B4), so
		// that half only withholds the false-clean claim rather than adding one.
		if (
			!codexGitGatesInert &&
			!anyCodexGateInert &&
			runtimePresent &&
			codexRegisteredPaths.has(hookRuntimePath)
		) {
			findings.push({
				check: "hook-registration",
				severity: "info",
				message: "The hook runtime is installed and registered for Codex.",
			});
		}
	}

	if (hosts.includes("claude") || hosts.includes("codex")) {
		return findings;
	}

	findings.push({
		check: "hook-registration",
		severity: "info",
		message: `Hook-based enforcement is not delivered on this repo's hosts (${hosts.join(", ")}). On your hosts, read-before-write is carried by the always-on prose in .prism/rules/context-reuse.md. Add "claude" or "codex" to hosts in .ai-skills/config.json and run prism update if you want the gate. See docs/ai-skills/compatibility.md § Hook-based enforcement reaches Claude Code and Codex.`,
	});

	return findings;
}

/**
 * Warns when Codex would read only part of the repo's `AGENTS.md`.
 *
 * Codex reads the first 32 KiB by default, so a larger file needs
 * `project_doc_max_bytes` raised in the repo's `.codex/config.toml`. Every
 * message names the per-developer `~/.codex/config.toml` setting as a fallback,
 * because Codex skips a project config it does not trust.
 *
 * `warning`, not `error` — a short read limit degrades Codex sessions without
 * breaking the install, and `healthy` keys on `error` alone. A limit that
 * already covers the file reports `info`, so the fallback stays visible.
 *
 * The lead rules (routing and behavioral norms) are the part of the block a
 * consumer cannot afford to lose, and where they end depends on how much
 * content sits above the block in that consumer's own file. A warning says so
 * when the limit in force ends before them.
 */
async function checkCodexDocLimit(consumerRepoRoot: string): Promise<DoctorFinding[]> {
	const hosts = resolveHosts(await readConsumerConfigSafely(consumerRepoRoot));
	if (!hosts.includes("codex")) {
		return [];
	}

	const agentsMd = await readFileIfExists(path.join(consumerRepoRoot, "AGENTS.md"));
	if (agentsMd === null) {
		return [];
	}

	const size = Buffer.byteLength(agentsMd, "utf8");
	const setting = readProjectDocMaxBytes(
		await readFileIfExists(path.join(consumerRepoRoot, CODEX_CONFIG_RELATIVE_PATH))
	);
	// A lead rule cannot end past the end of the file, so a file inside the
	// default window and inside any lower configured limit has nothing to
	// measure. A configured limit above the default does not end the check,
	// because the file may be past the default and rely on that limit. An
	// unplaced limit line never ends it either: a hidden top-level limit below
	// the default may cut a file that fits the default window.
	if (
		setting.kind !== "unplaced" &&
		size <= Math.min(CODEX_DEFAULT_PROJECT_DOC_MAX_BYTES, readLimitInForce(setting))
	) {
		return [];
	}

	const leadRulesEnd = Math.max(
		0,
		...measureLeadSectionEnds(agentsMd).map(({ endByte }) => endByte ?? 0)
	);
	const leadRulesCutNote = (limit: number) =>
		leadRulesEnd > limit
			? ` The routing and behavioral-norm rules at the top of the generated block end at byte ${leadRulesEnd}, so Codex misses those too.`
			: "";
	const computed = computeProjectDocMaxBytes(size);
	const fallback = `If your Codex does not apply the repo's ${CODEX_CONFIG_RELATIVE_PATH}, set project_doc_max_bytes = ${computed} at the top level of ~/.codex/config.toml.`;

	if (setting.kind === "absent") {
		return [
			{
				check: "codex-doc-limit",
				severity: "warning",
				message: `AGENTS.md is ${size} bytes, but Codex reads only the first ${CODEX_DEFAULT_PROJECT_DOC_MAX_BYTES} by default and ${CODEX_CONFIG_RELATIVE_PATH} sets no project_doc_max_bytes, so Codex sessions miss the rest.${leadRulesCutNote(CODEX_DEFAULT_PROJECT_DOC_MAX_BYTES)} Run npx @huntermcgrew/prism update to set it to ${computed}. ${fallback}`,
			},
		];
	}

	if (setting.kind === "unparseable") {
		return [
			{
				check: "codex-doc-limit",
				severity: "warning",
				message: `${CODEX_CONFIG_RELATIVE_PATH} sets project_doc_max_bytes to ${setting.raw}, which PRISM cannot read. Set it to ${computed} or more. ${fallback}`,
			},
		];
	}

	if (setting.kind === "unplaced") {
		return [
			{
				check: "codex-doc-limit",
				severity: "warning",
				message: `${CODEX_CONFIG_RELATIVE_PATH} has a project_doc_max_bytes line PRISM cannot place at the top level (under a table, or after a multi-line value), so the limit Codex reads from AGENTS.md (${size} bytes) is unknown. A top-level project_doc_max_bytes line set to ${computed} or more is needed. ${fallback}`,
			},
		];
	}

	if (setting.value < size) {
		return [
			{
				check: "codex-doc-limit",
				severity: "warning",
				message: `AGENTS.md is ${size} bytes, but ${CODEX_CONFIG_RELATIVE_PATH} sets project_doc_max_bytes = ${setting.value}, so Codex sessions miss the rest.${leadRulesCutNote(setting.value)} Run npx @huntermcgrew/prism update to raise it to ${computed}. ${fallback}`,
			},
		];
	}

	return [
		{
			check: "codex-doc-limit",
			severity: "info",
			message: `${CODEX_CONFIG_RELATIVE_PATH} sets project_doc_max_bytes = ${setting.value}, enough for AGENTS.md (${size} bytes). ${fallback}`,
		},
	];
}

/**
 * Reports, as one finding, every PRISM skill and agent file an active host
 * should have that is missing on disk.
 *
 * The roster follows `generatePlatformSkills`: each `prism-*` skill directory
 * in the PRISM source projects a `SKILL.md` per host, and every role except a
 * utility also projects a Claude and a Codex agent file. Another generator
 * that marks its output with `.ai-skill-generated` can prune PRISM's
 * projections, which is the case this catches. A source with no skills
 * directory or no readable `roles.json` reports nothing, because there is no
 * roster to compare against, and so does a `paths.json` that does not load.
 *
 * The running package can be newer than the one that last synced the repo,
 * and its roster can name a skill the install never projected. So with an
 * install record, only the paths the record lists are expected, and a
 * missing one is an `error`. Without a record, the whole roster is expected,
 * as an `error` when the sync manifest's version matches the running package
 * and as a `warning` naming both versions when it does not.
 */
async function checkProjectedRoster(
	consumerRepoRoot: string,
	prismSourceRoot: string
): Promise<DoctorFinding[]> {
	const sourceSkillsRoot = path.join(prismSourceRoot, ".ai-skills", "skills");
	const rolesRaw = await readFileIfExists(path.join(prismSourceRoot, ".ai-skills", "definitions", "roles.json"));
	if (rolesRaw === null || !(await pathExists(sourceSkillsRoot))) {
		return [];
	}

	let roles: RolesDefinitions;
	let pathDefinitions: PathDefinitions;
	try {
		roles = JSON.parse(rolesRaw) as RolesDefinitions;
		pathDefinitions = await loadPathDefinitions(consumerRepoRoot);
	} catch {
		return [];
	}

	const roleTypes = new Map((roles.skills ?? []).map((role) => [role.id, role.type]));
	const optedIn = deriveOptedIn(resolveHosts(await readConsumerConfigSafely(consumerRepoRoot)));
	const { targetRoots } = resolveConsumerSkillTargetRoots(consumerRepoRoot, pathDefinitions);
	const expected: string[] = [];

	for (const skillId of (await listDirectories(sourceSkillsRoot)).filter(checkIsPrismSkillId)) {
		const projectsAgents = roleTypes.get(skillId) !== "utility";
		if (optedIn.claude) {
			expected.push(path.join(targetRoots.claude, skillId, "SKILL.md"));
		}
		if (optedIn.codex) {
			expected.push(path.join(targetRoots.codex, skillId, "SKILL.md"));
		}
		if (optedIn.cursor) {
			expected.push(path.join(targetRoots.cursor, skillId, "SKILL.md"));
		}
		if (optedIn.claudeAgents && projectsAgents) {
			expected.push(path.join(targetRoots.claudeAgents, `${skillId}.md`));
		}
		if (optedIn.codexAgents && projectsAgents) {
			expected.push(path.join(targetRoots.codexAgents, `${skillId}.toml`));
		}
	}

	const installRecord = await readInstallRecord(consumerRepoRoot).catch(() => null);
	const recordedPaths =
		installRecord === null
			? null
			: new Set([...Object.keys(installRecord.created), ...Object.keys(installRecord.replaced)]);

	// Without a record, update leaves a skill dir with no marker to the host and
	// never writes its SKILL.md, so running update could not clear the finding.
	const checkIsHostSkillDir = async (expectedPath: string): Promise<boolean> =>
		path.basename(expectedPath) === "SKILL.md" &&
		(await pathExists(path.dirname(expectedPath))) &&
		!(await pathExists(path.join(path.dirname(expectedPath), MANAGED_MARKER)));
	const missing: string[] = [];
	for (const expectedPath of expected) {
		const relativePath = path.relative(consumerRepoRoot, expectedPath).split(path.sep).join("/");
		const expectedHere =
			recordedPaths === null ? !(await checkIsHostSkillDir(expectedPath)) : recordedPaths.has(relativePath);
		if (expectedHere && !(await pathExists(expectedPath))) {
			missing.push(relativePath);
		}
	}

	if (missing.length === 0) {
		return [];
	}

	const message = `${missing.length} PRISM skill or agent file(s) are missing for an active host: ${missing.join(", ")}. Another generator that marks its output with .ai-skill-generated can remove them. Run prism update to restore them.`;
	const runningVersion = readInstalledVersion(await readFileIfExists(path.join(prismSourceRoot, "package.json")));
	const syncedVersion = (await loadSyncManifest(path.join(consumerRepoRoot, ".prism")))?.prismVersion ?? "unknown";
	if (recordedPaths === null && syncedVersion !== runningVersion) {
		return [
			{
				check: "projected-roster",
				severity: "warning",
				message: `${message} This repo was last synced by PRISM ${syncedVersion} and doctor runs ${runningVersion}, so a file may be one ${syncedVersion} never shipped.`,
			},
		];
	}

	return [{ check: "projected-roster", severity: "error", message }];
}

/**
 * Reports a dropped host whose marker-bearing output is still on disk — the
 * mirror image of `checkHookRegistration`'s stale-delivery branch, generalized
 * past the hook. `refreshPlatformSkills` and `refreshPlatformDirs` in
 * `update.ts` take a dropped host's output back out on the next
 * `prism update`, so leftover output here means that update has not run
 * since `hosts` changed.
 *
 * `warning`, not `error` — the leftover bytes sit in a directory the
 * consumer's host never reads, and `healthy` keys on `error` alone, so this
 * check must not flip a doctor exit code.
 */
async function checkHostOutput(
	consumerRepoRoot: string,
	pathDefinitions: PathDefinitions
): Promise<DoctorFinding[]> {
	const hosts = resolveHosts(await readConsumerConfigSafely(consumerRepoRoot));
	const droppedHosts = (["claude", "codex", "cursor"] as const).filter(
		(host) => !hosts.includes(host)
	);
	if (droppedHosts.length === 0) {
		return [];
	}

	const { targetRoots } = resolveConsumerSkillTargetRoots(
		consumerRepoRoot,
		pathDefinitions
	);
	const platformDirs = buildPlatformDirs(consumerRepoRoot, pathDefinitions);

	const findings: DoctorFinding[] = [];

	for (const host of droppedHosts) {
		const leftoverRoots: string[] = [];

		const skillsRoot =
			host === "claude"
				? targetRoots.claude
				: host === "codex"
					? targetRoots.codex
					: targetRoots.cursor;
		if (await hasMarkedSkillOutput(skillsRoot)) {
			leftoverRoots.push(path.relative(consumerRepoRoot, skillsRoot));
		}

		if (host === "claude" && (await hasMarkedAgentOutput(targetRoots.claudeAgents, ".md", GENERATED_MARKDOWN_HEADER_LINE))) {
			leftoverRoots.push(path.relative(consumerRepoRoot, targetRoots.claudeAgents));
		}
		if (host === "codex" && (await hasMarkedAgentOutput(targetRoots.codexAgents, ".toml", GENERATED_HEADER_LINE))) {
			leftoverRoots.push(path.relative(consumerRepoRoot, targetRoots.codexAgents));
		}

		const platformDir = platformDirs.find((entry) => entry.host === host);
		if (platformDir && (await hasMarkedContentOutput(platformDir.dir))) {
			leftoverRoots.push(path.relative(consumerRepoRoot, platformDir.dir));
		}

		if (leftoverRoots.length > 0) {
			findings.push({
				check: "host-output",
				severity: "warning",
				message: `hosts does not list "${host}", but it still has PRISM-generated output under ${leftoverRoots.join(", ")}. This repo has not been updated since hosts changed — run npx @huntermcgrew/prism update to remove it.`,
			});
		}
	}

	return findings;
}

/** True when any subdirectory of `root` carries `MANAGED_MARKER` — a marker-confirmed skill dir survives there. */
async function hasMarkedSkillOutput(root: string): Promise<boolean> {
	if (!(await pathExists(root))) {
		return false;
	}

	for (const name of await listDirectories(root)) {
		if (await pathExists(path.join(root, name, MANAGED_MARKER))) {
			return true;
		}
	}

	return false;
}

/** True when any `extension` file under `root` still carries `headerLine` — the same test `removeDeletedManagedAgentFiles` uses to claim a file as PRISM's own. */
async function hasMarkedAgentOutput(
	root: string,
	extension: string,
	headerLine: string
): Promise<boolean> {
	if (!(await pathExists(root))) {
		return false;
	}

	const entries = await fs.readdir(root, { withFileTypes: true });
	for (const entry of entries) {
		if (!entry.isFile() || !entry.name.endsWith(extension) || entry.name.startsWith(".")) {
			continue;
		}

		const content = (await readFileIfExists(path.join(root, entry.name))) ?? "";
		if (content.includes(headerLine)) {
			return true;
		}
	}

	return false;
}

/** True when any `COPIED_CONTENT_AREAS` entry under `platformDir` still carries its area-level `MANAGED_MARKER`. */
async function hasMarkedContentOutput(platformDir: string): Promise<boolean> {
	if (!(await pathExists(platformDir))) {
		return false;
	}

	for (const area of COPIED_CONTENT_AREAS) {
		if (await pathExists(path.join(platformDir, area, MANAGED_MARKER))) {
			return true;
		}
	}

	return false;
}

/** Fetcher shape `checkVersion` depends on — lets tests inject a stub instead of hitting the network. */
export type NpmVersionFetcher = (url: string, timeoutMs: number) => Promise<string | null>;

/**
 * Fetches the npm registry's `dist-tags.latest` for `@huntermcgrew/prism`,
 * returning `null` on any failure — network error, timeout, 404 (package not
 * yet published), or malformed JSON. `doctor` never fails the whole run over
 * an unreachable registry; the version check degrades to "unavailable".
 */
export async function fetchLatestNpmVersion(
	url: string = NPM_REGISTRY_URL,
	timeoutMs: number = NPM_FETCH_TIMEOUT_MS
): Promise<string | null> {
	const controller = new AbortController();
	const timeout = setTimeout(() => controller.abort(), timeoutMs);

	try {
		const response = await fetch(url, { signal: controller.signal });
		if (!response.ok) {
			return null;
		}

		const body = (await response.json()) as { "dist-tags"?: { latest?: string } };

		return body["dist-tags"]?.latest ?? null;
	} catch {
		return null;
	} finally {
		clearTimeout(timeout);
	}
}

/**
 * Parses the `version` field out of a raw `package.json` string, degrading to
 * `"unknown"` on a missing file (`pkgRaw === null`) or malformed JSON — same
 * catch-and-degrade pattern as every other check in this file, so a corrupted
 * `package.json` at the PRISM source root is a finding, not a crash.
 */
function readInstalledVersion(pkgRaw: string | null): string {
	if (pkgRaw === null) {
		return "unknown";
	}

	try {
		const pkg = JSON.parse(pkgRaw) as { version?: string };
		return pkg.version ?? "unknown";
	} catch {
		return "unknown";
	}
}

/**
 * Compares two `major.minor.patch` strings field-by-field as numbers, returning
 * a negative number when `a` is older, zero when equal, and a positive number
 * when `a` is newer. Returns `null` when either string is not three numeric
 * fields — `"unknown"` from a missing `package.json` lands here, and an
 * unorderable pair produces no staleness claim at all.
 *
 * A text compare would order `0.10.0` before `0.9.0`, so the fields are parsed
 * to numbers before comparison.
 */
function compareVersions(a: string, b: string): number | null {
	const parse = (value: string): number[] | null => {
		const fields = value.split(".");

		if (fields.length !== 3) {
			return null;
		}

		const numbers = fields.map((field) => (/^\d+$/.test(field) ? Number(field) : Number.NaN));

		return numbers.some(Number.isNaN) ? null : numbers;
	};

	const left = parse(a);
	const right = parse(b);

	if (left === null || right === null) {
		return null;
	}

	for (let index = 0; index < 3; index += 1) {
		if (left[index] !== right[index]) {
			return left[index] - right[index];
		}
	}

	return 0;
}

/**
 * Reads the installed PRISM version from `prismSourceRoot`'s own
 * `package.json`, then compares it against npm's `latest` dist-tag via
 * `fetcher` (defaults to `fetchLatestNpmVersion`, overridable so tests never
 * depend on live network).
 */
async function checkVersion(
	prismSourceRoot: string,
	fetcher: NpmVersionFetcher
): Promise<{ findings: DoctorFinding[]; version: VersionReport }> {
	const pkgRaw = await readFileIfExists(path.join(prismSourceRoot, "package.json"));
	const installed = readInstalledVersion(pkgRaw);

	const latest = await fetcher(NPM_REGISTRY_URL, NPM_FETCH_TIMEOUT_MS);
	const ordering = latest === null ? null : compareVersions(installed, latest);
	const outOfDate = ordering !== null && ordering < 0;

	const findings: DoctorFinding[] = [];
	if (latest === null) {
		findings.push({
			check: "version",
			severity: "info",
			message: `Installed version ${installed}; latest-on-npm check unavailable (offline, unpublished, or registry unreachable).`,
		});
	} else if (outOfDate) {
		findings.push({
			check: "version",
			severity: "warning",
			message: `Installed version ${installed} is behind the latest published version ${latest}.`,
		});
	}

	return { findings, version: { installed, latest, outOfDate } };
}

export interface RunDoctorOptions {
	consumerRepoRoot: string;
	prismSourceRoot: string;
	/** Overridable for tests — defaults to the real npm registry fetch. */
	npmVersionFetcher?: NpmVersionFetcher;
	/**
	 * Findings collected before `runDoctor` was called — e.g. `runDoctorCli`
	 * resolving `prismSourceRoot` itself failed. Prepended to the report so a
	 * pre-check failure still surfaces alongside every other check's findings
	 * instead of replacing them.
	 */
	additionalFindings?: DoctorFinding[];
}

/**
 * Reports the root `REVIEW.md` rulebook's state: absent, marked and current,
 * marked but behind PRISM's copy, or unmarked. The review stages read this file
 * as the rulebook, so a missing or stale one changes how every review runs.
 *
 * An unmarked file is the consumer's own and `prism update` leaves it alone, so
 * the finding says so with the same text update warns with. It is info and not
 * a warning, because deleting the marker line is the documented way to keep
 * your own rulebook.
 *
 * `runDoctor` only calls this once a sync manifest confirms the repo has
 * adopted: a never-adopted repo needs `prism adopt`, which delivers the file.
 */
async function checkReviewMd(
	consumerRepoRoot: string,
	prismSourceRoot: string
): Promise<DoctorFinding[]> {
	const existing = await readFileIfExists(path.join(consumerRepoRoot, "REVIEW.md"));

	if (existing === null) {
		return [
			{
				check: "review-md",
				severity: "warning",
				message:
					"REVIEW.md is missing. The review stages read it as the rulebook. Run npx @huntermcgrew/prism update to deliver it.",
			},
		];
	}

	if (!existing.startsWith(REVIEW_MD_MARKER_PREFIX)) {
		return [{ check: "review-md", severity: "info", message: REVIEW_MD_UNMARKED_WARNING }];
	}

	const seed = await readFileIfExists(
		path.join(prismSourceRoot, "templates", "install", "REVIEW.md")
	);

	if (seed !== null && seed !== existing) {
		return [
			{
				check: "review-md",
				severity: "warning",
				message:
					"REVIEW.md differs from PRISM's current copy. Run npx @huntermcgrew/prism update to refresh it, or delete its first line to keep your version.",
			},
		];
	}

	return [
		{
			check: "review-md",
			severity: "info",
			message: "REVIEW.md carries PRISM's marker line and is current.",
		},
	];
}

/**
 * Runs every health check and returns a single report. Each check is
 * independent — a config-schema failure does not prevent the git-repo, sync-
 * manifest, or version checks from also running, so a consumer sees every
 * problem in one pass instead of fixing them one at a time across repeated
 * runs.
 */
export async function runDoctor(options: RunDoctorOptions): Promise<DoctorReport> {
	const {
		consumerRepoRoot,
		prismSourceRoot,
		npmVersionFetcher = fetchLatestNpmVersion,
		additionalFindings = [],
	} = options;
	const consumerContentRoot = path.join(consumerRepoRoot, ".prism");

	const findings: DoctorFinding[] = [...additionalFindings];

	findings.push(...(await checkConfigSchema(consumerRepoRoot, prismSourceRoot)));
	findings.push(...checkGitRepo(consumerRepoRoot));

	const syncResult = await checkSyncManifest(consumerContentRoot);
	findings.push(...syncResult.findings);

	// A consumer with no sync manifest has never run `prism adopt`, so it was
	// never delivered a renamed file in the first place — skip the check
	// rather than misreport it as unhealthy with a "re-run prism:update"
	// remedy that doesn't apply pre-adopt.
	if (syncResult.syncState.manifest !== null) {
		findings.push(...(await checkSeedDelivery(consumerContentRoot, prismSourceRoot)));
	}

	findings.push(...(await checkRuleLoadDeclarations(consumerContentRoot)));
	findings.push(...(await checkArchitectRoutes(consumerContentRoot)));
	findings.push(...(await checkHookRegistration(consumerRepoRoot)));
	findings.push(...(await checkGitHooks(consumerRepoRoot)));
	findings.push(...(await checkCommandsConfigured(consumerRepoRoot, findings)));

	// The remedy this check prescribes is `prism update`, which applies only once
	// the repo has adopted; a never-adopted repo needs `prism adopt` instead.
	if (syncResult.syncState.manifest !== null) {
		findings.push(...(await checkCodexDocLimit(consumerRepoRoot)));
		findings.push(...(await checkReviewMd(consumerRepoRoot, prismSourceRoot)));
		findings.push(...(await checkProjectedRoster(consumerRepoRoot, prismSourceRoot)));
	}

	try {
		const pathDefinitions = await loadPathDefinitions(consumerRepoRoot);
		findings.push(...(await checkHostOutput(consumerRepoRoot, pathDefinitions)));
	} catch {
		// A repo whose paths.json can't be loaded already gets that failure
		// reported by another check (or has never run prism:adopt) — this check
		// degrades to silent rather than throwing out of runDoctor.
	}

	const versionResult = await checkVersion(prismSourceRoot, npmVersionFetcher);
	findings.push(...versionResult.findings);

	return {
		findings,
		syncState: syncResult.syncState,
		version: versionResult.version,
		healthy: !findings.some((f) => f.severity === "error"),
	};
}

const SEVERITY_LABEL: Record<DoctorFinding["severity"], string> = {
	error: "ERROR",
	warning: "WARN",
	info: "INFO",
};

/** Renders a `DoctorReport` as human-readable lines, in the order `runDoctorCli` prints them. */
export function formatDoctorReport(report: DoctorReport): string {
	const lines: string[] = [];

	if (report.syncState.manifest !== null) {
		const { prismOwnedCount, consumerOwnedCount } = report.syncState.manifest;
		lines.push(
			`Sync state: ${prismOwnedCount} PRISM-owned file(s), ${consumerOwnedCount} consumer-owned file(s) recorded.`
		);
	}

	lines.push(
		report.version.latest !== null
			? `Version: ${report.version.installed} installed, ${report.version.latest} latest on npm.`
			: `Version: ${report.version.installed} installed, latest-on-npm unavailable.`
	);

	if (!report.findings.some((f) => f.severity !== "info")) {
		lines.push("No issues found.");
	}

	for (const finding of report.findings) {
		lines.push(`[${SEVERITY_LABEL[finding.severity]}] ${finding.check}: ${finding.message}`);
	}

	lines.push(report.healthy ? "prism doctor: healthy." : "prism doctor: unhealthy — see findings above.");

	return lines.join("\n");
}

export async function runDoctorCli(): Promise<void> {
	const argv = process.argv.slice(2);
	const consumerRepoRoot = resolveConsumerRoot({
		explicitConsumer: parseConsumerFlag(argv),
		cwd: process.cwd(),
		selfPrismRoot: resolveSelfPrismSource(),
	});
	const { prismSourceRoot, finding: resolutionFinding } = resolvePrismSourceOrFinding(
		argv,
		consumerRepoRoot
	);

	const report = await runDoctor({
		consumerRepoRoot,
		prismSourceRoot,
		additionalFindings: resolutionFinding !== null ? [resolutionFinding] : [],
	});

	console.log(formatDoctorReport(report));

	if (!report.healthy) {
		process.exitCode = 1;
	}
}

if (isDirectCliEntry("doctor")) {
	runDoctorCli().catch((error: unknown) => {
		console.error(error instanceof Error ? error.message : String(error));
		process.exit(1);
	});
}
