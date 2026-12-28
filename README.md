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

なぜ作るか、だれのためか、やらないこと、期間やトレードオフを、1つにまとめています。[インセプションデッキ](docs/inception-deck.md)を読んでください。

## ドキュメント

公開のドキュメント（このリポジトリの`docs/`）です。

| ドキュメント | 内容 |
| --- | --- |
| [インセプションデッキ](docs/inception-deck.md) | なぜ作るか、だれのためか、やらないこと、期間、トレードオフ |
| [仕様](docs/specification.md) | 参加者の流れ、位置の判定、出題の種類、ヒントと救済、引換、運営の操作 |
| [構成・データ・APIの設計](docs/architecture.md) | 構成、データモデル、API、出題の形式、スタッフの認証、つぶやきの受付、テスト用の答え一覧 |
| [協力店の店主さまへ](docs/shop-guide.md) | 店先にお願いすること。店主向けの1枚の説明 |
| [ポスターと案内の文面（案）](docs/poster-copy.md) | ポスター・友だち追加の案内の文面 |
| [運営の作業と期間の設定](docs/operations.md) | 非エンジニアの運営作業、開催期間の設定、更新が止まったときの扱い |
| [Claudeによる自動着手の運用](docs/claude-automation.md) | ラベル`ready-for-auto`での自動着手、`@claude`への応答、上限と注意点（#584） |
| [開発基盤の移管チェックリスト](docs/migration-checklist.md) | GitHub Organization・AWSを運営側へ移すときに、変わるもの・確認するもの（Issue #353） |
| [開発基盤の移管の手順書](docs/migration-runbook.md) | 移管で変わるもの・外部設定・Secretsの名前の一覧と、切り替え・戻しの手順（Issue #353） |
| [CIの使用量の見積もり](docs/ci-usage-estimate.md) | 直近30日の実行時間と、Privateにしたときの無料枠に対する割合（Issue #353） |
| [連絡と記録の置き場（案）](docs/communication.md) | Slack・Issue・docsの役割分担と、連携の前に決めること（Issue #354） |
| [端末・環境による差](docs/device-compat.md) | 差が出る機能の一覧、非対応時の動作、実機で確認する項目 |
| [進行の通知（画面内・LINE）](docs/notifications.md) | 他の参加者の進行の知らせ。送る相手・送らない相手、LINE連携の流れ、保存するもの |
| [音響演出のシーン定義（試作）](docs/audio-scenes.md) | シーン定義の形式、再生の土台、実音源へ替える手順（#276） |
| [ストリートビューの過去画像クイズ](docs/street-view-quiz.md) | 運営画面での指定方法、鍵の扱い、注意点（#291） |
| [2027年の企画: 準備の工程と、規模・運営の条件](docs/event-2027-plan.md) | 開催の案、準備の工程、負荷・LINEの通数の試算、費用は未確定（#330） |
| [音響素材の出典](docs/audio-credits.md) | 音声・BGMの入手元、ライセンス、生成方法（#276） |
| [個人情報の扱いの方針](docs/privacy.md) | 取得する情報・取得しないもの・保持期間、つぶやき（町の記憶）の扱い |
| [仙川の歴史のまとめ](docs/sengawa-history.md) | 年表・人物・場所の要約と、雑学の種。写真は[画像リンク集](docs/sengawa-photos.md) |
| [仙川のクイズのネタ](docs/materials/sengawa-quiz-material.md) | 仙川の事実を、出題の型と確かさ付きの表にしたもの。出典は、NEST Memory 仙川（Issue #406） |
| [流入経路の計測設計](docs/traffic-source-design.md) | どのリンク・QRから来たかを特定する設計。経路ID・付け方・取り方・集計・プライバシー（Issue #412） |
| [結合テスト（DynamoDB Local）](docs/integration-test.md) | 保存層を、本物に近いDynamoDBに通すテストの、対象・実行・書き方（#498） |
| [画面とバックエンドの応答の約束](docs/response-contract.md) | 応答の形を1つのJSONで持ち、ずれをテストで見つける方法（#503） |
| [KPIと計測の対応表](docs/kpi-measurement.md) | 指標ごとの計測方法と状態 |
| [成果レポートのサンプル](docs/materials/sample-report.md) | ダミーデータで作った、商店街向けの成果レポートの完成形。グラフはmermaidで書く（Issue #415） |
| [協力店へのヒアリング（ドラフト）](docs/materials/shop-survey-draft.md) | 協力店の声を集める、聞き方とアンケート項目の案。成果レポートに載せる |
| [SNSの盛り上がりを比べる設計（ドラフト）](docs/materials/sns-buzz-comparison.md) | 昨年との比較と、イベントの前・中・後の比べ方。手で数える手順を含む |
| [参加者のプロフィールを集める案](docs/profile-survey.md) | 自己申告の項目案と、集計だけを見る保存の形（Issue #410） |
| [現地テストの計画と評価指標](docs/field-test-plan.md) | 実施の型、統計で見る指標、座標と歴史の確認シート（Issue #27・#16・#17） |
| [街歩き謎解きイベント: 企画設計](docs/event-concept.md) | コンセプト、子ども・大人モード、物語、参加者の行動、4つの問題、店の協力の3段階 |
| [街歩き謎解きイベント: 決まっていないことと進め方](docs/event-concept-open-items.md) | LINEの使い方、参加特典、決まっていること・いないこと、成功の基準、既存の文書との食い違い |
| [街歩き謎解きイベント: 企画の進め方](docs/event-process.md) | 7つのフェーズ（デッキ→パッケージ→体験設計→ゲーム→試作→実装→振り返り）と、次へ進む基準 |
| [2027年の企画: 使える部分と足りない部分](docs/event-2027-design.md) | 既存の仕組みで遊べる範囲と、追加が要る部分（#325〜#328・#348） |
| [移動忠敬の落とし物: 背景ストーリーと、パッケージ案](docs/tadataka-game.md) | 1ゲーム案の流れ、売りの置き方（4を売りにしない）、お菓子のパッケージ案と決めること |
| [オラホ祭り当日の子供向け体験の設計](docs/festival-kids-design.md) | 大人・子供の分岐、協力、店主の合言葉、最後の写真を、いまの仕組みでどう作るか。実装のissue案つき（Issue #348） |
| [デバイスを使ったゲームの棚卸しと候補](docs/device-game.md) | 使えている仕組み、追加の候補、1問分の試作の選び方（Issue #329） |
| [コース構成と運営体制の決め方](docs/course-and-operations.md) | コース、スタッフ、演出、補助金の検討の型（#51・#40・#39・#32・#41） |
| [補助・助成の調査](docs/subsidy-survey.md) | 国・東京都・調布市・民間財団の制度の一覧。対象・上限・申請の時期・出典。2026年12月24日時点（Issue #41） |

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
