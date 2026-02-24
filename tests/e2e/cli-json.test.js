import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { shortenPath } from "../../src/utils/path.js";

test("cli json mode follows schema and applies min-count", () => {
	const tmpRoot = path.join(
		path.resolve("tmp"),
		"e2e",
		`rpcj-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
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
			"--format",
			"json",
			"--days",
			"3650",
			"--min-count",
			"2",
			"--limit",
			"10",
		],
		{ encoding: "utf8" },
	);

	assert.equal(result.status, 0);
	const payload = JSON.parse(result.stdout.toString());
	assert.equal(payload.options.format, "json");
	assert.ok(Array.isArray(payload.results));
	assert.equal(payload.options.root, shortenPath(projectRoot));
	assert.equal(payload.results.length, 1);
	assert.equal(payload.results[0].repo, path.join(projectRoot, "team-alpha"));
	assert.ok(typeof payload.results[0].score === "number");
	assert.ok(payload.results[0].last.unix > 0);

	fs.rmSync(tmpRoot, { recursive: true, force: true });
});

test("cli json mode: fallback timestamps do not exceed generatedAt", () => {
	const tmpRoot = path.join(
		path.resolve("tmp"),
		"e2e",
		`rpcj-ts-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
	);
	fs.mkdirSync(tmpRoot, { recursive: true });
	const projectRoot = path.join(tmpRoot, "projects");
	const repoA = path.join(projectRoot, "team-alpha", "app");
	const repoB = path.join(projectRoot, "team-beta", "tools");
	fs.mkdirSync(repoA, { recursive: true });
	fs.mkdirSync(repoB, { recursive: true });

	const historyLines = [
		...Array.from({ length: 120 }, () => ""),
		`cd ${repoA}`,
		...Array.from({ length: 40 }, () => ""),
		`cd ${repoB}`,
	];
	const historyPath = path.join(tmpRoot, "custom.bash_history");
	fs.writeFileSync(historyPath, historyLines.join("\n"), "utf8");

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
			"--format",
			"json",
			"--days",
			"30",
			"--min-count",
			"1",
			"--limit",
			"10",
		],
		{ encoding: "utf8" },
	);

	assert.equal(result.status, 0);
	const payload = JSON.parse(result.stdout.toString());
	const generatedAtSec = Math.floor(new Date(payload.generatedAt).getTime() / 1000);
	assert.ok(Array.isArray(payload.results));
	assert.ok(payload.results.length >= 1);
	assert.ok(payload.results.every((row) => row.last.unix <= generatedAtSec));

	fs.rmSync(tmpRoot, { recursive: true, force: true });
});

test("cli json mode: infers zsh format from file content with non-zsh filename", () => {
	const tmpRoot = path.join(
		path.resolve("tmp"),
		"e2e",
		`rpcj-zsh-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
	);
	fs.mkdirSync(tmpRoot, { recursive: true });
	const projectRoot = path.join(tmpRoot, "projects");
	const alpha = path.join(projectRoot, "team-alpha", "app");
	const beta = path.join(projectRoot, "team-beta", "tools");
	fs.mkdirSync(alpha, { recursive: true });
	fs.mkdirSync(beta, { recursive: true });

	const historyLines = [
		`: 1700001000:0;cd ${alpha}`,
		`: 1700001100:0;git -C ${alpha} status`,
		`: 1700001200:0;code ${beta}`,
	];
	const historyPath = path.join(tmpRoot, "custom-history.txt");
	fs.writeFileSync(historyPath, historyLines.join("\n"), "utf8");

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
			"--format",
			"json",
			"--days",
			"3650",
			"--min-count",
			"1",
			"--limit",
			"10",
		],
		{ encoding: "utf8" },
	);

	assert.equal(result.status, 0);
	const payload = JSON.parse(result.stdout.toString());
	assert.ok(Array.isArray(payload.results));
	assert.equal(payload.results.length, 2);
	assert.equal(payload.results[0].repo, path.join(projectRoot, "team-alpha"));
	assert.equal(payload.results[0].count, 2);
	assert.equal(payload.results[0].last.unix, 1700001100);
});

test("cli json mode: includes nested project created by mkdir -> cd -> git init", () => {
	const tmpRoot = path.join(
		path.resolve("tmp"),
		"e2e",
		`rpcj-init-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
	);
	fs.mkdirSync(tmpRoot, { recursive: true });
	const projectRoot = path.join(tmpRoot, "projects");
	fs.mkdirSync(path.join(projectRoot, "parent"), { recursive: true });

	const historyLines = [
		`: 1700001000:0;cd ${projectRoot}/parent`,
		": 1700001100:0;mkdir child",
		": 1700001200:0;cd child",
		": 1700001300:0;git init",
	];
	const historyPath = path.join(tmpRoot, "history.zsh");
	fs.writeFileSync(historyPath, historyLines.join("\n"), "utf8");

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
			"--format",
			"json",
			"--days",
			"3650",
			"--min-count",
			"1",
			"--limit",
			"100",
		],
		{ encoding: "utf8" },
	);

	assert.equal(result.status, 0);
	const payload = JSON.parse(result.stdout.toString());
	const nestedProject = path.join(projectRoot, "parent", "child");
	assert.ok(payload.results.some((row) => row.repo === nestedProject));

	fs.rmSync(tmpRoot, { recursive: true, force: true });
});

test("cli json mode: ignores failed cd chain when inferring nested git init project", () => {
	const tmpRoot = path.join(
		path.resolve("tmp"),
		"e2e",
		`rpcj-failed-cd-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
	);
	fs.mkdirSync(tmpRoot, { recursive: true });
	const projectRoot = path.join(tmpRoot, "projects");
	const alpha = path.join(projectRoot, "team-alpha");
	fs.mkdirSync(alpha, { recursive: true });

	const historyLines = [
		`: 1700001000:0;cd ${alpha}`,
		": 1700001100:0;cd repo/gh/not-existing-project",
		": 1700001200:0;mkdir child",
		": 1700001300:0;cd child",
		": 1700001400:0;git init",
	];
	const historyPath = path.join(tmpRoot, "history.zsh");
	fs.writeFileSync(historyPath, historyLines.join("\n"), "utf8");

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
			"--format",
			"json",
			"--days",
			"3650",
			"--min-count",
			"1",
			"--limit",
			100,
		],
		{ encoding: "utf8" },
	);

	assert.equal(result.status, 0);
	const payload = JSON.parse(result.stdout.toString());
	assert.ok(payload.results.some((row) => row.repo === alpha));
	assert.ok(
		payload.results.every((row) => !String(row.repo).includes("/repo/gh/not-existing-project")),
	);

	fs.rmSync(tmpRoot, { recursive: true, force: true });
});

test("cli json mode: cd without args resets cwd to HOME for relative follow-up paths", () => {
	const tmpRoot = path.join(
		path.resolve("tmp"),
		"e2e",
		`rpcj-cd-home-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
	);
	const fakeHome = path.join(tmpRoot, "home");
	const projectRoot = path.join(fakeHome, "repo", "gh");
	fs.mkdirSync(projectRoot, { recursive: true });

	const historyLines = [
		": 1700001000:0;cd /",
		": 1700001100:0;cd",
		": 1700001200:0;cd repo/gh",
		": 1700001300:0;mkdir ai-chrome-pilot-sample",
		": 1700001400:0;cd ai-chrome-pilot-sample",
		": 1700001500:0;git init",
	];
	const historyPath = path.join(tmpRoot, "history.zsh");
	fs.mkdirSync(tmpRoot, { recursive: true });
	fs.writeFileSync(historyPath, historyLines.join("\n"), "utf8");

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
			"--format",
			"json",
			"--days",
			"3650",
			"--min-count",
			"1",
			"--limit",
			"100",
		],
		{
			encoding: "utf8",
			env: { ...process.env, HOME: fakeHome },
		},
	);

	assert.equal(result.status, 0);
	const payload = JSON.parse(result.stdout.toString());
	const repo = path.join(projectRoot, "ai-chrome-pilot-sample");
	assert.ok(payload.results.some((row) => row.repo === repo));

	fs.rmSync(tmpRoot, { recursive: true, force: true });
});
