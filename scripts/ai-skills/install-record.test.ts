/**
 * Tests for `install-record.ts`: the record's read and atomic write, and the
 * path validation eject runs before it touches any recorded path.
 */
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import test from "node:test";
import assert from "node:assert/strict";

import {
	buildInstallRecordScope,
	INSTALL_RECORD_FILENAME,
	type InstallRecord,
	readInstallRecord,
	resolveRecordedPath,
	writeInstallRecord,
} from "./install-record";
import { classifyPath } from "./ownership";
import type { PathDefinitions } from "./utils";

const PATH_DEFINITIONS: PathDefinitions = {
	canonical: {
		skillsRoot: ".ai-skills/skills",
		contentRoot: ".prism",
		templatesContentRoot: "templates/install/.prism",
	},
	generated: {
		claudeSkillsRoot: ".claude/skills",
		claudeAgentsRoot: ".claude/agents",
		codexSkillsRoot: ".agents/skills",
		codexAgentsRoot: ".codex/agents",
		codexConfigFile: ".codex/codex-config.toml",
		cursorSkillsRoot: ".cursor/skills",
		platformContentCopies: { claude: ".claude", codex: ".codex", cursor: ".cursor" },
	},
};

const SAMPLE_RECORD: InstallRecord = {
	schemaVersion: 1,
	created: { ".claude/hooks/hook.mjs": "sha256:abc" },
	createdDirs: [".claude/hooks"],
	replaced: {
		".cursor/rules/next-image.mdc": { backup: ".cursor/rules/next-image.mdc.bak", hash: "sha256:def" },
	},
	edits: {
		".ai-skills/definitions/paths.json": {
			kind: "json-keys",
			added: { "generated.cursorSkillsRoot": ".cursor/skills" },
			prior: "{}\n",
		},
		".claude/settings.json": { kind: "hook-registration", prior: null },
		".gitignore": { kind: "lines", added: [".prism/git-gates-state.*.json"], addedSeparator: true, created: false },
		".codex/config.toml": {
			kind: "toml-key",
			key: "project_doc_max_bytes",
			value: 196608,
			prior: 65536,
			created: false,
		},
		"AGENTS.md": { kind: "agents-md-block", prior: "\n" },
	},
	gitHooksPath: { local: ".githooks", worktree: null },
};

async function withTempRepo(check: (repoRoot: string) => Promise<void>): Promise<void> {
	const tempRoot = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "prism-install-record-")));
	try {
		await check(tempRoot);
	} finally {
		await fs.rm(tempRoot, { force: true, recursive: true });
	}
}

test("writeInstallRecord and readInstallRecord round-trip the record at .prism/.install-record.json", async () => {
	await withTempRepo(async (repoRoot) => {
		await writeInstallRecord(repoRoot, SAMPLE_RECORD);

		assert.deepEqual(await readInstallRecord(repoRoot), SAMPLE_RECORD);
		assert.deepEqual(await fs.readdir(path.join(repoRoot, ".prism")), [INSTALL_RECORD_FILENAME]);
	});
});

test("writeInstallRecord replaces an existing record whole", async () => {
	await withTempRepo(async (repoRoot) => {
		await writeInstallRecord(repoRoot, SAMPLE_RECORD);
		const next: InstallRecord = { ...SAMPLE_RECORD, created: {}, createdDirs: [] };
		await writeInstallRecord(repoRoot, next);

		assert.deepEqual(await readInstallRecord(repoRoot), next);
		assert.deepEqual(await fs.readdir(path.join(repoRoot, ".prism")), [INSTALL_RECORD_FILENAME]);
	});
});

test("readInstallRecord returns null when no record exists", async () => {
	await withTempRepo(async (repoRoot) => {
		assert.equal(await readInstallRecord(repoRoot), null);
	});
});

test("readInstallRecord throws on a record that does not parse or has another schema version", async () => {
	await withTempRepo(async (repoRoot) => {
		const recordPath = path.join(repoRoot, ".prism", INSTALL_RECORD_FILENAME);
		await fs.mkdir(path.dirname(recordPath), { recursive: true });

		await fs.writeFile(recordPath, "{not json");
		await assert.rejects(readInstallRecord(repoRoot), /install record/);

		await fs.writeFile(recordPath, JSON.stringify({ ...SAMPLE_RECORD, schemaVersion: 2 }));
		await assert.rejects(readInstallRecord(repoRoot), /schemaVersion/);

		await fs.writeFile(recordPath, JSON.stringify({ ...SAMPLE_RECORD, created: [] }));
		await assert.rejects(readInstallRecord(repoRoot), /created/);
	});
});

test("classifyPath leaves the install record unknown, so the file pass never touches it", () => {
	assert.equal(classifyPath(INSTALL_RECORD_FILENAME), "unknown");
});

test("resolveRecordedPath accepts paths under the roots adopt writes and the shared-file allowlist", async () => {
	await withTempRepo(async (repoRoot) => {
		const scope = buildInstallRecordScope(PATH_DEFINITIONS);

		for (const recorded of [
			".claude/hooks/hook.mjs",
			".githooks/pre-commit",
			".githooks",
			".agents/skills/prism-review/SKILL.md",
			".prism/rules/code-standards.md",
			".codex/codex-config.toml",
			".gitignore",
			".gitattributes",
			"AGENTS.md",
			"REVIEW.md",
			".ai-skills/definitions/paths.json",
			".git/info/exclude",
		]) {
			const result = await resolveRecordedPath(repoRoot, recorded, scope);
			assert.deepEqual(result, { ok: true, absolutePath: path.join(repoRoot, ...recorded.split("/")) }, recorded);
		}
	});
});

test("resolveRecordedPath refuses absolute paths, .. segments, backslashes, and paths outside the scope", async () => {
	await withTempRepo(async (repoRoot) => {
		const scope = buildInstallRecordScope(PATH_DEFINITIONS);

		for (const recorded of [
			"/etc/passwd",
			"C:/Windows/system.ini",
			"../outside",
			".prism/../../outside",
			".claude\\hooks\\hook.mjs",
			"",
			"src/x.ts",
			".git/config",
			".git/hooks/pre-commit",
			".ai-skills/config.json",
			"package.json",
		]) {
			const result = await resolveRecordedPath(repoRoot, recorded, scope);
			assert.equal(result.ok, false, `expected ${JSON.stringify(recorded)} to be refused`);
		}
	});
});

test("resolveRecordedPath refuses a path whose parent resolves outside the repo through a symlink", async () => {
	await withTempRepo(async (repoRoot) => {
		const outside = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "prism-install-record-outside-")));
		try {
			await fs.writeFile(path.join(outside, "sentinel"), "keep");
			await fs.mkdir(path.join(repoRoot, ".claude"), { recursive: true });
			await fs.symlink(outside, path.join(repoRoot, ".claude", "hooks"), "dir");

			const result = await resolveRecordedPath(
				repoRoot,
				".claude/hooks/sentinel",
				buildInstallRecordScope(PATH_DEFINITIONS)
			);

			assert.equal(result.ok, false);
			assert.match(result.ok ? "" : result.reason, /outside the repo/);
		} finally {
			await fs.rm(outside, { force: true, recursive: true });
		}
	});
});

test("resolveRecordedPath refuses a symlink at the target rather than following it", async () => {
	await withTempRepo(async (repoRoot) => {
		await fs.mkdir(path.join(repoRoot, ".githooks"), { recursive: true });
		await fs.writeFile(path.join(repoRoot, "target.txt"), "keep");
		await fs.symlink(path.join(repoRoot, "target.txt"), path.join(repoRoot, ".githooks", "pre-commit"));

		const result = await resolveRecordedPath(repoRoot, ".githooks/pre-commit", buildInstallRecordScope(PATH_DEFINITIONS));

		assert.equal(result.ok, false);
		assert.match(result.ok ? "" : result.reason, /symlink/);
	});
});

test("buildInstallRecordScope drops a configured root that is the repo root, escapes it, or sits in .git", async () => {
	await withTempRepo(async (repoRoot) => {
		const scope = buildInstallRecordScope({
			...PATH_DEFINITIONS,
			generated: {
				...PATH_DEFINITIONS.generated,
				claudeSkillsRoot: ".",
				codexSkillsRoot: "../elsewhere",
				cursorSkillsRoot: ".git/hooks",
			},
		});

		for (const recorded of ["src/x.ts", ".git/hooks/pre-commit"]) {
			const result = await resolveRecordedPath(repoRoot, recorded, scope);
			assert.equal(result.ok, false, recorded);
		}
	});
});

test("resolveRecordedPath refuses a path whose in-repo ancestor is a symlink, even to a dir inside the repo", async () => {
	await withTempRepo(async (repoRoot) => {
		const scope = buildInstallRecordScope(PATH_DEFINITIONS);
		await fs.mkdir(path.join(repoRoot, "src"), { recursive: true });
		await fs.writeFile(path.join(repoRoot, "src", "app.ts"), "keep");
		await fs.symlink("src", path.join(repoRoot, ".githooks"), "dir");

		const intoSource = await resolveRecordedPath(repoRoot, ".githooks/app.ts", scope);
		assert.equal(intoSource.ok, false, "a symlinked .githooks would hand eject the host's src/app.ts");

		await fs.rm(path.join(repoRoot, ".githooks"));
		await fs.mkdir(path.join(repoRoot, ".git"), { recursive: true });
		await fs.symlink(".git", path.join(repoRoot, ".githooks"), "dir");

		const intoGit = await resolveRecordedPath(repoRoot, ".githooks/config", scope);
		assert.equal(intoGit.ok, false, "a symlinked .githooks would hand eject .git/config");
	});
});

test("resolveRecordedPath refuses a path inside a host tool's nested worktrees", async () => {
	await withTempRepo(async (repoRoot) => {
		const scope = buildInstallRecordScope(PATH_DEFINITIONS);

		for (const recorded of [".claude/worktrees", ".claude/worktrees/feature/AGENTS.md", ".codex/worktrees/x/.prism/lessons.md"]) {
			const result = await resolveRecordedPath(repoRoot, recorded, scope);
			assert.equal(result.ok, false, recorded);
		}
		assert.equal(
			(await resolveRecordedPath(repoRoot, ".claude/worktrees-notes.md", scope)).ok,
			true,
			"only the worktrees directory itself is excluded"
		);
	});
});

test("readInstallRecord throws on an edit whose fields do not match its kind", async () => {
	await withTempRepo(async (repoRoot) => {
		const recordPath = path.join(repoRoot, ".prism", INSTALL_RECORD_FILENAME);
		await fs.mkdir(path.dirname(recordPath), { recursive: true });

		for (const edit of [
			{ kind: "lines" },
			{ kind: "lines", added: [1], addedSeparator: false, created: false },
			{ kind: "lines", added: [], addedSeparator: "yes", created: false },
			{ kind: "toml-key", key: "project_doc_max_bytes", value: "196608", prior: null, created: false },
			{ kind: "toml-key", key: "project_doc_max_bytes", value: 196608, prior: null },
			{ kind: "json-keys", added: { a: 1 }, prior: "{}" },
			{ kind: "json-keys", added: {} },
			{ kind: "hook-registration" },
			{ kind: "agents-md-block", prior: 3 },
		]) {
			await fs.writeFile(recordPath, JSON.stringify({ ...SAMPLE_RECORD, edits: { ".gitignore": edit } }));
			await assert.rejects(readInstallRecord(repoRoot), /edit/, JSON.stringify(edit));
		}
	});
});
