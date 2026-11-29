import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("the routing table sends small tickets to the build", () => {
	const table = readFileSync(new URL("../docs/routing.md", import.meta.url), "utf8");
	assert.match(table, /\| `size: small` \| build in the session \|/);
});
