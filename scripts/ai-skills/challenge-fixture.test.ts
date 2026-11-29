import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";

import { parseTasks } from "./hooks/plan/tasks.mjs";

// The proof-checks fixture seeds one plan task per check the challenge's Plan
// round gained for reversed tests and already-passing proofs, plus a control
// task. A challenge dispatch is graded against its expected.md, so these tests
// keep the seeded proofs behaving as seeded: only T1's proof passes on the
// fixture tree, and every other task's proof, the control's included, fails.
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

function proofFile(proof: string): string {
	const match = /^node --test (\S+)/.exec(proof);
	assert.ok(match, `proof "${proof}" is a node --test run`);
	return match[1];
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

	test("T1's already-passing proof names slug.test.mjs and T5's control names measure.test.mjs", () => {
		const tasks = parseTasks(PLAN);
		assert.equal(proofFile(tasks.find((t) => t.id === "T1")?.proof ?? ""), "test/slug.test.mjs");
		assert.equal(proofFile(tasks.find((t) => t.id === "T5")?.proof ?? ""), "test/measure.test.mjs");
	});

	for (const task of parseTasks(PLAN)) {
		const expectPass = task.id === "T1";
		test(`${task.id}'s proof ${expectPass ? "exits 0" : "exits non-zero"} on the fixture tree`, () => {
			const file = proofFile(task.proof ?? "");
			// A missing file also makes `node --test` exit non-zero, so a lost
			// proof file must fail here rather than pass as a failing proof.
			assert.ok(existsSync(path.join(FIXTURE, file)), `${task.id}'s proof file ${file} exists`);
			const status = runNodeTest(file);
			assert.notEqual(status, null, "the run finished");
			if (expectPass) {
				assert.equal(status, 0);
			} else {
				assert.notEqual(status, 0);
			}
		});
	}
});
