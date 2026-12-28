# 画面とバックエンドの応答の約束

画面が読む応答の形を、1つのJSONで持つ。ずれを、テストで見つけるためである。
経緯は、[#503](https://github.com/uchi-stock/machiasobi/issues/503)である。

## なぜ必要か

- 画面のテストは、手書きの応答（モック）で動く。バックエンドが項目を変えても、気づけない
- E2Eは、主要な流れだけを通す。すべての項目の組み合わせは、見えない
- 結合テスト（[結合テスト](integration-test.md)）は、保存層が対象で、応答の形は含まない

## しくみ

| 置き場所 | 内容 |
|---|---|
| `contract/state.json` | `GET /state`の応答の約束。画面が読む項目と、許す型の一覧 |
| `contract/locate.json` | `POST /locate`の応答の約束。statusごとに、画面が読む項目と型を決める。「遠い」は、距離と強さの出し分けも決める |
| `backend/src/contract.test.js` | `GET /state`の実際の応答が、約束を満たすことを確かめる |
| `contract/answer.json` | `POST /answer`の応答の約束。不正解と、正解（進み具合の項目を含む） |
| `contract/share.json` | シェアのAPI（キャンペーン一覧、投稿の提出）の応答の約束 |
| `contract/texts.json` | 画面の文言の標準の値（#600）。サーバー・参加者の画面・運営画面の3か所が同じ値を持つことを、`backend/src/texts.test.js`と`frontend/src/texts.test.tsx`が確かめる |
| `backend/src/contract-locate.test.js` | `POST /locate`の実際の応答が、約束を満たすことを確かめる |
| `backend/src/contract-answer-share.test.js` | 回答とシェアの実際の応答が、約束を満たすことを確かめる |
| `frontend/src/contract.test.ts` | テストの見本（`stateFixture.ts`・`locateFixture.ts`・`answerShareFixture.ts`）が、約束を満たすことを確かめる |

- 約束の項目が、応答に無い、または型が違うと、テストが失敗する
- 余分な項目は、許す。画面が読まない項目は、約束に書かない
- 画面のテストは、見本を`{ ...baseState, 変えたい項目 }`の形で使う
- 簡易表示のレーダーは、距離を返さない（`strength`だけ）。返すと、通信の中身で距離が分かる（#379）。この出し分けも、テストで守る
- 画面とバックエンドは、互いをimportしない。約束のJSONを、それぞれが読む

## 項目を変えるとき

1. バックエンドの応答を変えるときは、`contract/`の該当のJSONも直す
2. 画面が新しい項目を読むようになったら、約束と、見本（`stateFixture.ts`・`locateFixture.ts`・`answerShareFixture.ts`）へ足す
3. 項目を消すときは、画面がもう読まないことを確かめてから、約束から消す

## 今の範囲

- `GET /state`、`POST /locate`、`POST /answer`、シェアのAPI（`/share/campaigns`・`/share/submit`）である
- 次は、まだ約束が無い。足りなければ、#503へ足す
  - Instagramのスクリーンショットの提出（`/share/screenshot`）。応答の形は、`/share/submit`と同じ
  - ヒント（`/hint`）、協力（`/coop`）、アンケート、運営画面のAPI
