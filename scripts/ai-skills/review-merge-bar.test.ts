/**
 * Suite for `review/merge-bar.mjs`: the merge bar holds only for a bare
 * `clean` record line whose sha is the head or an ancestor of it, with every
 * later commit exempt. Each case builds a throwaway git repo and runs the
 * script as the session does.
 */
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const SCRIPT = path.join(
	path.dirname(fileURLToPath(import.meta.url)),
	"hooks",
	"review",
	"merge-bar.mjs"
);

const PLAN_DIR = path.join(".prism", "plans", "x");

interface Repo {
	root: string;
	git: (...args: string[]) => string;
	commit: (subject: string, files: Record<string, string>) => string;
	writePlan: (reviewLines: string[]) => string;
}

const FILLED_READINESS = ["Retro: .prism/retros/x.md"];

function readinessText(readiness: string[] | null): string {
	return readiness === null ? "" : ["## PR Readiness", "", ...readiness, ""].join("\n");
}

/** Writes the plan with the given `## PR Readiness` lines, or with no such section for null. */
function writePlanAt(root: string, reviewLines: string[], readiness: string[] | null): string {
	const planPath = path.join(root, PLAN_DIR, "plan.md");
	mkdirSync(path.dirname(planPath), { recursive: true });
	writeFileSync(
		planPath,
		["---", "status: approved", "---", "", "## Review", "", ...reviewLines, ""].join("\n") +
			readinessText(readiness)
	);

	return planPath;
}

function withRepo(run: (repo: Repo) => void): void {
	const root = mkdtempSync(path.join(os.tmpdir(), "merge-bar-"));

	const git = (...args: string[]) =>
		execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], {
			cwd: root,
			encoding: "utf8",
		}).trim();

	const commit = (subject: string, files: Record<string, string>) => {
		for (const [file, content] of Object.entries(files)) {
			mkdirSync(path.join(root, path.dirname(file)), { recursive: true });
			writeFileSync(path.join(root, file), content);
		}
		git("add", "--all");
		git("commit", "-q", "--allow-empty", "-m", subject);

		return git("rev-parse", "HEAD");
	};

	const writePlan = (reviewLines: string[]) => {
		const planPath = path.join(root, PLAN_DIR, "plan.md");
		mkdirSync(path.dirname(planPath), { recursive: true });
		writeFileSync(
			planPath,
			["---", "status: approved", "---", "", "## Review", "", ...reviewLines, ""].join("\n")
		);
		writeFileSync(planPath, readinessText(FILLED_READINESS), { flag: "a" });

		return planPath;
	};

	try {
		git("init", "-q", "-b", "main");
		run({ root, git, commit, writePlan });
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
}

function runBar(args: string[], cwd?: string) {
	const result = spawnSync(process.execPath, [SCRIPT, ...args], { cwd, encoding: "utf8" });

	return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

const short = (sha: string) => sha.slice(0, 8);

test("passes a bare clean line recorded at the head", () => {
	withRepo(({ commit, writePlan }) => {
		const head = commit("T1: Add a", { "src/a.ts": "a\n" });
		const plan = writePlan([`- review round 1 at ${short(head)}: clean`]);

		const result = runBar([plan]);

		assert.equal(result.status, 0, result.stdout + result.stderr);
		assert.equal(result.stdout, "");
	});
});

test("fails a plan with no review record line", () => {
	withRepo(({ commit, writePlan }) => {
		commit("T1: Add a", { "src/a.ts": "a\n" });
		const plan = writePlan(["Some prose, no record line."]);

		const result = runBar([plan]);

		assert.equal(result.status, 1);
		assert.match(result.stdout, /no review record line/);
	});
});

test("fails a clean line that carries a decision", () => {
	withRepo(({ commit, writePlan }) => {
		const head = commit("T1: Add a", { "src/a.ts": "a\n" });
		const plan = writePlan([`- review round 2 at ${short(head)}: clean, 1 decision`]);

		const result = runBar([plan]);

		assert.equal(result.status, 1);
		assert.match(result.stdout, /clean, 1 decision/);
		assert.equal(result.stdout.trim().split("\n").length, 1);
	});
});

test("reads only the last record line", () => {
	withRepo(({ commit, writePlan }) => {
		const head = commit("T1: Add a", { "src/a.ts": "a\n" });
		const plan = writePlan([
			`- review round 1 at ${short(head)}: clean`,
			`- review round 2 at ${short(head)}: 0 critical, 1 major, 0 minor, 0 nit`,
		]);

		const result = runBar([plan]);

		assert.equal(result.status, 1);
		assert.match(result.stdout, /1 major/);
	});
});

test("fails a sha that is not reachable from the head", () => {
	withRepo(({ git, commit, writePlan }) => {
		commit("T1: Add a", { "src/a.ts": "a\n" });
		git("checkout", "-q", "-b", "side");
		const side = commit("T2: Add b", { "src/b.ts": "b\n" });
		git("checkout", "-q", "main");
		const plan = writePlan([`- review round 1 at ${short(side)}: clean`]);

		const result = runBar([plan]);

		assert.equal(result.status, 1);
		assert.match(result.stdout, new RegExp(`${short(side)}.*not reachable`));
		assert.match(result.stdout, /another review round/);
	});
});

test("fails a sha that names no commit in the repo", () => {
	withRepo(({ commit, writePlan }) => {
		commit("T1: Add a", { "src/a.ts": "a\n" });
		const plan = writePlan(["- review round 1 at deadbeef: clean"]);

		const result = runBar([plan]);

		assert.equal(result.status, 1);
		assert.match(result.stdout, /deadbeef/);
	});
});

test("fails and names a later commit that changes files outside the plan folder", () => {
	withRepo(({ commit, writePlan }) => {
		const reviewed = commit("T1: Add a", { "src/a.ts": "a\n" });
		const later = commit("T1 fix: Change a", { "src/a.ts": "a2\n" });
		const plan = writePlan([`- review round 1 at ${short(reviewed)}: clean`]);

		const result = runBar([plan]);

		assert.equal(result.status, 1);
		assert.match(result.stdout, new RegExp(short(later)));
		assert.match(result.stdout, /T1 fix: Change a/);
	});
});

test("prints one reason per failure", () => {
	withRepo(({ commit, writePlan }) => {
		const reviewed = commit("T1: Add a", { "src/a.ts": "a\n" });
		commit("T2: Add b", { "src/b.ts": "b\n" });
		commit("T3: Add c", { "src/c.ts": "c\n" });
		const plan = writePlan([`- review round 1 at ${short(reviewed)}: 0 critical, 1 major, 0 minor, 0 nit`]);

		const result = runBar([plan]);

		assert.equal(result.status, 1);
		assert.equal(result.stdout.trim().split("\n").length, 3);
	});
});

test("exempts a later retro: commit whatever it changes", () => {
	withRepo(({ commit, writePlan }) => {
		const reviewed = commit("T1: Add a", { "src/a.ts": "a\n" });
		commit("retro: Promote the decisions", {
			".prism/rules/x.md": "rule\n",
			".prism/retros/x.md": "report\n",
		});
		const plan = writePlan([`- review round 1 at ${short(reviewed)}: clean`]);

		const result = runBar([plan]);

		assert.equal(result.status, 0, result.stdout + result.stderr);
	});
});

test("exempts a later commit that changes only files under the plan folder", () => {
	withRepo(({ commit, writePlan }) => {
		const reviewed = commit("T1: Add a", { "src/a.ts": "a\n" });
		commit("plan: Record the review", { ".prism/plans/x/plan.md": "plan\n" });
		const plan = writePlan([`- review round 1 at ${short(reviewed)}: clean`]);

		const result = runBar([plan]);

		assert.equal(result.status, 0, result.stdout + result.stderr);
	});
});

test("exempts a later commit that changes no files", () => {
	withRepo(({ commit, writePlan }) => {
		const reviewed = commit("T1: Add a", { "src/a.ts": "a\n" });
		commit("T2: Record nothing", {});
		const plan = writePlan([`- review round 1 at ${short(reviewed)}: clean`]);

		const result = runBar([plan]);

		assert.equal(result.status, 0, result.stdout + result.stderr);
	});
});

test("does not exempt a commit touching a sibling folder that shares the plan folder's prefix", () => {
	withRepo(({ commit, writePlan }) => {
		const reviewed = commit("T1: Add a", { "src/a.ts": "a\n" });
		commit("plan: Touch the sibling", { ".prism/plans/x-other/plan.md": "plan\n" });
		const plan = writePlan([`- review round 1 at ${short(reviewed)}: clean`]);

		const result = runBar([plan]);

		assert.equal(result.status, 1);
	});
});

test("fails a merge commit after the reviewed sha even when it changes only plan files", () => {
	withRepo(({ git, commit, writePlan }) => {
		const reviewed = commit("T1: Add a", { "src/a.ts": "a\n" });
		git("checkout", "-q", "-b", "side");
		commit("plan: Side note", { ".prism/plans/x/notes.md": "n\n" });
		git("checkout", "-q", "main");
		commit("plan: Main note", { ".prism/plans/x/other.md": "o\n" });
		git("merge", "-q", "--no-ff", "--no-edit", "side");
		const merge = git("rev-parse", "HEAD");
		const plan = writePlan([`- review round 1 at ${short(reviewed)}: clean`]);

		const result = runBar([plan]);

		assert.equal(result.status, 1);
		assert.match(result.stdout, new RegExp(`merge commit ${short(merge)}`));
		assert.match(result.stdout, /another review round/);
	});
});

test("checks against --head instead of HEAD", () => {
	withRepo(({ commit, writePlan }) => {
		const reviewed = commit("T1: Add a", { "src/a.ts": "a\n" });
		commit("T2: Add b", { "src/b.ts": "b\n" });
		const plan = writePlan([`- review round 1 at ${short(reviewed)}: clean`]);

		assert.equal(runBar([plan]).status, 1);
		assert.equal(runBar([plan, "--head", reviewed]).status, 0);
	});
});

test("fails an empty Retro line and passes once it is filled", () => {
	withRepo(({ root, commit }) => {
		const head = commit("T1: Add a", { "src/a.ts": "a\n" });
		const review = [`- review round 1 at ${short(head)}: clean`];

		const empty = runBar([writePlanAt(root, review, ["Retro:"])]);

		assert.equal(empty.status, 1);
		assert.equal(empty.stdout.trim().split("\n").length, 1);
		assert.match(empty.stdout, /Retro:/);

		const filled = runBar([writePlanAt(root, review, ["Retro: none — no trigger"])]);

		assert.equal(filled.status, 0, filled.stdout + filled.stderr);
		assert.equal(filled.stdout, "");
	});
});

test("fails a plan whose PR Readiness section holds no Retro line", () => {
	withRepo(({ root, commit }) => {
		const head = commit("T1: Add a", { "src/a.ts": "a\n" });
		const plan = writePlanAt(root, [`- review round 1 at ${short(head)}: clean`], ["Notes only."]);

		const result = runBar([plan]);

		assert.equal(result.status, 1);
		assert.match(result.stdout, /Retro:/);
	});
});

test("fails a plan with no PR Readiness section", () => {
	withRepo(({ root, commit }) => {
		const head = commit("T1: Add a", { "src/a.ts": "a\n" });
		const plan = writePlanAt(root, [`- review round 1 at ${short(head)}: clean`], null);

		const result = runBar([plan]);

		assert.equal(result.status, 1);
		assert.match(result.stdout, /Retro:/);
	});
});

test("reads a Retro value inside an HTML comment as absent", () => {
	withRepo(({ root, commit }) => {
		const head = commit("T1: Add a", { "src/a.ts": "a\n" });
		const plan = writePlanAt(root, 
			[`- review round 1 at ${short(head)}: clean`],
			["<!--", "Retro: x", "-->"]
		);

		const result = runBar([plan]);

		assert.equal(result.status, 1);
		assert.match(result.stdout, /Retro:/);
	});
});

test("skips the Retro check when the last review line marks a part before the last", () => {
	withRepo(({ root, commit }) => {
		const head = commit("T1: Add a", { "src/a.ts": "a\n" });
		const plan = writePlanAt(root, [`- review round 1 at ${short(head)} (part 1 of 2): clean`], ["Retro:"]);

		const result = runBar([plan]);

		assert.equal(result.status, 0, result.stdout + result.stderr);
		assert.equal(result.stdout, "");
	});
});

test("checks the Retro line when the last review line marks the last part", () => {
	withRepo(({ root, commit }) => {
		const head = commit("T1: Add a", { "src/a.ts": "a\n" });
		const plan = writePlanAt(root, [`- review round 1 at ${short(head)} (part 2 of 2): clean`], ["Retro:"]);

		const result = runBar([plan]);

		assert.equal(result.status, 1);
		assert.match(result.stdout, /Retro:/);
	});
});

test("prints only the missing review line reason when the Retro line is empty too", () => {
	withRepo(({ root, commit }) => {
		commit("T1: Add a", { "src/a.ts": "a\n" });
		const plan = writePlanAt(root, ["Some prose, no record line."], ["Retro:"]);

		const result = runBar([plan]);

		assert.equal(result.status, 1);
		assert.equal(result.stdout.trim().split("\n").length, 1);
		assert.match(result.stdout, /no review record line/);
	});
});

test("prints a failing verdict and an empty Retro line as two reasons", () => {
	withRepo(({ root, commit }) => {
		const head = commit("T1: Add a", { "src/a.ts": "a\n" });
		const plan = writePlanAt(root, 
			[`- review round 1 at ${short(head)}: 0 critical, 1 major, 0 minor, 0 nit`],
			["Retro:"]
		);

		const result = runBar([plan]);
		const lines = result.stdout.trim().split("\n");

		assert.equal(result.status, 1);
		assert.equal(lines.length, 2);
		assert.equal(lines.filter((line) => /1 major/.test(line)).length, 1);
		assert.equal(lines.filter((line) => /Retro:/.test(line)).length, 1);
	});
});

test("exits 2 for an unknown --head", () => {
	withRepo(({ commit, writePlan }) => {
		const head = commit("T1: Add a", { "src/a.ts": "a\n" });
		const plan = writePlan([`- review round 1 at ${short(head)}: clean`]);

		const result = runBar([plan, "--head", "no-such-ref"]);

		assert.equal(result.status, 2);
		assert.match(result.stderr, /no-such-ref/);
	});
});

test("exits 2 when git cannot list a later commit's files", () => {
	withRepo(({ root, git, commit, writePlan }) => {
		const reviewed = commit("T1: Add a", { "src/a.ts": "a\n" });
		const later = commit("T2: Add b", { "src/b.ts": "b\n" });
		const tree = git("rev-parse", `${later}^{tree}`);
		rmSync(path.join(root, ".git", "objects", tree.slice(0, 2), tree.slice(2)));
		const plan = writePlan([`- review round 1 at ${short(reviewed)}: clean`]);

		const result = runBar([plan]);

		assert.equal(result.status, 2, result.stdout + result.stderr);
		assert.match(result.stderr, new RegExp(short(later)));
	});
});

test("exits 2 for an unreadable plan", () => {
	withRepo(({ root, commit }) => {
		commit("T1: Add a", { "src/a.ts": "a\n" });

		const result = runBar([path.join(root, PLAN_DIR, "missing.md")]);

		assert.equal(result.status, 2);
	});
});

test("exits 2 for a plan outside any repo", () => {
	const dir = mkdtempSync(path.join(os.tmpdir(), "merge-bar-norepo-"));

	try {
		const plan = path.join(dir, "plan.md");
		writeFileSync(plan, "## Review\n\n- review round 1 at abc12345: clean\n");

		const result = runBar([plan], dir);

		assert.equal(result.status, 2);
		assert.match(result.stderr, /repo/);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("exits 2 with no plan argument", () => {
	assert.equal(runBar([]).status, 2);
});

/** Builds a base commit on `main`, then a reviewed commit on a `feature` branch. */
function startReviewedFeature({ git, commit }: Repo, baseFiles: Record<string, string> = {}): string {
	commit("Base", { "src/base.ts": "base\n", ...baseFiles });
	git("checkout", "-q", "-b", "feature");

	return commit("T1: Add a", { "src/a.ts": "a\n" });
}

/** Commits on `branch` as another PR would, points `origin/<branch>` at it, and returns to `feature`. */
function landOnRemoteBranch({ git, commit }: Repo, branch: string, files: Record<string, string>): string {
	git("checkout", "-q", branch);
	const landed = commit("Other PR (#9)", files);
	git("update-ref", `refs/remotes/origin/${branch}`, landed);
	git("checkout", "-q", "feature");

	return landed;
}

test("passes a clean merge of the default branch and skips the commits it brought in", () => {
	withRepo((repo) => {
		const reviewed = startReviewedFeature(repo);
		landOnRemoteBranch(repo, "main", { "src/other.ts": "o\n" });
		repo.git("merge", "-q", "--no-ff", "--no-edit", "main");
		const plan = repo.writePlan([`- review round 1 at ${short(reviewed)}: clean`]);

		const result = runBar([plan]);

		assert.equal(result.status, 0, result.stdout + result.stderr);
		assert.equal(result.stdout, "");
	});
});

test("fails a merge of the default branch whose conflict was resolved by hand", () => {
	withRepo((repo) => {
		const reviewed = startReviewedFeature(repo, { "src/shared.ts": "base\n" });
		repo.commit("T2: Change shared", { "src/shared.ts": "feature\n" });
		const reviewedHead = repo.git("rev-parse", "HEAD");
		landOnRemoteBranch(repo, "main", { "src/shared.ts": "main\n" });
		assert.throws(() => repo.git("merge", "-q", "--no-ff", "--no-edit", "main"));
		const merge = repo.commit("Merge main", { "src/shared.ts": "resolved by hand\n" });
		const plan = repo.writePlan([`- review round 1 at ${short(reviewedHead)}: clean`]);

		assert.notEqual(repo.git("show", "--remerge-diff", "--format=", merge), "");
		assert.notEqual(reviewed, reviewedHead);

		const result = runBar([plan]);

		assert.equal(result.status, 1);
		assert.match(result.stdout, new RegExp(`merge commit ${short(merge)}`));
		assert.match(result.stdout, /another review round/);
	});
});

test("fails only a source commit that follows a clean merge of the default branch", () => {
	withRepo((repo) => {
		const reviewed = startReviewedFeature(repo);
		const landed = landOnRemoteBranch(repo, "main", { "src/other.ts": "o\n" });
		repo.git("merge", "-q", "--no-ff", "--no-edit", "main");
		const merge = repo.git("rev-parse", "HEAD");
		const later = repo.commit("T2: Add b", { "src/b.ts": "b\n" });
		const plan = repo.writePlan([`- review round 1 at ${short(reviewed)}: clean`]);

		const result = runBar([plan]);

		assert.equal(result.status, 1);
		assert.match(result.stdout, new RegExp(`commit ${short(later)}`));
		assert.doesNotMatch(result.stdout, new RegExp(short(merge)));
		assert.doesNotMatch(result.stdout, new RegExp(short(landed)));
	});
});

test("fails a clean merge of main when the repo has no origin/main ref", () => {
	withRepo((repo) => {
		const reviewed = startReviewedFeature(repo);
		repo.git("checkout", "-q", "main");
		repo.commit("Other PR (#9)", { "src/other.ts": "o\n" });
		repo.git("checkout", "-q", "feature");
		repo.git("merge", "-q", "--no-ff", "--no-edit", "main");
		const merge = repo.git("rev-parse", "HEAD");
		const plan = repo.writePlan([`- review round 1 at ${short(reviewed)}: clean`]);

		const result = runBar([plan]);

		assert.equal(result.status, 1);
		assert.match(result.stdout, new RegExp(`merge commit ${short(merge)}`));
	});
});

const TRUNK_CONFIG = { ".ai-skills/config.json": '{ "defaultBranch": "trunk" }\n' };

test("moves the exemption to the config's defaultBranch", () => {
	withRepo((repo) => {
		const reviewed = startReviewedFeature(repo, TRUNK_CONFIG);
		repo.git("branch", "trunk", "main");
		landOnRemoteBranch(repo, "trunk", { "src/other.ts": "o\n" });
		repo.git("merge", "-q", "--no-ff", "--no-edit", "trunk");
		const plan = repo.writePlan([`- review round 1 at ${short(reviewed)}: clean`]);

		const result = runBar([plan]);

		assert.equal(result.status, 0, result.stdout + result.stderr);
	});
});

test("fails a clean merge of origin/main when the config names another defaultBranch", () => {
	withRepo((repo) => {
		const reviewed = startReviewedFeature(repo, TRUNK_CONFIG);
		landOnRemoteBranch(repo, "main", { "src/other.ts": "o\n" });
		repo.git("merge", "-q", "--no-ff", "--no-edit", "main");
		const merge = repo.git("rev-parse", "HEAD");
		const plan = repo.writePlan([`- review round 1 at ${short(reviewed)}: clean`]);

		const result = runBar([plan]);

		assert.equal(result.status, 1);
		assert.match(result.stdout, new RegExp(`merge commit ${short(merge)}`));
	});
});

test("exits 2 when a later commit exists and the config does not parse", () => {
	withRepo((repo) => {
		const reviewed = startReviewedFeature(repo, { ".ai-skills/config.json": "{ not json\n" });
		repo.commit("T2: Add b", { "src/b.ts": "b\n" });
		const plan = repo.writePlan([`- review round 1 at ${short(reviewed)}: clean`]);

		const result = runBar([plan]);

		assert.equal(result.status, 2);
		assert.match(result.stderr, /config\.json/);
	});
});

test("reads defaultBranch as it stood at the reviewed sha, so a later commit cannot widen the skip", () => {
	withRepo((repo) => {
		const reviewed = startReviewedFeature(repo);
		const later = repo.commit("T2: Point the default branch at this branch", {
			".ai-skills/config.json": '{ "defaultBranch": "feature" }\n',
			"src/b.ts": "b\n",
		});
		repo.git("update-ref", "refs/remotes/origin/feature", later);
		const plan = repo.writePlan([`- review round 1 at ${short(reviewed)}: clean`]);

		const result = runBar([plan]);

		assert.equal(result.status, 1, result.stdout + result.stderr);
		assert.match(result.stdout, new RegExp(`commit ${short(later)}`));
	});
});

test("fails an octopus merge even when every merged-in parent is on the default branch", () => {
	withRepo((repo) => {
		const reviewed = startReviewedFeature(repo);
		for (const [branch, file] of [["one", "src/one.ts"], ["two", "src/two.ts"]] as const) {
			repo.git("checkout", "-q", "-b", branch, "main");
			repo.commit(`Other PR ${branch}`, { [file]: `${branch}\n` });
		}
		repo.git("checkout", "-q", "main");
		repo.git("merge", "-q", "--no-edit", "one", "two");
		repo.git("update-ref", "refs/remotes/origin/main", "main");
		repo.git("checkout", "-q", "feature");
		repo.git("merge", "-q", "--no-edit", "one", "two");
		const octopus = repo.git("rev-parse", "HEAD");
		const plan = repo.writePlan([`- review round 1 at ${short(reviewed)}: clean`]);

		assert.equal(repo.git("log", "-1", "--format=%P", octopus).split(" ").length, 3);

		const result = runBar([plan]);

		assert.equal(result.status, 1, result.stdout + result.stderr);
		assert.match(result.stdout, new RegExp(`merge commit ${short(octopus)}`));
		assert.match(result.stdout, /two-parent merge/);
	});
});

test("passes with an unparseable config when no commit follows the reviewed sha", () => {
	withRepo((repo) => {
		const reviewed = startReviewedFeature(repo, { ".ai-skills/config.json": "{ not json\n" });
		const plan = repo.writePlan([`- review round 1 at ${short(reviewed)}: clean`]);

		const result = runBar([plan]);

		assert.equal(result.status, 0, result.stdout + result.stderr);
		assert.equal(result.stdout, "");
	});
});

test("exits 2 when git show --remerge-diff fails on a merge", { skip: process.platform === "win32" }, () => {
	withRepo((repo) => {
		const reviewed = startReviewedFeature(repo);
		landOnRemoteBranch(repo, "main", { "src/other.ts": "o\n" });
		repo.git("merge", "-q", "--no-ff", "--no-edit", "main");
		const merge = repo.git("rev-parse", "HEAD");
		const plan = repo.writePlan([`- review round 1 at ${short(reviewed)}: clean`]);

		const realGit = execFileSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).trim();
		const binDir = mkdtempSync(path.join(os.tmpdir(), "merge-bar-bin-"));
		try {
			const wrapper = path.join(binDir, "git");
			writeFileSync(
				wrapper,
				`#!/bin/sh\ncase " $* " in *" --remerge-diff "*) exit 1;; esac\nexec "${realGit}" "$@"\n`,
				{ mode: 0o755 }
			);

			const result = spawnSync(process.execPath, [SCRIPT, plan], {
				encoding: "utf8",
				env: { ...process.env, PATH: `${binDir}${path.delimiter}${process.env.PATH ?? ""}` },
			});

			assert.equal(result.status, 2, result.stdout + result.stderr);
			assert.match(result.stderr, new RegExp(`remerge-diff.*${short(merge)}`));
		} finally {
			rmSync(binDir, { recursive: true, force: true });
		}
	});
});

test("reads an empty defaultBranch as main", () => {
	withRepo((repo) => {
		const reviewed = startReviewedFeature(repo, { ".ai-skills/config.json": '{ "defaultBranch": "" }\n' });
		landOnRemoteBranch(repo, "main", { "src/other.ts": "o\n" });
		repo.git("merge", "-q", "--no-ff", "--no-edit", "main");
		const plan = repo.writePlan([`- review round 1 at ${short(reviewed)}: clean`]);

		const result = runBar([plan]);

		assert.equal(result.status, 0, result.stdout + result.stderr);
	});
});

/** The architect's merge ruling at `sha`, with the quote the bar requires under it. */
function ruling(sha: string, verdict: "merge" | "escalate" = "merge"): string[] {
	return [`- architect ruling at ${short(sha)}: ${verdict}`, `  - prism-architect: "the open items are safe to merge"`];
}

const OPEN_CRITICAL = "1 critical, 0 major, 0 minor, 0 nit";

test("passes a non-clean last review line when an architect merge ruling at the head follows it", () => {
	withRepo(({ commit, writePlan }) => {
		const reviewed = commit("T1: Add a", { "src/a.ts": "a\n" });
		const head = commit("T1 fix: Adjust a", { "src/a.ts": "a2\n" });
		const plan = writePlan([`- review round 2 at ${short(reviewed)}: ${OPEN_CRITICAL}`, ...ruling(head)]);

		const result = runBar([plan]);

		assert.equal(result.status, 0, result.stdout + result.stderr);
		assert.equal(result.stdout, "");
	});
});

test("fails a non-clean last review line with no ruling, naming the review line", () => {
	withRepo(({ commit, writePlan }) => {
		const head = commit("T1: Add a", { "src/a.ts": "a\n" });
		const plan = writePlan([`- review round 2 at ${short(head)}: ${OPEN_CRITICAL}`]);

		const result = runBar([plan]);

		assert.equal(result.status, 1);
		assert.match(result.stdout, new RegExp(`"review round 2 at ${short(head)}: ${OPEN_CRITICAL}", not a bare clean`));
	});
});

test("fails a ruling that escalates to the person, naming the review line and the escalation", () => {
	withRepo(({ commit, writePlan }) => {
		const head = commit("T1: Add a", { "src/a.ts": "a\n" });
		const plan = writePlan([`- review round 2 at ${short(head)}: ${OPEN_CRITICAL}`, ...ruling(head, "escalate")]);

		const result = runBar([plan]);

		assert.equal(result.status, 1);
		assert.match(result.stdout, /not a bare clean/);
		assert.match(result.stdout, new RegExp(`the ruling at ${short(head)} escalates to the person`));
	});
});

test("fails and names a source commit that lands after the ruling's sha", () => {
	withRepo(({ commit, writePlan }) => {
		const reviewed = commit("T1: Add a", { "src/a.ts": "a\n" });
		const later = commit("T2: Add b", { "src/b.ts": "b\n" });
		const plan = writePlan([`- review round 2 at ${short(reviewed)}: ${OPEN_CRITICAL}`, ...ruling(reviewed)]);

		const result = runBar([plan]);

		assert.equal(result.status, 1);
		assert.match(result.stdout, new RegExp(`commit ${short(later)} "T2: Add b"`));
		assert.match(result.stdout, /prism-architect/);
		assert.doesNotMatch(result.stdout, /not a bare clean/);
	});
});

test("fails a ruling that follows a non-clean round 1, because round 2 is still owed", () => {
	withRepo(({ commit, writePlan }) => {
		const head = commit("T1: Add a", { "src/a.ts": "a\n" });
		const plan = writePlan([`- review round 1 at ${short(head)}: ${OPEN_CRITICAL}`, ...ruling(head)]);

		const result = runBar([plan]);

		assert.equal(result.status, 1);
		assert.match(result.stdout, /not a bare clean/);
		assert.match(result.stdout, /a ruling needs the final review round/);
	});
});

test("fails a ruling whose sha the head can't reach", () => {
	withRepo(({ git, commit, writePlan }) => {
		const reviewed = commit("T1: Add a", { "src/a.ts": "a\n" });
		git("checkout", "-q", "-b", "elsewhere");
		const stray = commit("Stray", { "src/stray.ts": "s\n" });
		git("checkout", "-q", "main");
		const plan = writePlan([`- review round 2 at ${short(reviewed)}: ${OPEN_CRITICAL}`, ...ruling(stray)]);

		const result = runBar([plan]);

		assert.equal(result.status, 1);
		assert.match(result.stdout, /not a bare clean/);
		assert.match(result.stdout, new RegExp(`ruling sha ${short(stray)} is not reachable from HEAD`));
	});
});

test("fails a ruling whose sha names no commit in the repo", () => {
	withRepo(({ commit, writePlan }) => {
		const head = commit("T1: Add a", { "src/a.ts": "a\n" });
		const plan = writePlan([`- review round 2 at ${short(head)}: ${OPEN_CRITICAL}`, ...ruling("deadbeef")]);

		const result = runBar([plan]);

		assert.equal(result.status, 1);
		assert.match(result.stdout, /not a bare clean/);
		assert.match(result.stdout, /ruling sha deadbeef names no commit in this repo/);
	});
});

test("fails a ruling whose sha does not descend from the reviewed sha", () => {
	withRepo(({ commit, writePlan }) => {
		const before = commit("T1: Add a", { "src/a.ts": "a\n" });
		const reviewed = commit("T2: Add b", { "src/b.ts": "b\n" });
		const plan = writePlan([`- review round 2 at ${short(reviewed)}: ${OPEN_CRITICAL}`, ...ruling(before)]);

		const result = runBar([plan]);

		assert.equal(result.status, 1);
		assert.match(result.stdout, /not a bare clean/);
		assert.match(
			result.stdout,
			new RegExp(`ruling sha ${short(before)} does not descend from reviewed sha ${short(reviewed)}`)
		);
	});
});

test("fails a merge ruling written after an escalation that carries trailing text", () => {
	withRepo(({ commit, writePlan }) => {
		const head = commit("T1: Add a", { "src/a.ts": "a\n" });
		const plan = writePlan([
			`- review round 2 at ${short(head)}: ${OPEN_CRITICAL}`,
			`- architect ruling at ${short(head)}: escalate — intent-level`,
			...ruling(head),
		]);

		const result = runBar([plan]);

		assert.equal(result.status, 1);
		assert.match(result.stdout, /escalates to the person/);
	});
});

test("sends a malformed escalation to the person, not back to the architect", () => {
	withRepo(({ commit, writePlan }) => {
		const head = commit("T1: Add a", { "src/a.ts": "a\n" });
		const plan = writePlan([
			`- review round 2 at ${short(head)}: ${OPEN_CRITICAL}`,
			`- architect ruling at ${short(head)}: ESCALATE`,
		]);

		const result = runBar([plan]);

		assert.equal(result.status, 1);
		assert.match(result.stdout, /escalates to the person; a person merges/);
		assert.doesNotMatch(result.stdout, /new ruling/);
	});
});

test("passes a clean line that carries a decision once a ruling follows it", () => {
	withRepo(({ commit, writePlan }) => {
		const head = commit("T1: Add a", { "src/a.ts": "a\n" });
		const plan = writePlan([`- review round 1 at ${short(head)}: clean, 1 decision`, ...ruling(head)]);

		const result = runBar([plan]);

		assert.equal(result.status, 0, result.stdout + result.stderr);
	});
});

test("fails a merge ruling written after an escalation that follows the same review line", () => {
	withRepo(({ commit, writePlan }) => {
		const head = commit("T1: Add a", { "src/a.ts": "a\n" });
		const plan = writePlan([
			`- review round 2 at ${short(head)}: ${OPEN_CRITICAL}`,
			...ruling(head, "escalate"),
			...ruling(head),
		]);

		const result = runBar([plan]);

		assert.equal(result.status, 1);
		assert.match(result.stdout, /escalates to the person/);
	});
});

test("reads defaultBranch at the reviewed sha when the walk starts from the ruling's sha", () => {
	withRepo((repo) => {
		const reviewed = startReviewedFeature(repo);
		const renamed = repo.commit("T2: Point the default branch at this branch", {
			".ai-skills/config.json": '{ "defaultBranch": "feature" }\n',
		});
		const later = repo.commit("T3: Add b", { "src/b.ts": "b\n" });
		repo.git("update-ref", "refs/remotes/origin/feature", later);
		const plan = repo.writePlan([`- review round 2 at ${short(reviewed)}: ${OPEN_CRITICAL}`, ...ruling(renamed)]);

		const result = runBar([plan]);

		assert.equal(result.status, 1, result.stdout + result.stderr);
		assert.match(result.stdout, new RegExp(`commit ${short(later)}`));
	});
});
