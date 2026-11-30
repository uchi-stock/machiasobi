"use strict";

// コンテンツ（JSON）をDynamoDBへ同期する。決定的なキー（SPOT#連番）のため、何度実行しても安全。
// 答えを含むため、実コンテンツはリポジトリに置かず、GitHub SecretsのCONTENT_JSONから渡す
const fs = require("fs");

function validate(content) {
  const m = content && content.meta;
  if (!m || !Array.isArray(m.roles) || m.roles.length === 0) throw new Error("meta.rolesが必要です");
  if (!Array.isArray(m.finalAnswers) || m.finalAnswers.length === 0) throw new Error("meta.finalAnswersが必要です");
  if (!Array.isArray(content.spots) || content.spots.length === 0) throw new Error("spotsが必要です");
  content.spots.forEach((s, i) => {
    const where = `spots[${i}]`;
    if (!s.name || !s.question) throw new Error(`${where}: nameとquestionが必要です`);
    if (typeof s.lat !== "number" || typeof s.lng !== "number") throw new Error(`${where}: lat/lngが必要です`);
    if (!Array.isArray(s.answers) || s.answers.length === 0) throw new Error(`${where}: answersが必要です`);
  });
}

function buildItems(content, courseId = "main") {
  validate(content);
  const PK = `COURSE#${courseId}`;
  return [
    { PK, SK: "META", ...content.meta },
    ...content.spots.map((s, i) => ({ PK, SK: `SPOT#${String(i + 1).padStart(3, "0")}`, ...s })),
  ];
}

async function main() {
  const [file, tableName, courseId = "main"] = process.argv.slice(2);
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
  for (const old of existing.Items || []) {
    if (!keep.has(old.SK)) await doc.send(new DeleteCommand({ TableName: tableName, Key: { PK, SK: old.SK } }));
  }
  for (const item of items) await doc.send(new PutCommand({ TableName: tableName, Item: item }));
  console.log(`同期しました: スポット${content.spots.length}件`);
}

if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1); });
module.exports = { buildItems, validate };
