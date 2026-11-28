/**
 * Counts the words in PRISM's always-on rules and holds the set under a
 * ceiling, so the rules every session loads stay short enough to be read.
 *
 * Only a canonical rule that declares `load: always` counts. A `load: paths`
 * or `load: skill` rule loads only when a path or a skill calls for it, and a
 * rule's frontmatter is never read as prose. Words split on whitespace after
 * the frontmatter. `pnpm prism:build` runs this on PRISM's own rules and
 * `prism update` never does, so a consumer's rules are never counted.
 */
import fs from "node:fs/promises";
import path from "node:path";

import { parseRuleLoad, splitFrontmatter } from "./rule-load";

export const ALWAYS_ON_WORD_CEILING = 5000;

export interface RuleWordCount {
	name: string;
	words: number;
}

export interface RuleBudget {
	rules: RuleWordCount[];
	total: number;
}

/** Counts the whitespace-separated words in a rule's body, after its frontmatter. */
export function countRuleWords(content: string): number {
	return splitFrontmatter(content).body.split(/\s+/).filter(Boolean).length;
}

/**
 * Returns each `load: always` rule's word count in `rulesDir`, sorted by name,
 * and their total.
 *
 * Reads the tier through `parseRuleLoad` in fail mode, so a rule with no valid
 * `load:` throws here the way it does in the build.
 */
export async function measureAlwaysOnRules(rulesDir: string): Promise<RuleBudget> {
	const names = (await fs.readdir(rulesDir)).filter((name) => name.endsWith(".md")).sort();
	const rules: RuleWordCount[] = [];

	for (const name of names) {
		const content = await fs.readFile(path.join(rulesDir, name), "utf8");

		if (parseRuleLoad(content, name, "fail").load !== "always") continue;

		rules.push({ name, words: countRuleWords(content) });
	}

	return { rules, total: rules.reduce((sum, rule) => sum + rule.words, 0) };
}

/** Throws when the always-on total is over the ceiling, naming each rule's count. */
export function assertRuleBudget(budget: RuleBudget): void {
	if (budget.total <= ALWAYS_ON_WORD_CEILING) return;

	const counts = [...budget.rules]
		.sort((a, b) => b.words - a.words)
		.map((rule) => `  ${rule.name}: ${rule.words}`)
		.join("\n");

	throw new Error(
		`The always-on rules total ${budget.total} words, over the ${ALWAYS_ON_WORD_CEILING}-word ceiling. Cut a rule or move it to load: paths.\n${counts}`
	);
}
