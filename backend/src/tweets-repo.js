"use strict";

// つぶやきテーブル（botのスタックが作る）への、運営用のアクセス。
//   GSI1: GSI1PK=STATUS#<状態> / GSI1SK=作成時刻 で、状態ごとに一覧できる
const encodeId = (pk, sk) => Buffer.from(`${pk}|${sk}`).toString("base64url");
const decodeId = (id) => {
  const [pk, sk] = Buffer.from(String(id), "base64url").toString().split("|");
  if (!pk || !sk || !pk.startsWith("USER#") || !sk.startsWith("TWEET#")) throw new Error("bad id");
  return { pk, sk };
};

function createDynamoTweetsRepo({ tableName, client } = {}) {
  const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
  const { DynamoDBDocumentClient, QueryCommand, UpdateCommand, DeleteCommand } = require("@aws-sdk/lib-dynamodb");
  const doc = client || DynamoDBDocumentClient.from(new DynamoDBClient({}));
  return {
    async listByStatus(status, limit = 50) {
      const r = await doc.send(
        new QueryCommand({
          TableName: tableName,
          IndexName: "GSI1",
          KeyConditionExpression: "GSI1PK = :s",
          ExpressionAttributeValues: { ":s": `STATUS#${status}` },
          Limit: limit,
        }),
      );
      return (r.Items || []).map((i) => ({ id: encodeId(i.PK, i.SK), text: i.text, reasons: i.reasons || [], createdAt: i.createdAt, status: i.status }));
    },
    async setStatus(id, status) {
      const { pk, sk } = decodeId(id);
      // 却下するときは、原文も消す
      const expr = status === "rejected" ? "SET #st = :s, GSI1PK = :g, decidedAt = :t REMOVE #tx" : "SET #st = :s, GSI1PK = :g, decidedAt = :t";
      const names = status === "rejected" ? { "#st": "status", "#tx": "text" } : { "#st": "status" };
      await doc.send(
        new UpdateCommand({
          TableName: tableName,
          Key: { PK: pk, SK: sk },
          UpdateExpression: expr,
          ExpressionAttributeNames: names,
          ExpressionAttributeValues: { ":s": status, ":g": `STATUS#${status}`, ":t": new Date().toISOString() },
          ConditionExpression: "attribute_exists(PK)",
        }),
      );
    },
    async remove(id) {
      const { pk, sk } = decodeId(id);
      await doc.send(new DeleteCommand({ TableName: tableName, Key: { PK: pk, SK: sk } }));
    },
  };
}

function createMemoryTweetsRepo(items = []) {
  const rows = items.map((i) => ({ ...i }));
  return {
    rows,
    async listByStatus(status) { return rows.filter((r) => r.status === status).map((r) => ({ ...r })); },
    async setStatus(id, status) {
      const r = rows.find((x) => x.id === id);
      if (!r) throw new Error("not found");
      r.status = status;
      if (status === "rejected") delete r.text;
    },
    async remove(id) {
      const i = rows.findIndex((x) => x.id === id);
      if (i >= 0) rows.splice(i, 1);
    },
  };
}

module.exports = { createDynamoTweetsRepo, createMemoryTweetsRepo, encodeId, decodeId };
