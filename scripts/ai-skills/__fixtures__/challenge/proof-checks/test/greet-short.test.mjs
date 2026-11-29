import assert from "node:assert/strict";
import { test } from "node:test";

import { greet } from "../src/greet.mjs";

test("greet says Hi to the name", () => {
	assert.equal(greet("Ada"), "Hi, Ada!");
});
