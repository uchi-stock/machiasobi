"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { createDynamoShareStore } = require("./share-store");

// 本番DynamoDB実装は、fakeクライアントで送るコマンドと例外の変換を確かめる
// （in-memory実装の振る舞いはshare.test.js側で確認済み。#462の品質強化）。
function fakeClient(handler) {
  const sent = [];
  return {
    sent,
    async send(command) {
      sent.push(command);
      return handler(command, sent.length);
    },
  };
}
const conditionalError = () => Object.assign(new Error("conditional"), { name: "ConditionalCheckFailedException" });

test("award: 投稿の一意性・上限・レーダー権利・履歴を1トランザクションで書く", async () => {
  const client = fakeClient(() => ({}));
  const store = createDynamoShareStore({ tableName: "T", client });
  const result = await store.award({
    userId: "u1",
    campaign: { id: "c1", maxPerUser: 2 },
    postKey: "x#123",
    submission: { id: "s1", submittedAt: 1000 },
  });
  assert.deepEqual(result, { ok: true });
  const items = client.sent[0].input.TransactItems;
  assert.equal(items.length, 4);
  assert.equal(items[0].Put.Item.PK, "SHAREPOST#x#123");
  assert.equal(items[0].Put.ConditionExpression, "attribute_not_exists(PK)");
  assert.equal(items[1].Update.Key.PK, "SHARECNT#c1#u1");
  assert.equal(items[1].Update.ExpressionAttributeValues[":max"], 2);
  assert.equal(items[2].Put.Item.PK, "RADAR#u1");
  assert.equal(items[3].Put.Item.SK, "1000#s1");
  assert.equal(items[3].Put.Item.status, "SUCCESS");
});

test("award: 条件不一致は理由に変換する（重複投稿・上限）", async () => {
  const cancel = (index) =>
    Object.assign(new Error("cancelled"), {
      name: "TransactionCanceledException",
      CancellationReasons: [0, 1].map((i) => ({ Code: i === index ? "ConditionalCheckFailed" : "None" })),
    });
  for (const [index, reason] of [[0, "DUPLICATE_POST"], [1, "LIMIT_REACHED"]]) {
    const store = createDynamoShareStore({
      tableName: "T",
      client: fakeClient(() => { throw cancel(index); }),
    });
    const result = await store.award({
      userId: "u1",
      campaign: { id: "c1" },
      postKey: "x#1",
      submission: { id: "s1", submittedAt: 1 },
    });
    assert.deepEqual(result, { ok: false, reason });
  }
});

test("takeAttempt: 上限到達（条件不一致）はfalse、その他の例外は投げる", async () => {
  const limited = createDynamoShareStore({ tableName: "T", client: fakeClient(() => { throw conditionalError(); }) });
  assert.equal(await limited.takeAttempt("u1", "2026-12-18", 3), false);
  const broken = createDynamoShareStore({ tableName: "T", client: fakeClient(() => { throw new Error("boom"); }) });
  await assert.rejects(() => broken.takeAttempt("u1", "2026-12-18", 3), /boom/);
  const okClient = fakeClient(() => ({}));
  const ok = createDynamoShareStore({ tableName: "T", client: okClient });
  assert.equal(await ok.takeAttempt("u1", "2026-12-18", 3), true);
  assert.equal(okClient.sent[0].input.Key.PK, "SHAREATT#u1");
  assert.equal(okClient.sent[0].input.ExpressionAttributeValues[":cap"], 3);
});

test("listReviews: ページングし、画像を除いて古い順に返す", async () => {
  const client = fakeClient((command, n) =>
    n === 1
      ? { Items: [{ PK: "SHAREREV#2", SK: "R", id: "2", createdAt: 200, image: "big" }], LastEvaluatedKey: { PK: "k" } }
      : { Items: [{ PK: "SHAREREV#1", SK: "R", id: "1", createdAt: 100, image: "big" }] }
  );
  const store = createDynamoShareStore({ tableName: "T", client });
  const reviews = await store.listReviews();
  assert.deepEqual(reviews.map((r) => r.id), ["1", "2"]);
  assert.equal(reviews[0].image, undefined);
  assert.equal(reviews[0].PK, undefined);
  assert.equal(client.sent.length, 2);
  assert.deepEqual(client.sent[1].input.ExclusiveStartKey, { PK: "k" });
});

test("logSubmission: 本文は300文字で切り取る", async () => {
  const client = fakeClient(() => ({}));
  const store = createDynamoShareStore({ tableName: "T", client });
  await store.logSubmission("u1", { id: "s1", submittedAt: 5, content: "あ".repeat(400) });
  assert.equal(client.sent[0].input.Item.content.length, 300);
  assert.equal(client.sent[0].input.Item.PK, "SHARESUB#u1");
});

test("getCampaign: PK/SKを除いて返し、無ければnull", async () => {
  const found = createDynamoShareStore({
    tableName: "T",
    client: fakeClient(() => ({ Item: { PK: "SHARECAMP#c1", SK: "C", id: "c1", maxPerUser: 1 } })),
  });
  assert.deepEqual(await found.getCampaign("c1"), { id: "c1", maxPerUser: 1 });
  const missing = createDynamoShareStore({ tableName: "T", client: fakeClient(() => ({})) });
  assert.equal(await missing.getCampaign("nope"), null);
  assert.equal(await missing.hasRadar("u1"), false);
});
