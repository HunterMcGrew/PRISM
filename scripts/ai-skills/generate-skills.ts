/**
 * Root-agnostic persona-skill generation.
 *
 * Renders the PRISM skill roster (Claude / Codex / Cursor SKILL.md bodies,
 * the Codex agent `.toml` adapters, the Claude agent `.md` definitions, and the
 * Codex config file), writes the managed marker into every generated skill dir,
 * and prunes orphaned skill dirs and agent files whose source no longer exists.
 *
 * `generatePlatformSkills` takes absolute source/target paths and the caller's
 * token map, so both PRISM's own build (`build.ts`) and the consumer-side
 * `prism:update` / `prism:adopt` flow share one render path. The marker write in
 * every platform branch is load-bearing — orphan cleanup deletes a skill dir
 * only when the marker is present, so a consumer's own marker-less `prism-*`
 * file is never a delete target (see plan prism-242 Decision "Managed-marker
 * invariant").
 */
import fs from "node:fs/promises";
import path from "node:path";

import { substituteAnchorsInContent } from "./lib/anchor-substitute";
import { substituteTokens } from "./lib/tokens";
import { checkIsPrismSkillId } from "./ownership";
import {
	ensureDirectory,
	escapeToml,
	escapeTomlMultiline,
	filesAreEqual,
	GENERATED_HEADER_LINE,
	listDirectories,
	listRelativeDirectoryEntries,
	MANAGED_MARKER,
	MAX_FRONTMATTER_DESCRIPTION_LENGTH,
	normalizeFrontmatter,
	parseFrontmatter,
	pathExists,
	readFileIfExists,
	removeDeletedManagedSkills,
	writeFileIfChanged,
} from "./utils";

export interface RoleDefinition {
	id: string;
	persona?: string;
	/**
	 * `persona` has a name and an agent def, `utility` has neither an agent def
	 * nor a name, and `agent` has an agent def but no name, because a stage
	 * dispatches it as a subagent.
	 */
	type?: "persona" | "utility" | "agent";
	routing?: "auto" | "named-only";
	/** Skill ids whose content a Claude agent def injects at start. */
	preloads?: string[];
	/** True for a role whose dispatch brief the brief gate holds to a path brief, wherever that gate is delivered. Roles opt in one by one: `prism-architect` is dispatched as a subagent but stays ungated, because a fit-verdict brief carries its finding in full. The flag also writes the skill's `tools` list into the role's Claude agent file as its tool allowlist, and the build fails for a gated role that declares no list. */
	gated?: boolean;
	/**
	 * Skill id of the role that owns this role's persona name. A sharing role
	 * carries the same persona but never claims the name as a trigger, so a bare
	 * persona name keeps routing to the owner.
	 */
	sharesPersonaWith?: string;
}

export interface RolesDefinitions {
	skills: RoleDefinition[];
}

interface SkillSource {
	claudeBody: string;
	codexBody: string;
	cursorBody: string;
	frontmatter: string;
	frontmatterMap: Map<string, string>;
	sharedBody: string;
}

interface BuildSkillMarkdownArgs {
	anchorContent?: Record<string, string>;
	frontmatter: string;
	platformBody: string;
	platformName: string;
	regenerateCommand?: string;
	sharedBody: string;
	skillId: string;
	tokenMap: Map<string, string>;
}

interface BuildCodexAgentTomlArgs {
	anchorContent?: Record<string, string>;
	codexSkillMarkdown: string;
	description: string;
	regenerateCommand?: string;
	roleDefinition: RoleDefinition;
	skillId: string;
	tokenMap: Map<string, string>;
}

interface BuildClaudeAgentMarkdownArgs {
	anchorContent?: Record<string, string>;
	claudeSkillMarkdown: string;
	description: string;
	gated?: boolean;
	preloads?: string[];
	regenerateCommand?: string;
	skillId: string;
	tokenMap: Map<string, string>;
	tools?: string;
}

/**
 * Substitutes anchors before tokens, then substitutes tokens. Anchor content
 * is derived from the same config that feeds the token map, so an anchor's
 * default body may legitimately carry a `${TOKEN}` — running tokens first
 * would leave it unresolved and trip `runLeftoverTokenGuard`.
 */
function applyAnchorsThenTokens(
	content: string,
	anchorContent: Record<string, string> | undefined,
	tokenMap: Map<string, string>
): string {
	const withAnchors =
		anchorContent && Object.keys(anchorContent).length > 0
			? substituteAnchorsInContent(content, anchorContent).content
			: content;

	return substituteTokens(withAnchors, tokenMap);
}

/**
 * Default dispatch-model tier per persona agent definition.
 *
 * The architect (Winston) runs on the strong model because he is the
 * plan-readiness firewall, a role that should not run cheap. The review runs
 * on it because it is the last gate before the PR, where a missed Major ships.
 * The spec runs on it because its Affected systems globs bound every later
 * stage, and the intent because it sets the scope every later stage builds
 * against. The implement agent (Clove) inherits the session's model, because
 * the builder writes the code and should not drop below the session that
 * dispatched it. The product agent (Nora's backlog mode) is pinned to sonnet
 * by name, so a change to the fallback tier does not move it. Every other
 * persona defaults to the cheaper tier.
 */
export const CLAUDE_AGENT_MODEL_DEFAULTS = new Map<string, string>([
	["prism-architect", "opus"],
	["prism-review", "opus"],
	["prism-spec", "opus"],
	["prism-intent", "opus"],
	["prism-implement", "inherit"],
	["prism-product", "sonnet"],
]);
const DEFAULT_CLAUDE_AGENT_MODEL = "sonnet";

/** The `effort` levels Claude Code accepts in agent frontmatter. */
type ClaudeAgentEffort = "low" | "medium" | "high" | "xhigh" | "max";

/**
 * Reasoning-effort pins per agent definition. An agent with no entry gets no
 * `effort` line and runs at Claude Code's default, so there is no fallback.
 * The product agent pairs high effort with its sonnet pin, the tier chosen for
 * backlog work on 2026-12-06.
 */
export const CLAUDE_AGENT_EFFORT_DEFAULTS = new Map<string, ClaudeAgentEffort>([
	["prism-product", "high"],
]);
const TOOL_NAME_PATTERN = /^[A-Z][A-Za-z]*$/;
const MCP_TOOL_PATTERN = /^mcp__\S+$/;

export const GENERATED_MARKDOWN_HEADER_LINE =
	"<!-- AUTO-GENERATED FILE. DO NOT EDIT DIRECTLY. -->";

// A header names the command its reader can run: PRISM's maintainers rebuild
// with the repo script, and a consumer, who has no such script, re-syncs.
const BUILD_REGENERATE_COMMAND = "pnpm prism:build";
const CONSUMER_REGENERATE_COMMAND = "prism update";

type OptionalSkillPayload =
	| { kind: "directory"; relativePath: string }
	| { kind: "file"; relativePath: string };

const optionalSkillPayloads: OptionalSkillPayload[] = [
	{ kind: "directory", relativePath: "assets" },
	{ kind: "directory", relativePath: "references" },
	{ kind: "directory", relativePath: "scripts" },
	{ kind: "file", relativePath: path.join("agents", "openai.yaml") },
];

function buildSkillMarkdown({
	anchorContent,
	frontmatter,
	platformBody,
	platformName,
	regenerateCommand = BUILD_REGENERATE_COMMAND,
	sharedBody,
	skillId,
	tokenMap,
}: BuildSkillMarkdownArgs): string {
	const header = [
		"<!-- AUTO-GENERATED FILE. DO NOT EDIT DIRECTLY. -->",
		`<!-- Source: .ai-skills/skills/${skillId} -->`,
		`<!-- Target: ${platformName} | Regenerate with: ${regenerateCommand} -->`,
	].join("\n");

	const contentSections = [sharedBody.trim(), platformBody.trim()]
		.filter(Boolean)
		.join("\n\n");

	const assembled = `---\n${frontmatter}\n---\n\n${header}\n\n${contentSections}\n`;

	return applyAnchorsThenTokens(assembled, anchorContent, tokenMap);
}

export function buildCodexAgentToml({
	anchorContent,
	codexSkillMarkdown,
	description,
	regenerateCommand = BUILD_REGENERATE_COMMAND,
	roleDefinition,
	skillId,
	tokenMap,
}: BuildCodexAgentTomlArgs): string {
	const header = [
		GENERATED_HEADER_LINE,
		`# Source: .ai-skills/skills/${skillId}`,
		`# Target: codex-agent | Regenerate with: ${regenerateCommand}`,
		"",
	].join("\n");

	const substitutedDescription = applyAnchorsThenTokens(
		description,
		anchorContent,
		tokenMap
	);
	// Utility entries carry no persona — the adapter opens with the skill
	// source line instead of a "You are X." identity.
	const substitutedPersona = roleDefinition.persona
		? applyAnchorsThenTokens(roleDefinition.persona, anchorContent, tokenMap)
		: undefined;

	const developerInstructions = [
		...(substitutedPersona ? [`You are ${substitutedPersona}.`] : []),
		`Canonical skill source: .ai-skills/skills/${skillId}`,
		"Follow this generated skill definition:",
		"",
		codexSkillMarkdown.trim(),
	].join("\n");

	return [
		header,
		`name = "${escapeToml(skillId)}"`,
		`description = "${escapeToml(substitutedDescription)}"`,
		'developer_instructions = """',
		escapeTomlMultiline(developerInstructions),
		'"""',
		"",
	].join("\n");
}

/**
 * Builds a Claude Code agent definition — YAML frontmatter (`name`,
 * `description`, `model`) followed by the generated Claude SKILL.md body — so a
 * persona loads its full persona when spawned as a subagent. The `model` is the per-persona default from
 * CLAUDE_AGENT_MODEL_DEFAULTS, falling back to the cheaper worker tier. An
 * `effort` line follows it only for an agent in CLAUDE_AGENT_EFFORT_DEFAULTS.
 *
 * A gated role also gets the skill's tools list, which Claude Code reads as
 * the agent's tool allowlist, and a gated role with no list throws.
 */
export function buildClaudeAgentMarkdown({
	anchorContent,
	claudeSkillMarkdown,
	description,
	gated,
	preloads,
	regenerateCommand = BUILD_REGENERATE_COMMAND,
	skillId,
	tokenMap,
	tools,
}: BuildClaudeAgentMarkdownArgs): string {
	if (gated && tools === undefined) {
		throw new Error(
			`Gated role '${skillId}' declares no tools in .ai-skills/skills/${skillId}/frontmatter.yml.`
		);
	}

	const header = [
		GENERATED_MARKDOWN_HEADER_LINE,
		`<!-- Source: .ai-skills/skills/${skillId} -->`,
		`<!-- Target: claude-agent | Regenerate with: ${regenerateCommand} -->`,
	].join("\n");

	const substitutedDescription = applyAnchorsThenTokens(
		description,
		anchorContent,
		tokenMap
	).replace(/\s+/g, " ");
	const model =
		CLAUDE_AGENT_MODEL_DEFAULTS.get(skillId) ?? DEFAULT_CLAUDE_AGENT_MODEL;
	const effort = CLAUDE_AGENT_EFFORT_DEFAULTS.get(skillId);

	const frontmatter = [
		"---",
		`name: ${skillId}`,
		`description: ${JSON.stringify(substitutedDescription)}`,
		`model: ${model}`,
		...(effort ? [`effort: ${effort}`] : []),
		...(gated && tools !== undefined
			? [`tools: ${parseToolsField(skillId, tools).join(", ")}`]
			: []),
		...(preloads?.length
			? ["skills:", ...preloads.map((id) => `  - ${id}`)]
			: []),
		"---",
	].join("\n");

	return `${frontmatter}\n\n${header}\n\n${claudeSkillMarkdown.trim()}\n`;
}

/**
 * Parses a skill's one-line tools list and throws, naming the skill, on a malformed one.
 */
export function parseToolsField(skillId: string, value: string): string[] {
	if (value.trim() === "") {
		throw new Error(`Skill '${skillId}' declares an empty tools list.`);
	}

	const names = value.split(",").map((name) => name.trim());
	const seen = new Set<string>();

	for (const name of names) {
		if (name === "") {
			throw new Error(
				`Skill '${skillId}' has an empty entry in its tools list.`
			);
		}

		if (seen.has(name)) {
			throw new Error(`Skill '${skillId}' lists tool '${name}' twice.`);
		}

		if (!TOOL_NAME_PATTERN.test(name) && !MCP_TOOL_PATTERN.test(name)) {
			throw new Error(
				`Skill '${skillId}' lists '${name}', which is neither a tool name nor an mcp__ name.`
			);
		}

		seen.add(name);
	}

	return names;
}

async function loadSkillSource(
	skillId: string,
	sourceSkillsRoot: string
): Promise<SkillSource> {
	const skillRoot = path.join(sourceSkillsRoot, skillId);
	const frontmatterPath = path.join(skillRoot, "frontmatter.yml");
	const sharedPath = path.join(skillRoot, "shared.md");
	const claudePath = path.join(skillRoot, "claude.md");
	const codexPath = path.join(skillRoot, "codex.md");
	const cursorPath = path.join(skillRoot, "cursor.md");

	if (!(await pathExists(frontmatterPath))) {
		throw new Error(`Missing required file: ${frontmatterPath}`);
	}

	if (!(await pathExists(sharedPath))) {
		throw new Error(`Missing required file: ${sharedPath}`);
	}

	const frontmatter = await normalizeFrontmatter(frontmatterPath);
	const frontmatterMap = parseFrontmatter(frontmatter);
	const description = frontmatterMap.get("description");
	if (
		typeof description === "string" &&
		description.length > MAX_FRONTMATTER_DESCRIPTION_LENGTH
	) {
		throw new Error(
			`Description for skill '${skillId}' is ${description.length} characters. Keep frontmatter descriptions under ${MAX_FRONTMATTER_DESCRIPTION_LENGTH} characters so Codex skill discovery can expose the skill.`
		);
	}

	const tools = frontmatterMap.get("tools");
	if (tools !== undefined) parseToolsField(skillId, tools);

	const sharedBody = (await fs.readFile(sharedPath, "utf8")).trim();
	const claudeBody = ((await readFileIfExists(claudePath)) ?? "").trim();
	const codexBody = ((await readFileIfExists(codexPath)) ?? "").trim();
	const cursorBody = ((await readFileIfExists(cursorPath)) ?? "").trim();

	return {
		claudeBody,
		codexBody,
		cursorBody,
		frontmatter,
		frontmatterMap,
		sharedBody,
	};
}

async function directoriesAreEqual(
	sourcePath: string,
	targetPath: string
): Promise<boolean> {
	const sourceEntries = await listRelativeDirectoryEntries(sourcePath);
	const targetEntries = await listRelativeDirectoryEntries(targetPath);

	if (sourceEntries.length !== targetEntries.length) {
		return false;
	}

	for (let index = 0; index < sourceEntries.length; index += 1) {
		const sourceEntry = sourceEntries[index];
		const targetEntry = targetEntries[index];
		if (
			sourceEntry.kind !== targetEntry.kind ||
			sourceEntry.relativePath !== targetEntry.relativePath
		) {
			return false;
		}

		if (
			sourceEntry.kind === "file" &&
			!(await filesAreEqual(
				path.join(sourcePath, sourceEntry.relativePath),
				path.join(targetPath, sourceEntry.relativePath)
			))
		) {
			return false;
		}
	}

	return true;
}

async function payloadIsDifferent(
	sourcePath: string,
	targetPath: string,
	payloadKind: "file" | "directory"
): Promise<boolean> {
	if (!(await pathExists(targetPath))) {
		return true;
	}

	if (payloadKind === "file") {
		return !(await filesAreEqual(sourcePath, targetPath));
	}

	return !(await directoriesAreEqual(sourcePath, targetPath));
}

async function syncOptionalSkillPayloads(
	sourceSkillRoot: string,
	targetSkillRoot: string,
	checkModeArg: boolean,
	changedPathsArg: string[]
): Promise<void> {
	for (const payload of optionalSkillPayloads) {
		const sourcePath = path.join(sourceSkillRoot, payload.relativePath);
		const targetPath = path.join(targetSkillRoot, payload.relativePath);
		const sourceExists = await pathExists(sourcePath);
		const targetExists = await pathExists(targetPath);

		if (!sourceExists && !targetExists) {
			continue;
		}

		if (!sourceExists) {
			changedPathsArg.push(targetPath);
			if (!checkModeArg) {
				await fs.rm(targetPath, {
					force: true,
					recursive: payload.kind === "directory",
				});
			}
			continue;
		}

		if (!(await payloadIsDifferent(sourcePath, targetPath, payload.kind))) {
			continue;
		}

		changedPathsArg.push(targetPath);
		if (checkModeArg) {
			continue;
		}

		await fs.rm(targetPath, {
			force: true,
			recursive: payload.kind === "directory",
		});
		await ensureDirectory(path.dirname(targetPath));
		if (payload.kind === "file") {
			await fs.copyFile(sourcePath, targetPath);
			continue;
		}

		await fs.cp(sourcePath, targetPath, { force: true, recursive: true });
	}
}

/**
 * Prunes agent adapter files (`.toml` for Codex, `.md` for Claude) whose
 * skill ID is not in `validSkillIds` and which carry `headerLine` somewhere
 * in their content — the same managed-marker discipline `removeDeletedManagedSkills`
 * applies to skill directories, adapted to a flat single-file-per-skill
 * layout where a directory marker file doesn't apply.
 *
 * Exported for `eject.ts`, which reuses this with an empty `validSkillIds`
 * set so every header-marked agent adapter is treated as an eject target.
 * `isOwnedId` limits the candidates the same way it does for
 * `removeDeletedManagedSkills`, since a host's generator can write the same
 * header line.
 */
export async function removeDeletedManagedAgentFiles(
	outputRoot: string,
	validSkillIds: Set<string>,
	extension: string,
	headerLine: string,
	checkModeArg: boolean,
	changedPathsArg: string[],
	isOwnedId?: (skillId: string) => boolean
): Promise<void> {
	if (!(await pathExists(outputRoot))) {
		return;
	}

	const entries = await fs.readdir(outputRoot, { withFileTypes: true });
	for (const entry of entries) {
		if (
			!entry.isFile() ||
			!entry.name.endsWith(extension) ||
			entry.name.startsWith(".")
		) {
			continue;
		}

		const skillId = entry.name.slice(0, -extension.length);
		if (validSkillIds.has(skillId) || (isOwnedId && !isOwnedId(skillId))) {
			continue;
		}

		const filePath = path.join(outputRoot, entry.name);
		const fileContent = (await readFileIfExists(filePath)) ?? "";
		// The TOML adapter leads with its header; the Markdown agent def carries
		// the header after the YAML frontmatter, so match anywhere in the file.
		if (!fileContent.includes(headerLine)) {
			continue;
		}

		changedPathsArg.push(filePath);
		if (checkModeArg) {
			continue;
		}

		await fs.rm(filePath, { force: true });
	}
}

/**
 * The `isOwnedId` a consumer run's sweep of the skill root `skillRoot` uses: a
 * PRISM ID whose marker the install's history lets be PRISM's.
 */
export function buildOwnedSkillIdCheck(
	skillRoot: string,
	checkMayBePrisms: (signalPath: string) => boolean
): (skillId: string) => boolean {
	return (skillId) =>
		checkIsPrismSkillId(skillId) && checkMayBePrisms(path.join(skillRoot, skillId, MANAGED_MARKER));
}

/** The agent-file counterpart of `buildOwnedSkillIdCheck`, where the file is its own signal. */
export function buildOwnedAgentIdCheck(
	agentRoot: string,
	extension: string,
	checkMayBePrisms: (signalPath: string) => boolean
): (skillId: string) => boolean {
	return (skillId) =>
		checkIsPrismSkillId(skillId) && checkMayBePrisms(path.join(agentRoot, `${skillId}${extension}`));
}

/**
 * Validates role entries and indexes them by skill ID.
 *
 * Persona entries require a persona name; utility and agent entries validate
 * with id alone — they have no persona to require. Two roles may not share a
 * persona name, compared without case, because the name is the skill's trigger
 * word. A role that declares `sharesPersonaWith` is the exception: it names the
 * owning role, which keeps the name as its trigger, so each name still has one
 * owner.
 */
export function buildRoleMap(
	roleDefinitions: RolesDefinitions
): Map<string, RoleDefinition> {
	const roleMap = new Map<string, RoleDefinition>();
	const personaClaimants = new Map<string, string>();
	for (const role of roleDefinitions.skills ?? []) {
		// The registry arrives through an unchecked JSON cast, so the
		// discriminator is validated here — an unrecognized value would
		// otherwise fall through to persona semantics silently.
		if (
			role.type !== undefined &&
			role.type !== "persona" &&
			role.type !== "utility" &&
			role.type !== "agent"
		) {
			throw new Error(
				`Role '${role.id}' in .ai-skills/definitions/roles.json has unrecognized type '${role.type}' — use "persona", "utility", "agent", or omit type.`
			);
		}
		const isPersonaLess = role.type === "utility" || role.type === "agent";
		if (!role.id || (!isPersonaLess && !role.persona)) {
			throw new Error(
				'Each role in .ai-skills/definitions/roles.json must include id, plus persona unless type is "utility" or "agent".'
			);
		}
		if (isPersonaLess && role.persona) {
			throw new Error(
				`${role.type === "agent" ? "Agent" : "Utility"} role '${role.id}' must not carry a persona — a persona on a ${role.type} entry is contradictory and would sit inert in the registry.`
			);
		}
		if (role.routing !== "auto" && role.routing !== "named-only") {
			throw new Error(
				`Role '${role.id}' in .ai-skills/definitions/roles.json has missing or unrecognized routing '${role.routing}' — use "auto" or "named-only".`
			);
		}
		if (role.gated !== undefined && typeof role.gated !== "boolean") {
			throw new Error(
				`Role '${role.id}' in .ai-skills/definitions/roles.json has a non-boolean gated value — use true, false, or omit it.`
			);
		}
		if (role.persona && role.sharesPersonaWith === undefined) {
			const personaKey = role.persona.toLowerCase();
			const firstClaimant = personaClaimants.get(personaKey);
			if (firstClaimant !== undefined) {
				throw new Error(
					`Persona '${personaKey}' is claimed by both '${firstClaimant}' and '${role.id}' in .ai-skills/definitions/roles.json — a persona name is its skill's trigger word, so each must be unique. To give the persona a second skill, add "sharesPersonaWith": "${firstClaimant}" to '${role.id}'.`
				);
			}
			personaClaimants.set(personaKey, role.id);
		}
		roleMap.set(role.id, role);
	}

	// A preload can name a role listed after the one that carries it, so the
	// check waits until the map is complete.
	for (const role of roleMap.values()) {
		const seen = new Set<string>();
		for (const preload of role.preloads ?? []) {
			const reason = !roleMap.has(preload)
				? "names no role in .ai-skills/definitions/roles.json"
				: preload === role.id
					? "is the role itself"
					: seen.has(preload)
						? "is listed twice"
						: undefined;
			if (reason) {
				throw new Error(
					`Role '${role.id}' preloads '${preload}', which ${reason}.`
				);
			}
			seen.add(preload);
		}

		if (role.sharesPersonaWith !== undefined) {
			const target = roleMap.get(role.sharesPersonaWith);
			const reason = !role.persona
				? "but has no persona of its own"
				: !target
					? "which names no role in .ai-skills/definitions/roles.json"
					: target.id === role.id
						? "which is the role itself"
						: target.persona?.toLowerCase() !== role.persona.toLowerCase()
							? "which carries a different persona"
							: target.sharesPersonaWith !== undefined
								? "which shares its persona in turn"
								: undefined;
			if (reason) {
				throw new Error(
					`Role '${role.id}' shares its persona with '${role.sharesPersonaWith}', ${reason}.`
				);
			}
		}
	}

	return roleMap;
}

/**
 * Reports whether a skill description names a persona as a word, ignoring case.
 *
 * A role that shares its persona must not carry the name in its description,
 * because the description is the routing trigger and a bare persona name has to
 * keep routing to the role that owns it.
 */
export function mentionsPersonaName(
	persona: string,
	description: string
): boolean {
	const escaped = persona.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

	return new RegExp(`\\b${escaped}\\b`, "i").test(description);
}

export interface GeneratePlatformSkillsOptions {
	/**
	 * Per-team anchor replacement map (e.g. `{ "domain-context": "..." }`),
	 * applied to every rendered body immediately before token substitution.
	 * Omitted or empty means no anchor is touched — every anchor keeps its
	 * canonical default content, which is what PRISM's own build (no
	 * per-team config) relies on to stay byte-identical.
	 */
	anchorContent?: Record<string, string>;
	sourceSkillsRoot: string;
	targetRoots: {
		claude: string;
		claudeAgents: string;
		codex: string;
		codexAgents: string;
		cursor: string;
	};
	codexConfigPath: string;
	roleMap: Map<string, RoleDefinition>;
	tokenMap: Map<string, string>;
	optedIn: {
		claude: boolean;
		codex: boolean;
		cursor: boolean;
		codexAgents: boolean;
		claudeAgents: boolean;
		codexConfig: boolean;
	};
	checkMode: boolean;
	changedPaths: string[];
	/**
	 * Set by a consumer's adopt or update. The orphan prune then removes only
	 * PRISM-owned IDs (`checkIsPrismSkillId`), because a host's own generator
	 * can mark its output with the same marker and header line. PRISM's own
	 * build leaves it unset and prunes every marker-bearing orphan in its
	 * committed output.
	 */
	consumerRun?: boolean;
	/**
	 * Absolute skill directories and agent files the host owns. The render
	 * writes nothing at these paths, so a host's own skill or agent at a
	 * roster ID keeps its bytes. A consumer run builds the set
	 * (`refreshPlatformSkills`), and PRISM's own build leaves it unset.
	 */
	hostOwnedTargets?: ReadonlySet<string>;
	/**
	 * Whether the install's history lets the skill marker or agent file at a
	 * path be PRISM's. A consumer run's orphan prune removes a marked entry only
	 * when it does, so a host's own marked `prism-*` skill survives. Read only
	 * with `consumerRun`.
	 */
	checkMayBePrisms?: (signalPath: string) => boolean;
}

export interface GeneratePlatformSkillsResult {
	knownSkillIds: Set<string>;
	/** The host-owned targets the render would have written and left alone. */
	skippedTargets: string[];
}

/**
 * Renders the persona-skill roster from `sourceSkillsRoot` into the platform
 * target roots, writes the Codex config file, and prunes orphaned skill dirs
 * and agent files. Root-agnostic: every path the function reads or writes
 * arrives as an absolute path in `options`, so PRISM's own build and the
 * consumer flow share one render path with their own roots and token maps.
 */
export async function generatePlatformSkills(
	options: GeneratePlatformSkillsOptions
): Promise<GeneratePlatformSkillsResult> {
	const {
		anchorContent,
		sourceSkillsRoot,
		targetRoots,
		codexConfigPath,
		roleMap,
		tokenMap,
		optedIn,
		checkMode,
		changedPaths,
		consumerRun = false,
		hostOwnedTargets = new Set<string>(),
		checkMayBePrisms = () => true,
	} = options;
	const skippedTargets: string[] = [];
	const checkIsWritable = (target: string): boolean => {
		if (!hostOwnedTargets.has(target)) {
			return true;
		}
		skippedTargets.push(target);

		return false;
	};
	const regenerateCommand = consumerRun
		? CONSUMER_REGENERATE_COMMAND
		: BUILD_REGENERATE_COMMAND;

	const skillIds = await listDirectories(sourceSkillsRoot);
	const knownSkillIds = new Set(skillIds);

	for (const skillId of skillIds) {
		const skillSource = await loadSkillSource(skillId, sourceSkillsRoot);
		const roleDefinition = roleMap.get(skillId);
		if (!roleDefinition) {
			throw new Error(
				`Missing role definition for skill '${skillId}' in .ai-skills/definitions/roles.json`
			);
		}

		const claudeMarkdown = buildSkillMarkdown({
			anchorContent,
			frontmatter: skillSource.frontmatter,
			platformBody: skillSource.claudeBody,
			platformName: "claude",
			regenerateCommand,
			sharedBody: skillSource.sharedBody,
			skillId,
			tokenMap,
		});
		const codexMarkdown = buildSkillMarkdown({
			anchorContent,
			frontmatter: skillSource.frontmatter,
			platformBody: skillSource.codexBody,
			platformName: "codex",
			regenerateCommand,
			sharedBody: skillSource.sharedBody,
			skillId,
			tokenMap,
		});
		const cursorMarkdown = buildSkillMarkdown({
			anchorContent,
			frontmatter: skillSource.frontmatter,
			platformBody: skillSource.cursorBody,
			platformName: "cursor",
			regenerateCommand,
			sharedBody: skillSource.sharedBody,
			skillId,
			tokenMap,
		});

		const claudeSkillRoot = path.join(targetRoots.claude, skillId);
		const codexSkillRoot = path.join(targetRoots.codex, skillId);
		const cursorSkillRoot = path.join(targetRoots.cursor, skillId);

		if (optedIn.claude && checkIsWritable(claudeSkillRoot)) {
			await writeFileIfChanged(
				path.join(claudeSkillRoot, "SKILL.md"),
				claudeMarkdown,
				checkMode,
				changedPaths
			);
			await writeFileIfChanged(
				path.join(claudeSkillRoot, MANAGED_MARKER),
				"Managed by scripts/ai-skills/build.ts\n",
				checkMode,
				changedPaths
			);
		}

		if (optedIn.codex && checkIsWritable(codexSkillRoot)) {
			await writeFileIfChanged(
				path.join(codexSkillRoot, "SKILL.md"),
				codexMarkdown,
				checkMode,
				changedPaths
			);
			await writeFileIfChanged(
				path.join(codexSkillRoot, MANAGED_MARKER),
				"Managed by scripts/ai-skills/build.ts\n",
				checkMode,
				changedPaths
			);
			await syncOptionalSkillPayloads(
				path.join(sourceSkillsRoot, skillId),
				codexSkillRoot,
				checkMode,
				changedPaths
			);
		}

		if (optedIn.cursor && checkIsWritable(cursorSkillRoot)) {
			await writeFileIfChanged(
				path.join(cursorSkillRoot, "SKILL.md"),
				cursorMarkdown,
				checkMode,
				changedPaths
			);
			await writeFileIfChanged(
				path.join(cursorSkillRoot, MANAGED_MARKER),
				"Managed by scripts/ai-skills/build.ts\n",
				checkMode,
				changedPaths
			);
			await syncOptionalSkillPayloads(
				path.join(sourceSkillsRoot, skillId),
				cursorSkillRoot,
				checkMode,
				changedPaths
			);
		}

		const codexAgentPath = path.join(targetRoots.codexAgents, `${skillId}.toml`);
		if (optedIn.codexAgents && roleDefinition.type !== "utility" && checkIsWritable(codexAgentPath)) {
			const description =
				skillSource.frontmatterMap.get("description") ??
				`Generated codex agent adapter for ${skillId}.`;
			const codexAgentToml = buildCodexAgentToml({
				anchorContent,
				codexSkillMarkdown: codexMarkdown,
				description,
				regenerateCommand,
				roleDefinition,
				skillId,
				tokenMap,
			});
			await writeFileIfChanged(
				codexAgentPath,
				codexAgentToml,
				checkMode,
				changedPaths
			);
		}

		const claudeAgentPath = path.join(targetRoots.claudeAgents, `${skillId}.md`);
		if (optedIn.claudeAgents && roleDefinition.type !== "utility" && checkIsWritable(claudeAgentPath)) {
			const description =
				skillSource.frontmatterMap.get("description") ??
				`Generated claude agent definition for ${skillId}.`;
			const claudeAgentMarkdown = buildClaudeAgentMarkdown({
				anchorContent,
				claudeSkillMarkdown: claudeMarkdown,
				description,
				gated: roleDefinition.gated,
				preloads: roleDefinition.preloads,
				regenerateCommand,
				skillId,
				tokenMap,
				tools: skillSource.frontmatterMap.get("tools"),
			});
			await writeFileIfChanged(
				claudeAgentPath,
				claudeAgentMarkdown,
				checkMode,
				changedPaths
			);
		}
	}

	if (optedIn.codexConfig) {
		const codexConfig = [
			GENERATED_HEADER_LINE,
			"# Source: .ai-skills/definitions/roles.json",
			`# Target: codex-config | Regenerate with: ${regenerateCommand}`,
			"",
			"[agents]",
			"max_threads = 6",
			"max_depth = 1",
			"",
		].join("\n");
		await writeFileIfChanged(
			codexConfigPath,
			codexConfig,
			checkMode,
			changedPaths
		);
	}

	for (const skillRoot of [targetRoots.claude, targetRoots.codex, targetRoots.cursor]) {
		await removeDeletedManagedSkills(
			skillRoot,
			knownSkillIds,
			checkMode,
			changedPaths,
			consumerRun ? buildOwnedSkillIdCheck(skillRoot, checkMayBePrisms) : undefined
		);
	}
	// Utility skills never own an agent adapter, so their IDs are excluded
	// here — a skill that flips to utility gets its stale .toml cleaned up.
	const agentSkillIds = new Set(
		[...knownSkillIds].filter((id) => roleMap.get(id)?.type !== "utility")
	);
	await removeDeletedManagedAgentFiles(
		targetRoots.codexAgents,
		agentSkillIds,
		".toml",
		GENERATED_HEADER_LINE,
		checkMode,
		changedPaths,
		consumerRun ? buildOwnedAgentIdCheck(targetRoots.codexAgents, ".toml", checkMayBePrisms) : undefined
	);
	await removeDeletedManagedAgentFiles(
		targetRoots.claudeAgents,
		agentSkillIds,
		".md",
		GENERATED_MARKDOWN_HEADER_LINE,
		checkMode,
		changedPaths,
		consumerRun ? buildOwnedAgentIdCheck(targetRoots.claudeAgents, ".md", checkMayBePrisms) : undefined
	);

	return { knownSkillIds, skippedTargets };
}
