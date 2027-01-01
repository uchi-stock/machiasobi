# 開発基盤の移管の手順書（Issue #353）

GitHub Organization と AWS アカウントを、運営側へ移すときの、手順と影響の一覧である。
移管は、まだ行っていない。移管先の準備・AWS の移行・本番の切り替えは、人が判断して行う。

- 完了の確認には、[移管チェックリスト](migration-checklist.md)を使う
- CI の費用は、[CI の使用量の見積もり](ci-usage-estimate.md)にまとめた
- アカウント ID・キー・Secrets の値・個人のメールアドレスは、この文書に書かない

「要確認」は、設定を読むだけでは確かめられず、移管のときに実際に確かめる項目である。

## 先に決めること

| 決めること | 影響 |
| --- | --- |
| 移管先の Organization とプラン | Free か Team かで、使える機能と、CI の無料枠が変わる |
| Public か Private か | Free の Private では、GitHub Pages とブランチ保護が使えない。CodeQL は、Private では有料の契約が要る |
| LINE のチャネルを、そのまま使うか | 作り直すと、LIFF の ID・スタッフ名簿・通知の連携が、使えなくなる（後述）。そのまま使う案を推奨する |
| 旧 URL を、いつまで残すか | CloudFront の標準ドメインは、別のアカウントへ移せない。配布済みの QR が、旧 URL を指す |
| データを移すか、作り直すか | 移す場合は、停止する時間が要る。作り直す場合は、問題の登録と、スタッフの登録をやり直す |
| AWS の認証の方式 | いまは、長期のアクセスキーである。OIDC にすると、長期のキーが要らない。workflow の変更は、別の issue で行う |
| `dev-standards` の置き場所 | いまは、個人のアカウントにある。個人に依存しない形にするなら、別に決める |

### 決定済みの項目（2026-12-24）

次の4項目は、決まった。残りの項目は、打ち合わせで決める。

| 項目 | 決定 |
| --- | --- |
| Public か Private か | Public のまま。CI の無料枠の超過（月約52ドルの見込み）を避ける |
| LINE のチャネル | 今のものを、そのまま使う。スタッフ名簿と通知の連携は、引き継ぐ |
| データ | イベントの前を避けて、移す。参加者がいない時間に、短い停止をとる |
| 旧 URL | 転送を残す。配布済みの QR が、開けるようにする。置き場所は、移管の手順で決める |

## 移管で変わるもの: GitHub

| 対象 | いまの設定 | 移管での扱い |
| --- | --- | --- |
| リポジトリの URL | `.releaserc.cjs` の `repositoryUrl` と、docs のリンクに書いてある | 旧 URL は転送される。`repositoryUrl` は、新しい URL へ直す |
| GitHub Pages | 旧 URL から CloudFront への転送を置く（`pages-redirect/`） | Pages の URL は、転送されない。旧 URL が開けなくなる |
| Secrets | 下の一覧 | リポジトリの Secrets は、残る。Organization の Secrets は、移管先で登録し直す |
| ブランチ保護 | Ruleset「Main」が有効である | 移管後に、有効なままかを見る（要確認） |
| Environment | `github-pages` がある | Pages を使うなら、残っているかを見る（要確認） |
| CODEOWNERS | 個人のアカウントを指定している | 移管先で、書き込み権限を持つ人・チームへ直す |
| Renovate | GitHub アプリとして動く | 移管先の Organization へ、アプリを入れ直す |
| Claude の GitHub アプリ | 自動着手と、`@claude` の応答に使う | 移管先の Organization へ、アプリを入れ直す |
| E2E の画像 | PR のコメントに、画像の URL を載せる | Private にすると、画像が表示されない可能性がある（要確認） |

旧 Pages の URL を残すには、移管元の Organization に、転送だけのサイトが要る。
移管元に、同じ名前の `machiasobi` を作ってはならない。GitHub が行う、旧リポジトリの URL の転送が消えるためである。
Organization のサイト（`<組織名>.github.io`）に `machiasobi/` を置く方法を、候補とする（要確認）。

## 移管で変わるもの: AWS

リージョンは、すべて `ap-northeast-1` である。スタックの名前は、移管先でも同じにできる。

| スタック | 定義 | 主な中身 | 移管で変わる値 |
| --- | --- | --- | --- |
| `machiasobi-line-bot` | `bot/template.yaml` | Lambda 2 つ、Function URL、DynamoDB、EventBridge、アラーム | Webhook URL、テーブル名 |
| `machiasobi-api-prod` | `backend/serverless.yml` | API Gateway、Lambda、DynamoDB、アラーム | API の URL、テーブル名 |
| `machiasobi-hosting-prod` | `hosting/serverless.yml` | S3、CloudFront | 配信 URL、バケット名、ディストリビューション ID |

- API は、bot のスタックの出力（つぶやきのテーブル名）を読む。そのため、bot を先に作る
- S3 の中身は、デプロイのたびに作り直す。移すデータは、DynamoDB の 2 つのテーブルだけである
- 問題の画像も、DynamoDB にある
- デプロイ用の権限は、CloudFormation・Lambda・API Gateway・DynamoDB・S3・CloudFront・IAM・EventBridge・CloudWatch に要る
- SES は、送信元のアドレスの確認を、移管先でやり直す。運営画面で、アドレスを保存し直す

## Secrets の名前の一覧

値は、書かない。どのレベルに登録してあるか（Organization・リポジトリ）は、移管の前に、設定画面で確かめる。

| 名前 | 使う workflow | 備考 |
| --- | --- | --- |
| `AWS_ACCESS_KEY_ID`・`AWS_SECRET_ACCESS_KEY` | API・bot・hosting のデプロイ、健康チェック、オーナー登録 | 移管先のアカウントで、発行し直す |
| `LINE_CHANNEL_SECRET` | API・bot のデプロイ | 利用者の ID のハッシュにも使う。変えると、スタッフ名簿と合わなくなる |
| `LINE_CHANNEL_ACCESS_TOKEN` | API・bot のデプロイ | 通知・Webhook の設定・リッチメニューに使う |
| `GEMINI_API_KEY` | API・bot のデプロイ | 運営側のキーへ替える |
| `ANTHROPIC_API_KEY`・`CLAUDE_CODE_OAUTH_TOKEN` | Claude の自動着手と応答 | どちらか 1 つでよい |
| `BOT_TOKEN` | CI・CD・定期スキャン・拾い直し | 任意。いまは、使えている。移管のときは、新しい組織で、登録し直す必要がある（#591） |
| `STAFF_KEY`・`CONTENT_JSON` | API のデプロイ | 予備。通常は、設定しない |

`GITHUB_TOKEN` は、GitHub が自動で用意する。登録は要らない。

## 外部設定の一覧

変更前と変更後の欄は、移管のときに埋める。公開できない値は、書かずに「設定済み」とする。

| 設定 | 場所 | 変更前 | 変更後 |
| --- | --- | --- | --- |
| LIFF のエンドポイント URL（LIFF アプリ・ミニアプリ） | LINE Developers | | |
| LINE の Webhook URL | bot のデプロイが、自動で設定する | | |
| リッチメニューのリンク先 | bot のデプロイが、自動で設定する | | |
| `ALLOWED_ORIGIN`（API の CORS） | API のデプロイが、配信 URL から決める | | |
| 地図のキーの参照元の制限 | Google Cloud | | |
| 地図のキー | 運営画面（データを移さないときは、入れ直す） | | |
| エラー通知のメールアドレス | 運営画面と、SES の確認メール | | |
| 店先の QR・ポスター・SNS の案内 | 印刷物と、投稿 | | |
| `dev-standards` のアプリ一覧の URL | `dev-standards` の README と `site/apps.json` | | |

LINE の利用者 ID は、プロバイダーごとに違う。別のプロバイダーでチャネルを作り直すと、保存済みの連携は使えない。

## コードに書いてある値

自動では変わらない。値が変わるときに、PR で直す。

| 値 | 書いてある場所 |
| --- | --- |
| 配信 URL | `pages-redirect/`、`pages.yml`、`site/index.html`、`site/staff.html`、`frontend/src/share.ts`、`bot/sengawa-trivia.json`、`backend/serverless.yml`、`backend/src/handler.js` とそのテスト、README・CLAUDE.md・docs |
| 旧 Pages の URL | `api-deploy.yml`、`pages.yml`、`backend/src/handler.test.js`、README・CLAUDE.md |
| LIFF の ID・チャネル ID（LINE を作り直すときだけ） | `frontend/src/hooks.ts`、`frontend/src/share.ts`、`site/staff.html`、`bot/index.js`、`bot/richmenu.js`、`backend/serverless.yml`、`api-deploy.yml`、README |

## dev-standards の参照

`dev-standards` は、別の持ち主（個人のアカウント）の、Public のリポジトリである。
いまも、持ち主をまたいで参照している。`dev-standards` が Public のままなら、この関係は、移管後も同じである。

| 参照 | いまの設定 | 移管後の見込み |
| --- | --- | --- |
| submodule | `.gitmodules` の https の URL | 動く見込み。Public なので、認証は要らない |
| 共有 workflow | `uses:` で、タグを固定している | 動く見込み。移管先で、外部の再利用 workflow を許可しているかは、要確認 |
| 共有 workflow の中の checkout（`self_ref`） | `dev-standards` を、直接読む | 動く見込み。Public であることが前提である |
| CI の `secrets: inherit` | 持ち主をまたいで、引き継ぐ指定である | 要確認。公式文書では、同じ Organization か Enterprise の中が対象である |
| Renovate のプリセット | `github>bamiyanapp/dev-standards` | 動く見込み。アプリの導入が前提である。更新の PR が出るかは、要確認 |
| CodeQL の共有 workflow | Public の無料の範囲で動く | Private にすると、契約なしでは動かない見込み（要確認） |

`dev-standards` を Private にする、または別の持ち主へ移すときは、上の表をすべて確かめ直す。

## 手順

GitHub と AWS は、別の日に移す。問題が起きたとき、原因を分けやすいためである。開催の期間と、その直前は避ける。

### 1. 準備

1. 「先に決めること」を、すべて決める
2. 外部設定の一覧の「変更前」を埋め、いまの画面・運営画面・bot が動くことを確かめる
3. 移管先の Organization に、Secrets と、GitHub アプリ（Renovate・Claude）を用意する。AWS のキーは、まだ旧アカウントのものを使う
4. 旧 Pages の URL を残すなら、転送の置き場所を用意する

### 2. GitHub を移す

1. 開いている PR と、実行中の workflow が無いことを確かめる
2. リポジトリを、移管先へ移す
3. Ruleset・CODEOWNERS・Secrets・Pages の設定を見直す
4. `repositoryUrl` などを直す PR を出し、CI が通ることを確かめる
5. API・bot・hosting のデプロイと、健康チェックを、手動で実行する。旧 AWS のまま、成功することを確かめる

### 3. AWS を移す

bot のデプロイは、LINE の Webhook URL も書き換える。**最初の bot のデプロイで、本番の LINE が、新しい環境へ切り替わる。**
新しいテーブルは空なので、データを移すまで、スタッフの登録やつぶやきは見えない。
切り替えの日を分けたいときは、Webhook の設定を分ける workflow の変更を、先に別の issue で行う。

1. 利用者へ、停止の時間を知らせる
2. AWS の Secrets を、移管先のアカウントのものへ替える
3. `Deploy LINE bot` を実行する
4. `Deploy hosting` を実行する。API のデプロイが、ここで決まる配信 URL を、CORS の許可元に使うためである
5. `Deploy API` を実行する。続けて、hosting のデプロイが自動で動き、API の URL が画面へ入る
6. データを移す（次の節）。移さないときは、`Open staff setup` で、オーナーを登録し直す
7. LIFF のエンドポイント URL と、地図のキーの制限を、新しい配信 URL へ替える
8. コードに書いてある配信 URL を直す PR を出し、デプロイする

手順 4 の hosting の確認（実ブラウザ）は、API がまだ無いため、失敗することがある。手順 5 の後に自動で動く実行で判断する。

### 4. データを移す

- 対象は、API と bot の 2 つのテーブルである。答えと個人情報を含むため、公開の場所や、Actions のログ・成果物へ出さない
- テーブル名は、自動で決まる。移す先の名前は、スタックの出力で確かめる
- 空のテーブルへ API をデプロイすると、サンプルの問題が入る。実データを入れる前に、サンプルを消す
- 移す方法は、未定である。スクリプトでの複写と、AWS のバックアップ機能を、候補とする。テスト用の環境で、先に試す
- 移した後に、件数を比べ、運営画面で問題とスタッフ名簿を確かめる

### 5. 確認と、戻し方

確認は、[移管チェックリスト](migration-checklist.md)の「切り替えの確認」で行う。問題があれば、次の順で戻す。

1. AWS の Secrets を、旧アカウントのものへ戻す
2. `Deploy LINE bot`・`Deploy API` を実行する。Webhook URL と、API の向き先が戻る
3. LIFF のエンドポイント URL と、地図のキーの制限を戻す
4. 配信 URL を直した PR をマージ済みなら、その変更を戻す PR を出し、デプロイする

切り替えの後に、新しい環境へ保存されたデータは、旧環境には戻らない。戻すかどうかは、早めに判断する。

### 6. 後片付け

- 旧アカウントのアクセスキーは、戻す必要が無くなってから、無効にする
- 旧 CloudFront は、配布済みの QR が使われる間、新しい URL への転送として残す。残す期間は、人が決める
- 2 つのテーブルと S3 のバケットは、スタックを消しても残る設定である。[個人情報の扱いの方針](../design/privacy.md)に従い、別に消す
