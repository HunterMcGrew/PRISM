/**
 * Pins the ratchet command in real git repos: the full scan's exit paths and
 * failure messages, `--update`'s baseline rewrite, `--report --json`'s shape,
 * and the rules for which files the engine reads.
 */
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	statSync,
	symlinkSync,
	unlinkSync,
	utimesSync,
	writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

import { countFiles, entryCoversPath, type PatternEntry } from "./hooks/patterns/ratchet.mjs";

const RATCHET = fileURLToPath(new URL("./hooks/patterns/ratchet.mjs", import.meta.url));
const TEMP_DIRS: string[] = [];
const GLOBAL_CONFIG_DIR = tempDir("pattern-ratchet-gitcfg-");
const EMPTY_GLOBAL_CONFIG = path.join(GLOBAL_CONFIG_DIR, "gitconfig");
writeFileSync(EMPTY_GLOBAL_CONFIG, "");

// A run from inside a git hook inherits GIT_DIR and GIT_INDEX_FILE, which would
// point every fixture's git call at the real repo's index.
const GIT_ENV: NodeJS.ProcessEnv = Object.fromEntries(
	Object.entries({
		...process.env,
		GIT_CONFIG_GLOBAL: EMPTY_GLOBAL_CONFIG,
		GIT_CONFIG_NOSYSTEM: "1",
		GIT_AUTHOR_NAME: "Test",
		GIT_AUTHOR_EMAIL: "test@example.com",
		GIT_COMMITTER_NAME: "Test",
		GIT_COMMITTER_EMAIL: "test@example.com",
	}).filter(
		([key]) => !["GIT_DIR", "GIT_INDEX_FILE", "GIT_WORK_TREE", "GIT_COMMON_DIR"].includes(key)
	)
);
const CATASTROPHIC = "^(a+)+$";
const CATASTROPHIC_TEXT = `${"a".repeat(40)}!`;

after(() => {
	for (const dir of TEMP_DIRS) rmSync(dir, { recursive: true, force: true });
});

function tempDir(prefix: string): string {
	const dir = mkdtempSync(path.join(os.tmpdir(), prefix));
	TEMP_DIRS.push(dir);

	return dir;
}

function git(cwd: string, ...args: string[]): string {
	return execFileSync("git", args, { cwd, env: GIT_ENV, encoding: "utf8" });
}

function write(repo: string, file: string, content: string | Buffer): void {
	const target = path.join(repo, file);
	mkdirSync(path.dirname(target), { recursive: true });
	writeFileSync(target, content);
}

function entry(overrides: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		id: "no-legacy-fetch",
		regex: "legacyFetch\\(",
		globs: ["src/**/*.ts", "src/*.ts"],
		replacement: "Call apiClient.get instead.",
		exemplar: "src/api/client.ts",
		reason: "legacyFetch skips the auth header.",
		...overrides,
	};
}

function registry(...entries: Record<string, unknown>[]): string {
	return `${JSON.stringify({ schemaVersion: 1, entries }, null, "\t")}\n`;
}

function baseline(counts: Record<string, number>): string {
	return `${JSON.stringify({ schemaVersion: 1, counts }, null, "\t")}\n`;
}

/**
 * A committed repo holding `src/api/client.ts` (the exemplar, no matches),
 * `src/a.ts` with two legacyFetch calls, and `src/b.ts` with one, plus the
 * given files, which may override those.
 */
function createRepo(files: Record<string, string | Buffer> = {}): string {
	const repo = tempDir("pattern-ratchet-");
	git(repo, "init", "-q");
	const all = {
		"src/api/client.ts": "export const get = apiClient.get;\n",
		"src/a.ts": "legacyFetch(1);\nlegacyFetch(2);\n",
		"src/b.ts": "legacyFetch(3);\n",
		...files,
	};
	for (const [file, content] of Object.entries(all)) write(repo, file, content);
	git(repo, "add", "-A");
	git(repo, "commit", "-q", "-m", "ACME-1: Base");

	return repo;
}

function runRatchet(cwd: string, args: string[] = []) {
	return spawnSync(process.execPath, [RATCHET, ...args], {
		cwd,
		env: GIT_ENV,
		encoding: "utf8",
	});
}

function report(cwd: string, args: string[] = []) {
	const result = runRatchet(cwd, ["--report", "--json", ...args]);
	assert.equal(result.status, 0, result.stderr);

	return JSON.parse(result.stdout) as {
		schemaVersion: number;
		entries: {
			id: string;
			count: number | null;
			baseline: number | null;
			exemplar: string;
			timedOut: boolean;
		}[];
	};
}

function canSymlink(): boolean {
	const dir = tempDir("pattern-ratchet-link-");
	try {
		symlinkSync(path.join(dir, "target"), path.join(dir, "link"));

		return true;
	} catch {
		return false;
	}
}

/** Asserts the output carries the entry's three remedy fields. */
function assertRemedy(output: string): void {
	assert.match(output, /Call apiClient\.get instead\./);
	assert.match(output, /src\/api\/client\.ts/);
	assert.match(output, /legacyFetch skips the auth header\./);
}

describe("ratchet.mjs full scan", () => {
	test("exits 0 with one line when no registry exists", () => {
		const repo = createRepo();

		const result = runRatchet(repo);

		assert.equal(result.status, 0, result.stderr);
		assert.equal(result.stdout.trim().split("\n").length, 1);
		assert.match(result.stdout, /\.prism\/patterns\.json/);
	});

	test("exits 0 when every total equals its baseline", () => {
		const repo = createRepo({
			".prism/patterns.json": registry(entry()),
			".prism/patterns-baseline.json": baseline({ "no-legacy-fetch": 3 }),
		});

		const result = runRatchet(repo);

		assert.equal(result.status, 0, result.stdout + result.stderr);
	});

	test("exits 0 for an empty entries list", () => {
		const repo = createRepo({ ".prism/patterns.json": registry() });

		assert.equal(runRatchet(repo).status, 0);
	});

	test("exits 1 on a rise, naming the entry, the counts, the remedy, and each matching file", () => {
		const repo = createRepo({
			".prism/patterns.json": registry(entry()),
			".prism/patterns-baseline.json": baseline({ "no-legacy-fetch": 2 }),
		});

		const result = runRatchet(repo);

		assert.equal(result.status, 1, result.stderr);
		assert.match(result.stdout, /no-legacy-fetch: 3 matches, above its baseline of 2/);
		assertRemedy(result.stdout);
		assert.match(result.stdout, /src\/a\.ts: 2/);
		assert.match(result.stdout, /src\/b\.ts: 1/);
	});

	test("exits 1 on a looser baseline, naming each matching file and --update", () => {
		const repo = createRepo({
			".prism/patterns.json": registry(entry()),
			".prism/patterns-baseline.json": baseline({ "no-legacy-fetch": 5 }),
		});

		const result = runRatchet(repo);

		assert.equal(result.status, 1, result.stderr);
		assert.match(result.stdout, /no-legacy-fetch: 3 matches, below its baseline of 5/);
		assert.match(result.stdout, /--update/);
		assertRemedy(result.stdout);
		assert.match(result.stdout, /src\/a\.ts: 2/);
		assert.match(result.stdout, /src\/b\.ts: 1/);
	});

	test("exits 1 when the baseline has no count for an entry", () => {
		const repo = createRepo({
			".prism/patterns.json": registry(entry()),
			".prism/patterns-baseline.json": baseline({}),
		});

		const result = runRatchet(repo);

		assert.equal(result.status, 1, result.stderr);
		assert.match(result.stdout, /no-legacy-fetch: 3 matches and no baseline count/);
		assertRemedy(result.stdout);
	});

	test("exits 1 for every entry when the baseline file is missing", () => {
		const repo = createRepo({ ".prism/patterns.json": registry(entry()) });

		const result = runRatchet(repo);

		assert.equal(result.status, 1, result.stderr);
		assert.match(result.stdout, /no-legacy-fetch: 3 matches and no baseline count/);
	});

	test("exits 1 when the baseline holds an id the registry lacks", () => {
		const repo = createRepo({
			".prism/patterns.json": registry(entry()),
			".prism/patterns-baseline.json": baseline({ "no-legacy-fetch": 3, retired: 4 }),
		});

		const result = runRatchet(repo);

		assert.equal(result.status, 1, result.stderr);
		assert.match(result.stdout, /retired/);
		assert.match(result.stdout, /--update/);
	});

	test("exits 1 when the exemplar is missing", () => {
		const repo = createRepo({
			".prism/patterns.json": registry(entry({ exemplar: "src/gone.ts" })),
			".prism/patterns-baseline.json": baseline({ "no-legacy-fetch": 3 }),
		});

		const result = runRatchet(repo);

		assert.equal(result.status, 1, result.stderr);
		assert.match(result.stdout, /no-legacy-fetch: exemplar src\/gone\.ts is missing/);
		assert.match(result.stdout, /Call apiClient\.get instead\./);
	});

	test("exits 1 when the exemplar is binary, reading it as missing", () => {
		const repo = createRepo({
			".prism/patterns.json": registry(entry()),
			".prism/patterns-baseline.json": baseline({ "no-legacy-fetch": 3 }),
			"src/api/client.ts": Buffer.concat([Buffer.from("apiClient.get"), Buffer.from([0])]),
		});

		const result = runRatchet(repo);

		assert.equal(result.status, 1, result.stderr);
		assert.match(result.stdout, /no-legacy-fetch: exemplar src\/api\/client\.ts is missing/);
		assert.equal(report(repo).entries[0]?.exemplar, "missing");
	});

	test("exits 1 when the exemplar matches its own regex, even outside the globs", () => {
		const repo = createRepo({
			".prism/patterns.json": registry(entry({ exemplar: "docs/example.md" })),
			".prism/patterns-baseline.json": baseline({ "no-legacy-fetch": 3 }),
			"docs/example.md": "Never call legacyFetch(x).\n",
		});

		const result = runRatchet(repo);

		assert.equal(result.status, 1, result.stderr);
		assert.match(result.stdout, /no-legacy-fetch: exemplar docs\/example\.md matches its own pattern 1 time/);
	});

	test("exits 2 on a malformed registry, naming the entry and field", () => {
		const repo = createRepo({
			".prism/patterns.json": registry(entry({ flags: "g" })),
			".prism/patterns-baseline.json": baseline({ "no-legacy-fetch": 3 }),
		});

		const result = runRatchet(repo);

		assert.equal(result.status, 2);
		assert.match(result.stderr, /no-legacy-fetch/);
		assert.match(result.stderr, /flags/);
	});

	test("exits 2 on a malformed baseline, naming the key", () => {
		const repo = createRepo({
			".prism/patterns.json": registry(entry()),
			".prism/patterns-baseline.json": baseline({ "no-legacy-fetch": -3 }),
		});

		const result = runRatchet(repo);

		assert.equal(result.status, 2);
		assert.match(result.stderr, /no-legacy-fetch/);
	});

	test("exits 2 on a usage error", () => {
		const repo = createRepo();
		const usageErrors = [
			["--bogus"],
			["extra"],
			["--update", "--update"],
			["--update", "--report", "--json"],
			["--json"],
			["--timeout-ms"],
			["--timeout-ms", "abc"],
		];

		for (const args of usageErrors) {
			assert.equal(runRatchet(repo, args).status, 2, args.join(" "));
		}
	});

	test("exits 2 in a directory outside a git repo", () => {
		const outside = tempDir("pattern-ratchet-outside-");

		const result = spawnSync(process.execPath, [RATCHET], {
			cwd: outside,
			env: { ...GIT_ENV, GIT_CEILING_DIRECTORIES: path.dirname(outside) },
			encoding: "utf8",
		});

		assert.equal(result.status, 2);
		assert.match(result.stderr, /not inside a git repo/);
	});

	test("does not count src/a.ts for the glob src/**/*.ts alone", () => {
		const repo = createRepo({
			".prism/patterns.json": registry(entry({ globs: ["src/**/*.ts"] })),
			"src/nested/c.ts": "legacyFetch(4);\n",
		});

		const [only] = report(repo).entries;

		assert.equal(only?.count, 1);
	});
});

describe("entryCoversPath", () => {
	const typedEntry: PatternEntry = {
		id: "no-legacy-fetch",
		regex: "legacyFetch\\(",
		globs: [],
		replacement: "Call apiClient.get instead.",
		exemplar: "src/api/client.ts",
		reason: "legacyFetch skips the auth header.",
	};

	test("is true for a path a glob matches and false for the registry and baseline", () => {
		const everything: PatternEntry = { ...typedEntry, globs: ["**"] };

		assert.equal(entryCoversPath(everything, "src/a.ts"), true);
		assert.equal(entryCoversPath(everything, ".prism/patterns.json"), false);
		assert.equal(entryCoversPath(everything, ".prism/patterns-baseline.json"), false);
	});

	test("follows the compileMatcher dialect, where src/**/*.ts needs a directory under src", () => {
		const nested: PatternEntry = { ...typedEntry, globs: ["src/**/*.ts"] };

		assert.equal(entryCoversPath(nested, "src/a.ts"), false);
		assert.equal(entryCoversPath(nested, "src/x/a.ts"), true);
	});
});

describe("ratchet.mjs --update", () => {
	test("lowers, adds, drops, keeps risen and timed-out counts, and writes sorted tab-indented JSON", () => {
		const repo = createRepo({
			".prism/patterns.json": registry(
				entry({ id: "fell", regex: "fellMark" }),
				entry({ id: "rose", regex: "roseMark" }),
				entry({ id: "brand-new", regex: "newMark" }),
				entry({ id: "slow-old", regex: CATASTROPHIC, globs: ["slow.txt"] }),
				entry({ id: "slow-new", regex: CATASTROPHIC, globs: ["slow.txt"] })
			),
			".prism/patterns-baseline.json": baseline({
				rose: 1,
				fell: 4,
				retired: 7,
				"slow-old": 2,
			}),
			"src/marks.ts": "fellMark fellMark roseMark roseMark roseMark newMark\n",
			"slow.txt": CATASTROPHIC_TEXT,
		});

		const result = runRatchet(repo, ["--update", "--timeout-ms", "2000"]);

		assert.equal(result.status, 1, result.stderr);
		assert.match(result.stdout, /rose/);
		assert.match(result.stdout, /slow-old/);
		assert.match(result.stdout, /slow-new/);
		assert.equal(
			readFileSync(path.join(repo, ".prism/patterns-baseline.json"), "utf8"),
			'{\n\t"schemaVersion": 1,\n\t"counts": {\n\t\t"brand-new": 1,\n\t\t"fell": 2,\n\t\t"rose": 1,\n\t\t"slow-old": 2\n\t}\n}\n'
		);
	});

	test("leaves the baseline's bytes and mtime alone when nothing changed", () => {
		const repo = createRepo({
			".prism/patterns.json": registry(entry()),
			".prism/patterns-baseline.json": baseline({ "no-legacy-fetch": 3 }),
		});
		const file = path.join(repo, ".prism/patterns-baseline.json");
		const past = new Date("2020-01-01T00:00:00Z");
		utimesSync(file, past, past);
		const before = readFileSync(file);

		const result = runRatchet(repo, ["--update"]);

		assert.equal(result.status, 0, result.stdout + result.stderr);
		assert.deepEqual(readFileSync(file), before);
		assert.equal(statSync(file).mtimeMs, past.getTime());
	});

	test("creates the baseline when it is missing", () => {
		const repo = createRepo({ ".prism/patterns.json": registry(entry()) });

		const result = runRatchet(repo, ["--update"]);

		assert.equal(result.status, 0, result.stdout + result.stderr);
		assert.equal(
			readFileSync(path.join(repo, ".prism/patterns-baseline.json"), "utf8"),
			baseline({ "no-legacy-fetch": 3 })
		);
	});

	test("writes nothing and exits 0 with no registry", () => {
		const repo = createRepo();

		const result = runRatchet(repo, ["--update"]);

		assert.equal(result.status, 0, result.stderr);
		assert.equal(existsSync(path.join(repo, ".prism/patterns-baseline.json")), false);
	});

	test("still writes the counts and exits 1 naming a missing or self-matching exemplar", () => {
		const repo = createRepo({
			".prism/patterns.json": registry(
				entry({ exemplar: "src/gone.ts" }),
				entry({ id: "self-match", regex: "selfMark", exemplar: "src/self.ts" })
			),
			".prism/patterns-baseline.json": baseline({ "no-legacy-fetch": 5 }),
			"src/self.ts": "selfMark\n",
		});

		const result = runRatchet(repo, ["--update"]);

		assert.equal(result.status, 1, result.stderr);
		assert.match(result.stdout, /src\/gone\.ts/);
		assert.match(result.stdout, /src\/self\.ts/);
		assert.equal(
			readFileSync(path.join(repo, ".prism/patterns-baseline.json"), "utf8"),
			baseline({ "no-legacy-fetch": 3, "self-match": 1 })
		);
	});

	test("exits 2 and leaves a malformed baseline alone", () => {
		const repo = createRepo({
			".prism/patterns.json": registry(entry()),
			".prism/patterns-baseline.json": "{ broken",
		});

		const result = runRatchet(repo, ["--update"]);

		assert.equal(result.status, 2);
		assert.equal(readFileSync(path.join(repo, ".prism/patterns-baseline.json"), "utf8"), "{ broken");
	});
});

describe("ratchet.mjs --report --json", () => {
	test("prints each entry's count, baseline, and exemplar state, and exits 0 on a rise", () => {
		const repo = createRepo({
			".prism/patterns.json": registry(
				entry(),
				entry({ id: "unbaselined", regex: "noSuchCall", exemplar: "src/a.ts" }),
				entry({ id: "self-match", regex: "selfMark", exemplar: "src/self.ts" })
			),
			".prism/patterns-baseline.json": baseline({ "no-legacy-fetch": 1, "self-match": 1 }),
			"src/self.ts": "selfMark\n",
		});

		assert.deepEqual(report(repo), {
			schemaVersion: 1,
			entries: [
				{ id: "no-legacy-fetch", count: 3, baseline: 1, exemplar: "ok", timedOut: false },
				{ id: "unbaselined", count: 0, baseline: null, exemplar: "ok", timedOut: false },
				{ id: "self-match", count: 1, baseline: 1, exemplar: "matches-own-pattern", timedOut: false },
			],
		});
	});

	test("reports a timed-out entry as count null and exemplar unknown, or missing when it is", () => {
		const repo = createRepo({
			".prism/patterns.json": registry(
				entry({ id: "slow", regex: CATASTROPHIC, globs: ["slow.txt"] }),
				entry({ id: "slow-gone", regex: CATASTROPHIC, globs: ["slow.txt"], exemplar: "gone.ts" })
			),
			"slow.txt": CATASTROPHIC_TEXT,
		});

		assert.deepEqual(report(repo, ["--timeout-ms", "500"]).entries, [
			{ id: "slow", count: null, baseline: null, exemplar: "unknown", timedOut: true },
			{ id: "slow-gone", count: null, baseline: null, exemplar: "missing", timedOut: true },
		]);
	});

	test("prints an empty list with no registry", () => {
		assert.deepEqual(report(createRepo()), { schemaVersion: 1, entries: [] });
	});

	test("exits 2 on a malformed registry or baseline, and for --report without --json", () => {
		const badRegistry = createRepo({ ".prism/patterns.json": "{" });
		const badBaseline = createRepo({
			".prism/patterns.json": registry(entry()),
			".prism/patterns-baseline.json": baseline({ "no-legacy-fetch": 1.5 }),
		});

		assert.equal(runRatchet(badRegistry, ["--report", "--json"]).status, 2);
		assert.equal(runRatchet(badBaseline, ["--report", "--json"]).status, 2);
		assert.equal(runRatchet(createRepo(), ["--report"]).status, 2);
	});
});

describe("files the engine reads", () => {
	test("skips a symlink entry checked out as a plain file, as core.symlinks=false does", () => {
		const repo = createRepo({
			".prism/patterns.json": registry(entry({ globs: ["*.txt"], exemplar: "src/api/client.ts" })),
			"plain.txt": "legacyFetch(1);\n",
		});
		const blob = git(repo, "hash-object", "-w", "plain.txt").trim();
		write(repo, "as-link.txt", "legacyFetch(2);\n");
		git(repo, "update-index", "--add", "--cacheinfo", `120000,${blob},as-link.txt`);

		const [only] = report(repo).entries;

		assert.equal(only?.count, 1);
	});

	test(
		"counts only regular tracked files and reads an untracked or symlinked exemplar as missing",
		{ skip: !canSymlink() && "this platform cannot create symlinks" },
		() => {
			const outside = tempDir("pattern-ratchet-outside-file-");
			writeFileSync(path.join(outside, "secret.txt"), "copy_me copy_me copy_me\n");
			mkdirSync(path.join(outside, "dir"));
			writeFileSync(path.join(outside, "dir", "f.txt"), "copy_me copy_me\n");
			const repo = createRepo({
				".prism/patterns.json": registry(
					entry({ id: "copy-me", regex: "copy.me", flags: "i", globs: ["**"], exemplar: "good.txt" }),
					entry({ id: "untracked-exemplar", regex: "zzzz", globs: ["none/*"], exemplar: "fresh.txt" }),
					entry({ id: "symlink-exemplar", regex: "zzzz", globs: ["none/*"], exemplar: "link-exemplar.txt" })
				),
				".prism/patterns-baseline.json": baseline({ "copy-me": 3 }),
				"good.txt": "nothing to see\n",
				"regular.txt": "COPY_ME\n",
				"nested/regular.txt": "COPY_ME and COPY_ME\n",
				"binary.bin": Buffer.concat([Buffer.from("COPY_ME"), Buffer.from([0]), Buffer.from("COPY_ME")]),
				"replaced.txt": "COPY_ME\n",
				"dirlink/f.txt": "COPY_ME\n",
				"deleted.txt": "COPY_ME\n",
			});
			symlinkSync("regular.txt", path.join(repo, "link.txt"));
			symlinkSync("good.txt", path.join(repo, "link-exemplar.txt"));
			const blob = git(repo, "hash-object", "-w", "good.txt").trim();
			git(repo, "update-index", "--add", "--cacheinfo", `160000,${blob},sub`);
			git(repo, "add", "link.txt", "link-exemplar.txt");
			git(repo, "commit", "-q", "-m", "ACME-2: Links");
			write(repo, "sub/inside.txt", "COPY_ME\n");
			write(repo, "untracked.txt", "COPY_ME\n");
			write(repo, "fresh.txt", "nothing\n");
			unlinkSync(path.join(repo, "replaced.txt"));
			symlinkSync(path.join(outside, "secret.txt"), path.join(repo, "replaced.txt"));
			rmSync(path.join(repo, "dirlink"), { recursive: true });
			symlinkSync(path.join(outside, "dir"), path.join(repo, "dirlink"));
			unlinkSync(path.join(repo, "deleted.txt"));

			const entries = report(repo).entries;

			assert.deepEqual(
				entries.map(({ id, count, exemplar }) => ({ id, count, exemplar })),
				[
					{ id: "copy-me", count: 3, exemplar: "ok" },
					{ id: "untracked-exemplar", count: 0, exemplar: "missing" },
					{ id: "symlink-exemplar", count: 0, exemplar: "missing" },
				]
			);
		}
	);

	test(
		"exits 2 on a registry or baseline reached through a symlink, and --update writes nothing outside the repo",
		{ skip: !canSymlink() && "this platform cannot create symlinks" },
		() => {
			const outside = tempDir("pattern-ratchet-outside-registry-");
			const outsideRegistry = path.join(outside, "patterns.json");
			const outsideBaseline = path.join(outside, "patterns-baseline.json");
			writeFileSync(outsideRegistry, registry(entry()));
			writeFileSync(outsideBaseline, baseline({ "no-legacy-fetch": 5 }));

			const linkedRegistry = createRepo();
			mkdirSync(path.join(linkedRegistry, ".prism"));
			symlinkSync(outsideRegistry, path.join(linkedRegistry, ".prism/patterns.json"));

			const linkedBaseline = createRepo({ ".prism/patterns.json": registry(entry()) });
			symlinkSync(outsideBaseline, path.join(linkedBaseline, ".prism/patterns-baseline.json"));

			const linkedFolder = createRepo();
			symlinkSync(outside, path.join(linkedFolder, ".prism"));
			unlinkSync(outsideBaseline);

			for (const repo of [linkedRegistry, linkedFolder]) {
				for (const args of [[], ["--update"], ["--report", "--json"]]) {
					const result = runRatchet(repo, args);
					assert.equal(result.status, 2, `${args.join(" ")}: ${result.stdout}`);
					assert.match(result.stderr, /patterns\.json .*symlink/);
				}
			}

			assert.equal(existsSync(outsideBaseline), false);
			writeFileSync(outsideBaseline, baseline({ "no-legacy-fetch": 5 }));
			for (const args of [[], ["--update"], ["--report", "--json"]]) {
				const result = runRatchet(linkedBaseline, args);
				assert.equal(result.status, 2, `${args.join(" ")}: ${result.stdout}`);
				assert.match(result.stderr, /patterns-baseline\.json .*symlink/);
			}

			assert.equal(readFileSync(outsideBaseline, "utf8"), baseline({ "no-legacy-fetch": 5 }));
		}
	);
});

describe("countFiles", () => {
	const legacyFetch = entry({ globs: ["*", "src/*.ts"] }) as unknown as PatternEntry;

	test("skips a file given with text whose first 8,000 bytes hold a NUL, and counts one without", () => {
		const files = [
			{ path: "src/binary.ts", text: "legacyFetch(\0" },
			{ path: "src/text.ts", text: "legacyFetch(" },
		];

		const result = countFiles([legacyFetch], files, { root: os.tmpdir(), timeoutMs: 5000 });

		assert.deepEqual(result, { counts: { "no-legacy-fetch": { "src/text.ts": 1 } }, timedOut: [] });
	});

	test("counts a file whose path is __proto__", () => {
		const result = countFiles([legacyFetch], [{ path: "__proto__", text: "legacyFetch(" }], {
			root: os.tmpdir(),
			timeoutMs: 5000,
		});

		assert.deepEqual(result, { counts: { "no-legacy-fetch": { ["__proto__"]: 1 } }, timedOut: [] });
	});
});
