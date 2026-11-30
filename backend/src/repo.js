"use strict";

// DynamoDB（単一テーブル）。PK/SKの構成:
//   COURSE#<id> / META        … 役、最終の合言葉、既定の半径
//   COURSE#<id> / SPOT#<連番>  … スポット（座標・問題・答え・ヒント）
//   USER#<userId> / PROGRESS  … 参加者の進捗
function createDynamoRepo({ tableName, courseId = "main", client } = {}) {
  const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
  const { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand } = require("@aws-sdk/lib-dynamodb");
  const doc = client || DynamoDBDocumentClient.from(new DynamoDBClient({}));

  return {
    async getCourse() {
      const res = await doc.send(
        new QueryCommand({
          TableName: tableName,
          KeyConditionExpression: "PK = :pk",
          ExpressionAttributeValues: { ":pk": `COURSE#${courseId}` },
        }),
      );
      const items = res.Items || [];
      const meta = items.find((i) => i.SK === "META");
      if (!meta) throw new Error("コースが登録されていません");
      const spots = items.filter((i) => i.SK.startsWith("SPOT#")).sort((a, b) => a.SK.localeCompare(b.SK));
      return { meta, spots };
    },
    async getProgress(userId) {
      const res = await doc.send(new GetCommand({ TableName: tableName, Key: { PK: `USER#${userId}`, SK: "PROGRESS" } }));
      return res.Item ? res.Item.progress : null;
    },
    async putProgress(userId, progress) {
      await doc.send(
        new PutCommand({ TableName: tableName, Item: { PK: `USER#${userId}`, SK: "PROGRESS", progress, updatedAt: new Date().toISOString() } }),
      );
    },
  };
}

module.exports = { createDynamoRepo };
