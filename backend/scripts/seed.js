"use strict";

// コンテンツ（JSON）をDynamoDBへ同期する。決定的なキー（SPOT#連番）のため、何度実行しても安全。
// 答えを含むため、実コンテンツはリポジトリに置かず、GitHub SecretsのCONTENT_JSONから渡す
const fs = require("fs");

const { validate, buildItems } = require("../src/content");

async function main() {
  const args = process.argv.slice(2);
  const ifEmpty = args.includes("--if-empty");
  const [file, tableName, courseId = "main"] = args.filter((a) => !a.startsWith("--"));
  const content = JSON.parse(fs.readFileSync(file, "utf-8"));
  const items = buildItems(content, courseId);
  const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
  const { DynamoDBDocumentClient, PutCommand, QueryCommand, DeleteCommand } = require("@aws-sdk/lib-dynamodb");
  const doc = DynamoDBDocumentClient.from(new DynamoDBClient({}));
  const PK = `COURSE#${courseId}`;
  const keep = new Set(items.map((i) => i.SK));
  const existing = await doc.send(
    new QueryCommand({ TableName: tableName, KeyConditionExpression: "PK = :pk", ExpressionAttributeValues: { ":pk": PK } }),
  );
  // 保存済みの内容(運営画面から保存したもの)を、上書きしない
  if (ifEmpty && (existing.Items || []).some((i) => i.SK === "META")) {
    console.log("保存済みのコンテンツがあるため、同期しませんでした");
    return;
  }
  for (const old of existing.Items || []) {
    if (!keep.has(old.SK)) await doc.send(new DeleteCommand({ TableName: tableName, Key: { PK, SK: old.SK } }));
  }
  for (const item of items) await doc.send(new PutCommand({ TableName: tableName, Item: item }));
  console.log(`同期しました: スポット${content.spots.length}件`);
}

if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1); });
module.exports = { buildItems, validate };
