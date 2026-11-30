"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { createTweetFlow, DAILY_LIMIT, REPLY } = require("./tweets");
const { createMemoryStore, hashUser } = require("./store");

const make = (decision = "pass", reasons = []) => {
  const store = createMemoryStore();
  const flow = createTweetFlow({ store, moderate: async () => ({ decision, reasons }), now: () => Date.parse("2026-12-01T00:00:00Z") });
  return { store, flow };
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
  const { flow } = make();
  for (let i = 0; i < DAILY_LIMIT; i++) {
    await flow.handle("u", "つぶやく");
    await flow.handle("u", `話${i}`);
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
