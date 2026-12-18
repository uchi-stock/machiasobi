"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { createMemoryStore, hashUser } = require("./store");

// botの各テストが土台にするin-memory実装と、ユーザーIDのハッシュ化を固定する。
// DynamoDB実装（createDynamoStore）は@aws-sdkがrootの依存に無くここでは
// 読み込めないため対象外。in-memory側の契約が本番側とずれると、
// bot全体のテストが実態と違う前提で通ってしまう。
test("hashUserは同じ入力で同じ32文字の16進になり、saltが変われば変わる", () => {
  const a = hashUser("U123", "salt-a");
  assert.equal(a, hashUser("U123", "salt-a"));
  assert.match(a, /^[0-9a-f]{32}$/);
  assert.notEqual(a, hashUser("U123", "salt-b"));
  assert.notEqual(a, hashUser("U124", "salt-a"));
  assert.ok(!a.includes("U123"));
});

test("受け付け待ちの状態は保存・取得・消去でき、ユーザーごとに分かれる", async () => {
  const store = createMemoryStore();
  assert.equal(await store.getState("U1"), null);
  await store.setState("U1", "awaiting-tweet");
  assert.equal(await store.getState("U1"), "awaiting-tweet");
  assert.equal(await store.getState("U2"), null);
  await store.clearState("U1");
  assert.equal(await store.getState("U1"), null);
});

test("招待コードは1回だけ使え、役を返す。使った後はnullになる", async () => {
  const store = createMemoryStore();
  await store.createInvite("abc123");
  assert.equal(await store.consumeInvite("abc123"), "staff");
  assert.equal(await store.consumeInvite("abc123"), null);
  await store.createInvite("owner1", "owner");
  assert.equal(await store.consumeInvite("owner1"), "owner");
  assert.equal(await store.consumeInvite("no-such"), null);
});

test("オーナーは1人だけで、2人目はfalseになる", async () => {
  const store = createMemoryStore();
  assert.equal(await store.setOwner("U1"), true);
  assert.equal(await store.setOwner("U2"), false);
  assert.equal(await store.getStaffRole("U1"), "owner");
  assert.equal(await store.getStaffRole("U2"), null);
});

test("LLMの1日の上限は、達したらfalseになり、それ以上増えない", async () => {
  const store = createMemoryStore();
  assert.equal(await store.takeLlmBudget("2026-12-19", 2), true);
  assert.equal(await store.takeLlmBudget("2026-12-19", 2), true);
  assert.equal(await store.takeLlmBudget("2026-12-19", 2), false);
  assert.equal(store.llmCalls, 2);
});

test("同じエラーの通知は間隔の間は1回だけ通る", async () => {
  const store = createMemoryStore();
  assert.equal(await store.claimAlert("err-a", 1000, 3600), true);
  assert.equal(await store.claimAlert("err-a", 2000, 3600), false);
  assert.equal(await store.claimAlert("err-b", 2000, 3600), true);
  assert.equal(await store.claimAlert("err-a", 4601, 3600), true);
});

test("つぶやきの件数と直近一覧は、その日・その人だけに絞られる", async () => {
  const store = createMemoryStore();
  await store.putTweet("U1", { day: "2026-12-19", hash: "h1", createdAt: 1, status: "pending", text: "a" });
  await store.putTweet("U1", { day: "2026-12-18", hash: "h2", createdAt: 2, status: "pending", text: "b" });
  await store.putTweet("U2", { day: "2026-12-19", hash: "h3", createdAt: 3, status: "pending", text: "c" });
  assert.equal(await store.countToday("U1", "2026-12-19"), 1);
  assert.deepEqual(await store.recentTweets("U1", "2026-12-19"), [{ hash: "h1", createdAt: 1 }]);
  assert.equal(await store.deleteUserTweets("U1"), 2);
  assert.equal(await store.countToday("U2", "2026-12-19"), 1);
});
