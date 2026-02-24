import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { parseBashLine, parseHistoryLines, parseZshLine } from "../../src/history/parsers.js";

const TMP_ROOT = path.resolve("tmp");

test("parseZshLine: parses timestamped zsh entry", () => {
	const example = path.join(TMP_ROOT, "example");
	const parsed = parseZshLine(`: 1700000000:0;cd ${example}`);
	assert.equal(parsed.ts, 1700000000);
	assert.equal(parsed.cmd, `cd ${example}`);
});

test("parseZshLine: keeps raw line when timestamp missing", () => {
	const parsed = parseZshLine("npm run test");
	assert.equal(parsed.ts, null);
	assert.equal(parsed.cmd, "npm run test");
});

test("parseBashLine: returns null timestamp", () => {
	const example = path.join(TMP_ROOT, "example");
	const parsed = parseBashLine(`cd ${example}`);
	assert.equal(parsed.ts, null);
	assert.equal(parsed.cmd, `cd ${example}`);
});

test("parseHistoryLines: zsh mode parses every line", () => {
	const example = path.join(TMP_ROOT, "example");
	const lines = [`: 1700000000:0;cd ${example}`, "ls -la"];
	const entries = parseHistoryLines(lines, "zsh");
	assert.equal(entries.length, 2);
	assert.equal(entries[0].ts, 1700000000);
	assert.equal(entries[0].entryIndex, 0);
	assert.equal(entries[1].ts, null);
	assert.equal(entries[1].entryIndex, 1);
});

test("parseHistoryLines: bash mode ignores blank lines", () => {
	const example = path.join(TMP_ROOT, "example");
	const app = path.join(TMP_ROOT, "app");
	const lines = ["", `cd ${example}`, "  ", "#1700000100", `code ${app}`];
	const entries = parseHistoryLines(lines, "bash");
	assert.equal(entries.length, 2);
	assert.equal(entries[0].cmd, `cd ${example}`);
	assert.equal(entries[0].ts, null);
	assert.equal(entries[0].entryIndex, 0);
	assert.equal(entries[1].cmd, `code ${app}`);
	assert.equal(entries[1].ts, 1700000100);
	assert.equal(entries[1].entryIndex, 1);
});

test("parseHistoryLines: bash mode consumes extended timestamp", () => {
	const repo = path.join(TMP_ROOT, "repo");
	const lines = ["#1700000300", `git -C ${repo} status`];
	const entries = parseHistoryLines(lines, "bash");
	assert.equal(entries.length, 1);
	assert.equal(entries[0].ts, 1700000300);
});
