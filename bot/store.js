"use strict";

const crypto = require("crypto");

const DAY = 24 * 3600;
const hashUser = (userId, salt) => crypto.createHmac("sha256", salt).update(userId).digest("hex").slice(0, 32);

// DynamoDB（つぶやき用のテーブル）。PK/SKの構成:
//   USER#<ハッシュ> / STATE          … 受け付け待ち（TTL 10分）
//   USER#<ハッシュ> / TWEET#<時刻>-<乱数> … つぶやき（TTL 30日）。GSI1PK=STATUS#<状態>で、運営が一覧できる
function createDynamoStore({ tableName, salt, client, now = () => Date.now() }) {
  const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
  const { DynamoDBDocumentClient, PutCommand, GetCommand, DeleteCommand, QueryCommand, UpdateCommand } = require("@aws-sdk/lib-dynamodb");
  const doc = client || DynamoDBDocumentClient.from(new DynamoDBClient({}));
  const key = (uid) => `USER#${hashUser(uid, salt)}`;
  const ttl = (sec) => Math.floor(now() / 1000) + sec;

  return {
    async getState(uid) {
      const r = await doc.send(new GetCommand({ TableName: tableName, Key: { PK: key(uid), SK: "STATE" } }));
      return r.Item && r.Item.expiresAt > Math.floor(now() / 1000) ? r.Item.state : null;
    },
    async setState(uid, state) {
      await doc.send(new PutCommand({ TableName: tableName, Item: { PK: key(uid), SK: "STATE", state, expiresAt: ttl(600) } }));
    },
    async clearState(uid) {
      await doc.send(new DeleteCommand({ TableName: tableName, Key: { PK: key(uid), SK: "STATE" } }));
    },
    async countToday(uid, day) {
      const r = await doc.send(
        new QueryCommand({
          TableName: tableName,
          KeyConditionExpression: "PK = :pk AND begins_with(SK, :p)",
          ExpressionAttributeValues: { ":pk": key(uid), ":p": `TWEET#${day}` },
          Select: "COUNT",
        }),
      );
      return r.Count || 0;
    },
    // 重複・連投の判定用（その日の、自分のつぶやきのハッシュと時刻）
    async recentTweets(uid, day) {
      const r = await doc.send(
        new QueryCommand({
          TableName: tableName,
          KeyConditionExpression: "PK = :pk AND begins_with(SK, :p)",
          ExpressionAttributeValues: { ":pk": key(uid), ":p": `TWEET#${day}` },
          ProjectionExpression: "#h, createdAt",
          ExpressionAttributeNames: { "#h": "hash" },
        }),
      );
      return (r.Items || []).map((i) => ({ hash: i.hash, createdAt: i.createdAt }));
    },
    // LLMの1日の呼び出し数に上限を設ける（費用の急増対策）。取れたらtrue
    async takeLlmBudget(day, cap) {
      try {
        await doc.send(
          new UpdateCommand({
            TableName: tableName,
            Key: { PK: `COUNTER#llm#${day}`, SK: "N" },
            UpdateExpression: "ADD n :one SET expiresAt = :ttl",
            ConditionExpression: "attribute_not_exists(n) OR n < :cap",
            ExpressionAttributeValues: { ":one": 1, ":cap": cap, ":ttl": ttl(2 * DAY) },
          }),
        );
        return true;
      } catch (e) {
        if (e && e.name === "ConditionalCheckFailedException") return false;
        throw e;
      }
    },
    // あだ名(表示名から作った、ひねった呼び名)。表示名そのものは、保存しない。90日で消える
    async getNick(uid) {
      const r = await doc.send(new GetCommand({ TableName: tableName, Key: { PK: `NICK#${hashUser(uid, salt)}`, SK: "N" } }));
      return r.Item && r.Item.expiresAt > Math.floor(now() / 1000) ? r.Item.nick : null;
    },
    async setNick(uid, nick) {
      await doc.send(new PutCommand({ TableName: tableName, Item: { PK: `NICK#${hashUser(uid, salt)}`, SK: "N", nick, expiresAt: ttl(90 * DAY) } }));
    },
    async delNick(uid) {
      await doc.send(new DeleteCommand({ TableName: tableName, Key: { PK: `NICK#${hashUser(uid, salt)}`, SK: "N" } }));
    },
    // 入力と返答の履歴。日付(日本時間)ごとにまとめる。保持期間は、無期限(TTLなし)
    async putHistory(h) {
      const day = new Date(h.at + 9 * 3600 * 1000).toISOString().slice(0, 10);
      await doc.send(
        new PutCommand({
          TableName: tableName,
          Item: { PK: `HIST#${day}`, SK: `${String(h.at).padStart(15, "0")}#${crypto.randomBytes(3).toString("hex")}`, ...h },
        }),
      );
    },
    async putTweet(uid, t) {
      const id = `${t.createdAt}-${crypto.randomBytes(3).toString("hex")}`;
      await doc.send(
        new PutCommand({
          TableName: tableName,
          Item: { PK: key(uid), SK: `TWEET#${id}`, ...t, GSI1PK: `STATUS#${t.status}`, GSI1SK: t.createdAt, expiresAt: ttl(30 * DAY) },
        }),
      );
    },
    // ---- スタッフ名簿（LINEのIDのハッシュで保存する）----
    async getStaffRole(uid) {
      const r = await doc.send(new GetCommand({ TableName: tableName, Key: { PK: `STAFF#${hashUser(uid, salt)}`, SK: "ROLE" } }));
      return r.Item ? r.Item.role : null;
    },
    async addStaff(uid, role) {
      await doc.send(new PutCommand({ TableName: tableName, Item: { PK: `STAFF#${hashUser(uid, salt)}`, SK: "ROLE", role, addedAt: new Date(now()).toISOString() } }));
    },
    async removeStaff(uid) {
      await doc.send(new DeleteCommand({ TableName: tableName, Key: { PK: `STAFF#${hashUser(uid, salt)}`, SK: "ROLE" } }));
    },
    // 管理者のエラー通知の送り先(オーナーが登録。LINEのユーザーID。実行時のDBにだけ保存する)と、同じエラーの通知間隔
    async setAdminTarget(uid) {
      await doc.send(new PutCommand({ TableName: tableName, Item: { PK: "ADMINALERT#main", SK: "A", lineUserId: uid } }));
    },
    async clearAdminTarget() {
      await doc.send(new DeleteCommand({ TableName: tableName, Key: { PK: "ADMINALERT#main", SK: "A" } }));
    },
    async getAdminTarget() {
      const r = await doc.send(new GetCommand({ TableName: tableName, Key: { PK: "ADMINALERT#main", SK: "A" } }));
      return (r.Item && r.Item.lineUserId) || null;
    },
    // エラー通知の経路の設定({ channel, email })。運営画面(backend)が保存する。無ければ、null
    async getAlertSettings() {
      const r = await doc.send(new GetCommand({ TableName: tableName, Key: { PK: "ADMINALERT#settings", SK: "A" } }));
      return r.Item ? { channel: r.Item.channel, email: r.Item.email || "" } : null;
    },
    async claimAlert(key, nowSec, gapSec) {
      const hash = crypto.createHash("sha256").update(key).digest("hex").slice(0, 24);
      try {
        await doc.send(new PutCommand({ TableName: tableName, Item: { PK: `ALERT#${hash}`, SK: "A", expiresAt: nowSec + gapSec }, ConditionExpression: "attribute_not_exists(PK) OR expiresAt < :now", ExpressionAttributeValues: { ":now": nowSec } }));
        return true;
      } catch (e) {
        if (e && e.name === "ConditionalCheckFailedException") return false;
        throw e;
      }
    },
    // 登録の受付（デプロイ用のworkflowが、15分だけ開く）
    async isSetupOpen() {
      const r = await doc.send(new GetCommand({ TableName: tableName, Key: { PK: "SETUP#owner", SK: "WINDOW" } }));
      return Boolean(r.Item && r.Item.expiresAt > Math.floor(now() / 1000));
    },
    async closeSetup() {
      await doc.send(new DeleteCommand({ TableName: tableName, Key: { PK: "SETUP#owner", SK: "WINDOW" } }));
    },
    // オーナーは、1人だけ。すでにいれば、false（原子的に判定する）
    async setOwner(uid) {
      try {
        await doc.send(new PutCommand({ TableName: tableName, Item: { PK: "STAFF#OWNER", SK: "O", at: new Date(now()).toISOString() }, ConditionExpression: "attribute_not_exists(PK)" }));
      } catch (e) {
        if (e && e.name === "ConditionalCheckFailedException") return false;
        throw e;
      }
      await this.addStaff(uid, "owner");
      return true;
    },
    // 招待コード。roleは、コードで登録される役(staff か owner)
    // 進行通知の連携コード(10分有効)。画面で入力すると、backendが1回だけ使う
    async createLink(code, uid) {
      await doc.send(new PutCommand({ TableName: tableName, Item: { PK: `LINK#${code}`, SK: "L", uid, expiresAt: ttl(600) } }));
    },
    async createInvite(code, role = "staff") {
      await doc.send(new PutCommand({ TableName: tableName, Item: { PK: `INVITE#${code}`, SK: "I", role, expiresAt: ttl(600) } }));
    },
    // 有効なコードを、1回だけ使う。使えたら、そのコードの役(staff か owner)を返す。使えなければ、null
    async consumeInvite(code) {
      try {
        const r = await doc.send(
          new DeleteCommand({
            TableName: tableName,
            Key: { PK: `INVITE#${code}`, SK: "I" },
            ConditionExpression: "attribute_exists(PK) AND expiresAt > :now",
            ExpressionAttributeValues: { ":now": Math.floor(now() / 1000) },
            ReturnValues: "ALL_OLD",
          }),
        );
        return (r.Attributes && r.Attributes.role) || "staff";
      } catch (e) {
        if (e && e.name === "ConditionalCheckFailedException") return null;
        throw e;
      }
    },
    async bumpAttempts(uid) {
      const r = await doc.send(
        new UpdateCommand({
          TableName: tableName,
          Key: { PK: `${key(uid)}`, SK: "ATTEMPTS" },
          UpdateExpression: "ADD n :one SET expiresAt = :ttl",
          ExpressionAttributeValues: { ":one": 1, ":ttl": ttl(600) },
          ReturnValues: "UPDATED_NEW",
        }),
      );
      return r.Attributes.n;
    },
    // 運営・要約用。承認済みなどの、状態ごとの一覧（原文を含む。判定の理由は、含めない）
    async listByStatus(status, limit = 20) {
      const r = await doc.send(
        new QueryCommand({
          TableName: tableName,
          IndexName: "GSI1",
          KeyConditionExpression: "GSI1PK = :s",
          ExpressionAttributeValues: { ":s": `STATUS#${status}` },
          Limit: limit,
        }),
      );
      return (r.Items || []).map((i) => ({ pk: i.PK, sk: i.SK, text: i.text }));
    },
    async markSummarized(pk, sk) {
      await doc.send(
        new UpdateCommand({
          TableName: tableName,
          Key: { PK: pk, SK: sk },
          UpdateExpression: "SET #st = :s, GSI1PK = :g",
          ExpressionAttributeNames: { "#st": "status" },
          ExpressionAttributeValues: { ":s": "summarized", ":g": "STATUS#summarized" },
        }),
      );
    },
    // 記憶（要約）の下書き。公開は、運営が承認してから
    async putMemory(m) {
      await doc.send(
        new PutCommand({
          TableName: tableName,
          Item: { PK: "MEMORY#main", SK: `M#${m.createdAt}`, ...m, GSI1PK: `STATUS#memory-${m.status}`, GSI1SK: m.createdAt },
        }),
      );
    },
    async deleteUserTweets(uid) {
      const r = await doc.send(
        new QueryCommand({
          TableName: tableName,
          KeyConditionExpression: "PK = :pk AND begins_with(SK, :p)",
          ExpressionAttributeValues: { ":pk": key(uid), ":p": "TWEET#" },
        }),
      );
      for (const i of r.Items || []) await doc.send(new DeleteCommand({ TableName: tableName, Key: { PK: i.PK, SK: i.SK } }));
      return (r.Items || []).length;
    },
  };
}

// テスト用のin-memory実装
function createMemoryStore() {
  const states = new Map();
  const tweets = [];
  return {
    tweets,
    async getState(uid) { return states.get(uid) || null; },
    async setState(uid, s) { states.set(uid, s); },
    async clearState(uid) { states.delete(uid); },
    async countToday(uid, day) { return tweets.filter((t) => t.uid === uid && t.day === day).length; },
    async recentTweets(uid, day) { return tweets.filter((t) => t.uid === uid && t.day === day).map((t) => ({ hash: t.hash, createdAt: t.createdAt })); },
    nicks: new Map(),
    async getNick(uid) { return this.nicks.get(uid) || null; },
    async setNick(uid, nick) { this.nicks.set(uid, nick); },
    async delNick(uid) { this.nicks.delete(uid); },
    staff: new Map(),
    setup: false,
    owner: false,
    invites: new Map(),
    attempts: new Map(),
    async getStaffRole(uid) { return this.staff.get(uid) || null; },
    async addStaff(uid, role) { this.staff.set(uid, role); },
    async removeStaff(uid) { this.staff.delete(uid); },
    async isSetupOpen() { return this.setup; },
    async closeSetup() { this.setup = false; },
    async setOwner(uid) {
      if (this.owner) return false;
      this.owner = true;
      this.staff.set(uid, "owner");
      return true;
    },
    links: new Map(),
    async createLink(code, uid) {
      this.links.set(code, uid);
    },
    async createInvite(code, role = "staff") {
      this.invites.set(code, role);
    },
    async consumeInvite(code) {
      const role = this.invites.get(code) ?? null;
      this.invites.delete(code);
      return role;
    },
    async bumpAttempts(uid) {
      const n = (this.attempts.get(uid) || 0) + 1;
      this.attempts.set(uid, n);
      return n;
    },
    adminTarget: null,
    claimed: new Map(),
    async setAdminTarget(uid) { this.adminTarget = uid; },
    async clearAdminTarget() { this.adminTarget = null; },
    async getAdminTarget() { return this.adminTarget; },
    alertSettings: null,
    async getAlertSettings() { return this.alertSettings; },
    async claimAlert(key, nowSec, gapSec) {
      if ((this.claimed.get(key) || 0) >= nowSec) return false;
      this.claimed.set(key, nowSec + gapSec);
      return true;
    },
    llmCalls: 0,
    async takeLlmBudget(day, cap) {
      if (this.llmCalls >= cap) return false;
      this.llmCalls += 1;
      return true;
    },
    history: [],
    async putHistory(h) { this.history.push({ ...h }); },
    async putTweet(uid, t) { tweets.push({ uid, id: tweets.length + 1, ...t }); },
    memories: [],
    async listByStatus(status) { return tweets.filter((t) => t.status === status).map((t) => ({ pk: `USER#${t.uid}`, sk: `TWEET#${t.id}`, text: t.text })); },
    async markSummarized(pk, sk) { const t = tweets.find((x) => `USER#${x.uid}` === pk && `TWEET#${x.id}` === sk); if (t) t.status = "summarized"; },
    async putMemory(m) { this.memories.push(m); },
    async deleteUserTweets(uid) {
      const mine = tweets.filter((t) => t.uid === uid).length;
      for (let i = tweets.length - 1; i >= 0; i--) if (tweets[i].uid === uid) tweets.splice(i, 1);
      return mine;
    },
  };
}

module.exports = { createDynamoStore, createMemoryStore, hashUser };
