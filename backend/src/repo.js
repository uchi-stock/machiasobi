"use strict";

// DynamoDB（単一テーブル）。PK/SKの構成:
//   COURSE#<id> / META        … 役、最終の合言葉、既定の半径
//   COURSE#<id> / SPOT#<連番>  … スポット（座標・問題・答え・ヒント）
//   USER#<userId> / PROGRESS  … 参加者の進捗
//   ROOM#<合言葉> / R          … 協力の部屋（人数・参加者・同時に振った回数）。TTLで消える
//   IMAGE#<id> / I            … 登録した画像（種類・バイト列）
//   STATS#<コースID> / <名前>   … 計測の件数（個人を特定しない）。名前は started・done・reached#001 など
//   REWARD#<コード> / REWARD   … 引換コード（発行したユーザー、発行・使用の時刻）
function createDynamoRepo({ tableName, courseId = "main", client } = {}) {
  const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
  const { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, UpdateCommand, DeleteCommand, ScanCommand } = require("@aws-sdk/lib-dynamodb");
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
    // コース全体を、置き換える。新しいアイテムを書いてから、古いスポットを消す
    async replaceCourse(items) {
      const PK = `COURSE#${courseId}`;
      const existing = await doc.send(new QueryCommand({ TableName: tableName, KeyConditionExpression: "PK = :pk", ExpressionAttributeValues: { ":pk": PK } }));
      for (const item of items) await doc.send(new PutCommand({ TableName: tableName, Item: item }));
      const keep = new Set(items.map((i) => i.SK));
      for (const old of existing.Items || []) {
        if (!keep.has(old.SK)) await doc.send(new DeleteCommand({ TableName: tableName, Key: { PK, SK: old.SK } }));
      }
    },
    async getProgress(userId) {
      const res = await doc.send(new GetCommand({ TableName: tableName, Key: { PK: `USER#${userId}`, SK: "PROGRESS" } }));
      return res.Item ? res.Item.progress : null;
    },
    // 協力の部屋。ROOM#<合言葉>。版(v)の条件つき更新で、同時の書き込みの競合を防ぐ
    async createRoom(room, nowMs = Date.now()) {
      try {
        await doc.send(new PutCommand({ TableName: tableName, Item: { PK: `ROOM#${room.code}`, SK: "R", ...room, expiresAt: Math.floor(room.expiresAtMs / 1000) + 3600 }, ConditionExpression: "attribute_not_exists(PK) OR expiresAtMs < :now", ExpressionAttributeValues: { ":now": nowMs } }));
        return true;
      } catch (e) {
        if (e && e.name === "ConditionalCheckFailedException") return false;
        throw e;
      }
    },
    async getRoom(code) {
      const res = await doc.send(new GetCommand({ TableName: tableName, Key: { PK: `ROOM#${code}`, SK: "R" } }));
      if (!res.Item) return null;
      const { PK, SK, expiresAt, ...room } = res.Item;
      return room;
    },
    // 読んだ版のままのときだけ、書く。書けたらtrue
    async updateRoom(room, expectedV) {
      try {
        await doc.send(new PutCommand({ TableName: tableName, Item: { PK: `ROOM#${room.code}`, SK: "R", ...room, v: expectedV + 1, expiresAt: Math.floor(room.expiresAtMs / 1000) + 3600 }, ConditionExpression: "v = :ev", ExpressionAttributeValues: { ":ev": expectedV } }));
        return true;
      } catch (e) {
        if (e && e.name === "ConditionalCheckFailedException") return false;
        throw e;
      }
    },
    // 画像。IMAGE#<id>に、種類とバイト列を持つ（推測できないidで、認証なしの読み取りに出す）
    async putImage(id, contentType, data) {
      await doc.send(new PutCommand({ TableName: tableName, Item: { PK: `IMAGE#${id}`, SK: "I", contentType, data, createdAt: new Date().toISOString() } }));
    },
    async getImage(id) {
      const res = await doc.send(new GetCommand({ TableName: tableName, Key: { PK: `IMAGE#${id}`, SK: "I" } }));
      return res.Item ? { contentType: res.Item.contentType, data: Buffer.from(res.Item.data) } : null;
    },
    async incrStat(name) {
      await doc.send(
        new UpdateCommand({ TableName: tableName, Key: { PK: `STATS#${courseId}`, SK: name }, UpdateExpression: "ADD n :one", ExpressionAttributeValues: { ":one": 1 } }),
      );
    },
    // 上限つきの数え上げ。上限に達していれば、false(原子的に判定する)。
    // ttlSec を渡すと、その秒数のあとに消える(expiresAt)。個人に結びつく数え上げは、必ず渡す(docs/design/privacy.md)
    async takeDaily(name, cap, ttlSec) {
      try {
        await doc.send(
          new UpdateCommand({
            TableName: tableName,
            Key: { PK: `STATS#${courseId}`, SK: name },
            UpdateExpression: ttlSec ? "ADD n :one SET expiresAt = :exp" : "ADD n :one",
            ConditionExpression: "attribute_not_exists(n) OR n < :cap",
            ExpressionAttributeValues: { ":one": 1, ":cap": cap, ...(ttlSec ? { ":exp": Math.floor(Date.now() / 1000) + ttlSec } : {}) },
          }),
        );
        return true;
      } catch (e) {
        if (e && e.name === "ConditionalCheckFailedException") return false;
        throw e;
      }
    },
    // 他の参加者への進行の知らせ(匿名)。12時間で、自動で消える
    async putEvent(e) {
      const SK = `${String(e.at).padStart(15, "0")}#${Math.random().toString(36).slice(2, 8)}`;
      await doc.send(new PutCommand({ TableName: tableName, Item: { PK: `EVENT#${courseId}`, SK, ...e, expiresAt: Math.floor(e.at / 1000) + 12 * 3600 } }));
    },
    async listEvents(sinceMs) {
      const res = await doc.send(
        new QueryCommand({ TableName: tableName, KeyConditionExpression: "PK = :pk AND SK > :sk", ExpressionAttributeValues: { ":pk": `EVENT#${courseId}`, ":sk": String(Math.floor(sinceMs)).padStart(15, "0") + "~" } }),
      );
      return (res.Items || []).map(({ PK, SK, expiresAt, ...rest }) => rest);
    },
    // LINEの個別通知の宛先(連携した参加者)。PK=LINK#<コース>、SK=参加者のid。最後の更新から60日で、TTLにより消える
    async putLink(player, link) {
      await doc.send(new PutCommand({ TableName: tableName, Item: { PK: `LINK#${courseId}`, SK: player, ...link, expiresAt: Math.floor(Date.now() / 1000) + 60 * 24 * 3600 } }));
    },
    async getLink(player) {
      const r = await doc.send(new GetCommand({ TableName: tableName, Key: { PK: `LINK#${courseId}`, SK: player } }));
      return r.Item ? { lineUserId: r.Item.lineUserId } : null;
    },
    async delLink(player) {
      await doc.send(new DeleteCommand({ TableName: tableName, Key: { PK: `LINK#${courseId}`, SK: player } }));
    },
    async listLinks() {
      const res = await doc.send(new QueryCommand({ TableName: tableName, KeyConditionExpression: "PK = :pk", ExpressionAttributeValues: { ":pk": `LINK#${courseId}` } }));
      return (res.Items || []).map(({ PK, SK, ...rest }) => ({ player: SK, ...rest }));
    },
    // クライアントのエラーの報告(個人情報を含まない)。新しい順に読む
    async putClientError(item) {
      await doc.send(new PutCommand({ TableName: tableName, Item: { PK: `CLIENTERR#${courseId}`, SK: item.at + "#" + item.id, ...item } }));
    },
    async listClientErrors(limit = 50) {
      const res = await doc.send(
        new QueryCommand({ TableName: tableName, KeyConditionExpression: "PK = :pk", ExpressionAttributeValues: { ":pk": `CLIENTERR#${courseId}` }, ScanIndexForward: false, Limit: limit }),
      );
      return (res.Items || []).map(({ PK, SK, ...rest }) => rest);
    },
    async getStats() {
      const res = await doc.send(
        new QueryCommand({ TableName: tableName, KeyConditionExpression: "PK = :pk", ExpressionAttributeValues: { ":pk": `STATS#${courseId}` } }),
      );
      return Object.fromEntries((res.Items || []).map((i) => [i.SK, i.n]));
    },
    async putReward(code, data) {
      await doc.send(new PutCommand({ TableName: tableName, Item: { PK: `REWARD#${code}`, SK: "REWARD", ...data } }));
    },
    async getReward(code) {
      const res = await doc.send(new GetCommand({ TableName: tableName, Key: { PK: `REWARD#${code}`, SK: "REWARD" } }));
      return res.Item || null;
    },
    async markRewardUsed(code, usedAt) {
      try {
        await doc.send(
          new UpdateCommand({
            TableName: tableName,
            Key: { PK: `REWARD#${code}`, SK: "REWARD" },
            UpdateExpression: "SET usedAt = :t",
            ConditionExpression: "attribute_exists(PK) AND attribute_not_exists(usedAt)",
            ExpressionAttributeValues: { ":t": usedAt },
          }),
        );
        return true;
      } catch (e) {
        if (e && e.name === "ConditionalCheckFailedException") return false;
        throw e;
      }
    },
    // 運営用: 参加者の進捗の一覧。参加者は少ない(検証規模)ため、Scanで読む。最大500人まで
    async listProgress(limit = 500) {
      const out = [];
      let key;
      do {
        const res = await doc.send(new ScanCommand({
          TableName: tableName,
          FilterExpression: "SK = :s",
          ExpressionAttributeValues: { ":s": "PROGRESS" },
          ExclusiveStartKey: key,
        }));
        for (const it of res.Items || []) out.push({ userId: String(it.PK).slice(5), progress: it.progress, updatedAt: it.updatedAt });
        key = res.LastEvaluatedKey;
      } while (key && out.length < limit);
      return out.slice(0, limit);
    },
    // expiresAt(秒)は、DynamoDBのTTLで、期限が過ぎた進捗を消す(個人情報の保持期間。docs/design/privacy.md)
    async putProgress(userId, progress, expiresAt) {
      const Item = { PK: `USER#${userId}`, SK: "PROGRESS", progress, updatedAt: new Date().toISOString() };
      if (expiresAt) Item.expiresAt = expiresAt;
      await doc.send(new PutCommand({ TableName: tableName, Item }));
    },
  };
}

module.exports = { createDynamoRepo };
