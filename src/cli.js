#!/usr/bin/env node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { extractDirsFromCmd } from "./extract/dirs.js";
import { formatJson, formatText } from "./format/output.js";
import { parseHistoryLines } from "./history/parsers.js";
import { fileExists, pickReadableHistoryFiles, readHistoryLines } from "./history/readers.js";
import { toRepoRoot } from "./normalize/repoRoot.js";
import { score as calculateScore, shouldKeepByDays } from "./scoring.js";
import { expandHome } from "./utils/path.js";
import { launchBrowser, startWebServer, waitForShutdown } from "./web/ui.js";

const DEFAULTS = {
	days: 60,
	limit: 100,
	minCount: 1,
	history: "auto",
	format: "text",
	sort: "score",
	host: "127.0.0.1",
	port: 4173,
	noOpen: true,
	allowRemote: false,
	token: null,
};
const SORT_OPTIONS = new Set(["score", "count", "recent", "timeline", "chronological"]);
const WEB_LIMIT_MAX = 1000;
const WEB_DAYS_MAX = 36500;

const HELP_TEXT = `Usage:
  recent-project-checker --root <path> [options]

Options:
  --root <path>           Required. Root directory containing repositories.
  --days <n>              Back window in days (default: ${DEFAULTS.days})
  --limit <n>             Maximum number of results to show (default: ${DEFAULTS.limit})
  --max-results <n>       Alias for --limit
  --min-count <n>         Minimum appearance count to include (default: ${DEFAULTS.minCount})
  --history <mode>        auto | zsh | bash | file (default: auto)
  --file <path>           Path to history file when --history file
  --format <mode>         text | json (default: text)
  --sort <mode>           score | count | recent | timeline (default: ${DEFAULTS.sort})
  --web, --ui             Start a local web UI after analysis
  --host <host>           Host for web UI (default: ${DEFAULTS.host})
  --port <n>              Port for web UI (default: ${DEFAULTS.port})
  --allow-remote          Allow non-loopback host (requires --token)
  --token <value>         Access token for Web UI/API when remote
  --open                  Open browser automatically for web UI
  --no-open               Do not open browser automatically for web UI (default)
  -h, --help              Show this help

Notes:
  Project root is inferred as <root>/<project>, for example:
    /workspace/my-repo

Output:
  text mode prints human-readable rows and copy-paste helper.
  json mode prints machine-readable output for future Web UI extension.
  web mode opens a local UI for viewing results.
`;

export class CliError extends Error {
	code;
	constructor(message, code = 1) {
		super(message);
		this.name = "CliError";
		this.code = code;
	}
}

export function parseArgs(argv = process.argv.slice(2)) {
	const args = {
		root: null,
		days: DEFAULTS.days,
		limit: DEFAULTS.limit,
		minCount: DEFAULTS.minCount,
		history: DEFAULTS.history,
		file: null,
		format: DEFAULTS.format,
		sort: DEFAULTS.sort,
		host: DEFAULTS.host,
		port: DEFAULTS.port,
		noOpen: DEFAULTS.noOpen,
		allowRemote: DEFAULTS.allowRemote,
		token: DEFAULTS.token,
		web: false,
		help: false,
	};

	let limitSet = false;
	let maxResultsValue = null;
	let maxResultsSet = false;
	for (let i = 0; i < argv.length; i += 1) {
		const token = argv[i];
		switch (token) {
			case "--help":
			case "-h": {
				args.help = true;
				break;
			}
			case "--root": {
				if (i + 1 >= argv.length) {
					throw new CliError("--root requires a value");
				}
				args.root = expandHome(argv[++i]);
				break;
			}
			case "--days": {
				if (i + 1 >= argv.length) {
					throw new CliError("--days requires a value");
				}
				const value = Number(argv[++i]);
				if (!Number.isFinite(value) || value < 1) {
					throw new CliError("--days must be a positive number");
				}
				args.days = value;
				break;
			}
			case "--limit": {
				if (i + 1 >= argv.length) {
					throw new CliError("--limit requires a value");
				}
				const value = Number(argv[++i]);
				if (!Number.isFinite(value) || value < 1) {
					throw new CliError("--limit must be a positive number");
				}
				args.limit = value;
				limitSet = true;
				break;
			}
			case "--max-results": {
				if (i + 1 >= argv.length) {
					throw new CliError("--max-results requires a value");
				}
				const value = Number(argv[++i]);
				if (!Number.isFinite(value) || value < 1) {
					throw new CliError("--max-results must be a positive number");
				}
				maxResultsValue = value;
				maxResultsSet = true;
				break;
			}
			case "--min-count": {
				if (i + 1 >= argv.length) {
					throw new CliError("--min-count requires a value");
				}
				const value = Number(argv[++i]);
				if (!Number.isFinite(value) || value < 1) {
					throw new CliError("--min-count must be a positive number");
				}
				args.minCount = value;
				break;
			}
			case "--history": {
				if (i + 1 >= argv.length) {
					throw new CliError("--history requires a value");
				}
				args.history = argv[++i];
				if (!["auto", "zsh", "bash", "file"].includes(args.history)) {
					throw new CliError("--history must be one of auto|zsh|bash|file");
				}
				break;
			}
			case "--file": {
				if (i + 1 >= argv.length) {
					throw new CliError("--file requires a value");
				}
				args.file = expandHome(argv[++i]);
				break;
			}
			case "--format": {
				if (i + 1 >= argv.length) {
					throw new CliError("--format requires a value");
				}
				args.format = argv[++i];
				if (!["text", "json"].includes(args.format)) {
					throw new CliError("--format must be one of text|json");
				}
				break;
			}
			case "--sort": {
				if (i + 1 >= argv.length) {
					throw new CliError("--sort requires a value");
				}
				const value = String(argv[++i]).toLowerCase();
				if (!SORT_OPTIONS.has(value)) {
					throw new CliError("--sort must be one of score|count|recent|timeline");
				}
				args.sort = value === "chronological" ? "timeline" : value;
				break;
			}
			case "--host": {
				if (i + 1 >= argv.length) {
					throw new CliError("--host requires a value");
				}
				args.host = argv[++i];
				break;
			}
			case "--port": {
				if (i + 1 >= argv.length) {
					throw new CliError("--port requires a value");
				}
				const value = Number(argv[++i]);
				if (!Number.isInteger(value) || value < 1 || value > 65535) {
					throw new CliError("--port must be an integer from 1 to 65535");
				}
				args.port = value;
				break;
			}
			case "--web":
			case "--ui": {
				args.web = true;
				break;
			}
			case "--no-open": {
				args.noOpen = true;
				break;
			}
			case "--open": {
				args.noOpen = false;
				break;
			}
			case "--allow-remote": {
				args.allowRemote = true;
				break;
			}
			case "--token": {
				if (i + 1 >= argv.length) {
					throw new CliError("--token requires a value");
				}
				const token = String(argv[++i]).trim();
				if (!token) {
					throw new CliError("--token must not be empty");
				}
				args.token = token;
				break;
			}
			default:
				if (token.startsWith("-")) {
					throw new CliError(`Unknown option: ${token}`);
				}
		}
	}

	if (args.help) {
		return args;
	}

	if (args.history === "file" && !args.file) {
		throw new CliError("--history file requires --file <path>");
	}

	if (limitSet && maxResultsSet && args.limit !== maxResultsValue) {
		throw new CliError("--limit and --max-results must not conflict");
	}
	if (maxResultsSet) {
		args.limit = maxResultsValue;
	}

	if (!args.root) {
		throw new CliError("--root <path> is required");
	}

	return args;
}

function showHelp() {
	console.log(HELP_TEXT);
}

function withinLimitFallback(lineIndex, totalLines, nowSec, days) {
	if (totalLines <= 1) {
		return nowSec - days * 86400;
	}
	const clampedIndex = Math.min(Math.max(lineIndex, 0), totalLines - 1);
	const progress = (totalLines - 1 - clampedIndex) / (totalLines - 1);
	return nowSec - Math.floor(progress * days * 86400);
}

function inferHistoryModeFromLines(lines, fallbackMode) {
	for (const raw of lines) {
		const trimmed = (raw || "").trim();
		if (!trimmed) {
			continue;
		}
		if (/^:\s*\d+:\d+;/.test(trimmed)) {
			return "zsh";
		}
		if (/^#\d+$/.test(trimmed)) {
			return "bash";
		}
	}
	return fallbackMode;
}

function resolveHistoryModeFromFile(filePath, requestedMode, fallbackMode, lines = []) {
	if (requestedMode === "zsh" || requestedMode === "bash") {
		return requestedMode;
	}
	const base = path.basename(filePath).toLowerCase();
	if (base.endsWith(".zsh_history")) {
		return "zsh";
	}
	if (base.endsWith(".bash_history")) {
		return "bash";
	}
	if (requestedMode === "file") {
		return inferHistoryModeFromLines(lines, "bash");
	}
	return inferHistoryModeFromLines(lines, fallbackMode);
}

function isLoopbackHost(host) {
	const normalized = String(host || "")
		.trim()
		.toLowerCase();
	return (
		normalized === "127.0.0.1" ||
		normalized === "localhost" ||
		normalized === "::1" ||
		normalized === "[::1]"
	);
}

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
			if (token) {
				tokens.push(token);
				token = "";
			}
			continue;
		}
		token += ch;
	}
	if (token) {
		tokens.push(token);
	}
	return tokens;
}

function normalizePathForState(rawPath, cwd, home) {
	if (!rawPath) {
		return null;
	}
	const expanded = expandHome(rawPath, home);
	if (!expanded) {
		return null;
	}
	const resolved = path.isAbsolute(expanded) ? expanded : path.resolve(cwd, expanded);
	return path.normalize(resolved);
}

function nextCdPathArg(tokens) {
	let positionalOnly = false;
	for (let i = 1; i < tokens.length; i += 1) {
		const token = tokens[i];
		if (!token) {
			continue;
		}
		if (token === "--") {
			positionalOnly = true;
			continue;
		}
		if (!positionalOnly && token.startsWith("-") && token !== "-") {
			continue;
		}
		return token;
	}
	return null;
}

function resolveNextCwdFromCd(tokens, cwd, previousCwd, home) {
	if ((tokens[0] || "") !== "cd") {
		return null;
	}
	const target = nextCdPathArg(tokens);
	if (!target) {
		return path.normalize(home);
	}
	if (target === "-") {
		return previousCwd ? path.normalize(previousCwd) : null;
	}
	return normalizePathForState(target, cwd, home);
}

function extractMkdirDirs(cmd, cwd, home) {
	const tokens = tokenizeCommand(cmd || "");
	if (tokens[0] !== "mkdir") {
		return [];
	}
	const dirs = [];
	let positionalOnly = false;
	for (let i = 1; i < tokens.length; i += 1) {
		const token = tokens[i];
		if (!token) {
			continue;
		}
		if (token === "--") {
			positionalOnly = true;
			continue;
		}
		if (!positionalOnly && token.startsWith("-")) {
			continue;
		}
		const normalized = normalizePathForState(token, cwd, home);
		if (normalized) {
			dirs.push(normalized);
		}
	}
	return dirs;
}

function resolveGitInitDir(cmd, cwd, home) {
	const tokens = tokenizeCommand(cmd || "");
	if (tokens[0] !== "git" || tokens[1] !== "init") {
		return null;
	}
	let positionalOnly = false;
	for (let i = 2; i < tokens.length; i += 1) {
		const token = tokens[i];
		if (!token) {
			continue;
		}
		if (token === "--") {
			positionalOnly = true;
			continue;
		}
		if (!positionalOnly && token.startsWith("-")) {
			continue;
		}
		return normalizePathForState(token, cwd, home);
	}
	return path.normalize(cwd);
}

function isUnderRoot(targetPath, rootPath) {
	const resolved = path.resolve(targetPath);
	const rootResolved = path.resolve(rootPath);
	if (resolved === rootResolved) {
		return false;
	}
	const prefix = `${rootResolved}${path.sep}`;
	return resolved.startsWith(prefix);
}

function isExistingDirectory(targetPath) {
	if (!targetPath) {
		return false;
	}
	try {
		return fs.statSync(targetPath).isDirectory();
	} catch {
		return false;
	}
}

function compareRows(a, b, sortMode) {
	if (sortMode === "count") {
		return (
			b.count - a.count ||
			b.lastTsSec - a.lastTsSec ||
			b.score - a.score ||
			a.repo.localeCompare(b.repo)
		);
	}
	if (sortMode === "recent") {
		return (
			b.lastTsSec - a.lastTsSec ||
			b.count - a.count ||
			b.score - a.score ||
			a.repo.localeCompare(b.repo)
		);
	}
	if (sortMode === "timeline") {
		return (
			a.lastTsSec - b.lastTsSec ||
			b.count - a.count ||
			b.score - a.score ||
			a.repo.localeCompare(b.repo)
		);
	}
	return (
		b.score - a.score ||
		b.lastTsSec - a.lastTsSec ||
		b.count - a.count ||
		a.repo.localeCompare(b.repo)
	);
}

function normalizeSortMode(value, fallback = DEFAULTS.sort) {
	const mode = String(value || "").toLowerCase();
	if (mode === "chronological") {
		return "timeline";
	}
	if (SORT_OPTIONS.has(mode)) {
		return mode;
	}
	return fallback;
}

function toBoundedPositiveInt(value, fallback, maxValue = Number.MAX_SAFE_INTEGER) {
	if (value === null || value === undefined || value === "") {
		return fallback;
	}
	const parsed = Number(value);
	if (!Number.isInteger(parsed) || parsed < 1) {
		return fallback;
	}
	return Math.min(parsed, maxValue);
}

function resolveRuntimeOptions(args, overrides = {}) {
	return {
		days: toBoundedPositiveInt(overrides.days, args.days, WEB_DAYS_MAX),
		limit: toBoundedPositiveInt(overrides.limit, args.limit, WEB_LIMIT_MAX),
		minCount: toBoundedPositiveInt(overrides.minCount, args.minCount),
		sort: normalizeSortMode(overrides.sort, args.sort),
	};
}

export function buildPayload(args, overrides = {}) {
	const runtime = resolveRuntimeOptions(args, overrides);

	const root = path.resolve(args.root);
	let rootStat;
	try {
		rootStat = fs.statSync(root);
	} catch {
		rootStat = null;
	}
	if (!fileExists(root) || !rootStat?.isDirectory()) {
		throw new CliError(`Root directory not found or not readable: ${root}`);
	}

	const historyFiles = pickReadableHistoryFiles({
		history: args.history,
		file: args.file,
	});

	if (historyFiles.length === 0) {
		if (args.history === "file") {
			throw new CliError(`No readable history file found: ${args.file || "not specified"}`);
		}
		throw new CliError("No readable history file found. Try --history file --file <path>");
	}

	const nowSec = Math.floor(Date.now() / 1000);
	const repoStats = new Map();

	for (const historyFile of historyFiles) {
		let simulatedCwd = root;
		let previousCwd = null;
		const recentlyCreatedDirs = new Map();
		const lines = readHistoryLines(historyFile);
		const mode = resolveHistoryModeFromFile(
			historyFile,
			args.history,
			args.history === "auto" ? "bash" : args.history,
			lines,
		);
		const parsedEntries = parseHistoryLines(lines, mode);

		for (const entry of parsedEntries) {
			const entryPosition = entry.entryIndex ?? entry.lineIndex;
			const ts =
				entry.ts ?? withinLimitFallback(entryPosition, parsedEntries.length, nowSec, runtime.days);
			if (!shouldKeepByDays(ts, nowSec, runtime.days)) {
				continue;
			}

			const createdDirs = extractMkdirDirs(entry.cmd, simulatedCwd, os.homedir());
			for (const createdDir of createdDirs) {
				recentlyCreatedDirs.set(createdDir, ts);
			}

			const dirs = extractDirsFromCmd(entry.cmd, {
				cwd: simulatedCwd,
				home: os.homedir(),
			});
			for (const dir of dirs) {
				const repoRoot = toRepoRoot(dir, root);
				if (!repoRoot) {
					continue;
				}
				const current = repoStats.get(repoRoot) || { count: 0, lastTsSec: 0 };
				current.count += 1;
				current.lastTsSec = Math.max(current.lastTsSec, ts);
				repoStats.set(repoRoot, current);
			}

			const maybeInitDir = resolveGitInitDir(entry.cmd, simulatedCwd, os.homedir());
			if (
				maybeInitDir &&
				recentlyCreatedDirs.has(maybeInitDir) &&
				isUnderRoot(maybeInitDir, root)
			) {
				const current = repoStats.get(maybeInitDir) || { count: 0, lastTsSec: 0 };
				current.count += 1;
				current.lastTsSec = Math.max(current.lastTsSec, ts);
				repoStats.set(maybeInitDir, current);
			}

			const commandTokens = tokenizeCommand(entry.cmd || "");
			const commandName = commandTokens[0] || "";
			let nextCwd = null;
			if (commandName === "cd") {
				nextCwd = resolveNextCwdFromCd(commandTokens, simulatedCwd, previousCwd, os.homedir());
			} else if (commandName === "pushd") {
				nextCwd = dirs[0] || null;
			}
			if (nextCwd && (isExistingDirectory(nextCwd) || recentlyCreatedDirs.has(nextCwd))) {
				previousCwd = simulatedCwd;
				simulatedCwd = nextCwd;
			}
		}
	}

	const rows = [];
	for (const [repo, stat] of repoStats.entries()) {
		if (stat.count < runtime.minCount) {
			continue;
		}
		if (!stat.lastTsSec) {
			continue;
		}
		rows.push({
			repo,
			count: stat.count,
			lastTsSec: stat.lastTsSec,
			score: calculateScore(stat.count, stat.lastTsSec, nowSec),
		});
	}

	rows.sort((a, b) => compareRows(a, b, runtime.sort));
	const limit = runtime.limit;
	const finalRows = rows.slice(0, limit);

	const payload = formatJson({
		generatedAt: nowSec,
		root,
		historyFiles,
		days: runtime.days,
		minCount: runtime.minCount,
		limit,
		sort: runtime.sort,
		results: finalRows,
		version: "0.1.0",
	});

	return {
		payload,
		root,
		historyFiles,
		runtime,
		results: finalRows,
	};
}

export async function runFromArgs(argv = process.argv.slice(2)) {
	const args = parseArgs(argv);
	if (args.help) {
		showHelp();
		return 0;
	}

	const analysis = buildPayload(args);
	const { payload, root, historyFiles, runtime, results } = analysis;

	if (args.web) {
		if (!isLoopbackHost(args.host) && !args.allowRemote) {
			throw new CliError("Non-loopback host requires --allow-remote");
		}
		if (!isLoopbackHost(args.host) && !args.token) {
			throw new CliError("Non-loopback host requires --token <value>");
		}

		const { server, url } = await startWebServer({
			payload,
			host: args.host,
			port: args.port,
			getPayload: (queryOptions = {}) => buildPayload(args, queryOptions).payload,
			authToken: args.token,
		});
		console.log(`\nWeb UI: ${url}\n`);
		if (args.token) {
			console.log("Note: Enter token in the Web UI token field for re-aggregation.");
		}
		console.log("Press Ctrl+C to stop.");
		launchBrowser(url, !args.noOpen);
		return waitForShutdown(server);
	}

	if (args.format === "json") {
		console.log(JSON.stringify(payload, null, 2));
		return 0;
	}

	console.log(
		formatText({
			root,
			historyFiles,
			days: runtime.days,
			minCount: runtime.minCount,
			limit: runtime.limit,
			sort: runtime.sort,
			results,
		}),
	);
	return 0;
}

function isDirectRun() {
	if (!process.argv[1]) {
		return false;
	}
	try {
		return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
	} catch {
		return false;
	}
}

if (isDirectRun()) {
	(async () => {
		try {
			const code = await runFromArgs(process.argv.slice(2));
			process.exit(code);
		} catch (err) {
			if (err instanceof CliError) {
				console.error(err.message);
				process.exit(err.code);
			}
			console.error(`Unexpected error: ${err.message}`);
			process.exit(1);
		}
	})();
}
