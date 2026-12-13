"use strict";

// SNSシェアのポイント（Issue #358）の保存先。DynamoDB（単一テーブル）。PK/SKの構成:
//   SHARECAMP#<id> / C                … キャンペーン
//   SHAREPOST#<SNS>#<投稿ID> / P       … 付与済みの投稿（一意。同じ投稿の使い回しを防ぐ）
//   SHARECNT#<キャンペーン>#<user> / N … ユーザーごとの取得回数
//   POINTS#<user> / BAL               … ポイント残高
//   PTX#<user> / <時刻>#<申請ID>        … ポイント台帳（EARN）。台帳を正とする
//   SHARESUB#<user> / <時刻>#<申請ID>   … 検証の履歴（成功以外も残す）
//   SHAREATT#<user> / <日付>           … 1日の申請の回数（レート制限）。TTLで消える
// SNSのアカウント名・投稿者は、保存しない（個人情報の扱いが未決。#358）
const DAY_SEC = 86400;
const clip = (s, n) => String(s || "").slice(0, n);

const awardItems = (tableName, { userId, campaign, postKey, submission }) => {
  const key = `${submission.submittedAt}#${submission.id}`;
  return [
    { Put: { TableName: tableName, Item: { PK: `SHAREPOST#${postKey}`, SK: "P", userId, campaignId: campaign.id, at: submission.submittedAt }, ConditionExpression: "attribute_not_exists(PK)" } },
    {
      Update: {
        TableName: tableName,
        Key: { PK: `SHARECNT#${campaign.id}#${userId}`, SK: "N" },
        UpdateExpression: "ADD n :one",
        ConditionExpression: "attribute_not_exists(n) OR n < :max",
        ExpressionAttributeValues: { ":one": 1, ":max": campaign.maxPerUser || 1 },
      },
    },
    { Update: { TableName: tableName, Key: { PK: `POINTS#${userId}`, SK: "BAL" }, UpdateExpression: "ADD balance :p", ExpressionAttributeValues: { ":p": campaign.points } } },
    { Put: { TableName: tableName, Item: { PK: `PTX#${userId}`, SK: key, submissionId: submission.id, campaignId: campaign.id, points: campaign.points, type: "EARN", createdAt: submission.submittedAt } } },
    { Put: { TableName: tableName, Item: { PK: `SHARESUB#${userId}`, SK: key, ...submission, status: "SUCCESS" } } },
  ];
};

const REASONS = ["DUPLICATE_POST", "LIMIT_REACHED"]; // トランザクションの1・2番目の条件に対応

function createDynamoShareStore({ tableName, client } = {}) {
  const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
  const { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, UpdateCommand, TransactWriteCommand } = require("@aws-sdk/lib-dynamodb");
  const doc = client || DynamoDBDocumentClient.from(new DynamoDBClient({}));
  const strip = ({ PK, SK, ...rest }) => rest;
  return {
    async getCampaign(id) {
      const r = await doc.send(new GetCommand({ TableName: tableName, Key: { PK: `SHARECAMP#${id}`, SK: "C" } }));
      return r.Item ? strip(r.Item) : null;
    },
    async putCampaign(c) {
      await doc.send(new PutCommand({ TableName: tableName, Item: { PK: `SHARECAMP#${c.id}`, SK: "C", ...c } }));
    },
    async listCampaigns() {
      const out = [];
      let key;
      do {
        const r = await doc.send(new (require("@aws-sdk/lib-dynamodb").ScanCommand)({ TableName: tableName, FilterExpression: "begins_with(PK, :p) AND SK = :c", ExpressionAttributeValues: { ":p": "SHARECAMP#", ":c": "C" }, ExclusiveStartKey: key }));
        out.push(...(r.Items || []).map(strip));
        key = r.LastEvaluatedKey;
      } while (key);
      return out;
    },
    async getPoints(userId) {
      const r = await doc.send(new GetCommand({ TableName: tableName, Key: { PK: `POINTS#${userId}`, SK: "BAL" } }));
      return (r.Item && r.Item.balance) || 0;
    },
    // 1日の申請の上限。超えていれば、false（原子的）
    async takeAttempt(userId, day, cap) {
      try {
        await doc.send(new UpdateCommand({
          TableName: tableName,
          Key: { PK: `SHAREATT#${userId}`, SK: day },
          UpdateExpression: "ADD n :one SET expiresAt = :ttl",
          ConditionExpression: "attribute_not_exists(n) OR n < :cap",
          ExpressionAttributeValues: { ":one": 1, ":cap": cap, ":ttl": Math.floor(Date.now() / 1000) + 2 * DAY_SEC },
        }));
        return true;
      } catch (e) {
        if (e && e.name === "ConditionalCheckFailedException") return false;
        throw e;
      }
    },
    // 検証が成功したときの付与。投稿の一意性・取得回数の上限・残高・台帳を、1つのトランザクションで書く（二重付与の防止）
    async award(args) {
      try {
        await doc.send(new TransactWriteCommand({ TransactItems: awardItems(tableName, args) }));
      } catch (e) {
        if (e && e.name === "TransactionCanceledException") {
          const i = (e.CancellationReasons || []).findIndex((r) => r && r.Code === "ConditionalCheckFailed");
          return { ok: false, reason: REASONS[i] || "CONFLICT" };
        }
        throw e;
      }
      return { ok: true, balance: await this.getPoints(args.userId) };
    },
    async logSubmission(userId, submission) {
      const Item = { PK: `SHARESUB#${userId}`, SK: `${submission.submittedAt}#${submission.id}`, ...submission, content: clip(submission.content, 300) };
      await doc.send(new PutCommand({ TableName: tableName, Item }));
    },
    async listLedger(userId, limit = 50) {
      const r = await doc.send(new QueryCommand({ TableName: tableName, KeyConditionExpression: "PK = :pk", ExpressionAttributeValues: { ":pk": `PTX#${userId}` }, ScanIndexForward: false, Limit: limit }));
      return (r.Items || []).map(strip);
    },
  };
}

// テスト用のin-memory実装（同じインターフェース）
function createMemoryShareStore() {
  const camps = new Map();
  const posts = new Set();
  const counts = new Map();
  const balances = new Map();
  const ledger = [];
  const attempts = new Map();
  const subs = [];
  return {
    subs,
    async getCampaign(id) { return camps.has(id) ? { ...camps.get(id) } : null; },
    async putCampaign(c) { camps.set(c.id, { ...c }); },
    async listCampaigns() { return [...camps.values()].map((c) => ({ ...c })); },
    async getPoints(userId) { return balances.get(userId) || 0; },
    async takeAttempt(userId, day, cap) {
      const k = `${userId}|${day}`;
      if ((attempts.get(k) || 0) >= cap) return false;
      attempts.set(k, (attempts.get(k) || 0) + 1);
      return true;
    },
    async award({ userId, campaign, postKey, submission }) {
      if (posts.has(postKey)) return { ok: false, reason: "DUPLICATE_POST" };
      const ck = `${campaign.id}|${userId}`;
      if ((counts.get(ck) || 0) >= (campaign.maxPerUser || 1)) return { ok: false, reason: "LIMIT_REACHED" };
      posts.add(postKey);
      counts.set(ck, (counts.get(ck) || 0) + 1);
      balances.set(userId, (balances.get(userId) || 0) + campaign.points);
      ledger.push({ userId, submissionId: submission.id, points: campaign.points, type: "EARN" });
      subs.push({ ...submission, status: "SUCCESS" });
      return { ok: true, balance: balances.get(userId) };
    },
    async logSubmission(userId, submission) { subs.push({ userId, ...submission }); },
    async listLedger(userId) { return ledger.filter((l) => l.userId === userId); },
  };
}

module.exports = { createDynamoShareStore, createMemoryShareStore };
