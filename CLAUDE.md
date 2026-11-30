@dev-standards/CLAUDE.md

# machiasobi 固有の補足

- 本リポジトリは「鬼太郎 × 仙川の歴史 没入型謎解き」のアイデア検証用である。フェーズ2のミニマム構成（ログイン無し・GitHub Pages配信・ビルド無しの静的サイト）で作る
- lintの厳格化・カバレッジ閾値は、フェーズ4まで設定しない
- 配信URL: https://uchi-stock.github.io/machiasobi/
- 組織レベルで登録済みのSecrets（`GEMINI_API_KEY`・`AWS_ACCESS_KEY_ID`・`AWS_SECRET_ACCESS_KEY`等）の登録を、ユーザーへ依頼しない。存在と有効性は、値を表示しない一時workflowで確かめる（dev-standardsの`docs/cicd-pipeline-specification.md`「共通の環境変数」）。このリポジトリ固有のSecretsは、通常、不要である。実コンテンツは、運営画面からバックエンドへ保存する。運営画面は、LINEのスタッフ名簿で認証する。`CONTENT_JSON`・`STAFF_KEY`は、設定したときだけ使う予備
- LLMの出力は、JSONとして崩れることがある前提で、`bot/llm-json.js`で読む。1日の呼び出し数には上限を設ける（dev-standardsの`docs/llm-dual-format-response-pattern.md`・`docs/daily-rate-limit-pattern.md`）
