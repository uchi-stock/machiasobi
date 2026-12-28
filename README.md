# machiasobi

仙川の歴史を歩いて解く、没入型の謎解きの検証用アプリ。LINEで集まり、Webアプリで街を歩く。

- 公開URL: https://d5i46j27t5ydl.cloudfront.net/（LINEミニアプリのURLは、https://miniapp.line.me/2012900620-yzLWV6Jn）
- 運営画面（スタッフのみ・LINEログイン）: https://d5i46j27t5ydl.cloudfront.net/staff.html
- 旧URLの https://uchi-stock.github.io/machiasobi/ は、上の公開URLへ転送する
- 構成:
  - 画面: `frontend/`（React + Vite）。S3 + CloudFrontで配信する（`hosting/`）
  - 運営画面: `site/`（静的）
  - API: `backend/`（AWS Lambda + DynamoDB）
  - LINE bot: `bot/`

## インセプションデッキ

なぜ作るか、だれのためか、やらないこと、期間やトレードオフを、1つにまとめています。[インセプションデッキ](docs/plan/inception-deck.md)を読んでください。

## ドキュメント

公開のドキュメント（このリポジトリの`docs/`）です。分類ごとの索引から、各文書へ辿れます。

スマホでは、[文書サイト](https://uchi-stock.github.io/machiasobi/docs/)が読みやすいです。同じ内容を、分類の一覧とタイトルでの絞り込みつきで読めます。

| 分類 | 内容 |
| --- | --- |
| [企画・イベント設計](docs/plan/README.md) | イベントの目的・企画設計・進め方・各企画の設計 |
| [仙川の素材](docs/sengawa/README.md) | 仙川の歴史・写真・クイズのネタ・音響素材 |
| [運営・店舗](docs/operations/README.md) | 運営の作業・協力店・ポスター・アンケート・補助金 |
| [計測・レポート](docs/measurement/README.md) | KPI・流入経路・SNSの盛り上がり・成果レポート |
| [仕様・設計](docs/design/README.md) | 仕様・構成・API・通知・端末の差・個人情報の方針 |
| [開発・運用基盤](docs/dev/README.md) | Claudeの自動着手・CIの使用量・基盤の移管 |

全体の索引は、[ドキュメントの索引](docs/README.md)です。

## 非公開の資料

答えを含む資料は、公開のリポジトリには置きません。次の資料は、権限のある人だけが開けます。

| 資料 | 内容 |
| --- | --- |
| [仙川 千の釜の謎 テスト用 答え一覧](https://claude.ai/artifact/VPKEhR6Wx19UHYJjz4G1HF) | 7スポットの問題・答え・ヒント・役別の手がかり・事実の裏取りの状況（非公開） |

## ローカルでの確認

変更をpushする前に、関係する範囲を確認する。まとめて確認する場合は、ルート・backend・frontendで `npm ci` する。そのうえで、ルートで `npm run preflight` を実行する。対象はlint・bot/backend/frontendのテスト・frontendのbuildで、画面の回帰テストは含まない。

| 範囲 | コマンド |
| --- | --- |
| ルートのlint（backend・bot・siteなど） | `npx eslint . --max-warnings 0` |
| backendのテスト | `cd backend && npm ci && npm test`（カバレッジつき。テストだけなら `node --test src/*.test.js scripts/*.test.js`） |
| botのテスト | ルートで `npm test` |
| frontendのテストとlint | `cd frontend && npm ci && npm test && npm run lint` |
| 画面の回帰テスト | `cd e2e && npm ci && npm run build && npm run test:e2e`（Playwrightのブラウザが要る） |

## 開発の進め方

- 作業は、GitHubのIssueに基づいて進める。全体の一覧は、エピックのIssue（#42）にある
- 開発の共通ルールは、`dev-standards/`（submodule）に従う。`CLAUDE.md`から参照している
- デプロイ（GitHub Actions）
  - `Deploy API`: APIをデプロイし、サンプルのコンテンツを入れる（保存済みの内容は、上書きしない）
  - `Deploy LINE bot`: LINE botと、リッチメニューをデプロイする
  - `Deploy hosting (S3 + CloudFront)`: 画面と運営画面を公開し、公開後に、実ブラウザで確認する
  - `Deploy GitHub Pages redirect`: 旧URLから、新しい公開URLへの転送を置く
  - `Open staff setup`: オーナー登録の受付を、15分だけ開く（最初の1人だけ）
