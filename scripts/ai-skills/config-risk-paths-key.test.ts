/**
 * Contract for the top-level `riskPaths` and `testFileCommand` slots of
 * `.ai-skills/config.schema.json`, and for PRISM's own `riskPaths`.
 *
 * Configs go through `validateConsumerConfigAgainstSchema`, the same path
 * `prism update` uses. That validator ignores `additionalProperties`, so a
 * top-level key is only type-checked once the schema names it under
 * `properties`.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { validateConsumerConfigAgainstSchema } from "./lib/config-schema-validate";

const prismRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

function readPrismConfig(): Record<string, unknown> {
	return JSON.parse(fs.readFileSync(path.join(prismRoot, ".ai-skills", "config.json"), "utf8"));
}

function readSchemaNode(key: string): Record<string, unknown> | undefined {
	const schema = JSON.parse(
		fs.readFileSync(path.join(prismRoot, ".ai-skills", "config.schema.json"), "utf8")
	) as { properties: Record<string, Record<string, unknown>> };

	return schema.properties[key];
}

function validate(config: Record<string, unknown>): void {
	const consumerRoot = fs.mkdtempSync(path.join(os.tmpdir(), "prism-risk-paths-config-"));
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

test("the schema documents riskPaths as an array of strings", () => {
	const node = readSchemaNode("riskPaths");
	assert.equal(node?.["type"], "array");
	assert.deepEqual(node?.["items"], { type: "string" });
});

test("the schema documents testFileCommand as a string", () => {
	assert.equal(readSchemaNode("testFileCommand")?.["type"], "string");
});

test("a non-array riskPaths is rejected by the validator", () => {
	assert.throws(() => validate({ ...readPrismConfig(), riskPaths: "x" }), /riskPaths/);
});

test("a non-string riskPaths entry is rejected by the validator", () => {
	assert.throws(() => validate({ ...readPrismConfig(), riskPaths: ["hooks/**", 3] }), /riskPaths/);
});

test("a non-string testFileCommand is rejected by the validator", () => {
	assert.throws(() => validate({ ...readPrismConfig(), testFileCommand: 3 }), /testFileCommand/);
});

test("an empty riskPaths list validates", () => {
	validate({ ...readPrismConfig(), riskPaths: [] });
});

test("PRISM's config sets riskPaths to its hook runtime, libraries, and git hooks", () => {
	assert.deepEqual(readPrismConfig()["riskPaths"], [
		"scripts/ai-skills/hooks/**",
		"scripts/ai-skills/lib/**",
		".githooks/**",
	]);
});

test("PRISM's own config validates", () => {
	validate(readPrismConfig());
});
