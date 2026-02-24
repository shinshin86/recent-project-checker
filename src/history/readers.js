import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { expandHome } from "../utils/path.js";

const HOME = os.homedir();

export function fileExists(filePath) {
	try {
		fs.accessSync(filePath, fs.constants.R_OK);
		return true;
	} catch {
		return false;
	}
}

export function pickHistoryFiles(args) {
	const mode = args.history;
	if (mode === "file") {
		if (!args.file) {
			throw new Error("--history file requires --file <path>");
		}
		return [expandHome(args.file, HOME)];
	}

	const zsh = expandHome("~/.zsh_history", HOME);
	const bash = expandHome("~/.bash_history", HOME);

	if (mode === "zsh") {
		return [zsh];
	}
	if (mode === "bash") {
		return [bash];
	}

	return [zsh, bash];
}

export function pickReadableHistoryFiles(args) {
	const paths = pickHistoryFiles(args).map((p) => path.resolve(p));
	return paths.filter((p) => fileExists(p));
}

export function readHistoryLines(filePath) {
	const raw = fs.readFileSync(filePath, "utf8");
	return raw.split(/\r?\n/);
}
