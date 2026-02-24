# recent-project-checker

![Logo](https://github.com/shinshin86/recent-project-checker/raw/main/images/logo.png)

シェル履歴から最近作業していたプロジェクトを推定し、再開しやすい順にランキング表示する CLI ツールです。

[English README (README.md)](README.md)

## Install

インストール不要で試す:

```bash
npx recent-project-checker --root ~/projects
```

グローバルインストール:

```bash
npm install -g recent-project-checker
```

`recent-project-checker` と短縮エイリアス `recent-projects` の 2 つのコマンドが登録されます。

## Quick Start

```bash
# 最近のプロジェクトをランキング表示（テキスト出力）
recent-project-checker --root ~/projects

# アクセス回数順で並べる
recent-project-checker --root ~/projects --sort count

# ローカル Web UI をブラウザで開く
recent-project-checker --root ~/projects --web --open
```

## Features

- `--root` 配下の `<root>/<project>/...` 構造からプロジェクトルートを推定
- シェルコマンドから候補パスを抽出: `cd`, `pushd`, `git -C`, `git clone`, `make -C`, `docker compose -f`, `npm/pnpm/yarn --prefix|--cwd`, エディタ起動コマンド
- `mkdir <dir> -> cd <dir> -> git init` のような新規作成フローも候補化
- 頻度 + 最近性を組み合わせたスコアでランキング
- `score` / `count` / `recent` / `timeline` でソート可能
- テキストまたは構造化 JSON で出力（`--format text|json`）
- ローカル Web UI 内蔵（`--web` / `--ui`）、フィルタリングとライブ再集計対応
- 出現回数（`--min-count`）や期間（`--days`）でフィルタ

## Usage

### Options

| オプション | 説明 | デフォルト |
|---|---|---|
| `--root <path>` | **必須。** プロジェクトを含むルートディレクトリ。 | — |
| `--days <n>` | 集計対象の履歴日数。 | `60` |
| `--limit <n>` | 表示する最大件数。 | `100` |
| `--max-results <n>` | `--limit` の別名。 | `100` |
| `--min-count <n>` | 候補に含める最低出現回数。 | `1` |
| `--history <mode>` | 履歴ソース: `auto`, `zsh`, `bash`, `file`。 | `auto` |
| `--file <path>` | 履歴ファイルのパス（`--history file` 時に必須）。 | — |
| `--format <mode>` | 出力形式: `text` または `json`。 | `text` |
| `--sort <mode>` | ソート: `score`, `count`, `recent`, `timeline`。 | `score` |
| `--web`, `--ui` | 解析後にローカル Web UI を起動。 | — |
| `--host <host>` | Web サーバーのホスト。 | `127.0.0.1` |
| `--port <n>` | Web サーバーのポート。 | `4173` |
| `--allow-remote` | ループバック以外のホストを許可（`--token` 必須）。 | — |
| `--token <value>` | リモート公開時の Web UI/API アクセストークン。 | — |
| `--open` | ブラウザを自動起動。 | — |
| `--no-open` | ブラウザを自動起動しない。 | （デフォルト） |
| `--help`, `-h` | ヘルプを表示。 | — |

### Examples

```bash
# 直近 90 日に絞り、上位 40 件を表示
recent-project-checker --root ~/projects --days 90 --limit 40

# 特定の履歴ファイルを読み込み、JSON で出力
recent-project-checker --root ~/projects --history file --file /path/to/.zsh_history --format json

# 2 回以上アクセスしたプロジェクトのみ表示
recent-project-checker --root /work/projects --min-count 2

# 最終アクセス順で Web UI を起動
recent-project-checker --root ~/projects --sort recent --web

# LAN に公開（トークン必須）
recent-project-checker --root ~/projects --web --host 0.0.0.0 --allow-remote --token 'your-token'

# 起動後、Web UI の token 欄にトークンを入力
```

## Web UI (`--web` / `--ui`)

```bash
recent-project-checker --root ~/projects --web
```

- `http://127.0.0.1:4173` でローカル HTTP サーバーを起動します（デフォルトではブラウザを**自動起動しません**。`--open` で自動起動できます）。
- フィルター入力欄でプロジェクト名を素早く絞り込めます。
- UI 上で `days`、`limit`、`min-count`、`sort` を変更し、その場で再集計できます。
- 各行の **copy** を押すと `cd "<repo-path>"` をクリップボードにコピーします。
- ポートが衝突する場合は `--port` で変更してください。
- 基本的には localhost での利用を想定しています。
- ループバック以外で待受ける場合は `--allow-remote --token <value>` を併用し、Web UI の token 欄に入力してください。
- リモート公開時は平文 HTTP なので、信頼できるネットワーク内でのみ利用するか、HTTPS/TLS 終端の背後で運用してください。
- API クライアントからは `x-rpc-token` または `Authorization: Bearer <token>` ヘッダでトークンを送信してください。

## How it works

### Root structure

`recent-project-checker` は以下の構造でリポジトリを推定します:

```
<root>/<project>/...
```

例:

- `/workspace/cli-tool/src` -> プロジェクトルートは `/workspace/cli-tool`
- `mkdir my-new-app && cd my-new-app && git init` の場合も、`--root` 配下であれば候補として登録されます。

### Processing pipeline

1. 履歴ファイルを読み込み（`--history auto` の場合、`~/.zsh_history` と `~/.bash_history` を順に探索）。
2. 各コマンドを解析し、関連パスを抽出。
3. `--root` 配下のパスのみ残し、プロジェクト単位に正規化。
4. `mkdir -> cd -> git init` フローからも候補を追加。
5. プロジェクトごとに `count` と最終アクセス時刻を集計。
6. スコアを算出してソート。

### パス判定ルール

- 候補パスは、パスを伴うコマンドのみから抽出します: `cd`, `pushd`, `git -C`, `git clone`, `make -C`, `docker compose -f`, `npm/pnpm/yarn --prefix|--cwd`, エディタ起動コマンド（`code`, `vim`, `nvim`, `open`, `cursor`, `subl`）。
- `--sort recent` は並び順のみを変更します。表示されるには、まず抽出・フィルタ条件を通過している必要があります。
- `--root` の外側のパスは除外します。
- 通常のコマンド由来パスは `<root>/<root配下の先頭セグメント>` に正規化します。
- `mkdir <dir> -> cd <dir> -> git init` の場合は、`git init` されたディレクトリ自体（`--root` 配下のネスト含む）を候補として保持します。

### 疑似 cwd 追跡

各履歴ファイルごとに、コマンドを先頭から順に読みながら疑似 `cwd` を更新します。

- 初期 `cwd` は `--root` です。
- `cd` はシェルに近いルールで疑似 `cwd` を更新します:
  - `cd` または `cd --` -> `$HOME`
  - `cd -` -> 直前の `cwd`
  - `cd <relative|absolute>` -> 解決後のパス
- `pushd <path>` でも疑似 `cwd` を更新します。
- 安全策として、遷移先が「実在ディレクトリ」または同一履歴内で先に `mkdir` 済みのときだけ更新します。

### Scoring

```
score = log2(1 + count) + recency
recency = max(0, 1.2 - 経過日数 / 30)
```

`zsh` では履歴内タイムスタンプを使用します。
`bash` の通常形式にタイムスタンプがない場合は、行の位置から簡易推定を行い `--days` フィルタに対応します。

## JSON output (`--format json`)

```json
{
  "generatedAt": "2026-02-13T00:00:00.000Z",
  "options": {
    "root": "...",
    "historyFiles": ["..."],
    "days": 60,
    "minCount": 1,
    "limit": 100,
    "sort": "score",
    "format": "json",
    "version": "0.1.0"
  },
  "results": [
    {
      "repo": "/path/to/root/owner/repo",
      "count": 3,
      "last": {
        "unix": 1700000000,
        "iso": "2024-11-14T22:13:20.000Z"
      },
      "score": 4.2
    }
  ]
}
```

## Troubleshooting

- **履歴に `cd` が少ない / 検出されない**
  `--days` を広げるか、`--history file --file <path>` で別の履歴ファイルを指定してみてください。
- **`bash` 履歴にタイムスタンプがない**
  zsh の履歴ソースが使える場合はそちらを使用するか、`--days` を大きくしてください。`HISTTIMEFORMAT` で拡張履歴を有効化すると推定精度が上がります。
- **`--root` の配下が `<root>/<project>` 形式でない**
  `--root` の指定や階層構造を見直してください。
- **テキストと JSON で表示が違う**
  ランキングロジックは同一です。表示形式の違いのみです。

## Requirements

- Node.js >= 18
- macOS / Linux（Windows は主要ターゲットではありませんが、パス処理は安全に劣化するよう設計されています）

## Development

ソースから直接実行（インストール不要）:

```bash
node src/cli.js --root ~/projects
```

リポジトリからローカルインストール:

```bash
npm install -g .
```

### Testing

```bash
npm test
```

テストスイートの構成:

- 単体テスト（20 件以上）: `parseZshLine`, `extractDirsFromCmd`, `toRepoRoot`, スコアリング, 引数パース
- E2E テスト（2 件以上）: テキスト出力, JSON 出力

### Lint & Format

```bash
npm run lint
npm run format
```

<details>
<summary>Design decisions and alternatives</summary>

- **`--root` は常に必須** — 環境固有パスをハードコードせず、誤検出を防止しています。
  - 代替案: `~/workspace` などをデフォルト値にすることも可能ですが、誤検出のリスクが高いと判断しました。
- **`--max-results` は `--limit` の別名** — 互換性を維持しつつオプションの重複を回避しています。
  - 代替案: 片方を廃止する方法もありますが、既存の呼び出しを壊す可能性があります。
- **`bash` タイムスタンプの位置ベースフォールバック** — `bash` 履歴にタイムスタンプがない場合、行の位置から概算で推定します。
  - 代替案: シェルレベルのトレース解析でより高精度にできますが、現段階ではコスト対効果に見合いません。
- **本ツールは完全復元ではなく「再開支援」のためのヒント生成ツールです。** 依存は意図的に最小限にしています。

</details>

## License

MIT
