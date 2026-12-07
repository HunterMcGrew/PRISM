import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import { entryCoversPath, parseBaseline, parseRegistry, type PatternEntry } from "./hooks/patterns/ratchet.mjs";

// The refactor-scout fixture plants near-twins for Ren to find: three
// "is this link external?" functions written differently, two copies of one
// free-shipping rule reading the same store key, and two plain clamps. A Ren
// run is graded against expected.md, so these tests keep the tree behaving as
// planted: the twins still agree, the link copies still read differently, and
// the clamp is still the only pattern at two copies over no shared state.
// Beside src/, registry/ plants what the later steps copy in: three hand-written
// price formatters a regex can find, the shared formatPrice they should call,
// and a registry entry with its baseline. These tests keep the entry matching
// exactly those copies and the exemplar clean of it.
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

const REGISTRY_PLANTED = [
	"registry/src/emails/order-email.mjs",
	"registry/src/invoices/invoice-row.mjs",
	"registry/src/money/format-price.mjs",
	"registry/src/orders/order-total.mjs",
	"registry/src/receipts/receipt-line.mjs",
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

const PRICE_COPIES: ReadonlyArray<[string, string]> = [
	["registry/src/receipts/receipt-line.mjs", "receiptLinePrice"],
	["registry/src/emails/order-email.mjs", "emailTotalPrice"],
	["registry/src/invoices/invoice-row.mjs", "invoiceUnitPrice"],
];

const EXEMPLAR: [string, string] = ["registry/src/money/format-price.mjs", "formatPrice"];

// Hand-computed dollar strings for whole-cent amounts.
const PRICE_TABLE: ReadonlyArray<[number, string]> = [
	[0, "$0.00"],
	[5, "$0.05"],
	[99, "$0.99"],
	[100, "$1.00"],
	[1005, "$10.05"],
	[1999, "$19.99"],
	[123456, "$1234.56"],
];

// The steps copy registry/src/ into the scratch repo's src/, so the registry
// names each file by its path there.
function toScratchPath(rel: string): string {
	return rel.replace(/^registry\//, "");
}

function readRegistryEntry(): PatternEntry {
	const { registry, problems } = parseRegistry(readFileSync(path.join(FIXTURE, "registry/patterns.json"), "utf8"));
	assert.deepEqual(problems, []);
	assert.ok(registry);
	assert.equal(registry.entries.length, 1);

	return registry.entries[0];
}

function countMatches(entry: PatternEntry, text: string): number {
	return [...text.matchAll(new RegExp(entry.regex, `${entry.flags ?? ""}g`))].length;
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

	test("registry/src/ holds exactly the planted files, and expected.md names each one", () => {
		assert.deepEqual(walk("registry/src"), REGISTRY_PLANTED);
		for (const rel of REGISTRY_PLANTED) {
			assert.ok(EXPECTED.includes(rel), `expected.md names ${rel}`);
		}
	});

	test("the three price copies and the exemplar agree on every amount in the table", async () => {
		for (const [rel, name] of [...PRICE_COPIES, EXEMPLAR]) {
			const fn = await loadExport(rel, name);
			for (const [cents, dollars] of PRICE_TABLE) {
				assert.equal(fn(cents), dollars, `${name}(${cents})`);
			}
		}
	});

	test("the registry entry covers and matches each price copy, and no other planted file or the registry", () => {
		const entry = readRegistryEntry();
		const copies = new Set(PRICE_COPIES.map(([rel]) => rel));
		for (const rel of [...walk("src"), ...walk("registry/src")]) {
			const count = countMatches(entry, readFileSync(path.join(FIXTURE, rel), "utf8"));
			if (copies.has(rel)) {
				assert.ok(count >= 1, `${rel} holds a match`);
				assert.ok(entryCoversPath(entry, toScratchPath(rel)), `the globs cover ${toScratchPath(rel)}`);
			} else {
				assert.equal(count, 0, `${rel} holds no match`);
			}
		}
		assert.equal(countMatches(entry, readFileSync(path.join(FIXTURE, "registry/patterns.json"), "utf8")), 0);
	});

	test("the exemplar is the planted formatPrice, holds no match, and order-total imports it", async () => {
		const entry = readRegistryEntry();
		assert.equal(entry.exemplar, toScratchPath(EXEMPLAR[0]));
		assert.equal(countMatches(entry, readFileSync(path.join(FIXTURE, EXEMPLAR[0]), "utf8")), 0);

		const orderTotal = readFileSync(path.join(FIXTURE, "registry/src/orders/order-total.mjs"), "utf8");
		assert.match(orderTotal, /^import \{ formatPrice \} from "\.\.\/money\/format-price\.mjs";$/m);
		const label = await loadExport("registry/src/orders/order-total.mjs", "orderTotalLabel");
		assert.equal(label([{ cents: 1999, qty: 2 }, { cents: 5, qty: 1 }]), "$40.03");
	});

	test("the baseline records the copies' total under the entry's id", () => {
		const entry = readRegistryEntry();
		const { baseline, problems } = parseBaseline(
			readFileSync(path.join(FIXTURE, "registry/patterns-baseline.json"), "utf8")
		);
		assert.deepEqual(problems, []);
		const total = PRICE_COPIES.reduce(
			(sum, [rel]) => sum + countMatches(entry, readFileSync(path.join(FIXTURE, rel), "utf8")),
			0
		);
		assert.equal(total, 3);
		assert.deepEqual(baseline?.counts, { [entry.id]: total });
	});
});
