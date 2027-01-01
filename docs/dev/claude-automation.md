# Claudeによる自動着手の運用

GitHub Actionsから Claude を呼び出して、issue の改修を進める仕組みの使い方をまとめる。
仕組みの本体は、dev-standards の共通版である。導入手順の正本は、[自動着手の導入手順](https://github.com/bamiyanapp/dev-standards/blob/main/docs/claude-auto-pickup-setup.md)にある。

## 構成

| ファイル | 役割 |
| --- | --- |
| `.github/workflows/claude.yml` | コメントの先頭の`@claude`に、応答・実装する |
| `.github/workflows/claude-pickup.yml` | ラベル`ready-for-auto`を付けた issue に、自動で着手して PR を作る |
| `.github/workflows/claude-repick.yml` | 待機した issue を、毎時、1件ずつ拾い直す |
| `.github/workflows/claude-pr-watch.yml` | 自動着手の PR を、CI が正常になるまで見届ける。失敗したら直し、直せなければ`needs-human`を付ける |

## 使い方（スマホのブラウザで完結する）

1. issue の完了条件を、チェックリストで書く。判断が要る点は、先に決めて、本文に書く
2. 準備が終わったら、ラベル`ready-for-auto`を付ける
3. 数秒後に、「自動で着手しました」とコメントが付く。数分後に、PR ができる
4. PR は、CI を通る。承認とマージは、人が行う（Claude は行わない）
5. PR が作られず、`needs-human`が付いたときは、issue のコメントの質問に答える。ラベルを付け直す

`@claude`で始まるコメントを書くと、その場で質問に答えさせたり、小さな修正を頼んだりできる。
止めたいときは、ラベルを外す。作業中なら、Actions の実行をキャンセルする。

## このプロダクトの決め

- 1日の上限は、10件にしている（共通版の既定は100件）。費用を抑えるためである。`claude-pickup.yml`と`claude-repick.yml`の`daily_limit`を、同じ値にそろえる
- 向かない issue: workflow・インフラを変えるもの、本番データを変えるもの、参加者に見える挙動を変えるもの（要件の判断が要る）
- 参加者の個人情報・秘密情報を、issue・コメント・ログに書かない。[`privacy.md`](../design/privacy.md)を守る
- Claude に許可する検査は、ESLint とテスト（`eslint`・`node --test`・`npm test`）だけである。任意のシェルは許可しない
- 見届けは、CI の完了のイベントで動く。直す回数は 3 回までで、使い切ると`needs-human`が付く。承認とマージは、人が行う
- `BOT_TOKEN`は、`ci.yml`で名前を指定して渡す。共通 CI は別の Organization にあり、`secrets: inherit`では渡らない（#591）

## 導入に必要な設定

| 設定 | 内容 | 誰が |
| --- | --- | --- |
| Claude の GitHub アプリ | このリポジトリへ導入する | 管理者 |
| 認証情報 | `ANTHROPIC_API_KEY`（または`CLAUDE_CODE_OAUTH_TOKEN`）を、Secrets へ登録する。組織のレベルで登録済みなら、不要 | 管理者 |
| `BOT_TOKEN` | 拾い直しと、dev-standards の更新 PR の自動修復に使う。**このリポジトリでは、使えている**（CI の実行ログで`HAS_BOT_TOKEN: true`） | 管理者（設定済み） |
| ラベル | `ready-for-auto`・`auto-running`・`needs-human` | 作成済み |

認証情報が無いときは、実行は失敗にならず、Job Summary に手順が出て終わる。

## マージ直後の拾い直し

`ci.yml`の`post_merge_workflows`に`claude-repick.yml`を書いている。PR のマージ直後に、次の待機分を拾う（連鎖）。
毎時の定期実行は、取りこぼしの保険である。
いまは`BOT_TOKEN`が使えているので、拾い直しは動く。
`BOT_TOKEN`が使えないときは、どちらの拾い直しも、何もしない。その場合、待機した issue は、ラベルを付け直すと、動く。

## 動作確認

自動着手の動作確認を、2026-12-24 に、試験の issue で行った。
