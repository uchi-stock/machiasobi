"use strict";

// SNSシェア（Issue #358・#363）と、報酬のレーダー解放（#379）の保存先。DynamoDB（単一テーブル）。PK/SKの構成:
//   SHARECAMP#<id> / C                … キャンペーン
//   SHAREPOST#<SNS>#<投稿ID> / P       … 付与済みの投稿（一意。同じ投稿の使い回しを防ぐ）
//   SHARECNT#<キャンペーン>#<user> / N … ユーザーごとの取得回数
//   RADAR#<user> / R                  … レーダー解放の権利（参加者IDに結びつく）
//   RADARL#<LINEユーザーID> / R         … レーダー解放の権利（LINE連携に結びつく。端末が変わっても引き継ぐ）
//   SHARESUB#<user> / <時刻>#<申請ID>   … 検証の履歴（成功以外も残す）
//   SHAREATT#<user> / <日付>           … 1日の申請の回数（レート制限）。TTLで消える
//   SHAREREV#<id> / R                 … 手動確認に回したスクリーンショット(Instagram)。確認が終わると消す。TTLでも消える
// Xの投稿者のアカウント名は、申請の履歴に保存する。Instagramは保存しない（docs/design/privacy.md）
const DAY_SEC = 86400;
const clip = (s, n) => String(s || "").slice(0, n);

const awardItems = (tableName, { userId, campaign, postKey, submission, expiresAt }) => {
  const key = `${submission.submittedAt}#${submission.id}`;
  return [
    { Put: { TableName: tableName, Item: { PK: `SHAREPOST#${postKey}`, SK: "P", userId, campaignId: campaign.id, at: submission.submittedAt, expiresAt }, ConditionExpression: "attribute_not_exists(PK)" } },
    {
      Update: {
        TableName: tableName,
        Key: { PK: `SHARECNT#${campaign.id}#${userId}`, SK: "N" },
        UpdateExpression: "ADD n :one SET expiresAt = :ttl",
        ConditionExpression: "attribute_not_exists(n) OR n < :max",
        ExpressionAttributeValues: { ":one": 1, ":max": campaign.maxPerUser || 1, ":ttl": expiresAt },
      },
    },
    { Put: { TableName: tableName, Item: { PK: `RADAR#${userId}`, SK: "R", campaignId: campaign.id, at: submission.submittedAt, expiresAt } } }, // シェアの報酬: 当日のレーダー解放(#379)
    { Put: { TableName: tableName, Item: { PK: `SHARESUB#${userId}`, SK: key, ...submission, status: "SUCCESS", expiresAt } } },
  ];
};

const REASONS = ["DUPLICATE_POST", "LIMIT_REACHED"]; // トランザクションの1・2番目の条件に対応

// 期限(expiresAt。秒)は、DynamoDBのTTLが消す。個人に結びつく保存に付ける(docs/design/privacy.md「保持期間」)。
// 既定は、いまから60日。本番は、コースの終了日から30日(retention.js)を、組み立てのときに渡す
const defaultExpiresAt = async () => Math.floor(Date.now() / 1000) + 60 * 86400;

// LINEのユーザーIDは、そのままキーにしない。ハッシュにして保存する
const hashLineId = (lineUserId) => require("crypto").createHash("sha256").update(`radarl:${lineUserId}`).digest("hex");

function createDynamoShareStore({ tableName, client, expiresAt = defaultExpiresAt } = {}) {
  const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
  const { DynamoDBDocumentClient, GetCommand, PutCommand, UpdateCommand, TransactWriteCommand } = require("@aws-sdk/lib-dynamodb");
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
    // 検証が成功したときの付与。投稿の一意性・取得回数の上限・レーダー解放の権利・履歴を、1つのトランザクションで書く（二重付与の防止）
    async award(args) {
      try {
        await doc.send(new TransactWriteCommand({ TransactItems: awardItems(tableName, { ...args, expiresAt: await expiresAt() }) }));
      } catch (e) {
        if (e && e.name === "TransactionCanceledException") {
          const i = (e.CancellationReasons || []).findIndex((r) => r && r.Code === "ConditionalCheckFailed");
          return { ok: false, reason: REASONS[i] || "CONFLICT" };
        }
        throw e;
      }
      return { ok: true };
    },
    async hasRadar(userId) {
      const r = await doc.send(new GetCommand({ TableName: tableName, Key: { PK: `RADAR#${userId}`, SK: "R" } }));
      return Boolean(r.Item);
    },
    async hasRadarLine(lineUserId) {
      const r = await doc.send(new GetCommand({ TableName: tableName, Key: { PK: `RADARL#${hashLineId(lineUserId)}`, SK: "R" } }));
      return Boolean(r.Item);
    },
    async putRadarLine(lineUserId) {
      await doc.send(new PutCommand({ TableName: tableName, Item: { PK: `RADARL#${hashLineId(lineUserId)}`, SK: "R", at: Date.now(), expiresAt: await expiresAt() } }));
    },
    // スクリーンショットの手動確認(#363)。画像は、確認が終わるまで保持し、期限(TTL)で消える
    async putReview(r) {
      await doc.send(new PutCommand({ TableName: tableName, Item: { PK: `SHAREREV#${r.id}`, SK: "R", ...r } }));
    },
    async getReview(id) {
      const r = await doc.send(new GetCommand({ TableName: tableName, Key: { PK: `SHAREREV#${id}`, SK: "R" } }));
      return r.Item ? strip(r.Item) : null;
    },
    // 一覧には、画像を含めない(大きいため)。古い順
    async listReviews() {
      const { ScanCommand } = require("@aws-sdk/lib-dynamodb");
      const out = [];
      let key;
      do {
        const r = await doc.send(new ScanCommand({ TableName: tableName, FilterExpression: "begins_with(PK, :p) AND SK = :r", ExpressionAttributeValues: { ":p": "SHAREREV#", ":r": "R" }, ExclusiveStartKey: key }));
        out.push(...(r.Items || []).map(({ image, ...rest }) => strip(rest)));
        key = r.LastEvaluatedKey;
      } while (key);
      return out.sort((a, b) => a.createdAt - b.createdAt);
    },
    async deleteReview(id) {
      const { DeleteCommand } = require("@aws-sdk/lib-dynamodb");
      await doc.send(new DeleteCommand({ TableName: tableName, Key: { PK: `SHAREREV#${id}`, SK: "R" } }));
    },
    async logSubmission(userId, submission) {
      const Item = { PK: `SHARESUB#${userId}`, SK: `${submission.submittedAt}#${submission.id}`, ...submission, content: clip(submission.content, 300), expiresAt: await expiresAt() };
      await doc.send(new PutCommand({ TableName: tableName, Item }));
    },
  };
}

// テスト用のin-memory実装（同じインターフェース）
function createMemoryShareStore() {
  const camps = new Map();
  const posts = new Set();
  const counts = new Map();
  const radar = new Set();
  const radarLine = new Set();
  const attempts = new Map();
  const subs = [];
  const reviews = new Map();
  return {
    subs,
    async getCampaign(id) { return camps.has(id) ? { ...camps.get(id) } : null; },
    async putCampaign(c) { camps.set(c.id, { ...c }); },
    async listCampaigns() { return [...camps.values()].map((c) => ({ ...c })); },
    async hasRadar(userId) { return radar.has(userId); },
    async hasRadarLine(lineUserId) { return radarLine.has(lineUserId); },
    async putRadarLine(lineUserId) { radarLine.add(lineUserId); },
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
      radar.add(userId);
      subs.push({ ...submission, status: "SUCCESS" });
      return { ok: true };
    },
    async putReview(r) { reviews.set(r.id, { ...r }); },
    async getReview(id) { return reviews.has(id) ? { ...reviews.get(id) } : null; },
    async listReviews() { return [...reviews.values()].map(({ image, ...rest }) => rest).sort((a, b) => a.createdAt - b.createdAt); },
    async deleteReview(id) { reviews.delete(id); },
    async logSubmission(userId, submission) { subs.push({ userId, ...submission }); },
  };
}

module.exports = { createDynamoShareStore, createMemoryShareStore };
