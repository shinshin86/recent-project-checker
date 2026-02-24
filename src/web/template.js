function htmlEscape(value) {
	return String(value)
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&#39;");
}

function formatLast(iso) {
	const date = new Date(iso);
	return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("ja-JP");
}

function toSafeJsonLiteral(value) {
	return JSON.stringify(value)
		.replaceAll("&", "\\u0026")
		.replaceAll("<", "\\u003C")
		.replaceAll(">", "\\u003E")
		.replaceAll("\u2028", "\\u2028")
		.replaceAll("\u2029", "\\u2029");
}

function formatScore(value) {
	const num = Number(value);
	if (!Number.isFinite(num)) {
		return "0.00";
	}
	return num.toFixed(2);
}

function formatLastCell(value) {
	if (!value) {
		return "";
	}
	return String(value).replace(".000Z", "Z");
}

function renderInitialRows(results) {
	if (!Array.isArray(results) || results.length === 0) {
		return '<tr><td colspan="6" class="none">候補が見つかりませんでした。</td></tr>';
	}
	return results
		.map((row, index) => {
			const repo = String(row?.repo || "");
			const count = String(row?.count ?? "");
			const lastIso = formatLastCell(row?.last?.iso || "");
			const score = formatScore(row?.score);
			return [
				"<tr>",
				`<td>${index + 1}</td>`,
				`<td class="repo">${htmlEscape(repo)}</td>`,
				`<td>${htmlEscape(count)}</td>`,
				`<td>${htmlEscape(lastIso)}</td>`,
				`<td>${htmlEscape(score)}</td>`,
				`<td><button class="copy-button" data-repo="${htmlEscape(repo)}">copy</button></td>`,
				"</tr>",
			].join("");
		})
		.join("");
}

export function renderHtmlPage(payload, options = {}) {
	const title = options.title || "recent-project-checker";
	const dataLiteral = toSafeJsonLiteral(payload);
	const initialRows = renderInitialRows(payload.results);
	const totalCount = Array.isArray(payload.results) ? payload.results.length : 0;
	return `<!doctype html>
<html lang="ja">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${htmlEscape(title)}</title>
    <style>
      :root {
        --bg: #ffffff;
        --card: #ffffff;
        --line: #d9d9d9;
        --line-strong: #b5b5b5;
        --text: #111111;
        --muted: #666666;
        --accent: #000000;
      }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        font-family: "Helvetica Neue", "Arial", sans-serif;
        color: var(--text);
        background: var(--bg);
        min-height: 100vh;
      }
      main {
        max-width: 960px;
        margin: 0 auto;
        padding: 24px 16px 32px;
      }
      h1 {
        margin: 0 0 6px;
        letter-spacing: 0.01em;
        font-size: 42px;
        font-weight: 700;
      }
      .meta { color: var(--muted); margin-bottom: 16px; }
      .toolbar {
        display: flex;
        gap: 12px;
        align-items: center;
        margin-bottom: 12px;
        flex-wrap: wrap;
      }
      input {
        flex: 1 1 360px;
        border: 1px solid var(--line);
        background: #ffffff;
        color: var(--text);
        border-radius: 8px;
        padding: 10px 12px;
      }
      input:focus {
        outline: none;
        border-color: var(--line-strong);
      }
      select {
        border: 1px solid var(--line);
        background: #ffffff;
        color: var(--text);
        border-radius: 8px;
        padding: 10px 12px;
      }
      select:focus {
        outline: none;
        border-color: var(--line-strong);
      }
      .toolbar-group {
        display: flex;
        gap: 10px;
        align-items: center;
        flex-wrap: wrap;
      }
      .toolbar-group label {
        display: inline-flex;
        gap: 6px;
        align-items: center;
      }
      .toolbar-group input[type="number"] {
        width: 92px;
        flex: 0 0 auto;
      }
      .toolbar-group input[type="password"] {
        width: 140px;
        flex: 0 0 auto;
      }
      .apply-button {
        border: 1px solid var(--line);
        background: #111111;
        color: #ffffff;
        border-radius: 8px;
        padding: 8px 12px;
        cursor: pointer;
      }
      .apply-button:hover {
        background: #000000;
      }
      .apply-button:disabled {
        opacity: 0.6;
        cursor: default;
      }
      .card {
        border: 1px solid var(--line);
        border-radius: 10px;
        background: var(--card);
        overflow: hidden;
      }
      table {
        width: 100%;
        border-collapse: collapse;
        font-size: 14px;
      }
      th, td {
        padding: 12px 10px;
        border-bottom: 1px solid var(--line);
        vertical-align: middle;
      }
      thead th {
        text-align: left;
        position: sticky;
        top: 0;
        background: #f5f5f5;
        border-bottom: 1px solid var(--line-strong);
      }
      .repo {
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        max-width: 460px;
      }
      .copy-button {
        border: 1px solid var(--line);
        background: #ffffff;
        color: var(--text);
        border-radius: 8px;
        padding: 6px 10px;
        cursor: pointer;
      }
      .copy-button:hover {
        border-color: var(--accent);
        background: #f8f8f8;
      }
      .muted {
        color: var(--muted);
      }
      .none {
        padding: 28px;
        text-align: center;
        color: var(--muted);
      }
      .note {
        color: var(--muted);
        font-size: 13px;
        margin-top: 10px;
      }
      @media (max-width: 640px) {
        .repo { max-width: 220px; }
        th:nth-child(5), td:nth-child(5) { display: none; }
      }
    </style>
  </head>
  <body>
    <main>
      <h1>recent-project-checker</h1>
      <p class="meta">
        root: <strong>${htmlEscape(payload.options?.root || "")}</strong>
      </p>
      <div class="toolbar">
        <input id="repoFilter" autocomplete="off" placeholder="リポジトリ名で絞り込み（例: team-alpha）" />
        <div class="toolbar-group">
          <label class="muted">days <input id="daysInput" type="number" min="1" step="1" /></label>
          <label class="muted">limit <input id="limitInput" type="number" min="1" step="1" /></label>
          <label class="muted">min-count <input id="minCountInput" type="number" min="1" step="1" /></label>
          <label class="muted">token <input id="tokenInput" type="password" autocomplete="off" /></label>
          <select id="sortKey" aria-label="並び順">
            <option value="score">スコア順</option>
            <option value="count">開いた回数順</option>
            <option value="recent">直近順</option>
            <option value="timeline">時系列順（古い→新しい）</option>
          </select>
          <button id="applyOptions" class="apply-button" type="button">再集計</button>
        </div>
        <span class="muted" id="generatedAtLabel">generatedAt: ${formatLast(payload.generatedAt || "")}</span>
      </div>
      <div class="card">
        <table>
          <thead>
            <tr>
              <th>Rank</th>
              <th>Repository</th>
              <th>Count</th>
              <th>Last</th>
              <th>Score</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody id="rows">${initialRows}</tbody>
        </table>
      </div>
      <p class="note" id="summary">${totalCount} / ${totalCount} results</p>
    </main>
    <script id="payload" type="application/json">${dataLiteral}</script>
    <script>
      const payloadNode = document.getElementById("payload");
      let payload = {};
      let payloadError = null;
      try {
        payload = JSON.parse((payloadNode && payloadNode.textContent) ? payloadNode.textContent : "{}");
      } catch (error) {
        payloadError = error;
      }
      let rows = Array.isArray(payload.results) ? payload.results : [];
      let currentPayload = payload;
      const input = document.getElementById("repoFilter");
      const daysInput = document.getElementById("daysInput");
      const limitInput = document.getElementById("limitInput");
      const minCountInput = document.getElementById("minCountInput");
      const tokenInput = document.getElementById("tokenInput");
      const sortKey = document.getElementById("sortKey");
      const applyButton = document.getElementById("applyOptions");
      const tbody = document.getElementById("rows");
      const summary = document.getElementById("summary");
      const generatedAtLabel = document.getElementById("generatedAtLabel");
      if (input) {
        input.value = "";
      }

      function toDisplayDate(iso) {
        const date = new Date(iso || "");
        if (Number.isNaN(date.getTime())) {
          return "";
        }
        return date.toLocaleString("ja-JP");
      }

      function toPositiveInt(value, fallback) {
        const parsed = Number(value);
        if (!Number.isInteger(parsed) || parsed < 1) {
          return fallback;
        }
        return parsed;
      }

      function syncControlsFromPayload() {
        const options = currentPayload && currentPayload.options ? currentPayload.options : {};
        if (daysInput) {
          daysInput.value = String(toPositiveInt(options.days, 60));
        }
        if (limitInput) {
          limitInput.value = String(toPositiveInt(options.limit, 100));
        }
        if (minCountInput) {
          minCountInput.value = String(toPositiveInt(options.minCount, 1));
        }
        if (sortKey) {
          sortKey.value = String(options.sort || "score");
        }
        if (generatedAtLabel) {
          generatedAtLabel.textContent = "generatedAt: " + toDisplayDate(currentPayload && currentPayload.generatedAt);
        }
      }

      function setLoadingState(isLoading) {
        if (applyButton) {
          applyButton.disabled = isLoading;
        }
      }

      async function reloadResults() {
        if (payloadError) {
          render();
          return;
        }
        const days = daysInput ? toPositiveInt(daysInput.value, 60) : 60;
        const limit = limitInput ? toPositiveInt(limitInput.value, 100) : 100;
        const minCount = minCountInput ? toPositiveInt(minCountInput.value, 1) : 1;
        const sort = sortKey ? String(sortKey.value || "score") : "score";
        const params = new URLSearchParams({
          days: String(days),
          limit: String(limit),
          minCount: String(minCount),
          sort,
        });
        const headers = {};
        const token = tokenInput ? String(tokenInput.value || "").trim() : "";
        if (token) {
          headers["x-rpc-token"] = token;
        }

        setLoadingState(true);
        try {
          const response = await fetch("/api/results?" + params.toString(), {
            cache: "no-store",
            headers,
          });
          if (response.status === 401) {
            throw new Error("unauthorized");
          }
          if (!response.ok) {
            throw new Error("request failed");
          }
          currentPayload = await response.json();
          rows = Array.isArray(currentPayload.results) ? currentPayload.results : [];
          syncControlsFromPayload();
          render();
        } catch (error) {
          if (error && error.message === "unauthorized") {
            summary.textContent = "認証エラー: token を入力してください";
          } else {
            summary.textContent = "再集計に失敗しました";
          }
        } finally {
          setLoadingState(false);
        }
      }

      function render() {
        if (payloadError) {
          tbody.innerHTML = '<tr><td colspan="6" class="none">データの読み込みに失敗しました。ページを再読み込みしてください。</td></tr>';
          summary.textContent = "payload parse error";
          return;
        }
        const query = (input.value || "").toLowerCase();
        const filtered = rows.filter((row) => String(row.repo || "").toLowerCase().includes(query));
        tbody.innerHTML = "";

        if (filtered.length === 0) {
          tbody.innerHTML = '<tr><td colspan="6" class="none">候補が見つかりませんでした。</td></tr>';
          summary.textContent = "0 / " + String(rows.length) + " results";
          return;
        }

        filtered.forEach((row, index) => {
          const tr = document.createElement("tr");
          const rank = document.createElement("td");
          rank.textContent = String(index + 1);
          const repo = document.createElement("td");
          repo.className = "repo";
          repo.textContent = String(row.repo || "");
          const count = document.createElement("td");
          count.textContent = String(row.count);
          const last = document.createElement("td");
          last.textContent = row && row.last && row.last.iso ? String(row.last.iso).replace(".000Z", "Z") : "";
          const score = document.createElement("td");
          score.textContent = Number.isFinite(Number(row.score)) ? Number(row.score).toFixed(2) : "0.00";
          const action = document.createElement("td");
          const button = document.createElement("button");
          button.className = "copy-button";
          button.textContent = "copy";
          action.appendChild(button);
          tr.append(rank, repo, count, last, score, action);
          tbody.appendChild(tr);
          tr.querySelector("button").addEventListener("click", async () => {
            const command = "cd " + JSON.stringify(String(row.repo || ""));
            try {
              await navigator.clipboard.writeText(command);
            } catch {
              // no-op
            }
          });
        });

        summary.textContent = String(filtered.length) + " / " + String(rows.length) + " results";
      }

      if (input) {
        input.addEventListener("input", render);
      }
      if (sortKey) {
        sortKey.addEventListener("change", reloadResults);
      }
      if (applyButton) {
        applyButton.addEventListener("click", reloadResults);
      }
      syncControlsFromPayload();
      render();
    </script>
  </body>
</html>`;
}
