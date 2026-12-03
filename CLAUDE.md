@dev-standards/CLAUDE.md

# machiasobi 固有の補足

- 本リポジトリは「仙川 千の釜の謎」（没入型謎解き）のアイデア検証用である。構成は、`frontend/`（画面。React）、`site/`（運営画面。静的。ルートのURLは、`frontend/`へ移す）、`backend/`（API）、`bot/`（LINE bot）である
- 現在はフェーズ4（モダナイズ）である。観点の進捗は、索引issue（#147）で管理する。各観点は、CIの実行ログ（skippedでないこと）まで見て完了とする
- 配信URL: https://d5i46j27t5ydl.cloudfront.net/（旧 https://uchi-stock.github.io/machiasobi/ は、ここへ転送する）
- 組織レベルで登録済みのSecrets（`GEMINI_API_KEY`・`AWS_ACCESS_KEY_ID`・`AWS_SECRET_ACCESS_KEY`等）の登録を、ユーザーへ依頼しない。存在と有効性は、値を表示しない一時workflowで確かめる（dev-standardsの`docs/cicd-pipeline-specification.md`「共通の環境変数」）。このリポジトリ固有のSecretsは、通常、不要である。実コンテンツは、運営画面からバックエンドへ保存する。運営画面は、LINEのスタッフ名簿で認証する。`CONTENT_JSON`・`STAFF_KEY`は、設定したときだけ使う予備
- LLMの出力は、JSONとして崩れることがある前提で、`bot/llm-json.js`で読む。1日の呼び出し数には、上限を設ける。参照は、dev-standardsの`docs/llm-dual-format-response-pattern.md`・`docs/daily-rate-limit-pattern.md`である
