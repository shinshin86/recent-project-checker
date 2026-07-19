import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const REPO_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const NPM_COMMAND = process.platform === "win32" ? "npm.cmd" : "npm";

function run(command, args, options = {}) {
	return spawnSync(command, args, {
		encoding: "utf8",
		...options,
	});
}

test("packaged CLI runs through the installed npm bin", (t) => {
	const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "recent-project-checker-bin-"));
	t.after(() => fs.rmSync(tempDir, { recursive: true, force: true }));

	const cacheDir = path.join(tempDir, "npm-cache");
	const packResult = run(
		NPM_COMMAND,
		["pack", "--json", "--cache", cacheDir, "--pack-destination", tempDir],
		{ cwd: REPO_ROOT },
	);
	assert.equal(packResult.status, 0, packResult.stderr || packResult.stdout);

	const [{ filename }] = JSON.parse(packResult.stdout);
	const consumerDir = path.join(tempDir, "consumer");
	fs.mkdirSync(consumerDir);
	const installResult = run(
		NPM_COMMAND,
		[
			"install",
			"--ignore-scripts",
			"--no-audit",
			"--no-fund",
			"--no-package-lock",
			"--cache",
			cacheDir,
			path.join(tempDir, filename),
		],
		{ cwd: consumerDir },
	);
	assert.equal(installResult.status, 0, installResult.stderr || installResult.stdout);

	const binName =
		process.platform === "win32" ? "recent-project-checker.cmd" : "recent-project-checker";
	const binPath = path.join(consumerDir, "node_modules", ".bin", binName);
	const cliResult = run(binPath, ["--help"], {
		cwd: consumerDir,
		shell: process.platform === "win32",
	});
	assert.equal(cliResult.status, 0, cliResult.stderr || cliResult.stdout);
	assert.match(cliResult.stdout, /^Usage:\n {2}recent-project-checker /);
});
