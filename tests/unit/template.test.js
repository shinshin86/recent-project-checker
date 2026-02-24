import assert from "node:assert/strict";
import test from "node:test";

import { renderHtmlPage } from "../../src/web/template.js";

test("renderHtmlPage: escapes payload to keep script context safe", () => {
	const payload = {
		generatedAt: "2026-01-01T00:00:00.000Z",
		options: { root: "/tmp/work" },
		results: [
			{
				repo: '</script><img src=x onerror="alert(1)">',
				count: 1,
				last: {
					unix: 1700000000,
					iso: "2023-11-14T00:00:00.000Z",
				},
				score: 1.23,
			},
		],
	};

	const html = renderHtmlPage(payload);
	assert.ok(html.includes('<script id="payload" type="application/json">'));
	assert.ok(html.includes("\\u003C/script\\u003E"));
	assert.ok(!html.includes(payload.results[0].repo));
});
