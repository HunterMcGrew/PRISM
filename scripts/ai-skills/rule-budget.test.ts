/**
 * Guards the always-on word ceiling: the rules every session loads stay small
 * enough to be read.
 */
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

import { parseRuleLoad } from "./rule-load";
import {
	ALWAYS_ON_WORD_CEILING,
	assertRuleBudget,
	countRuleWords,
	measureAlwaysOnRules,
} from "./rule-budget";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

async function withRulesDir(
	files: Record<string, string>,
	check: (rulesDir: string) => Promise<void>
): Promise<void> {
	const rulesDir = await fs.mkdtemp(path.join(os.tmpdir(), "prism-rule-budget-"));

	try {
		for (const [name, content] of Object.entries(files)) {
			await fs.writeFile(path.join(rulesDir, name), content, "utf8");
		}

		await check(rulesDir);
	} finally {
		await fs.rm(rulesDir, { force: true, recursive: true });
	}
}

function alwaysRule(wordCount: number): string {
	return `---\nload: always\n---\n\n${Array.from({ length: wordCount }, () => "word").join(" ")}\n`;
}

test("fixture: counts words after the frontmatter, split on whitespace", () => {
	assert.equal(countRuleWords("---\nload: always\n---\n\n# A rule\n\nOne  two\tthree.\n"), 6);
	assert.equal(countRuleWords("No frontmatter here.\n"), 3);
});

test("fixture: a set exactly at the ceiling passes", async () => {
	await withRulesDir(
		{ "a.md": alwaysRule(ALWAYS_ON_WORD_CEILING - 1000), "b.md": alwaysRule(1000) },
		async (rulesDir) => {
			const budget = await measureAlwaysOnRules(rulesDir);

			assert.equal(budget.total, 5000);
			assert.doesNotThrow(() => assertRuleBudget(budget));
		}
	);
});

test("fixture: a set over the ceiling fails and names each rule's count", async () => {
	await withRulesDir(
		{ "a.md": alwaysRule(4000), "b.md": alwaysRule(1001) },
		async (rulesDir) => {
			const budget = await measureAlwaysOnRules(rulesDir);

			assert.equal(budget.total, 5001);
			assert.throws(
				() => assertRuleBudget(budget),
				(error: Error) =>
					/5001/.test(error.message) &&
					/a\.md: 4000/.test(error.message) &&
					/b\.md: 1001/.test(error.message)
			);
		}
	);
});

test("fixture: a load: paths rule, a load: skill rule, and a long frontmatter add nothing", async () => {
	const longFrontmatter = `---\nload: always\ndescription: ${"padding ".repeat(500)}\n---\n\nfive words in this body\n`;

	await withRulesDir(
		{
			"always.md": longFrontmatter,
			"scoped.md": `---\nload: paths\npaths:\n  - "**/*.ts"\n---\n\n${"word ".repeat(6000)}\n`,
			"cited.md": `---\nload: skill\n---\n\n${"word ".repeat(6000)}\n`,
		},
		async (rulesDir) => {
			const budget = await measureAlwaysOnRules(rulesDir);

			assert.equal(budget.total, 5);
			assert.deepEqual(budget.rules, [{ name: "always.md", words: 5 }]);
			assert.doesNotThrow(() => assertRuleBudget(budget));
		}
	);
});

test("the shipped always-on rules fit under the ceiling", async () => {
	const budget = await measureAlwaysOnRules(path.join(repoRoot, ".prism", "rules"));

	assert.doesNotThrow(() => assertRuleBudget(budget));
});

test("the shipped lazy-artifacts rule loads by path and adds nothing to the total", async () => {
	const rulesDir = path.join(repoRoot, ".prism", "rules");
	const content = await fs.readFile(path.join(rulesDir, "lazy-artifacts.md"), "utf8");
	const budget = await measureAlwaysOnRules(rulesDir);

	assert.equal(parseRuleLoad(content, "lazy-artifacts.md", "fail").load, "paths");
	assert.ok(!budget.rules.some((rule) => rule.name === "lazy-artifacts.md"));
});

test("the shipped voice summary is present and counted as always-on", async () => {
	const budget = await measureAlwaysOnRules(path.join(repoRoot, ".prism", "rules"));
	const summary = budget.rules.find((rule) => rule.name === "writing-voice-summary.md");

	assert.ok(summary, "writing-voice-summary.md is missing from the always-on set");
	assert.ok(summary.words > 0);
});
