import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { CliError, parseArgs } from "../../src/cli.js";

const ROOT = path.resolve("tmp", "work");

test("parseArgs: requires --root", () => {
	assert.throws(() => parseArgs([]), {
		name: "CliError",
		message: "--root <path> is required",
	});
});

test("parseArgs: --help only", () => {
	const args = parseArgs(["--help"]);
	assert.equal(args.help, true);
	assert.equal(args.root, null);
});

test("parseArgs: web mode and open control", () => {
	const args = parseArgs(["--root", ROOT, "--web", "--no-open", "--port", "8080"]);
	assert.equal(args.web, true);
	assert.equal(args.noOpen, true);
	assert.equal(args.port, 8080);
});

test("parseArgs: accepts required root", () => {
	const args = parseArgs(["--root", ROOT]);
	assert.equal(args.root, ROOT);
	assert.equal(args.days, 60);
});

test("parseArgs: parses numeric options", () => {
	const args = parseArgs(["--root", ROOT, "--days", "90", "--limit", "40", "--min-count", "2"]);
	assert.equal(args.days, 90);
	assert.equal(args.limit, 40);
	assert.equal(args.minCount, 2);
});

test("parseArgs: --history file requires --file", () => {
	assert.throws(() => parseArgs(["--root", ROOT, "--history", "file"]), {
		name: "CliError",
	});
});

test("parseArgs: recognizes --max-results alias", () => {
	const args = parseArgs(["--root", ROOT, "--max-results", "25"]);
	assert.equal(args.limit, 25);
});

test("parseArgs: rejects unknown format", () => {
	assert.throws(() => parseArgs(["--root", ROOT, "--format", "yaml"]), {
		name: "CliError",
	});
});

test("parseArgs: rejects invalid history mode", () => {
	assert.throws(() => parseArgs(["--root", ROOT, "--history", "fish"]), {
		name: "CliError",
	});
});
