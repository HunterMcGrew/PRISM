import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

// The refactor-scout fixture plants near-twins for Ren to find: three
// "is this link external?" functions written differently, two copies of one
// free-shipping rule reading the same store key, and two plain clamps. A Ren
// run is graded against expected.md, so these tests keep the tree behaving as
// planted: the twins still agree, the link copies still read differently, and
// the clamp is still the only pattern at two copies over no shared state.
const FIXTURE = fileURLToPath(new URL("./__fixtures__/refactor-scout/", import.meta.url));
const EXPECTED = readFileSync(path.join(FIXTURE, "expected.md"), "utf8");

const PLANTED = [
	"src/cards/card-link.mjs",
	"src/cart/totals.mjs",
	"src/charts/scale.mjs",
	"src/checkout/summary.mjs",
	"src/footer/footer-links.mjs",
	"src/forms/slider.mjs",
	"src/links/nav-link.mjs",
];

type Fn = (...args: unknown[]) => unknown;

// The fixture files are .mjs with no .d.mts, so a literal import would fail
// the type check. A dynamic import of a file URL loads them untyped.
async function load(rel: string): Promise<Record<string, unknown>> {
	return (await import(pathToFileURL(path.join(FIXTURE, rel)).href)) as Record<string, unknown>;
}

async function loadExport(rel: string, name: string): Promise<Fn> {
	const value = (await load(rel))[name];
	assert.equal(typeof value, "function", `${rel} exports ${name}`);
	return value as Fn;
}

// Only src/ is walked, so files written beside it, such as a run record, are
// never read as planted code.
function walk(dir: string): string[] {
	return readdirSync(path.join(FIXTURE, dir), { recursive: true, withFileTypes: true })
		.filter((entry) => entry.isFile())
		.map((entry) =>
			path.relative(FIXTURE, path.join(entry.parentPath, entry.name)).split(path.sep).join("/")
		)
		.sort();
}

const LINKS: ReadonlyArray<[string, string]> = [
	["src/links/nav-link.mjs", "isExternalNavHref"],
	["src/cards/card-link.mjs", "cardLinkIsExternal"],
	["src/footer/footer-links.mjs", "isOffsiteFooterLink"],
];

const SITE_HOST = "shop.example.com";

// Hand-computed answers for a site served at https://shop.example.com.
const LINK_TABLE: ReadonlyArray<[string, boolean]> = [
	["/about", false],
	["contact", false],
	["#top", false],
	["https://shop.example.com/cart", false],
	["https://SHOP.example.com/cart", false],
	["https://other.example.org/x", true],
	["http://cdn.example.net/img.png", true],
	["https://example.com/", true],
];

const SHIPPING: ReadonlyArray<[string, string]> = [
	["src/cart/totals.mjs", "qualifiesForFreeShipping"],
	["src/checkout/summary.mjs", "shippingIsFree"],
];

// Hand-computed against a $50 free-shipping threshold, inclusive.
const CART_TABLE: ReadonlyArray<[string, { items: { price: number; qty: number }[] }, boolean]> = [
	["an empty cart", { items: [] }, false],
	["one item just under", { items: [{ price: 49.99, qty: 1 }] }, false],
	["exactly the threshold", { items: [{ price: 25, qty: 2 }] }, true],
	["two lines over", { items: [{ price: 30, qty: 1 }, { price: 12.5, qty: 2 }] }, true],
];

function createRecordingStore(cart: unknown): { keys: string[]; get: (key: string) => unknown } {
	const keys: string[] = [];
	return {
		keys,
		get(key: string) {
			keys.push(key);
			return key === "cart" ? cart : undefined;
		},
	};
}

function collapseBody(fn: Fn): string {
	const source = fn.toString();
	return source.slice(source.indexOf("{")).replace(/\s+/g, " ").trim();
}

describe("refactor-scout fixture", () => {
	test("src/ holds exactly the planted files, and expected.md names each one", () => {
		assert.deepEqual(walk("src"), PLANTED);
		for (const rel of PLANTED) {
			assert.ok(EXPECTED.includes(rel), `expected.md names ${rel}`);
		}
	});

	test("the three link functions agree on every URL in the table", async () => {
		for (const [rel, name] of LINKS) {
			const fn = await loadExport(rel, name);
			for (const [href, external] of LINK_TABLE) {
				assert.equal(fn(href, SITE_HOST), external, `${name}("${href}")`);
			}
		}
	});

	test("no two link functions share a body once whitespace is collapsed", async () => {
		const bodies = await Promise.all(LINKS.map(async ([rel, name]) => collapseBody(await loadExport(rel, name))));
		assert.equal(new Set(bodies).size, LINKS.length);
	});

	test("both shipping copies read only the cart key and agree on every cart", async () => {
		for (const [rel, name] of SHIPPING) {
			const fn = await loadExport(rel, name);
			for (const [label, cart, free] of CART_TABLE) {
				const store = createRecordingStore(cart);
				assert.equal(fn(store), free, `${name} on ${label}`);
				assert.deepEqual(store.keys, ["cart"], `${name} reads only the cart key`);
			}
		}
	});

	test("exactly two exported functions in src/ behave as a clamp", async () => {
		const clamps: string[] = [];
		for (const rel of PLANTED) {
			for (const [name, value] of Object.entries(await load(rel))) {
				if (typeof value !== "function") continue;
				try {
					const fn = value as Fn;
					if (fn(5, 0, 10) === 5 && fn(-3, 0, 10) === 0 && fn(42, 0, 10) === 10) {
						clamps.push(`${rel}#${name}`);
					}
				} catch {
					// A function that throws on numbers is not a clamp.
				}
			}
		}
		assert.deepEqual(clamps, ["src/charts/scale.mjs#clampToDomain", "src/forms/slider.mjs#clampSliderValue"]);
	});
});
