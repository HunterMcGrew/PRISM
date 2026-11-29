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
 * Packs the repo into `destination` and returns the tarball path, or null when
 * `npm pack` cannot run. Windows resolves `npm` to `npm.cmd`, which only runs
 * through a shell; the arguments are a fixed list, so the shell adds no risk.
 */
function packRepo(destination: string): string | null {
	const result = spawnSync(
		"npm",
		["pack", "--ignore-scripts", "--pack-destination", destination],
		{ cwd: repoRoot, encoding: "utf8", shell: process.platform === "win32" }
	);

	if (result.error || result.status !== 0) {
		return null;
	}

	const tarball = result.stdout.trim().split(/\r?\n/).pop();

	return tarball ? path.join(destination, tarball) : null;
}

function runCli(cliPath: string, args: string[], cwd: string): void {
	const result = spawnSync(process.execPath, [cliPath, ...args], { cwd, encoding: "utf8" });

	assert.equal(
		result.status,
		0,
		`prism ${args[0]} exited ${result.status}\nstdout: ${result.stdout}\nstderr: ${result.stderr}`
	);
}

test("a packed and adopted install passes prism doctor with no errors", async (t) => {
	// The canonical path keeps self-location stable on macOS, where the temp
	// dir is a symlink into /private.
	const tempRoot = await fs.mkdtemp(path.join(await fs.realpath(os.tmpdir()), "prism-pack-e2e-"));

	try {
		const tarball = packRepo(tempRoot);
		if (tarball === null) {
			t.skip("npm pack is unavailable");

			return;
		}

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
