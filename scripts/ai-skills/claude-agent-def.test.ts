/**
 * Regression suite for the Claude agent-definition emitter. Catches:
 *   - frontmatter shape (name / description / model, and effort when pinned)
 *   - per-skill model defaults (opus for the architect, review, spec, and intent agents, inherit for the implement agent, sonnet for the product agent and otherwise)
 *   - the generated SKILL.md body riding after the frontmatter
 *   - token substitution applied to the description
 *   - the emitter loop skips utility skills (one agent def per non-utility role, none per utility)
 */
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

import {
	buildClaudeAgentMarkdown,
	buildRoleMap,
	CLAUDE_AGENT_EFFORT_DEFAULTS,
	CLAUDE_AGENT_MODEL_DEFAULTS,
	type RolesDefinitions,
} from "./build";
import { pathExists } from "./utils";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDirectory, "../..");

async function loadRoleDefinitions(): Promise<RolesDefinitions> {
	const rolesPath = path.join(
		repoRoot,
		".ai-skills",
		"definitions",
		"roles.json"
	);
	const raw = await fs.readFile(rolesPath, "utf8");
	return JSON.parse(raw) as RolesDefinitions;
}

function parseModelFromFrontmatter(markdown: string): string | undefined {
	const match = markdown.match(/^model: (.+)$/m);
	return match?.[1];
}

test("buildClaudeAgentMarkdown emits name, description, and model frontmatter", () => {
	const output = buildClaudeAgentMarkdown({
		claudeSkillMarkdown: "# Body\n\nSkill content here.",
		description: "A test persona that does a thing.",
		skillId: "prism-test",
		tokenMap: new Map(),
	});

	assert.match(output, /^---\nname: prism-test\n/);
	assert.match(output, /description: "A test persona that does a thing\."/);
	assert.match(output, /model: sonnet/);
	assert.match(output, /<!-- Target: claude-agent/);
	assert.ok(output.includes("Skill content here."), "body must ride along");
});

test("the architect defaults to opus; other personas to sonnet", () => {
	const architect = buildClaudeAgentMarkdown({
		claudeSkillMarkdown: "body",
		description: "Winston.",
		skillId: "prism-architect",
		tokenMap: new Map(),
	});
	const worker = buildClaudeAgentMarkdown({
		claudeSkillMarkdown: "body",
		description: "Eli.",
		skillId: "prism-docs",
		tokenMap: new Map(),
	});

	assert.equal(parseModelFromFrontmatter(architect), "opus");
	assert.equal(parseModelFromFrontmatter(worker), "sonnet");
});

test("the model-defaults map names each persona pinned by name", () => {
	assert.equal(CLAUDE_AGENT_MODEL_DEFAULTS.get("prism-architect"), "opus");
	assert.equal(CLAUDE_AGENT_MODEL_DEFAULTS.get("prism-implement"), "inherit");
	assert.equal(CLAUDE_AGENT_MODEL_DEFAULTS.get("prism-review"), "opus");
	assert.equal(CLAUDE_AGENT_MODEL_DEFAULTS.get("prism-spec"), "opus");
	assert.equal(CLAUDE_AGENT_MODEL_DEFAULTS.get("prism-intent"), "opus");
	assert.equal(CLAUDE_AGENT_MODEL_DEFAULTS.get("prism-product"), "sonnet");
});

test("the product agent renders effort: high right after its model line", () => {
	assert.equal(CLAUDE_AGENT_EFFORT_DEFAULTS.get("prism-product"), "high");

	const output = buildClaudeAgentMarkdown({
		claudeSkillMarkdown: "body",
		description: "Nora.",
		skillId: "prism-product",
		tokenMap: new Map(),
	});

	assert.ok(output.includes("\nmodel: sonnet\neffort: high\n"));
});

test("an agent with no effort entry renders no effort line", () => {
	assert.equal(CLAUDE_AGENT_EFFORT_DEFAULTS.has("prism-docs"), false);

	const output = buildClaudeAgentMarkdown({
		claudeSkillMarkdown: "body",
		description: "Eli.",
		skillId: "prism-docs",
		tokenMap: new Map(),
	});

	assert.doesNotMatch(output, /^effort:/m);
});

test("challenge, docs, and verify agents render on sonnet", () => {
	for (const skillId of ["prism-challenge", "prism-docs", "prism-verify"]) {
		const output = buildClaudeAgentMarkdown({
			claudeSkillMarkdown: "body",
			description: "A stage.",
			skillId,
			tokenMap: new Map(),
		});

		assert.equal(parseModelFromFrontmatter(output), "sonnet", skillId);
	}
});

test("maps prism-implement to inherit", () => {
	const builder = buildClaudeAgentMarkdown({
		claudeSkillMarkdown: "body",
		description: "Clove.",
		skillId: "prism-implement",
		tokenMap: new Map(),
	});

	assert.equal(parseModelFromFrontmatter(builder), "inherit");
});

test("generated prism-implement agent inherits the session model", async () => {
	const generated = await fs.readFile(
		path.join(repoRoot, ".claude", "agents", "prism-implement.md"),
		"utf8"
	);

	assert.equal(parseModelFromFrontmatter(generated), "inherit");
});

test("description is collapsed to one line and token-substituted", () => {
	const output = buildClaudeAgentMarkdown({
		claudeSkillMarkdown: "body",
		description: "Line one\n  continued onto line two.",
		skillId: "prism-test",
		tokenMap: new Map(),
	});

	assert.match(output, /description: "Line one continued onto line two\."/);
});

test("the emitter skips utilities — one agent def per non-utility role, none per utility", async () => {
	const roleDefinitions = await loadRoleDefinitions();
	const roleMap = buildRoleMap(roleDefinitions);
	const agentsRoot = path.join(repoRoot, ".claude", "agents");

	if (!(await pathExists(agentsRoot))) {
		// Pre-build state — nothing emitted yet, nothing to assert against.
		return;
	}

	for (const [skillId, role] of roleMap.entries()) {
		const agentDefPath = path.join(agentsRoot, `${skillId}.md`);
		const emitted = await pathExists(agentDefPath);

		if (role.type === "utility") {
			assert.equal(
				emitted,
				false,
				`utility ${skillId} must not get a .claude/agents def`
			);
		} else {
			assert.equal(
				emitted,
				true,
				`${role.type ?? "persona"} ${skillId} must get a .claude/agents def`
			);
		}
	}
});
