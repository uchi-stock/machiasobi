# 構成・データ・APIの設計（第1段階）

仙川謎解きの、第1段階の技術設計をまとめる。決定の経緯は、Issue #43・#44・#45・#46・#48を参照する。

## 決定事項

- バックエンドは、dev-standardsの標準どおり。OSLS + API Gateway（HTTP API）+ Lambda + DynamoDBにする
- 鬼太郎は、まだ使わない。B案（オリジナルのみ）で進める
- スポット数・実施時期は、未定。コンテンツは、任意の件数を扱える形にする
- ログインは、まだ入れない。参加者は、端末ごとのトークンで識別する。LINEログイン（LIFF）との紐づけは、別Issueで扱う

## 構成

| 要素 | 役割 | 配信・実行 |
|---|---|---|
| `site/` | 画面。表示と入力だけを担う | GitHub Pages |
| `backend/` | 位置判定・回答判定・進捗の保存 | API Gateway + Lambda |
| DynamoDB | コンテンツと進捗 | 単一テーブル |
| `bot/` | LINE botのWebhook。つぶやきの受付・フィルター | Lambda（Function URL）+ DynamoDB（つぶやき用テーブル） |

## 秘匿の方針

リポジトリは公開である。次のものは、リポジトリにもクライアントにも置かない。

- 問題の答え
- スポットの座標（動作確認モードを除く）
- 引換コードの生成

実コンテンツは、GitHub SecretsのCONTENT_JSONに置く。デプロイ時にDynamoDBへ同期する。未設定のときは、`backend/content.sample.json`（動作確認用）を使う。

## データモデル（単一テーブル）

| PK | SK | 内容 |
|---|---|---|
| `COURSE#main` | `META` | 役の一覧、最終の合言葉、既定の半径、testMode |
| `COURSE#main` | `SPOT#001` … | 名前、座標、半径、導入、問題、答え（複数）、ヒント、役別の手がかり |
| `USER#<id>` | `PROGRESS` | 役、現在のスポット、解放済みか、ヒントの段階、試行回数、完了時刻、引換コード |

## API

認証は、`POST /session`で発行したトークンを`Authorization: Bearer`で送る。サーバーは、トークンのハッシュをユーザーIDにする。

| メソッド・パス | 内容 |
|---|---|
| `POST /session` | トークンを発行する |
| `GET /state` | 進捗を返す。答えは含めない |
| `POST /role` | 役を選ぶ |
| `POST /locate` | 位置（緯度・経度・精度）を受け、距離を計算する。着いたら問題を開く |
| `POST /answer` | 回答を判定する。正規化して比較し、正解は複数登録できる |
| `POST /hint` | ヒントを1段階開く |
| `POST /final` | 最後の合言葉。正解で、引換コードを発行する |
| `GET /staff/stats` | 運営用。開始・完走・完走率と、スポットごとの到達・正解・ヒントの件数（個人を特定しない） |
| `POST /staff/redeem` | 窓口用。引換コードの確認と、使用済み処理（スタッフ認証が要る） |

位置判定は、次のとおり。

- 精度が50mを超える位置は、再取得を促す
- 半径は、スポットごとに設定でき、標準は50m
- 離れているときは、距離（10m単位）と方位だけを返す

## コンテンツの更新

1. CONTENT_JSON（Secrets）の中身を直す
2. Actionsの「Deploy API」を手動実行する

形式は、`backend/content.sample.json`を参照する。

## 後回しにしたもの

- 店主向けの画面と、窓口以外の管理画面（管理画面のIssue）。窓口用の画面は、`site/staff.html`
- 参加者同士の共有（WebSocket。標準の構成で追加する）
- LINEのbotは、CloudFormationで作成している。標準のOSLSへ統一するかは、別途判断する

## つぶやきの受付（bot）

流れは、「つぶやく」→ 説明と同意 → 次の1通を受け取る、である。方針は、[`privacy.md`](privacy.md)を参照する。

- 状態（受け付け待ち）は、DynamoDBに10分だけ持つ
- LINEのユーザーIDは、ソルト付きのハッシュにして、保存する。元のIDは、保存しない
- 判定は、ルール→LLM（`bot/moderation.js`）。通過は`approved`、迷うものは`review`、却下は`rejected`
- 却下した原文は、保存しない。理由のコードだけを残す
- 1日3通まで。「削除」で、自分のつぶやきを取り下げられる
- つぶやきは30日で、TTLにより消える
- `GEMINI_API_KEY`は、組織で登録済みのSecretsを参照する（モデルは`gemini-2.5-flash`）。キーが無い・LLMが失敗したときは、LLMの判定が使えず、すべて`review`になる（安全側）
- LLMの出力は、JSONとして崩れることがある前提で、`bot/llm-json.js`で救済してから読む（dev-standardsの`llm-dual-format-response-pattern`）
- LLMの1日の呼び出し上限は、`bot/store.js`の`takeLlmBudget`である。考え方は、dev-standardsの`daily-rate-limit-pattern`と同じ（`UpdateItem`の`ADD`+条件）。共通の`dailyRateLimit.js`は、パーティションキーだけのテーブルが前提で、このテーブルはPK+SKのため、同じ方式を、直接実装している

## スタッフの認証（運営・窓口）

運営用のAPI（`/staff/*`）は、LINEユーザーのスタッフ名簿で認証する。合言葉は、覚えにくいため、通常は使わない。

- 運営画面（`site/staff.html`）は、LINEログイン（LIFF）で開く。画面が、LINEのアクセストークンを`X-Line-Access-Token`で送る
- サーバー（`backend/src/line-staff.js`）が、LINEに問い合わせて、トークンがこのアプリのLINE Loginチャネルのもので、期限内かを確かめる。そのトークンから、LINEのユーザーIDを取り、ハッシュが名簿にあるかを確かめる
- 名簿（DynamoDBの`STAFF#<ハッシュ>`）には、LINEのIDそのものを保存しない。ハッシュのソルトは、Messaging APIチャネルのシークレットで、botとAPIで同じ
- 最初の1人（オーナー）: Actionsの「Open staff setup」を実行すると、15分だけ受付が開く。その間に、botへ「スタッフ登録」と送った最初の1人が、オーナーになる
- 追加: オーナーが、botへ「スタッフ招待」と送ると、10分有効の8けたのコードが返る。追加したい人が、「スタッフ コード」と送る。コードは、1回しか使えず、総当たりは回数で止める
- 解除: スタッフは、「スタッフ解除」で自分を外せる（オーナーは、外せない）
- 予備: `STAFF_KEY`（Secrets）を設定したときだけ、合言葉でも入れる。未設定なら、無効
