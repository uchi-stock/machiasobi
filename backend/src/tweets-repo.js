"use strict";

// つぶやきテーブル（botのスタックが作る）への、運営用のアクセス。
//   GSI1: GSI1PK=STATUS#<状態> / GSI1SK=作成時刻 で、状態ごとに一覧できる
const encodeId = (pk, sk) => Buffer.from(`${pk}|${sk}`).toString("base64url");
const decodeId = (id) => {
  const [pk, sk] = Buffer.from(String(id), "base64url").toString().split("|");
  const okTweet = pk && pk.startsWith("USER#") && sk && sk.startsWith("TWEET#");
  const okMemory = pk === "MEMORY#main" && sk && sk.startsWith("M#");
  if (!okTweet && !okMemory) throw new Error("bad id");
  return { pk, sk };
};

function createDynamoTweetsRepo({ tableName, client } = {}) {
  const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
  const { DynamoDBDocumentClient, QueryCommand, UpdateCommand, DeleteCommand, GetCommand, PutCommand } = require("@aws-sdk/lib-dynamodb");
  const doc = client || DynamoDBDocumentClient.from(new DynamoDBClient({}));
  return {
    // スタッフ名簿（botが登録する）。ハッシュ化したIDの役割を返す
    async getStaff(hash) {
      const r = await doc.send(new GetCommand({ TableName: tableName, Key: { PK: `STAFF#${hash}`, SK: "ROLE" } }));
      return r.Item ? r.Item.role : null;
    },
    // 管理者のエラー通知の送り先（オーナーがbotで登録。LINEのユーザーID）。無ければ、null
    async getAdminTarget() {
      const r = await doc.send(new GetCommand({ TableName: tableName, Key: { PK: "ADMINALERT#main", SK: "A" } }));
      return (r.Item && r.Item.lineUserId) || null;
    },
    // エラー通知の経路の設定({ channel: line|email|both, email })。運営画面から保存する。無ければ、null
    async getAlertSettings() {
      const r = await doc.send(new GetCommand({ TableName: tableName, Key: { PK: "ADMINALERT#settings", SK: "A" } }));
      return r.Item ? { channel: r.Item.channel, email: r.Item.email || "" } : null;
    },
    async setAlertSettings(s) {
      await doc.send(new PutCommand({ TableName: tableName, Item: { PK: "ADMINALERT#settings", SK: "A", channel: s.channel, email: s.email || "" } }));
    },
    // 同じエラーの通知を、gapSecに1回までにする。送ってよければ、true（原子的に判定する）
    async claimAlert(key, nowSec, gapSec) {
      const hash = require("crypto").createHash("sha256").update(key).digest("hex").slice(0, 24);
      try {
        await doc.send(new PutCommand({ TableName: tableName, Item: { PK: `ALERT#${hash}`, SK: "A", expiresAt: nowSec + gapSec }, ConditionExpression: "attribute_not_exists(PK) OR expiresAt < :now", ExpressionAttributeValues: { ":now": nowSec } }));
        return true;
      } catch (e) {
        if (e && e.name === "ConditionalCheckFailedException") return false;
        throw e;
      }
    },
    // botが付けたあだ名(表示名から作った呼び名)。無ければ、null
    async getNick(hash) {
      const r = await doc.send(new GetCommand({ TableName: tableName, Key: { PK: `NICK#${hash}`, SK: "N" } }));
      return r.Item && r.Item.expiresAt > Math.floor(Date.now() / 1000) ? r.Item.nick : null;
    },
    // あだ名が無いときだけ、保存する（90日）。あったら、何もしない
    async putNickIfAbsent(hash, nick) {
      try {
        await doc.send(new PutCommand({ TableName: tableName, Item: { PK: `NICK#${hash}`, SK: "N", nick, expiresAt: Math.floor(Date.now() / 1000) + 90 * 86400 }, ConditionExpression: "attribute_not_exists(PK) OR expiresAt < :now", ExpressionAttributeValues: { ":now": Math.floor(Date.now() / 1000) } }));
      } catch (e) {
        if (!(e && e.name === "ConditionalCheckFailedException")) throw e;
      }
    },
    // 通知の連携コード(botが発行。10分有効)を、1回だけ使う。使えたら、LINEのユーザーIDを返す。使えなければ、null
    async consumeLink(code) {
      try {
        const r = await doc.send(
          new DeleteCommand({
            TableName: tableName,
            Key: { PK: `LINK#${code}`, SK: "L" },
            ConditionExpression: "attribute_exists(PK) AND expiresAt > :now",
            ExpressionAttributeValues: { ":now": Math.floor(Date.now() / 1000) },
            ReturnValues: "ALL_OLD",
          }),
        );
        return (r.Attributes && r.Attributes.uid) || null;
      } catch (e) {
        if (e && e.name === "ConditionalCheckFailedException") return null;
        throw e;
      }
    },
    // 状態ごとの件数（つぶやき・記憶）。原文は、読まない
    async counts() {
      const count = async (pk) => {
        let n = 0, key;
        do {
          const r = await doc.send(new QueryCommand({ TableName: tableName, IndexName: "GSI1", KeyConditionExpression: "GSI1PK = :s", ExpressionAttributeValues: { ":s": pk }, Select: "COUNT", ExclusiveStartKey: key }));
          n += r.Count || 0; key = r.LastEvaluatedKey;
        } while (key);
        return n;
      };
      const [approved, review, rejected, summarized, memApproved, memReview] = await Promise.all(
        ["approved", "review", "rejected", "summarized"].map((x) => count(`STATUS#${x}`)).concat(["approved", "review"].map((x) => count(`STATUS#memory-${x}`))),
      );
      return { approved, review, rejected, summarized, memoriesApproved: memApproved, memoriesReview: memReview };
    },
    // 会話の履歴(bot)。日付(日本時間, YYYY-MM-DD)ごと。新しい順
    async listHistory(day, limit = 200) {
      const r = await doc.send(
        new QueryCommand({ TableName: tableName, KeyConditionExpression: "PK = :p", ExpressionAttributeValues: { ":p": `HIST#${day}` }, ScanIndexForward: false, Limit: limit }),
      );
      return (r.Items || []).map((i) => ({ at: i.at, nick: i.nick, input: i.input, reply: i.reply }));
    },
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
    // 記憶（要約）。GSI1PKは STATUS#memory-<状態>。新しい順
    async listMemories(status, limit = 20) {
      const r = await doc.send(
        new QueryCommand({
          TableName: tableName,
          IndexName: "GSI1",
          KeyConditionExpression: "GSI1PK = :s",
          ExpressionAttributeValues: { ":s": `STATUS#memory-${status}` },
          ScanIndexForward: false,
          Limit: limit,
        }),
      );
      return (r.Items || []).map((i) => ({ id: encodeId(i.PK, i.SK), text: i.text, createdAt: i.createdAt, status: i.status, sourceCount: i.sourceCount }));
    },
    async setMemoryStatus(id, status) {
      const { pk, sk } = decodeId(id);
      await doc.send(
        new UpdateCommand({
          TableName: tableName,
          Key: { PK: pk, SK: sk },
          UpdateExpression: "SET #st = :s, GSI1PK = :g, decidedAt = :t",
          ExpressionAttributeNames: { "#st": "status" },
          ExpressionAttributeValues: { ":s": status, ":g": `STATUS#memory-${status}`, ":t": new Date().toISOString() },
          ConditionExpression: "attribute_exists(PK)",
        }),
      );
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
  const memories = [];
  const staff = new Map();
  return {
    async counts() {
      const c = (st) => rows.filter((r) => r.status === st).length;
      return { approved: c("approved"), review: c("review"), rejected: c("rejected"), summarized: c("summarized"), memoriesApproved: memories.filter((m) => m.status === "approved").length, memoriesReview: memories.filter((m) => m.status === "review").length };
    },
    staff,
    async getStaff(hash) { return staff.get(hash) || null; },
    adminTarget: null,
    claimed: new Map(),
    async getAdminTarget() { return this.adminTarget; },
    alertSettings: null,
    async getAlertSettings() { return this.alertSettings; },
    async setAlertSettings(s) { this.alertSettings = { channel: s.channel, email: s.email || "" }; },
    async claimAlert(key, nowSec, gapSec) {
      if ((this.claimed.get(key) || 0) >= nowSec) return false;
      this.claimed.set(key, nowSec + gapSec);
      return true;
    },
    rows,
    memories,
    async listMemories(status) { return memories.filter((m) => m.status === status).map((m) => ({ ...m })); },
    async setMemoryStatus(id, status) {
      const m = memories.find((x) => x.id === id);
      if (!m) throw new Error("not found");
      m.status = status;
    },
    history: [],
    async listHistory(day) { return this.history.filter((h) => h.day === day).map(({ at, nick, input, reply }) => ({ at, nick, input, reply })); },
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
