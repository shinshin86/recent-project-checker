import { shellQuote, shortenPath } from "../utils/path.js";

function iso(tsSec) {
	return new Date(tsSec * 1000).toISOString();
}

export function formatText({ root, historyFiles, days, minCount, limit, sort, results }) {
	if (results.length === 0) {
		return [
			`No projects found under ${shortenPath(root)} in history (days=${days}, min-count=${minCount}).`,
			"Tip: increase --days, lower --min-count, or ensure your history includes cd/git/editor usage.",
		].join("\n");
	}

	const selected = results.slice(0, limit);
	const lines = [
		`Root: ${shortenPath(root)}`,
		`History: ${historyFiles.map(shortenPath).join(", ") || "(none)"}`,
		`Showing top ${selected.length} repos (days=${days}, min-count=${minCount}, sort=${sort})`,
		"",
	];

	for (let i = 0; i < selected.length; i += 1) {
		const row = selected[i];
		lines.push(`${String(i + 1).padStart(2)}  ${shortenPath(row.repo)}`);
		lines.push(`    count=${row.count}  last=${iso(row.lastTsSec)}  score=${row.score.toFixed(2)}`);
	}

	const copyPaste = selected
		.slice(0, 10)
		.map((row) => `cd ${shellQuote(row.repo)}`)
		.join("\n");
	lines.push("", "Copy-paste:", copyPaste);
	return lines.join("\n");
}

export function formatJson({
	root,
	historyFiles,
	days,
	minCount,
	limit,
	sort,
	results,
	generatedAt,
	version,
}) {
	return {
		generatedAt: new Date(generatedAt * 1000).toISOString(),
		options: {
			root: shortenPath(root),
			historyFiles: historyFiles.map(shortenPath),
			days,
			minCount,
			limit,
			sort,
			format: "json",
			version,
		},
		results: results.slice(0, limit).map((row) => ({
			repo: row.repo,
			count: row.count,
			last: {
				unix: row.lastTsSec,
				iso: iso(row.lastTsSec),
			},
			score: row.score,
		})),
	};
}
