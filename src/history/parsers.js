export function parseZshLine(line) {
	const matched = line.match(/^:\s*(\d+):\d+;(.*)$/);
	if (matched) {
		return { ts: Number(matched[1]), cmd: (matched[2] || "").trim() };
	}
	return { ts: null, cmd: (line || "").trim() };
}

export function parseBashLine(line) {
	return { ts: null, cmd: (line || "").trim() };
}

function isBashTimestampLine(line) {
	return /^#\d+$/.test(line);
}

export function parseHistoryLines(lines, mode) {
	const entries = [];
	let pendingTs = null;

	for (let i = 0; i < lines.length; i++) {
		const raw = lines[i] ?? "";
		const trimmed = raw.trim();
		if (!trimmed) {
			continue;
		}

		if (mode === "zsh") {
			entries.push({ ...parseZshLine(raw), lineIndex: i, entryIndex: entries.length });
			continue;
		}

		// bash: optional extended-hist control line, e.g. "#1700000000"
		if (isBashTimestampLine(trimmed)) {
			pendingTs = Number(trimmed.slice(1));
			continue;
		}

		const parsed = parseBashLine(raw);
		parsed.ts = parsed.ts ?? pendingTs;
		parsed.lineIndex = i;
		parsed.entryIndex = entries.length;
		pendingTs = null;
		entries.push(parsed);
	}

	return entries;
}
