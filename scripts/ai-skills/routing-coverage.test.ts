/**
 * Registry-parity gate for the skill-routing surface. Run via `pnpm prism:test`.
 *
 * Asserts that `.ai-skills/definitions/roles.json`'s `routing` field and the
 * prose routing surfaces agree in both directions:
 *   - every `routing: "auto"` id appears at least once in the canonical rule's
 *     routing table (and the install seed twin's), in at most one row per
 *     persona, and 0 times in the named-invocation or utility section
 *   - every `routing: "named-only"` id appears in the rule's named-invocation
 *     or utility section (and the seed twin's), and 0 times in the routing
 *     table or onboarding-intent section
 *   - every `prism-*` id referenced anywhere in the rule exists in
 *     `roles.json` — no ghost routes
 *   - every persona in `roles.json` appears in `skills-ecosystem.md`'s roster
 *   - the id of every role that shares a persona appears in that roster too
 *   - a role that shares a persona sits in a row below its owner's row, because
 *     a bare persona name routes to that persona's first row
 *   - no signal phrase appears in two routing-table rows, and the
 *     broken-behavior phrases stay in the `prism-debug` row
 *
 * This is the validate-not-generate gate from the routing-completeness
 * evaluation: membership drift between the registry and the hand-maintained
 * prose is a silent failure, and this test converts it into a named, red one.
 */
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

import { extractSection } from "./lib/markdown-section";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDirectory, "../..");

interface RoleEntry {
	id: string;
	persona?: string;
	type?: "persona" | "utility";
	routing?: "auto" | "named-only";
	sharesPersonaWith?: string;
}

async function loadRoles(): Promise<RoleEntry[]> {
	const rolesPath = path.join(
		repoRoot,
		".ai-skills",
		"definitions",
		"roles.json"
	);
	const raw = await fs.readFile(rolesPath, "utf8");
	return (JSON.parse(raw) as { skills: RoleEntry[] }).skills;
}

function extractBacktickedSkillIds(text: string): string[] {
	// Skill ids are not all prism-prefixed — the utility reference `tdd` ships
	// under a bare id (roles.json is the authority), so the extractor matches
	// any backticked id-shaped token. The auto and named-only parity loops
	// compare extracted tokens against roles.json ids, where over-extraction is
	// harmless — but the ghost-route check runs this
	// over the whole file and asserts every match has a roles.json entry, so a
	// backticked id-shaped token that is not a skill id fails that check by
	// design: backtick only real skill ids in the routing rule, or scope the
	// ghost check to the extracted sections.
	const matches = text.match(/`([a-z0-9][a-z0-9-]*)`/g) ?? [];
	return matches.map((match) => match.slice(1, -1));
}

/**
 * Runs the parity assertions from the routing-completeness evaluation against
 * one rule file (the canonical rule or its install seed twin).
 */
async function assertRoutingRuleAgreesWithRoles(
	rulePath: string,
	roles: RoleEntry[]
): Promise<void> {
	const raw = await fs.readFile(rulePath, "utf8");
	const routingTableSection = extractSection(raw, "## Routing table");
	// Atlas's onboarding-intent trigger lives in its own section rather than a
	// routing-table row (a one-time setup flow, not a conversational-intent
	// row parallel to the others) — its auto id is still counted here so the
	// gate accepts that legitimate exception without opening the door to
	// duplicates elsewhere in the document.
	const onboardingSection = extractSection(raw, "## Onboarding intent routing");
	const namedInvocationSection = extractSection(
		raw,
		"## Named-invocation personas"
	);
	const utilitySection = extractSection(raw, "## Utility skills");

	const autoIdsInScope = [
		...extractBacktickedSkillIds(routingTableSection),
		...extractBacktickedSkillIds(onboardingSection),
	];
	const namedOnlyIds = new Set([
		...extractBacktickedSkillIds(namedInvocationSection),
		...extractBacktickedSkillIds(utilitySection),
	]);
	const tableRows = routingTableSection
		.split("\n")
		.filter((line) => line.startsWith("| "));

	for (const role of roles) {
		if (role.routing === "auto") {
			const occurrences = autoIdsInScope.filter((id) => id === role.id).length;
			assert.ok(
				occurrences >= 1,
				`${rulePath}: expected '${role.id}' to appear in the routing table or the onboarding-intent section, found 0`
			);
			// A retired persona's row may route to its successor, so one id can
			// sit in several rows as long as each row names a different persona.
			const personas = tableRows
				.filter((row) => row.includes(`\`${role.id}\``))
				.map((row) => row.match(/^\| \*\*([^*]+)\*\*/)?.[1] ?? row);
			assert.equal(
				new Set(personas).size,
				personas.length,
				`${rulePath}: '${role.id}' appears in two routing rows for the same persona: ${personas.join(", ")}`
			);
			assert.ok(
				!namedOnlyIds.has(role.id),
				`${rulePath}: '${role.id}' is routing: "auto" but also appears in the Named-invocation personas or Utility skills section — an auto persona already routes on name via its own frontmatter, so a dual listing is drift, not intent`
			);
		} else if (role.routing === "named-only") {
			assert.ok(
				namedOnlyIds.has(role.id),
				`${rulePath}: expected '${role.id}' to appear in the Named-invocation personas or Utility skills section`
			);
			const occurrences = autoIdsInScope.filter((id) => id === role.id).length;
			assert.equal(
				occurrences,
				0,
				`${rulePath}: '${role.id}' is routing: "named-only" but also appears in the routing table or the onboarding-intent section, found ${occurrences}`
			);
		}
	}

	// A bare persona name routes to that persona's first row, so the owner's
	// row has to come before the row of any role that shares its name.
	const rowIndexOf = (id: string): number =>
		tableRows.findIndex((row) => row.includes(`\`${id}\``));
	for (const role of roles) {
		if (!role.sharesPersonaWith || role.routing !== "auto") {
			continue;
		}
		const ownerRow = rowIndexOf(role.sharesPersonaWith);
		const sharerRow = rowIndexOf(role.id);
		assert.ok(
			ownerRow !== -1 && ownerRow < sharerRow,
			`${rulePath}: '${role.id}' shares a persona with '${role.sharesPersonaWith}', so its routing row must sit below the owner's row`
		);
	}

	// The router reads the table with no tie-break, so a phrase in two rows
	// routes ambiguously.
	const rowByPhrase = new Map<string, string>();
	for (const row of tableRows) {
		for (const [, phrase] of row.matchAll(/"([^"]+)"/g)) {
			const earlierRow = rowByPhrase.get(phrase);
			assert.ok(
				earlierRow === undefined,
				`${rulePath}: the phrase "${phrase}" appears in two routing rows:\n${earlierRow}\n${row}`
			);
			rowByPhrase.set(phrase, row);
		}
	}

	// A report of broken behavior goes to the debugger, not the implementer.
	const debugRow = tableRows.find((row) => row.includes("`prism-debug`"));
	for (const phrase of [
		"this is broken",
		"why is this happening",
		"I'm getting an error",
		"it's not working",
	]) {
		assert.ok(
			debugRow?.includes(`"${phrase}"`),
			`${rulePath}: the prism-debug routing row must contain the phrase "${phrase}"`
		);
	}

	const knownIds = new Set(roles.map((role) => role.id));
	for (const id of extractBacktickedSkillIds(raw)) {
		assert.ok(
			knownIds.has(id),
			`${rulePath}: '${id}' is referenced but has no entry in roles.json`
		);
	}
}

test("skill-routing.md: routing table and named-invocation sections agree with roles.json", async () => {
	const roles = await loadRoles();
	await assertRoutingRuleAgreesWithRoles(
		path.join(repoRoot, ".prism", "rules", "skill-routing.md"),
		roles
	);
});

test("install seed twin: routing table and named-invocation sections agree with roles.json", async () => {
	const roles = await loadRoles();
	await assertRoutingRuleAgreesWithRoles(
		path.join(
			repoRoot,
			"templates",
			"install",
			".prism",
			"rules",
			"skill-routing.md"
		),
		roles
	);
});

async function assertEcosystemRosterAgreesWithRoles(
	ecosystemPath: string,
	roles: RoleEntry[]
): Promise<void> {
	const raw = await fs.readFile(ecosystemPath, "utf8");
	for (const role of roles) {
		if (!role.persona) {
			continue;
		}
		assert.ok(
			raw.includes(`**${role.persona}**`),
			`${ecosystemPath}: persona '${role.persona}' (${role.id}) is missing from the roster`
		);
		// The persona name is already in the roster through its owner, so a
		// sharing role needs its own id there or its lane goes undocumented.
		if (role.sharesPersonaWith) {
			const rosterRow = new RegExp(`^\\| ${role.id} `, "m");
			assert.ok(
				rosterRow.test(extractSection(raw, "## Skill Roster")),
				`${ecosystemPath}: '${role.id}' shares the persona '${role.persona}' but is missing from the roster`
			);
		}
	}
}

test("skills-ecosystem.md roster includes every persona in roles.json", async () => {
	const roles = await loadRoles();
	await assertEcosystemRosterAgreesWithRoles(
		path.join(
			repoRoot,
			".prism",
			"architect",
			"_toolkit",
			"skills-ecosystem.md"
		),
		roles
	);
});

test("install seed twin: skills-ecosystem.md roster includes every persona in roles.json", async () => {
	const roles = await loadRoles();
	await assertEcosystemRosterAgreesWithRoles(
		path.join(
			repoRoot,
			"templates",
			"install",
			".prism",
			"architect",
			"_toolkit",
			"skills-ecosystem.md"
		),
		roles
	);
});
