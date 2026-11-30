"use strict";

const crypto = require("crypto");

const DAY = 24 * 3600;
const hashUser = (userId, salt) => crypto.createHmac("sha256", salt).update(userId).digest("hex").slice(0, 32);

// DynamoDB（つぶやき用のテーブル）。PK/SKの構成:
//   USER#<ハッシュ> / STATE          … 受け付け待ち（TTL 10分）
//   USER#<ハッシュ> / TWEET#<時刻>-<乱数> … つぶやき（TTL 30日）。GSI1PK=STATUS#<状態>で、運営が一覧できる
function createDynamoStore({ tableName, salt, client, now = () => Date.now() }) {
  const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
  const { DynamoDBDocumentClient, PutCommand, GetCommand, DeleteCommand, QueryCommand } = require("@aws-sdk/lib-dynamodb");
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
    async putTweet(uid, t) {
      const id = `${t.createdAt}-${crypto.randomBytes(3).toString("hex")}`;
      await doc.send(
        new PutCommand({
          TableName: tableName,
          Item: { PK: key(uid), SK: `TWEET#${id}`, ...t, GSI1PK: `STATUS#${t.status}`, GSI1SK: t.createdAt, expiresAt: ttl(30 * DAY) },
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
    async putTweet(uid, t) { tweets.push({ uid, ...t }); },
    async deleteUserTweets(uid) {
      const mine = tweets.filter((t) => t.uid === uid).length;
      for (let i = tweets.length - 1; i >= 0; i--) if (tweets[i].uid === uid) tweets.splice(i, 1);
      return mine;
    },
  };
}

module.exports = { createDynamoStore, createMemoryStore, hashUser };
