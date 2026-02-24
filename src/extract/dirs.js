import os from "node:os";
import path from "node:path";

import { expandHome } from "../utils/path.js";

const EDITOR_COMMANDS = ["code", "vim", "nvim", "open", "cursor", "subl"];
const GIT_CLONE_OPTIONS_WITH_VALUE = new Set([
	"-b",
	"-c",
	"-j",
	"-o",
	"-u",
	"--branch",
	"--config",
	"--depth",
	"--filter",
	"--jobs",
	"--origin",
	"--reference",
	"--reference-if-able",
	"--separate-git-dir",
	"--server-option",
	"--shallow-exclude",
	"--shallow-since",
	"--template",
	"--upload-pack",
]);

function tokenizeCommand(command) {
	const tokens = [];
	let token = "";
	let quote = null;
	let escaped = false;

	for (let i = 0; i < command.length; i += 1) {
		const ch = command[i];

		if (escaped) {
			token += ch;
			escaped = false;
			continue;
		}

		if (quote !== "'" && ch === "\\") {
			escaped = true;
			continue;
		}

		if (quote === null && (ch === "'" || ch === '"')) {
			quote = ch;
			continue;
		}

		if (quote === ch) {
			quote = null;
			continue;
		}

		if (quote === null && /\s/.test(ch)) {
			if (token !== "") {
				tokens.push(token);
				token = "";
			}
			continue;
		}

		token += ch;
	}

	if (escaped) {
		token += "\\";
	}

	if (token) {
		tokens.push(token);
	}

	return tokens;
}

function stripOuterQuotes(value) {
	const v = value.trim();
	if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
		return v.slice(1, -1);
	}
	return v;
}

export function normalizePath(rawPath, options = {}) {
	const cwd = options.cwd ?? process.cwd();
	const home = options.home ?? os.homedir();
	if (!rawPath || typeof rawPath !== "string") {
		return null;
	}

	const stripped = stripOuterQuotes(rawPath.trim());
	if (!stripped) {
		return null;
	}

	let normalized = expandHome(stripped, home);
	if (!normalized) {
		return null;
	}

	if (!path.isAbsolute(normalized)) {
		normalized = path.resolve(cwd, normalized);
	}
	normalized = path.normalize(normalized);
	const root = path.parse(normalized).root;
	if (normalized !== root) {
		normalized = normalized.replace(/[\\/]+$/, "");
	}

	return normalized || null;
}

function addArgPaths(candidates, raw, seen, options) {
	const normalized = normalizePath(raw, options);
	if (normalized && !seen.has(normalized)) {
		seen.add(normalized);
		candidates.push(normalized);
	}
}

function nextPathArg(tokens, startIndex) {
	for (let i = startIndex; i < tokens.length; i += 1) {
		const token = tokens[i];
		if (!token || token === "--") {
			continue;
		}
		if (token.startsWith("-")) {
			continue;
		}
		return token;
	}
	return null;
}

function findPrefixArg(tokens, name, shortName = null) {
	const long = `--${name}`;
	const withEqPrefix = `${long}=`;
	for (let i = 1; i < tokens.length; i += 1) {
		const token = tokens[i];
		if (token === long && i + 1 < tokens.length) {
			return tokens[i + 1];
		}
		if (token.startsWith(withEqPrefix)) {
			return token.slice(withEqPrefix.length);
		}
		if (shortName && token === `-${shortName}` && i + 1 < tokens.length) {
			return tokens[i + 1];
		}
		if (shortName && token.startsWith(`-${shortName}`) && token.length > 2) {
			return token.slice(2);
		}
	}
	return null;
}

function inferCloneDirFromSource(source) {
	if (!source) {
		return null;
	}
	const cleaned = String(source)
		.replace(/[?#].*$/, "")
		.replace(/\/+$/, "");
	const fromSlash = cleaned.split("/").pop() || "";
	const base = fromSlash.replace(/\.git$/i, "");
	if (!base || base === "." || base === "..") {
		return null;
	}
	return base;
}

function extractGitCloneDestination(tokens) {
	if (tokens[0] !== "git" || tokens[1] !== "clone") {
		return null;
	}

	const args = tokens.slice(2);
	const positionals = [];
	for (let i = 0; i < args.length; i += 1) {
		const token = args[i];
		if (!token) {
			continue;
		}

		if (token === "--") {
			positionals.push(...args.slice(i + 1).filter(Boolean));
			break;
		}

		if (!token.startsWith("-")) {
			positionals.push(token);
			continue;
		}

		if (token.includes("=")) {
			continue;
		}

		if (GIT_CLONE_OPTIONS_WITH_VALUE.has(token)) {
			i += 1;
		}
	}

	if (positionals.length >= 2) {
		return positionals[1];
	}
	if (positionals.length === 1) {
		return inferCloneDirFromSource(positionals[0]);
	}
	return null;
}

export function extractDirsFromCmd(cmd, options = {}) {
	const candidates = [];
	const seen = new Set();
	const command = (cmd || "").trim();
	if (!command) {
		return candidates;
	}
	const tokens = tokenizeCommand(command);
	if (tokens.length === 0) {
		return candidates;
	}
	const commandName = tokens[0];

	if (commandName === "cd" || commandName === "pushd") {
		const target = nextPathArg(tokens, 1);
		addArgPaths(candidates, target, seen, options);
	}

	for (let i = 0; i < tokens.length - 1; i += 1) {
		if (tokens[i] === "-C" && tokens[i + 1]) {
			addArgPaths(candidates, tokens[i + 1], seen, options);
		}
	}

	const cloneDestination = extractGitCloneDestination(tokens);
	if (cloneDestination) {
		addArgPaths(candidates, cloneDestination, seen, options);
	}

	if (EDITOR_COMMANDS.includes(commandName)) {
		const positional = tokens.slice(1).filter((token) => !token.startsWith("-"));
		for (let i = 0; i < Math.min(3, positional.length); i += 1) {
			addArgPaths(candidates, positional[i], seen, options);
		}
	}

	const dockerComposeFile = findPrefixArg(tokens, "file", "f") || null;
	if (commandName === "docker" && tokens.includes("compose") && dockerComposeFile) {
		const dir = normalizePath(dockerComposeFile, options);
		if (dir) {
			addArgPaths(candidates, path.dirname(dir), seen, options);
		}
	}

	const makeC = findPrefixArg(tokens, "directory", "C");
	if (commandName === "make" && makeC) {
		addArgPaths(candidates, makeC, seen, options);
	}

	const npmPrefix = findPrefixArg(tokens, "prefix") || findPrefixArg(tokens, "cwd");
	if ((commandName === "npm" || commandName === "pnpm" || commandName === "yarn") && npmPrefix) {
		addArgPaths(candidates, npmPrefix, seen, options);
	}

	for (const match of command.matchAll(/\(\s*cd\s+([^)]+?)\s*(?:&&|\)|;)/g)) {
		addArgPaths(candidates, match[1], seen, options);
	}

	return candidates;
}
