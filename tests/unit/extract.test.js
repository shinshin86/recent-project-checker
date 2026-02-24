import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { extractDirsFromCmd, normalizePath } from "../../src/extract/dirs.js";

test("extractDirsFromCmd: cd with quotes and spaces", () => {
	const workspace = path.join(path.resolve("tmp"), "my projects", "workspace");
	const result = extractDirsFromCmd(`cd "${workspace}"`);
	assert.deepEqual(result, [workspace]);
});

test("extractDirsFromCmd: relative path is resolved against cwd", () => {
	const cwd = path.resolve("tmp", "root");
	const result = extractDirsFromCmd("cd workspace", { cwd });
	assert.equal(result[0], path.join(cwd, "workspace"));
});

test("extractDirsFromCmd: ignores cd to flags like -", () => {
	const result = extractDirsFromCmd("cd -");
	assert.equal(result.length, 0);
});

test("extractDirsFromCmd: supports subshell cd", () => {
	const sub = path.join(path.resolve("tmp"), "sub");
	const result = extractDirsFromCmd(`(cd ${sub} && do-something)`);
	assert.deepEqual(result, [sub]);
});

test("extractDirsFromCmd: supports git -C", () => {
	const repo = path.join(path.resolve("tmp"), "repo");
	const result = extractDirsFromCmd(`git -C ${repo} status`);
	assert.deepEqual(result, [repo]);
});

test("extractDirsFromCmd: supports editor commands", () => {
	const app = path.join(path.resolve("tmp"), "app");
	const other = path.join(path.resolve("tmp"), "other");
	const result = extractDirsFromCmd(`code -n ${app} ${other}`);
	assert.deepEqual(result, [app, other]);
});

test("extractDirsFromCmd: supports docker compose -f", () => {
	const compose = path.join(path.resolve("tmp"), "deploy", "docker-compose.yml");
	const result = extractDirsFromCmd(`docker compose -f ${compose} up`);
	assert.deepEqual(result, [path.dirname(compose)]);
});

test("extractDirsFromCmd: supports git clone destination", () => {
	const cloned = path.join(path.resolve("tmp"), "cloned");
	const result = extractDirsFromCmd(`git clone https://example.com/repo.git ${cloned}`);
	assert.deepEqual(result, [cloned]);
});

test("extractDirsFromCmd: supports git clone without destination", () => {
	const cwd = path.resolve("tmp", "workspace");
	const result = extractDirsFromCmd("git clone https://example.com/acme/repo.git", { cwd });
	assert.deepEqual(result, [path.join(cwd, "repo")]);
});

test("extractDirsFromCmd: supports git clone with options", () => {
	const cwd = path.resolve("tmp", "workspace");
	const result = extractDirsFromCmd(
		"git clone --depth 1 https://example.com/acme/repo.git custom-repo",
		{ cwd },
	);
	assert.deepEqual(result, [path.join(cwd, "custom-repo")]);
});

test("extractDirsFromCmd: supports make -C", () => {
	const project = path.join(path.resolve("tmp"), "make-project");
	const result = extractDirsFromCmd(`make -C ${project} build`);
	assert.deepEqual(result, [project]);
});

test("extractDirsFromCmd: supports npm --prefix path", () => {
	const project = path.join(path.resolve("tmp"), "npm-project");
	const result = extractDirsFromCmd(`npm --prefix ${project} run test`);
	assert.deepEqual(result, [project]);
});

test("extractDirsFromCmd: supports yarn --cwd style", () => {
	const project = path.join(path.resolve("tmp"), "yarn-project");
	const result = extractDirsFromCmd(`yarn --cwd=${project} test`);
	assert.deepEqual(result, [project]);
});

test("normalizePath: expands ~ and resolves relative", () => {
	const expanded = normalizePath("~/repo", { home: "/home/me" });
	assert.equal(expanded, "/home/me/repo");
});

test("normalizePath: normalizes backslashes", () => {
	const cwd = path.resolve("tmp", "work");
	const normalized = normalizePath("..", { cwd });
	assert.equal(normalized, path.resolve(cwd, ".."));
});

test("normalizePath: keeps filesystem root path", () => {
	const normalized = normalizePath("/");
	assert.equal(normalized, "/");
});
