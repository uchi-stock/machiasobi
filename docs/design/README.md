# 仕様・設計

仕様・構成・API・通知・端末の差・個人情報の方針の文書の一覧である。全体の索引は、[ドキュメントの索引](../README.md)である。

- [`architecture.md`](architecture.md): 構成、データモデル、API、出題の形式、スタッフの認証、つぶやきの受付、テスト用の答え一覧
- [`device-compat.md`](device-compat.md): 差が出る機能の一覧、非対応時の動作、実機で確認する項目
- [`device-game.md`](device-game.md): デバイスを使ったゲームの改善案。棚卸しと候補
- [`integration-test.md`](integration-test.md): 保存層を、本物に近いDynamoDBに通すテストの、対象・実行・書き方（#498）
- [`notifications.md`](notifications.md): 他の参加者の進行の知らせ。送る相手・送らない相手、LINE連携の流れ、保存するもの
- [`privacy.md`](privacy.md): 取得する情報・取得しないもの・保持期間、つぶやき（町の記憶）の扱い
- [`response-contract.md`](response-contract.md): 応答の形を1つのJSONで持ち、ずれをテストで見つける方法（#503）
- [`specification.md`](specification.md): 参加者の流れ、位置の判定、出題の種類、ヒントと救済、引換、運営の操作
