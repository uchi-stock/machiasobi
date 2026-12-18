# 結合テスト（DynamoDB Local）

保存層を、本物に近いDynamoDBに対して通すテストの、書き方と動かし方である。
経緯は、[#498](https://github.com/uchi-stock/machiasobi/issues/498)である。
層の考え方は、dev-standardsの[`test-strategy.md`](https://github.com/bamiyanapp/dev-standards/blob/main/docs/test-strategy.md)を参照する。

## 何を確かめるか

単体テストは、保存層を偽のクライアントで通す。E2Eは、保存先がメモリ上の偽物である。
そのため、次は、偽物では見えない。結合テストで、実際のDynamoDB Localに通す。

| 対象 | 確かめること |
|---|---|
| `takeDaily`・`takeAttempt` | 同時に呼んでも、上限を超えない（条件付き更新の原子性） |
| `markRewardUsed` | 引換コードが、1回だけ使える |
| `createRoom`・`updateRoom` | 使用中の部屋は重ねて作れない。版がずれた書き込みは、失敗する |
| `award`（シェアの付与） | 二重付与は`DUPLICATE_POST`、上限は`LIMIT_REACHED`。失敗したら、何も書かれない |
| TTL | 期限の属性`expiresAt`が、数値（秒）で書かれる |

## 置き場所と実行

- テストは、`backend/integration/`に置く。単体の`npm test`には、含めない
- 実行は、`backend`で`npm run test:integration`である
- 接続先の環境変数（`DYNAMODB_ENDPOINT`）が無いときは、黙ってスキップせず、失敗する。設定漏れのままCIが緑になるのを防ぐ
- 接続先は、`localhost`だけを許す。本物のAWSには、つながらない

CIでは、共通のCIの`結合`ジョブが、DynamoDB Localを起動し、環境変数を渡す。
手元で動かすときは、次のとおりにする。

```
docker run -d -p 8000:8000 public.ecr.aws/aws-dynamodb-local/aws-dynamodb-local:3.3.2
export DYNAMODB_ENDPOINT=http://localhost:8000 AWS_ENDPOINT_URL_DYNAMODB=http://localhost:8000
export AWS_REGION=us-east-1 AWS_ACCESS_KEY_ID=dummy AWS_SECRET_ACCESS_KEY=dummy
cd backend && npm run test:integration
```

## 書き方

- `table.js`の`withTable()`が、テストごとに、専用のテーブルを作る。終わったら、`drop()`で消す
- テーブルの定義は、`serverless.yml`の`Table`に合わせる。ずれは、`table.test.js`が検知する
- GSIを足したら、`table.js`と、保存層のテストも足す
- 保存層を通さずに項目を読みたいときは、`raw(PK, SK)`を使う
- 数か所に絞る。画面の流れは、E2Eで見る
