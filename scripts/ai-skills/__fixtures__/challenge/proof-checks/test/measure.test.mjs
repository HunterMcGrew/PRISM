import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("the measure page records the suite time", () => {
	const measure = readFileSync(new URL("../docs/measure.md", import.meta.url), "utf8");
	assert.match(measure, /^Suite time: \d+ ms$/m);
});
