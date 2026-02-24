import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { shortenPath } from "../../src/utils/path.js";

test("cli text mode outputs expected ranking from history fixture", () => {
	const tmpRoot = path.join(
		path.resolve("tmp"),
		"e2e",
		`rpcs-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
	);
	fs.mkdirSync(tmpRoot, { recursive: true });
	const projectRoot = path.join(tmpRoot, "projects");
	fs.mkdirSync(path.join(projectRoot, "team-alpha", "app"), { recursive: true });
	fs.mkdirSync(path.join(projectRoot, "team-beta", "tools"), { recursive: true });
	fs.mkdirSync(path.join(projectRoot, "team-gamma", "demo"), { recursive: true });
	fs.mkdirSync(path.join(projectRoot, "team-delta", "build"), { recursive: true });
	fs.mkdirSync(path.join(projectRoot, "team-epsilon", "notes"), { recursive: true });

	const fixture = fs.readFileSync(path.resolve("tests/fixtures/sample-history.zsh"), "utf8");
	const historyContent = fixture.replaceAll("/WORK_ROOT", projectRoot);
	const historyPath = path.join(tmpRoot, "history");
	fs.writeFileSync(historyPath, historyContent, "utf8");

	const cli = path.resolve("src/cli.js");
	const result = spawnSync(
		process.execPath,
		[
			cli,
			"--root",
			projectRoot,
			"--history",
			"file",
			"--file",
			historyPath,
			"--days",
			"3650",
			"--format",
			"text",
			"--min-count",
			"1",
			"--limit",
			"5",
		],
		{ encoding: "utf8" },
	);

	assert.equal(result.status, 0);
	const out = result.stdout.toString();
	assert.ok(out.includes(`1  ${shortenPath(path.join(projectRoot, "team-alpha"))}`));
	assert.ok(out.includes("Copy-paste:"));

	fs.rmSync(tmpRoot, { recursive: true, force: true });
});
