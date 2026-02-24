import { spawn } from "node:child_process";
import { createServer } from "node:http";

import { renderHtmlPage } from "./template.js";

function openInBrowser(url) {
	if (process.platform === "darwin") {
		spawn("open", [url], { detached: true, stdio: "ignore" });
		return;
	}
	if (process.platform === "win32") {
		spawn("cmd", ["/c", "start", "", url], { detached: true, stdio: "ignore" });
		return;
	}
	spawn("xdg-open", [url], { detached: true, stdio: "ignore" });
}

function readRequest(req) {
	const url = new URL(req.url || "", "http://localhost");
	return {
		method: req.method || "GET",
		pathname: url.pathname,
		searchParams: url.searchParams,
	};
}

function noCacheHeaders(contentType) {
	return {
		"content-type": contentType,
		"cache-control": "no-store, no-cache, must-revalidate, proxy-revalidate",
		pragma: "no-cache",
		expires: "0",
	};
}

function readAuthToken(request) {
	const fromHeader = request.headers?.["x-rpc-token"];
	if (typeof fromHeader === "string" && fromHeader.trim()) {
		return fromHeader.trim();
	}
	const auth = request.headers?.authorization;
	if (typeof auth === "string") {
		const matched = auth.match(/^Bearer\s+(.+)$/i);
		if (matched?.[1]) {
			return matched[1].trim();
		}
	}
	return null;
}

function isAuthorized(request, authToken) {
	if (!authToken) {
		return true;
	}
	return readAuthToken(request) === authToken;
}

export function startWebServer({ payload, host, port, getPayload, authToken = null }) {
	const html = renderHtmlPage(payload, {
		title: "recent-project-checker",
	});

	return new Promise((resolve, reject) => {
		const server = createServer((req, res) => {
			const request = readRequest(req);
			if (request.method !== "GET") {
				res.writeHead(405, noCacheHeaders("application/json; charset=utf-8"));
				res.end(JSON.stringify({ error: "Method not allowed" }));
				return;
			}

			if (request.pathname === "/health") {
				res.writeHead(200, noCacheHeaders("application/json; charset=utf-8"));
				res.end(JSON.stringify({ ok: true }));
				return;
			}

			if (request.pathname === "/api/results") {
				if (!isAuthorized(request, authToken)) {
					res.writeHead(401, noCacheHeaders("application/json; charset=utf-8"));
					res.end(JSON.stringify({ error: "Unauthorized" }));
					return;
				}
				try {
					const nextPayload =
						typeof getPayload === "function"
							? getPayload({
									days: request.searchParams.get("days"),
									limit: request.searchParams.get("limit"),
									minCount: request.searchParams.get("minCount"),
									sort: request.searchParams.get("sort"),
								})
							: payload;
					res.writeHead(200, noCacheHeaders("application/json; charset=utf-8"));
					res.end(JSON.stringify(nextPayload));
				} catch {
					res.writeHead(400, noCacheHeaders("application/json; charset=utf-8"));
					res.end(JSON.stringify({ error: "Invalid request" }));
				}
				return;
			}

			if (request.pathname !== "/" && request.pathname !== "/index.html") {
				res.writeHead(404, noCacheHeaders("text/plain; charset=utf-8"));
				res.end("Not found");
				return;
			}
			res.writeHead(200, noCacheHeaders("text/html; charset=utf-8"));
			res.end(html);
		});

		server.on("error", (error) => {
			reject(error);
		});

		server.listen(port, host, () => {
			const address = server.address();
			const actualPort = typeof address === "object" && address?.port ? address.port : port;
			const url = `http://${host}:${actualPort}`;
			resolve({
				server,
				url,
			});
		});
	});
}

export function waitForShutdown(server) {
	return new Promise((resolve) => {
		const shutdown = () => {
			server.close(() => resolve(0));
		};
		process.once("SIGINT", shutdown);
		process.once("SIGTERM", shutdown);
	});
}

export function launchBrowser(url, shouldOpen) {
	if (!shouldOpen) {
		return;
	}
	const separator = url.includes("?") ? "&" : "?";
	openInBrowser(`${url}${separator}t=${Date.now()}`);
}
