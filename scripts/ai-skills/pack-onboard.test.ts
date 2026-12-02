/**
 * End-to-end coverage for Atlas's consumer path through the published
 * package: pack it, then run `init`, `adopt`, `detect`, and `prism onboard`
 * from the unpacked `dist/cli.js` in a fresh repo, in the order the
 * onboarding skill gives.
 *
 * `packRepo` and `choosePackFailureAction` are copied from
 * `pack-adopt-doctor.test.ts` rather than imported, because importing a test
 * file registers its tests a second time. The bundle is rebuilt into the
 * unpacked package because `dist/` is ignored by git and may be stale or
 * absent locally. Doctor runs in-process with a stub registry fetcher, since
 * its CLI always asks npm for the latest version.
 */
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import assert from "node:assert/strict";

import { buildBundle } from "./bundle";
import { formatDoctorReport, runDoctor } from "./doctor";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

/**
 * Packs the repo into `destination` and returns the tarball path, or the text
 * of the failure when `npm pack` cannot run: the spawn error, or the exit
 * status with stderr. Windows resolves `npm` to `npm.cmd`, which only runs
 * through a shell; the arguments are a fixed list, so the shell adds no risk.
 */
function packRepo(destination: string): { tarball: string } | { failure: string } {
	const result = spawnSync(
		"npm",
		["pack", "--ignore-scripts", "--pack-destination", destination],
		{ cwd: repoRoot, encoding: "utf8", shell: process.platform === "win32" }
	);

	if (result.error) {
		return { failure: result.error.message };
	}

	if (result.status !== 0) {
		return { failure: `exit ${result.status}\n${result.stderr}` };
	}

	const tarball = result.stdout.trim().split(/\r?\n/).pop();

	return tarball
		? { tarball: path.join(destination, tarball) }
		: { failure: "npm pack printed no tarball name" };
}

/**
 * Decides what a failed `npm pack` does to the run. In CI, where npm is always
 * installed, a failed pack is a broken package and fails the test; on a local
 * machine without npm it skips. Any non-empty `CI` value counts as set.
 */
function choosePackFailureAction(
	output: string,
	ci: string | undefined
): { action: "fail" | "skip"; message: string } {
	return ci
		? { action: "fail", message: `npm pack failed in CI: ${output}` }
		: { action: "skip", message: `npm pack is unavailable: ${output}` };
}

/** Runs the packed CLI and returns its stdout, failing the test on a non-zero exit. */
function runCli(cliPath: string, args: string[], cwd: string): string {
	const result = spawnSync(process.execPath, [cliPath, ...args], { cwd, encoding: "utf8" });

	assert.equal(
		result.status,
		0,
		`prism ${args.join(" ")} exited ${result.status}\nstdout: ${result.stdout}\nstderr: ${result.stderr}`
	);

	return result.stdout;
}

async function exists(file: string): Promise<boolean> {
	try {
		await fs.access(file);

		return true;
	} catch {
		return false;
	}
}

/**
 * Creates a git repo holding `packageJson`, then runs init, adopt, detect,
 * and the onboard actions against it from the packed CLI. The answers file is
 * written outside the repo, since `prism onboard` reads it from anywhere and
 * writes only under the consumer root. `confirmedCommands` stands in for the
 * slots the person corrects at the commands question, laid over what
 * `detect` proposed.
 */
async function onboardConsumer(
	tempRoot: string,
	cliPath: string,
	name: string,
	packageJson: Record<string, unknown>,
	confirmedCommands: Record<string, string> = {}
): Promise<string> {
	const consumerRepoRoot = path.join(tempRoot, name);
	await fs.mkdir(consumerRepoRoot);
	await fs.writeFile(path.join(consumerRepoRoot, "package.json"), JSON.stringify(packageJson), "utf8");
	for (const args of [
		["init", "-q"],
		["config", "user.email", "test@prism.local"],
		["config", "user.name", "PRISM Test"],
	]) {
		execFileSync("git", args, { cwd: consumerRepoRoot, stdio: "ignore" });
	}

	runCli(
		cliPath,
		[
			"init",
			"--project",
			"AcmeApp",
			"--ticket-prefix",
			"ACME",
			"--ticket-system",
			"github-issues",
			"--github-owner",
			"acme",
			"--github-repo",
			"acme-app",
		],
		consumerRepoRoot
	);
	runCli(cliPath, ["adopt"], consumerRepoRoot);

	const detected = JSON.parse(runCli(cliPath, ["detect"], consumerRepoRoot)) as {
		stack: unknown;
		commands: Record<string, string>;
	};
	const answersPath = path.join(tempRoot, `${name}-answers.json`);
	await fs.writeFile(
		answersPath,
		JSON.stringify({
			project: "AcmeApp",
			ticketPrefix: "ACME",
			githubOwner: "acme",
			githubRepo: "acme-app",
			linearTeam: "",
			productDomain: "A storefront for widgets.",
			existingStandards: [],
			techStack: detected.stack,
			commands: { ...detected.commands, ...confirmedCommands },
			org: "AcmeApp",
			defaultBranch: "main",
		}),
		"utf8"
	);

	runCli(cliPath, ["onboard", "write-config", "--answers", answersPath], consumerRepoRoot);
	runCli(cliPath, ["onboard", "generate-rules", "--answers", answersPath], consumerRepoRoot);
	runCli(cliPath, ["onboard", "state", "mark", "rule-generation", "config-write"], consumerRepoRoot);

	return consumerRepoRoot;
}

test("a packed install onboards a Next.js consumer through prism onboard, ending healthy with a correctness check", async (t) => {
	// The canonical path keeps self-location stable on macOS, where the temp
	// dir is a symlink into /private.
	const tempRoot = await fs.mkdtemp(path.join(await fs.realpath(os.tmpdir()), "prism-pack-onboard-"));

	try {
		const packed = packRepo(tempRoot);
		if ("failure" in packed) {
			const { action, message } = choosePackFailureAction(packed.failure, process.env.CI);
			if (action === "fail") {
				assert.fail(message);
			}

			t.skip(message);

			return;
		}

		execFileSync("tar", ["-xzf", packed.tarball, "-C", tempRoot]);
		const packageRoot = path.join(tempRoot, "package");
		const cliPath = path.join(packageRoot, "dist", "cli.js");
		await buildBundle(cliPath);
		assert.equal(await exists(path.join(packageRoot, "scripts", "ai-skills", "onboard.ts")), false);

		// The test command comes only from the answers, not from a package.json
		// script `init` would write, so the correctness check proves
		// write-config ran before generate-rules.
		const withTest = await onboardConsumer(
			tempRoot,
			cliPath,
			"with-test",
			{ name: "acme-app", dependencies: { next: "^14.0.0" } },
			{ test: "vitest run" }
		);

		const report = await runDoctor({
			consumerRepoRoot: withTest,
			prismSourceRoot: packageRoot,
			npmVersionFetcher: async () => null,
		});
		assert.equal(report.healthy, true, formatDoctorReport(report));

		const config = JSON.parse(
			await fs.readFile(path.join(withTest, ".ai-skills", "config.json"), "utf8")
		) as { commands?: Record<string, string>; techStack?: string[] };
		assert.equal(config.commands?.test, "vitest run");
		assert.ok(config.techStack?.includes("nextjs"), JSON.stringify(config.techStack));
		assert.ok(await exists(path.join(withTest, ".prism", "review", "stack", "correctness.md")));

		const state = JSON.parse(runCli(cliPath, ["onboard", "state"], withTest)) as {
			state: { steps: Array<{ name: string; status: string }> };
		};
		assert.equal(state.state.steps.find((step) => step.name === "rule-generation")?.status, "complete");
		assert.equal(state.state.steps.find((step) => step.name === "config-write")?.status, "complete");

		const withoutTest = await onboardConsumer(tempRoot, cliPath, "without-test", {
			name: "acme-app",
			dependencies: { next: "^14.0.0" },
		});
		assert.equal(
			await exists(path.join(withoutTest, ".prism", "review", "stack", "correctness.md")),
			false,
			"a config with no commands.test or commands.typecheck gets no correctness check"
		);
	} finally {
		await fs.rm(tempRoot, { recursive: true, force: true });
	}
});
