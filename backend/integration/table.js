"use strict";

// 結合テストの土台（#498）。DynamoDB Localに、テストごとの専用テーブルを作り、終わったら消す。
// テーブルの定義は、serverless.ymlのTableに合わせる（ずれは、table.test.jsが検知する）。
// 本物のAWSには、つながらない。接続先は、環境変数で渡す（共通のCIの結合ジョブが、設定する）
const { randomUUID } = require("node:crypto");
const {
  DynamoDBClient,
  CreateTableCommand,
  DeleteTableCommand,
  UpdateTimeToLiveCommand,
} = require("@aws-sdk/client-dynamodb");
const { DynamoDBDocumentClient, GetCommand } = require("@aws-sdk/lib-dynamodb");

const HOWTO =
  "DynamoDB Localを起動し、環境変数を設定してから、npm run test:integration を実行する。例: " +
  "docker run -d -p 8000:8000 public.ecr.aws/aws-dynamodb-local/aws-dynamodb-local:3.3.2 && " +
  "export DYNAMODB_ENDPOINT=http://localhost:8000 AWS_ENDPOINT_URL_DYNAMODB=http://localhost:8000 " +
  "AWS_REGION=us-east-1 AWS_ACCESS_KEY_ID=dummy AWS_SECRET_ACCESS_KEY=dummy";

function endpointOrThrow() {
  const endpoint = process.env.DYNAMODB_ENDPOINT;
  // 黙ってスキップしない。スキップだと、設定漏れのままCIが緑になる
  if (!endpoint) throw new Error(`DYNAMODB_ENDPOINTが未設定である。${HOWTO}`);
  if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(endpoint)) {
    throw new Error(`DYNAMODB_ENDPOINTは、ローカルのDynamoDB Localだけを指せる: ${endpoint}`);
  }
  return endpoint;
}

// テーブルを作り、{ name, doc, raw, drop }を返す。rawは、保存層を通さずに、項目をそのまま読む
async function withTable() {
  const endpoint = endpointOrThrow();
  const client = new DynamoDBClient({ endpoint, region: process.env.AWS_REGION || "us-east-1" });
  const doc = DynamoDBDocumentClient.from(client);
  const name = `it-${randomUUID().slice(0, 8)}`;
  await client.send(
    new CreateTableCommand({
      TableName: name,
      BillingMode: "PAY_PER_REQUEST",
      AttributeDefinitions: [
        { AttributeName: "PK", AttributeType: "S" },
        { AttributeName: "SK", AttributeType: "S" },
      ],
      KeySchema: [
        { AttributeName: "PK", KeyType: "HASH" },
        { AttributeName: "SK", KeyType: "RANGE" },
      ],
    }),
  );
  await client.send(
    new UpdateTimeToLiveCommand({
      TableName: name,
      TimeToLiveSpecification: { AttributeName: "expiresAt", Enabled: true },
    }),
  );
  return {
    name,
    doc,
    raw: async (PK, SK) => (await doc.send(new GetCommand({ TableName: name, Key: { PK, SK } }))).Item || null,
    drop: async () => {
      await client.send(new DeleteTableCommand({ TableName: name }));
      client.destroy();
    },
  };
}

module.exports = { withTable, endpointOrThrow };
