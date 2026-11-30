"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { createTweetFlow, DAILY_LIMIT, MIN_INTERVAL_MS, REPLY } = require("./tweets");
const { createMemoryStore, hashUser } = require("./store");

const make = (decision = "pass", reasons = []) => {
  const store = createMemoryStore();
  const clock = { t: Date.parse("2026-12-01T00:00:00Z") };
  const flow = createTweetFlow({ store, moderate: async () => ({ decision, reasons }), now: () => clock.t });
  return { store, flow, clock };
};

test("つぶやきと関係ないメッセージは、nullを返す", async () => {
  const { flow } = make();
  assert.equal(await flow.handle("u", "こんにちは"), null);
});

test("「つぶやく」で説明が出て、次の1通が受け付けられる", async () => {
  const { flow, store } = make("pass");
  assert.match(await flow.handle("u", "つぶやく"), /要約されて/);
  assert.equal(await flow.handle("u", "朝のパンのにおいが好き"), REPLY.accepted);
  assert.equal(store.tweets.length, 1);
  assert.equal(store.tweets[0].status, "approved");
  assert.equal(await flow.handle("u", "もう1通"), null);
});

test("迷うものは、運営の確認へ。却下は原文を保存せず、理由のコードだけ残す", async () => {
  const a = make("review", ["llm:unsure"]);
  await a.flow.handle("u", "つぶやく");
  assert.equal(await a.flow.handle("u", "どうだろう"), REPLY.review);
  assert.equal(a.store.tweets[0].status, "review");
  const b = make("reject", ["pii_phone"]);
  await b.flow.handle("u", "つぶやく");
  assert.equal(await b.flow.handle("u", "03-1234-5678"), REPLY.rejected);
  assert.equal(b.store.tweets[0].text, null);
  assert.deepEqual(b.store.tweets[0].reasons, ["pii_phone"]);
});

test("「やめる」で取り消せる", async () => {
  const { flow, store } = make();
  await flow.handle("u", "つぶやく");
  assert.equal(await flow.handle("u", "やめる"), REPLY.cancelled);
  assert.equal(store.tweets.length, 0);
});

test("1日の上限を超えると、受け付けない", async () => {
  const { flow, clock } = make();
  for (let i = 0; i < DAILY_LIMIT; i++) {
    await flow.handle("u", "つぶやく");
    await flow.handle("u", `話${i}`);
    clock.t += MIN_INTERVAL_MS + 1;
  }
  assert.equal(await flow.handle("u", "つぶやく"), REPLY.limit);
});

test("「削除」で、自分のつぶやきだけを取り下げる", async () => {
  const { flow, store } = make();
  for (const u of ["a", "b"]) { await flow.handle(u, "つぶやく"); await flow.handle(u, "話"); }
  assert.match(await flow.handle("a", "削除"), /1件/);
  assert.equal(store.tweets.length, 1);
  assert.match(await flow.handle("a", "削除"), /なかった/);
});

test("ユーザーIDは、ソルト付きのハッシュにして、元のIDを含めない", () => {
  const h = hashUser("Uabc123", "salt");
  assert.equal(h.length, 32);
  assert.ok(!h.includes("abc123"));
  assert.notEqual(h, hashUser("Uabc123", "other"));
});

test("連投: 30秒以内の2通目は受け付けず、間隔をあければ受け付ける", async () => {
  const { flow, store, clock } = make();
  await flow.handle("u", "つぶやく"); await flow.handle("u", "ひとつめ");
  clock.t += 5000;
  await flow.handle("u", "つぶやく");
  assert.equal(await flow.handle("u", "ふたつめ"), REPLY.tooFast);
  assert.equal(store.tweets.length, 1);
  clock.t += MIN_INTERVAL_MS;
  await flow.handle("u", "つぶやく");
  assert.equal(await flow.handle("u", "ふたつめ"), REPLY.accepted);
});

test("重複: 同じ内容（空白・全半角の違いを含む）は受け付けない", async () => {
  const { flow, store, clock } = make();
  await flow.handle("u", "つぶやく"); await flow.handle("u", "朝の パン");
  clock.t += MIN_INTERVAL_MS + 1;
  await flow.handle("u", "つぶやく");
  assert.equal(await flow.handle("u", "朝のパン"), REPLY.duplicate);
  assert.equal(store.tweets.length, 1);
});

test("LLMの1日の上限: 上限を超えると、LLMを使わない扱いになる", async () => {
  const store = createMemoryStore();
  assert.equal(await store.takeLlmBudget("d", 2), true);
  assert.equal(await store.takeLlmBudget("d", 2), true);
  assert.equal(await store.takeLlmBudget("d", 2), false);
});

test("ハッシュは、APIのスタッフ認証(backend/src/line-staff.js)と同じ値になる", () => {
  assert.equal(hashUser("Uabc123", "salt"), "342fb93f2b0ff47c361be47d7f0b2971");
});
