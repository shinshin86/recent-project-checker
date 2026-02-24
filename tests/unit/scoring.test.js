import assert from "node:assert/strict";
import test from "node:test";

import { score } from "../../src/scoring.js";

test("scoring: higher count increases score", () => {
	const now = Math.floor(Date.now() / 1000);
	const low = score(1, now - 100, now);
	const high = score(5, now - 100, now);
	assert.ok(high > low);
});

test("scoring: newer last time increases score", () => {
	const now = Math.floor(Date.now() / 1000);
	const older = score(3, now - 3600 * 24 * 30, now);
	const newer = score(3, now - 10, now);
	assert.ok(newer > older);
});

test("scoring: both freq/recency impact ordering", () => {
	const now = Math.floor(Date.now() / 1000);
	const oldHigh = score(5, now - 3600 * 24 * 90, now);
	const newLow = score(2, now - 300, now);
	assert.ok(newLow > oldHigh);
});

test("scoring: returns stable number type", () => {
	const now = Math.floor(Date.now() / 1000);
	assert.equal(typeof score(1, now, now), "number");
});
