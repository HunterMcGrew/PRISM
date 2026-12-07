/**
 * Suite for the plan stop paths: the default dependency list, how a repo's
 * config replaces a list, and the case-insensitive, directory-holding match.
 * It also covers the risk set: the default `riskPaths`, how a config replaces
 * it and adds `stopPaths.contract`, and the case-insensitive file match.
 */
import assert from "node:assert/strict";
import test from "node:test";

import {
	DEFAULT_DEPENDENCY_FILES,
	DEFAULT_RISK_PATHS,
	matchRiskPath,
	matchStopPath,
	resolveRiskPaths,
	resolveStopPaths,
	type StopPaths,
} from "./hooks/plan/stop-paths.mjs";

const STOP_PATHS: StopPaths = {
	dependency: DEFAULT_DEPENDENCY_FILES,
	contract: ["src/contracts/**", "api/schema/**"],
};

const MATCHES: [string, "dependency" | "contract", string][] = [
	["package.json", "dependency", "package.json"],
	["web/package.json", "dependency", "**/package.json"],
	["pnpm-lock.yaml", "dependency", "pnpm-lock.yaml"],
	["services/api/composer.json", "dependency", "**/composer.json"],
	["services/api/composer.lock", "dependency", "**/composer.lock"],
	["src/contracts/IResolver.ts", "contract", "src/contracts/**"],
	["api/schema/types.graphql", "contract", "api/schema/**"],
];

for (const [file, kind, glob] of MATCHES) {
	test(`${file} is a ${kind} stop path`, () => {
		assert.deepEqual(matchStopPath(file, STOP_PATHS), { kind, glob });
	});
}

test("a leading ./ still matches", () => {
	assert.deepEqual(matchStopPath("./pnpm-lock.yaml", STOP_PATHS), {
		kind: "dependency",
		glob: "pnpm-lock.yaml",
	});
});

for (const [file, kind, glob] of [
	["PACKAGE.JSON", "dependency", "package.json"],
	["PNPM-LOCK.yaml", "dependency", "pnpm-lock.yaml"],
	["Src/Contracts/x.ts", "contract", "src/contracts/**"],
	["web/../package.json", "dependency", "package.json"],
	["src//contracts/x.ts", "contract", "src/contracts/**"],
	["src/contracts", "contract", "src/contracts/**"],
	["src", "contract", "src/contracts/**"],
	["src/contracts/", "contract", "src/contracts/**"],
] as const) {
	test(`${file} matches ${glob} after case folding, normalizing, or as a parent directory`, () => {
		assert.deepEqual(matchStopPath(file, STOP_PATHS), { kind, glob });
	});
}

for (const file of [
	"src/contracts-utils/a.ts",
	"src/components/x.tsx",
	"src/lib/format.ts",
	"api/handlers/hello.ts",
	"package.json.bak",
]) {
	test(`${file} is not a stop path`, () => {
		assert.equal(matchStopPath(file, STOP_PATHS), null);
	});
}

test("a directory holds a stop path that has no wildcard", () => {
	const stopPaths: StopPaths = { dependency: ["src/package.json"], contract: [] };
	assert.deepEqual(matchStopPath("src", stopPaths), {
		kind: "dependency",
		glob: "src/package.json",
	});
});

test("a double-star pattern alone does not match a file at the repo root", () => {
	const nestedOnly: StopPaths = { dependency: ["**/package.json"], contract: [] };
	assert.equal(matchStopPath("package.json", nestedOnly), null);
	assert.deepEqual(matchStopPath("web/package.json", nestedOnly), {
		kind: "dependency",
		glob: "**/package.json",
	});
	assert.deepEqual(matchStopPath("package.json", STOP_PATHS), {
		kind: "dependency",
		glob: "package.json",
	});
});

test("a globstar between two segments also matches zero directories", () => {
	const stopPaths: StopPaths = {
		dependency: [],
		contract: ["api/**/schema.graphql", "a/**/b/**/c"],
	};
	for (const file of [
		"api/schema.graphql",
		"api/v1/schema.graphql",
		"api/v1/v2/schema.graphql",
	]) {
		assert.deepEqual(
			matchStopPath(file, stopPaths),
			{ kind: "contract", glob: "api/**/schema.graphql" },
			file
		);
	}
	for (const file of ["a/b/c", "a/b/x/c", "a/x/b/c", "a/x/b/y/c"]) {
		assert.deepEqual(
			matchStopPath(file, stopPaths),
			{ kind: "contract", glob: "a/**/b/**/c" },
			file
		);
	}
	assert.equal(matchStopPath("api/schema.graphqlx", stopPaths), null);
	assert.equal(matchStopPath("apix/schema.graphql", stopPaths), null);
});

test("a brace pattern, an unknown key, and a non-string entry are config errors", () => {
	assert.throws(
		() => resolveStopPaths({ stopPaths: { contract: ["src/**/*.{ts,tsx}"] } }),
		/stopPaths\.contract pattern "src\/\*\*\/\*\.\{ts,tsx\}" uses "\{"/
	);
	assert.throws(
		() => resolveStopPaths({ stopPaths: { contracts: ["src/x/**"] } } as never),
		/unknown key "contracts"/
	);
	assert.throws(
		() => resolveStopPaths({ stopPaths: { dependency: ["a.lock", 3] } }),
		/stopPaths\.dependency holds 3, which is not a string pattern/
	);
	assert.throws(
		() => resolveStopPaths({ stopPaths: { contract: [null] } }),
		/stopPaths\.contract holds null/
	);
});

test("an empty contract list matches nothing under src/contracts/", () => {
	const stopPaths = resolveStopPaths(null);
	assert.deepEqual(stopPaths.contract, []);
	assert.equal(matchStopPath("src/contracts/x.ts", stopPaths), null);
});

test("a configured dependency list replaces the default", () => {
	const stopPaths = resolveStopPaths({ stopPaths: { dependency: ["deps.lock"] } });
	assert.deepEqual(stopPaths.dependency, ["deps.lock"]);
	assert.equal(matchStopPath("package.json", stopPaths), null);
	assert.deepEqual(matchStopPath("deps.lock", stopPaths), {
		kind: "dependency",
		glob: "deps.lock",
	});
});

test("an unset list falls back to its default", () => {
	assert.deepEqual(resolveStopPaths(undefined).dependency, DEFAULT_DEPENDENCY_FILES);
	assert.deepEqual(resolveStopPaths({ stopPaths: {} }), {
		dependency: DEFAULT_DEPENDENCY_FILES,
		contract: [],
	});
});

test("a list that is set but is not an array is a config error", () => {
	assert.throws(
		() => resolveStopPaths({ stopPaths: { contract: "src/contracts/**" } }),
		/stopPaths\.contract is "src\/contracts\/\*\*", which is not an array of patterns/
	);
	assert.throws(
		() => resolveStopPaths({ stopPaths: { dependency: 3 } }),
		/stopPaths\.dependency is 3, which is not an array of patterns/
	);
	assert.throws(
		() => resolveStopPaths({ stopPaths: { contract: null } }),
		/stopPaths\.contract is null, which is not an array of patterns/
	);
});

test("the default risk set is the hook and shared-code directories, each also at the root", () => {
	assert.deepEqual(DEFAULT_RISK_PATHS, [
		"hooks/**",
		"**/hooks/**",
		".githooks/**",
		".husky/**",
		"shared/**",
		"**/shared/**",
		"common/**",
		"**/common/**",
		"utils/**",
		"**/utils/**",
		"util/**",
		"**/util/**",
	]);
	assert.deepEqual(resolveRiskPaths(null), DEFAULT_RISK_PATHS);
	assert.deepEqual(resolveRiskPaths({}), DEFAULT_RISK_PATHS);
});

test("an absent riskPaths keeps the default and adds stopPaths.contract", () => {
	assert.deepEqual(resolveRiskPaths({ stopPaths: { contract: ["api/schema/**"] } }), [
		...DEFAULT_RISK_PATHS,
		"api/schema/**",
	]);
});

test("a set riskPaths replaces the default and still adds stopPaths.contract", () => {
	const riskSet = resolveRiskPaths({
		riskPaths: ["scripts/lib/**"],
		stopPaths: { contract: ["api/schema/**"] },
	});
	assert.deepEqual(riskSet, ["scripts/lib/**", "api/schema/**"]);
	assert.equal(matchRiskPath("utils/x.ts", riskSet), null);
	assert.equal(matchRiskPath("scripts/lib/a.mjs", riskSet), "scripts/lib/**");
	assert.equal(matchRiskPath("api/schema/types.graphql", riskSet), "api/schema/**");
});

test("an empty riskPaths turns the default off", () => {
	const riskSet = resolveRiskPaths({ riskPaths: [] });
	assert.deepEqual(riskSet, []);
	assert.equal(matchRiskPath("utils/x.ts", riskSet), null);
	assert.equal(matchRiskPath("hooks/x.mjs", riskSet), null);
});

test("a riskPaths that is not an array, holds a non-string, or uses a brace is a config error", () => {
	for (const riskPaths of ["hooks/**", 3, null, { hooks: true }]) {
		assert.throws(
			() => resolveRiskPaths({ riskPaths }),
			/riskPaths is .*, which is not an array of patterns/,
			JSON.stringify(riskPaths)
		);
	}
	assert.throws(
		() => resolveRiskPaths({ riskPaths: ["hooks/**", 3] }),
		/riskPaths holds 3, which is not a string pattern/
	);
	assert.throws(
		() => resolveRiskPaths({ riskPaths: ["src/**/*.{ts,tsx}"] }),
		/riskPaths pattern "src\/\*\*\/\*\.\{ts,tsx\}" uses "\{"/
	);
});

test("a stopPaths value resolveStopPaths rejects is a config error for the risk set too", () => {
	assert.throws(
		() => resolveRiskPaths({ stopPaths: { contract: "src/contracts/**" } }),
		/stopPaths\.contract is "src\/contracts\/\*\*"/
	);
});

for (const [file, glob] of [
	["hooks/x.mjs", "hooks/**"],
	["src/hooks/useCart.ts", "**/hooks/**"],
	[".githooks/pre-commit", ".githooks/**"],
	["shared/types.ts", "shared/**"],
	["lib/shared/x.mjs", "**/shared/**"],
	["utils/format.ts", "utils/**"],
	["src/utils/x.ts", "**/utils/**"],
	["packages/a/src/util/deep/x.ts", "**/util/**"],
	["./src/utils/x.ts", "**/utils/**"],
	["Src/Utils/X.ts", "**/utils/**"],
	["HOOKS/x.mjs", "hooks/**"],
] as const) {
	test(`${file} is a risk-path file under the default, matching ${glob}`, () => {
		assert.equal(matchRiskPath(file, resolveRiskPaths(null)), glob);
	});
}

for (const file of [
	"src/app.ts",
	"src/utilsx/a.ts",
	"hooksx/a.mjs",
	"src/hook.ts",
	"src",
	"src/utils",
]) {
	test(`${file} is not a risk-path file under the default`, () => {
		assert.equal(matchRiskPath(file, resolveRiskPaths(null)), null);
	});
}

test("a risk pattern is matched without regard to case and returned as the config spelled it", () => {
	assert.equal(matchRiskPath("scripts/lib/a.mjs", ["Scripts/Lib/**"]), "Scripts/Lib/**");
});

test("a risk pattern's middle globstar also matches zero directories", () => {
	const riskSet = ["api/**/schema.graphql"];
	assert.equal(matchRiskPath("api/schema.graphql", riskSet), "api/**/schema.graphql");
	assert.equal(matchRiskPath("api/v1/schema.graphql", riskSet), "api/**/schema.graphql");
	assert.equal(matchRiskPath("apix/schema.graphql", riskSet), null);
});

test("a directory above a risk pattern is not a risk-path file", () => {
	assert.equal(matchRiskPath("src", ["src/contracts/**"]), null);
	assert.equal(matchRiskPath("src/contracts", ["src/contracts/x.ts"]), null);
});
