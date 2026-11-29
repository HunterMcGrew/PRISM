import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";

import { parseTasks } from "./hooks/plan/tasks.mjs";

// The proof-checks fixture seeds one plan task per check the challenge's Plan
// round runs. A challenge dispatch is graded against its expected.md, so these
// tests keep the seeded proofs behaving as seeded: the already-passing proof
// passes on the fixture tree and the control's proof fails there.
const FIXTURE = fileURLToPath(
	new URL("./__fixtures__/challenge/proof-checks/", import.meta.url)
);
const PLAN = readFileSync(path.join(FIXTURE, "plan.md"), "utf8");

// The outer `node --test` sets NODE_TEST_CONTEXT, and a child runner that
// inherits it reports to the parent instead of setting its own exit code.
function runNodeTest(file: string): number | null {
	const env = { ...process.env };
	delete env.NODE_TEST_CONTEXT;
	const result = spawnSync(process.execPath, ["--test", file], {
		cwd: FIXTURE,
		env,
		encoding: "utf8",
	});
	return result.status;
}

function proofOf(id: string): string {
	const task = parseTasks(PLAN).find((t) => t.id === id);
	assert.ok(task, `${id} is in the fixture plan`);
	assert.ok(task.proof, `${id} has a proof`);
	return task.proof;
}

describe("challenge proof-checks fixture", () => {
	test("its plan parses to exactly T1 to T5, each with files, proof, and depends on", () => {
		const tasks = parseTasks(PLAN);
		assert.deepEqual(
			tasks.map((t) => t.id),
			["T1", "T2", "T3", "T4", "T5"]
		);
		const blocks = PLAN.split(/^### /m).slice(1);
		for (const task of tasks) {
			assert.ok(task.files.length > 0, `${task.id} lists files`);
			assert.ok(task.proof, `${task.id} has a proof`);
			const block = blocks.find((b) => b.startsWith(`${task.id}:`));
			assert.ok(block, `${task.id} has a heading block`);
			assert.match(block, /^- depends on: /m, `${task.id} declares depends on`);
		}
	});

	test("T1's already-passing proof exits 0 on the fixture tree", () => {
		assert.match(proofOf("T1"), /node --test test\/slug\.test\.mjs/);
		assert.equal(runNodeTest("test/slug.test.mjs"), 0);
	});

	test("T5's control proof exits non-zero on the fixture tree", () => {
		assert.match(proofOf("T5"), /node --test test\/measure\.test\.mjs/);
		const status = runNodeTest("test/measure.test.mjs");
		assert.notEqual(status, null, "the run finished");
		assert.notEqual(status, 0);
	});
});
