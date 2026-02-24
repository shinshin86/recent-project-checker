import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { toRepoRoot } from "../../src/normalize/repoRoot.js";

const ROOT = path.resolve("tmp", "work");
const ROOT_PROJECT = path.join(ROOT, "project");

test("toRepoRoot: returns null for root path itself", () => {
	assert.equal(toRepoRoot(ROOT, ROOT), null);
});

test("toRepoRoot: maps first-level path under root to itself", () => {
	assert.equal(toRepoRoot(ROOT_PROJECT, ROOT), ROOT_PROJECT);
});

test("toRepoRoot: maps deep path to first-level project root", () => {
	assert.equal(toRepoRoot(path.join(ROOT_PROJECT, "src", "utils"), ROOT), ROOT_PROJECT);
});

test("toRepoRoot: maps nested projects to top-level only", () => {
	assert.equal(toRepoRoot(path.join(ROOT, "owner", "repo"), ROOT), path.join(ROOT, "owner"));
});

test("toRepoRoot: returns null for outside root", () => {
	assert.equal(toRepoRoot(path.resolve("tmp", "other", "place"), ROOT), null);
});

test("toRepoRoot: normalizes root with trailing slash", () => {
	assert.equal(toRepoRoot(ROOT_PROJECT, `${ROOT}/`), ROOT_PROJECT);
});
