import os from "node:os";
import path from "node:path";

export function expandHome(input, home = os.homedir()) {
	if (!input || typeof input !== "string") {
		return input;
	}
	if (input === "~") {
		return home;
	}
	if (input.startsWith("~/")) {
		return path.join(home, input.slice(2));
	}
	return input;
}

export function shortenPath(input, home = os.homedir()) {
	if (!input || typeof input !== "string") {
		return input;
	}
	const normalized = path.normalize(input);
	if (normalized === home) {
		return "~";
	}
	if (normalized.startsWith(`${home}${path.sep}`)) {
		return `~/${normalized.slice(home.length + 1)}`;
	}
	return normalized;
}

export function shellQuote(input) {
	if (!input.includes("'")) {
		return `'${input}'`;
	}
	return `'${input.replace(/'/g, `'\\''`)}'`;
}
