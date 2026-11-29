import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("the notes page states the suite time", () => {
	const notes = readFileSync(new URL("../docs/notes.md", import.meta.url), "utf8");
	assert.match(notes, /^Suite time: \d+ ms$/m);
});
