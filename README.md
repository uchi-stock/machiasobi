# machiasobi

仙川の歴史を歩いて解く、没入型の謎解きの検証用アプリ。LINEで集まり、Webアプリで街を歩く。

- 公開URL: https://uchi-stock.github.io/machiasobi/
- 運営画面（スタッフのみ・LINEログイン）: https://uchi-stock.github.io/machiasobi/staff.html
- 構成: 静的サイト（`site/`、GitHub Pages）+ API（`backend/`、AWS Lambda + DynamoDB）+ LINE bot（`bot/`）

## ドキュメント

公開のドキュメント（このリポジトリの`docs/`）です。

| ドキュメント | 内容 |
| --- | --- |
| [仕様](docs/specification.md) | 参加者の流れ、位置の判定、出題の種類、ヒントと救済、引換、運営の操作 |
| [構成・データ・APIの設計](docs/architecture.md) | 構成、データモデル、API、出題の形式、スタッフの認証、つぶやきの受付、テスト用の答え一覧 |
| [個人情報の扱いの方針](docs/privacy.md) | 取得する情報・取得しないもの・保持期間、つぶやき（町の記憶）の扱い |

## 非公開の資料

答えを含む資料は、公開のリポジトリには置きません。次の資料は、権限のある人だけが開けます。

| 資料 | 内容 |
| --- | --- |
| [仙川 千の釜の謎 テスト用 答え一覧](https://claude.ai/artifact/VPKEhR6Wx19UHYJjz4G1HF) | 7スポットの問題・答え・ヒント・役別の手がかり・事実の裏取りの状況（非公開） |

## 開発の進め方

- 作業は、GitHubのIssueに基づいて進める。全体の一覧は、エピックのIssue（#42）にある
- 開発の共通ルールは、`dev-standards/`（submodule）に従う。`CLAUDE.md`から参照している
- デプロイ（GitHub Actions）
  - `Deploy API`: APIをデプロイし、サンプルのコンテンツを入れる（保存済みの内容は、上書きしない）
  - `Deploy LINE bot`: LINE botと、リッチメニューをデプロイする
  - `Deploy to GitHub Pages`: 画面を公開し、公開後に、実ブラウザで確認する
  - `Open staff setup`: オーナー登録の受付を、15分だけ開く（最初の1人だけ）
