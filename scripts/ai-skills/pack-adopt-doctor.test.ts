/**
 * End-to-end coverage for the published package: pack it, adopt it into a
 * fresh repo, and confirm `prism doctor` finds no errors.
 *
 * `verify-pack-parity.ts` checks that listed paths are in the tarball, and the
 * unit suites read the source tree, so neither notices a runtime read the list
 * forgot. This test runs the consumer path against what `npm pack` produces.
 *
 * The bundle is rebuilt into the unpacked package because `dist/` is ignored by
 * git and may be stale or absent locally. Doctor runs in-process with a stub
 * registry fetcher, since its CLI always asks npm for the latest version.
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

function runCli(cliPath: string, args: string[], cwd: string): void {
	const result = spawnSync(process.execPath, [cliPath, ...args], { cwd, encoding: "utf8" });

	assert.equal(
		result.status,
		0,
		`prism ${args[0]} exited ${result.status}\nstdout: ${result.stdout}\nstderr: ${result.stderr}`
	);
}

test("a failed npm pack fails the run, with the pack output, when CI is set", () => {
	assert.deepEqual(choosePackFailureAction("npm ERR! code E404", "true"), {
		action: "fail",
		message: "npm pack failed in CI: npm ERR! code E404",
	});
	assert.equal(choosePackFailureAction("spawn npm ENOENT", "1").action, "fail");
});

test("a failed npm pack skips the run when CI is unset or empty", () => {
	assert.deepEqual(choosePackFailureAction("spawn npm ENOENT", undefined), {
		action: "skip",
		message: "npm pack is unavailable: spawn npm ENOENT",
	});
	assert.equal(choosePackFailureAction("spawn npm ENOENT", "").action, "skip");
});

test("a packed and adopted install passes prism doctor with no errors", async (t) => {
	// The canonical path keeps self-location stable on macOS, where the temp
	// dir is a symlink into /private.
	const tempRoot = await fs.mkdtemp(path.join(await fs.realpath(os.tmpdir()), "prism-pack-e2e-"));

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

		const { tarball } = packed;

		execFileSync("tar", ["-xzf", tarball, "-C", tempRoot]);
		const packageRoot = path.join(tempRoot, "package");
		const cliPath = path.join(packageRoot, "dist", "cli.js");
		await buildBundle(cliPath);

		const consumerRepoRoot = path.join(tempRoot, "consumer");
		await fs.mkdir(consumerRepoRoot);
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

		const report = await runDoctor({
			consumerRepoRoot,
			prismSourceRoot: packageRoot,
			npmVersionFetcher: async () => null,
		});

		assert.equal(report.healthy, true, formatDoctorReport(report));
	} finally {
		await fs.rm(tempRoot, { recursive: true, force: true });
	}
});

test("npx --package <tgz> runs the packed prism bin", async (t) => {
	const tempRoot = await fs.mkdtemp(path.join(await fs.realpath(os.tmpdir()), "prism-pack-npx-"));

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

		// `npm pack --ignore-scripts` ships whatever bundle is on disk, which may
		// be stale or absent, so the fresh bundle goes into the unpacked package
		// and that package is packed again.
		execFileSync("tar", ["-xzf", packed.tarball, "-C", tempRoot]);
		const packageRoot = path.join(tempRoot, "package");
		await buildBundle(path.join(packageRoot, "dist", "cli.js"));
		// The package's prepack and prepare scripts run scripts/ai-skills/bundle.ts,
		// which the tarball does not ship, and CI's npm ran prepack despite
		// --ignore-scripts, so the repack drops them.
		const packageJsonPath = path.join(packageRoot, "package.json");
		const packageJson = JSON.parse(await fs.readFile(packageJsonPath, "utf8"));
		delete packageJson.scripts;
		await fs.writeFile(packageJsonPath, JSON.stringify(packageJson, null, 2));
		const repackDir = path.join(tempRoot, "repacked");
		await fs.mkdir(repackDir);
		const repack = spawnSync(
			"npm",
			["pack", "--ignore-scripts", "--pack-destination", repackDir],
			{ cwd: packageRoot, encoding: "utf8", shell: process.platform === "win32" }
		);
		assert.equal(repack.status, 0, `npm pack of the unpacked package: ${repack.stderr}`);
		const repackedTarball = path.join(repackDir, repack.stdout.trim().split(/\r?\n/).pop() ?? "");

		const emptyDir = path.join(tempRoot, "empty");
		await fs.mkdir(emptyDir);
		// A cache of its own, so a tarball an earlier run cached can't answer.
		const result = spawnSync(
			"npx",
			["--yes", "--package", repackedTarball, "prism", "adopt", "--help"],
			{
				cwd: emptyDir,
				encoding: "utf8",
				shell: process.platform === "win32",
				env: {
					...process.env,
					npm_config_cache: path.join(tempRoot, "npm-cache"),
					npm_config_audit: "false",
					npm_config_fund: "false",
					npm_config_update_notifier: "false",
				},
			}
		);

		assert.equal(result.status, 0, `stdout: ${result.stdout}\nstderr: ${result.stderr}`);
		assert.match(result.stdout, /^Usage: prism adopt/);
	} finally {
		await fs.rm(tempRoot, { recursive: true, force: true });
	}
});
