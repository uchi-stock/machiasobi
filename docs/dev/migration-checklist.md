# 開発基盤の移管チェックリスト（Issue #353）

GitHub OrganizationとAWSアカウントを、運営側へ移すときに、変わるもの・確認するものの一覧である。
移管先と時期は、人が決める。ここでは、リポジトリから読み取れる範囲の棚卸しだけを行う。
アカウントID・キー・アドレスなどの値は、書かない。
手順と、変わる値の一覧は、[移管の手順書](migration-runbook.md)にある。

## GitHub側

- [ ] リポジトリの移管（URLが変わる。旧URLからの転送は、GitHubの仕様で効く範囲を確認する）
- [ ] 公開／非公開の設定。非公開にする場合は、[CIの使用量の見積もり](ci-usage-estimate.md)を先に読む
- [ ] GitHub ActionsのSecrets（AWS・LINE・LLM・予備の合言葉など）。移管で引き継がれるかを確認し、引き継がれないものは、移管先で登録し直す。組織レベルのSecretsは、移管先の組織で用意する
- [ ] Actionsの権限（リリース・Issue起票・Pages配信に使う `GITHUB_TOKEN` の権限と、workflowごとの `permissions`）
- [ ] ワークフローの動作確認: CI、CD（semantic-release）、API・bot・hostingのデプロイ、GitHub Pagesの転送、CodeQL、健康チェック、オーナー登録の受付
- [ ] Renovateアプリの有効化。設定は `renovate.json` で、dev-standardsのプリセットを参照する
- [ ] dev-standardsのsubmodule（`.gitmodules`）と、Renovateの参照先が、移管後も読めること。非公開にする場合は、submodule側の権限も確認する
- [ ] ブランチ保護・必須レビューなどのリポジトリ設定（移管で引き継がれる範囲を確認する）
- [ ] Issue・PR・Releaseの履歴が残ること。健康チェックの起票先が、新しいリポジトリになること

## AWS側

- [ ] API（`backend/`。API Gateway + Lambda + DynamoDB）と、配信（`hosting/`。S3 + CloudFront）のスタック
- [ ] LINE bot（`bot/`。Lambda + つぶやき用のDynamoDBテーブル）。API側は、bot側のテーブル名を参照するため、移行の順序を決める
- [ ] DynamoDBのデータ（コンテンツ・進捗・つぶやき・スタッフ名簿など）。答えを含むため、公開の場所へ書き出さない。移行方法と、切り替え中の停止の要否を決める
- [ ] デプロイ用のIAMユーザー／ロールの権限。GitHub Actionsから使う認証情報を、移管先で発行し直す
- [ ] SESの送信元アドレスの確認（エラー通知のメール。確認メールのリンクを押し直す）
- [ ] CloudFrontの配信URLが変わる場合の、案内先の更新（下の「外部設定」）
- [ ] アラームと健康チェックの向き先

## 外部設定（URLやIDが変わると、直すもの）

- [ ] LINEミニアプリ（LIFF）のエンドポイントURLと、LINEログインのチャネル設定
- [ ] LINE botのWebhook URLと、リッチメニュー（デプロイ時に設定される。移管後に再デプロイして確認する）
- [ ] 旧GitHub Pagesの転送先（新しい配信URL）
- [ ] ポスター・チラシ・QRコード・SNSの案内に出ているURL。経路つきリンク（`src`）も含む
- [ ] Googleマップのブラウザ用キー（参照元を配信URLに絞っている。URLが変われば、制限を直す）
- [ ] READMEとdocsに出ている公開URL・運営画面のURL

## 切り替えの確認

- [ ] 移管前に、現在の配信URLで、ランディング・プレイ画面・運営画面が開くことを記録する
- [ ] 移管後に、CIと各デプロイが成功し、公開URLを実ブラウザで開けること
- [ ] LINEで、botの応答・リッチメニュー・ミニアプリの起動を確認する
- [ ] 運営画面へ、スタッフがLINEログインできること
- [ ] エラー通知（LINE／メール）が、移管先の設定で届くこと
