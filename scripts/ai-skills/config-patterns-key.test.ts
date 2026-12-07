/**
 * Contract for the `commands.patterns` slot of `.ai-skills/config.schema.json`.
 *
 * Configs go through `validateConsumerConfigAgainstSchema`, the same path
 * `prism update` uses. That validator ignores `additionalProperties`, so the
 * slot is only type-checked once the schema names it under
 * `commands.properties`.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { buildHostRepo } from "./__fixtures__/host-repo/build-host-repo";
import { validateConsumerConfigAgainstSchema } from "./lib/config-schema-validate";

const prismRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

function readPrismConfig(): Record<string, unknown> & { commands: Record<string, unknown> } {
	return JSON.parse(
		fs.readFileSync(path.join(prismRoot, ".ai-skills", "config.json"), "utf8")
	);
}

function readPatternsNode(): Record<string, unknown> | undefined {
	const schema = JSON.parse(
		fs.readFileSync(path.join(prismRoot, ".ai-skills", "config.schema.json"), "utf8")
	) as { properties: { commands: { properties: Record<string, Record<string, unknown>> } } };

	return schema.properties.commands.properties["patterns"];
}

function validate(config: Record<string, unknown>): void {
	const consumerRoot = fs.mkdtempSync(path.join(os.tmpdir(), "prism-patterns-config-"));
	try {
		fs.mkdirSync(path.join(consumerRoot, ".ai-skills"));
		fs.writeFileSync(
			path.join(consumerRoot, ".ai-skills", "config.json"),
			JSON.stringify(config),
			"utf8"
		);
		validateConsumerConfigAgainstSchema(consumerRoot, prismRoot);
	} finally {
		fs.rmSync(consumerRoot, { force: true, recursive: true });
	}
}

function withPatterns(value: unknown): Record<string, unknown> {
	const config = readPrismConfig();

	return { ...config, commands: { ...config.commands, patterns: value } };
}

test("the schema documents commands.patterns as a string slot", () => {
	assert.equal(readPatternsNode()?.["type"], "string");
});

test("a non-string commands.patterns is rejected by the validator", () => {
	assert.throws(() => validate(withPatterns(3)), /commands\/patterns/);
});

test("PRISM's own config validates", () => {
	validate(readPrismConfig());
});

test("PRISM's config with commands.patterns set validates", () => {
	validate(withPatterns("pnpm run prism:patterns"));
});

test("the config buildHostRepo writes validates", async () => {
	const parentDir = fs.mkdtempSync(path.join(os.tmpdir(), "prism-patterns-host-"));
	try {
		const repoRoot = await buildHostRepo(parentDir);
		validateConsumerConfigAgainstSchema(repoRoot, prismRoot);
	} finally {
		fs.rmSync(parentDir, { force: true, recursive: true });
	}
});
