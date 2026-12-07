/**
 * Pins the pattern registry and baseline validators: every rule a registry or
 * baseline can break yields one problem naming the entry and the field, and
 * the engine stays a zero-dependency runtime module.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";

import { parseBaseline, parseRegistry } from "./hooks/patterns/ratchet.mjs";

const RATCHET_SOURCE = fileURLToPath(
	new URL("./hooks/patterns/ratchet.mjs", import.meta.url)
);

function entry(overrides: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		id: "no-legacy-fetch",
		regex: "legacyFetch\\(",
		globs: ["src/**/*.ts"],
		replacement: "Call apiClient.get instead.",
		exemplar: "src/api/client.ts",
		reason: "legacyFetch skips the auth header.",
		...overrides,
	};
}

function registryText(entries: unknown[], extra: Record<string, unknown> = {}): string {
	return JSON.stringify({ schemaVersion: 1, entries, ...extra });
}

/** The `[entry, field]` pairs of the problems `parseRegistry` reports. */
function registryFaults(text: string): [string | null, string | null][] {
	const { registry, problems } = parseRegistry(text);
	assert.equal(registry, null, "a registry with problems returns registry: null");

	return problems.map((problem) => [problem.entry, problem.field]);
}

describe("parseRegistry", () => {
	test("accepts a registry with every optional field set and reports no problems", () => {
		const full = entry({ flags: "imsu", lintRule: "no-restricted-syntax" });

		const { registry, problems } = parseRegistry(registryText([full, entry({ id: "b" })]));

		assert.deepEqual(problems, []);
		assert.deepEqual(registry, { schemaVersion: 1, entries: [full, entry({ id: "b" })] });
	});

	test("accepts an empty entries list", () => {
		const { registry, problems } = parseRegistry(registryText([]));

		assert.deepEqual(problems, []);
		assert.deepEqual(registry, { schemaVersion: 1, entries: [] });
	});

	test("rejects text that is not JSON", () => {
		assert.deepEqual(registryFaults("{ not json"), [[null, null]]);
	});

	test("rejects JSON that is not an object", () => {
		assert.deepEqual(registryFaults("[]"), [[null, null]]);
	});

	test("rejects a schemaVersion other than 1, and a missing one", () => {
		assert.deepEqual(registryFaults(registryText([], { schemaVersion: 2 })), [
			[null, "schemaVersion"],
		]);
		assert.deepEqual(registryFaults(JSON.stringify({ entries: [] })), [
			[null, "schemaVersion"],
		]);
	});

	test("rejects an unknown top-level key", () => {
		assert.deepEqual(registryFaults(registryText([], { patterns: [] })), [[null, "patterns"]]);
	});

	test("rejects entries that is not an array", () => {
		assert.deepEqual(registryFaults(JSON.stringify({ schemaVersion: 1, entries: {} })), [
			[null, "entries"],
		]);
	});

	test("rejects an entry that is not an object, naming its position", () => {
		assert.deepEqual(registryFaults(registryText(["x"])), [["entries[0]", null]]);
	});

	test("rejects an unknown entry key, such as flag for flags", () => {
		assert.deepEqual(registryFaults(registryText([entry({ flag: "i" })])), [
			["no-legacy-fetch", "flag"],
		]);
	});

	test("rejects an id that is not kebab-case, naming the entry's position", () => {
		assert.deepEqual(registryFaults(registryText([entry({ id: "No_Legacy" })])), [
			["entries[0]", "id"],
		]);
		assert.deepEqual(registryFaults(registryText([entry({ id: "trailing-" })])), [
			["entries[0]", "id"],
		]);
	});

	test("rejects a missing id, naming the entry's position", () => {
		const { id: _id, ...noId } = entry();

		assert.deepEqual(registryFaults(registryText([noId])), [["entries[0]", "id"]]);
	});

	test("rejects a repeated id, naming the second entry's position", () => {
		assert.deepEqual(registryFaults(registryText([entry(), entry()])), [
			["entries[1]", "id"],
		]);
	});

	test("rejects a regex that does not compile", () => {
		assert.deepEqual(registryFaults(registryText([entry({ regex: "legacy(" })])), [
			["no-legacy-fetch", "regex"],
		]);
	});

	test("rejects a regex that matches the empty string", () => {
		assert.deepEqual(registryFaults(registryText([entry({ regex: "a*" })])), [
			["no-legacy-fetch", "regex"],
		]);
		assert.deepEqual(registryFaults(registryText([entry({ regex: "" })])), [
			["no-legacy-fetch", "regex"],
		]);
	});

	test("rejects a regex that is not a string", () => {
		assert.deepEqual(registryFaults(registryText([entry({ regex: 5 })])), [
			["no-legacy-fetch", "regex"],
		]);
	});

	test("rejects a flag outside i, m, s, and u, and a repeated flag", () => {
		for (const flags of ["g", "y", "d", "v", "ii", 1]) {
			assert.deepEqual(
				registryFaults(registryText([entry({ flags })])),
				[["no-legacy-fetch", "flags"]],
				`flags ${JSON.stringify(flags)}`
			);
		}
	});

	test("rejects globs that is not a non-empty list of strings", () => {
		for (const globs of [[], "src/**", [3], undefined]) {
			assert.deepEqual(
				registryFaults(registryText([entry({ globs })])),
				[["no-legacy-fetch", "globs"]],
				`globs ${JSON.stringify(globs)}`
			);
		}
	});

	test("rejects a glob that is absolute, has a .. segment, holds a brace, or holds a backslash", () => {
		for (const glob of ["/src/**", "C:/src/**", "src/../lib/*.ts", "src/*.{ts,js}", "src\\*.ts"]) {
			assert.deepEqual(
				registryFaults(registryText([entry({ globs: ["lib/*.ts", glob] })])),
				[["no-legacy-fetch", "globs"]],
				`glob ${glob}`
			);
		}
	});

	test("rejects an exemplar that is absolute, has a .. segment, holds a brace, or holds a backslash", () => {
		for (const exemplar of ["/src/a.ts", "../a.ts", "src/{a}.ts", "src\\a.ts"]) {
			assert.deepEqual(
				registryFaults(registryText([entry({ exemplar })])),
				[["no-legacy-fetch", "exemplar"]],
				`exemplar ${exemplar}`
			);
		}
	});

	test("rejects an empty or missing replacement, exemplar, or reason", () => {
		for (const field of ["replacement", "exemplar", "reason"]) {
			assert.deepEqual(
				registryFaults(registryText([entry({ [field]: "  " })])),
				[["no-legacy-fetch", field]],
				`empty ${field}`
			);
			assert.deepEqual(
				registryFaults(registryText([entry({ [field]: undefined })])),
				[["no-legacy-fetch", field]],
				`missing ${field}`
			);
		}
	});

	test("rejects a lintRule that is not a string", () => {
		assert.deepEqual(registryFaults(registryText([entry({ lintRule: ["no-x"] })])), [
			["no-legacy-fetch", "lintRule"],
		]);
	});

	test("reports every fault, one problem each, with a message naming the field", () => {
		const text = registryText([
			entry({ regex: "(", flags: "g" }),
			entry({ id: "second", reason: "" }),
		]);

		const { registry, problems } = parseRegistry(text);

		assert.equal(registry, null);
		assert.deepEqual(
			problems.map((problem) => [problem.entry, problem.field]),
			[
				["no-legacy-fetch", "regex"],
				["no-legacy-fetch", "flags"],
				["second", "reason"],
			]
		);
		for (const problem of problems) {
			assert.match(problem.message, new RegExp(String(problem.field)));
		}
	});
});

/** The `[entry, field]` pairs of the problems `parseBaseline` reports. */
function baselineFaults(text: string): [string | null, string | null][] {
	const { baseline, problems } = parseBaseline(text);
	assert.equal(baseline, null, "a baseline with problems returns baseline: null");

	return problems.map((problem) => [problem.entry, problem.field]);
}

describe("parseBaseline", () => {
	test("accepts non-negative integer counts, zero included", () => {
		const text = JSON.stringify({ schemaVersion: 1, counts: { a: 0, b: 12 } });

		assert.deepEqual(parseBaseline(text), {
			baseline: { schemaVersion: 1, counts: { a: 0, b: 12 } },
			problems: [],
		});
	});

	test("rejects a negative, a fractional, and a string count, naming each id", () => {
		const text = JSON.stringify({
			schemaVersion: 1,
			counts: { ok: 1, negative: -1, fraction: 1.5, text: "3" },
		});

		assert.deepEqual(baselineFaults(text), [
			["negative", "counts"],
			["fraction", "counts"],
			["text", "counts"],
		]);
	});

	test("rejects an unknown top-level key", () => {
		assert.deepEqual(
			baselineFaults(JSON.stringify({ schemaVersion: 1, counts: {}, total: 3 })),
			[[null, "total"]]
		);
	});

	test("rejects a wrong or missing schemaVersion", () => {
		assert.deepEqual(baselineFaults(JSON.stringify({ schemaVersion: "1", counts: {} })), [
			[null, "schemaVersion"],
		]);
		assert.deepEqual(baselineFaults(JSON.stringify({ counts: {} })), [
			[null, "schemaVersion"],
		]);
	});

	test("rejects counts that is missing or not an object", () => {
		assert.deepEqual(baselineFaults(JSON.stringify({ schemaVersion: 1 })), [
			[null, "counts"],
		]);
		assert.deepEqual(baselineFaults(JSON.stringify({ schemaVersion: 1, counts: [1] })), [
			[null, "counts"],
		]);
	});

	test("rejects text that is not JSON, and JSON that is not an object", () => {
		assert.deepEqual(baselineFaults("nope"), [[null, null]]);
		assert.deepEqual(baselineFaults("null"), [[null, null]]);
	});
});

describe("ratchet.mjs as a runtime module", () => {
	const source = readFileSync(RATCHET_SOURCE, "utf8");

	test("carries the @prism-hook-runtime marker on its first line", () => {
		assert.match(source.split("\n")[0] ?? "", /@prism-hook-runtime/);
	});

	test("imports only node: builtins and relative paths", () => {
		const specifiers = [
			...source.matchAll(/^\s*import\s[^;]*?from\s+["']([^"']+)["']/gm),
			...source.matchAll(/^\s*import\s+["']([^"']+)["']/gm),
			...source.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g),
		].map((match) => match[1] ?? "");

		assert.ok(specifiers.length > 0, "the module imports something");
		for (const specifier of specifiers) {
			assert.ok(
				specifier.startsWith("node:") || specifier.startsWith("./") || specifier.startsWith("../"),
				`import "${specifier}" is not a node: builtin or a relative path`
			);
		}
	});
});
