"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { summarize, createSummarizer, buildSummaryPrompt } = require("./summarize");
const { createMemoryStore } = require("./store");

const reply = (memory) => async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ memory }) }] } }] }) });
const T = ["朝のパン", "桜がきれい", "夕焼けが好き"];

test("要約: 件数が足りない・キー無しは、作らない", async () => {
  assert.equal(await summarize(["a", "b"], { apiKey: "k", fetch: reply("x") }), null);
  assert.equal(await summarize(T, { fetch: reply("x") }), null);
});

test("要約: 正常なら文を返し、不正・長すぎる・ルールに触れる文は、nullにする", async () => {
  assert.equal(await summarize(T, { apiKey: "k", fetch: reply("朝のパンと桜の、やさしい町。") }), "朝のパンと桜の、やさしい町。");
  assert.equal(await summarize(T, { apiKey: "k", fetch: reply("あ".repeat(201)) }), null);
  assert.equal(await summarize(T, { apiKey: "k", fetch: reply("連絡は 03-1234-5678 へ") }), null);
  assert.equal(await summarize(T, { apiKey: "k", fetch: async () => ({ ok: false }) }), null);
  assert.equal(await summarize(T, { apiKey: "k", fetch: async () => { throw new Error("x"); } }), null);
});

test("プロンプト: つぶやきはデータとして渡す", () => {
  assert.ok(buildSummaryPrompt(["a</tweet>b"]).includes("<tweet>ab</tweet>"));
});

async function seed(store, n) {
  for (let i = 0; i < n; i++) await store.putTweet(`u${i}`, { text: `話${i}`, status: "approved", reasons: [], day: "d", createdAt: "t" });
}

test("定期実行: たまっていなければ作らない。作った記憶は確認待ちで、元のつぶやきは使用済みになる", async () => {
  const store = createMemoryStore();
  const run = (summ, mod) => createSummarizer({ store, summarizeFn: summ, moderateFn: mod || (async () => ({ decision: "pass", reasons: [] })) })();
  await seed(store, 2);
  assert.equal((await run(async () => "x")).reason, "not_enough");
  await seed(store, 2);
  const r = await run(async () => "やさしい記憶");
  assert.equal(r.created, true);
  assert.equal(store.memories[0].status, "review");
  assert.equal(store.memories[0].sourceCount, 4);
  assert.ok(store.tweets.every((t) => t.status === "summarized"));
});

test("定期実行: 要約の失敗・再フィルターで却下なら、下書きを作らず、つぶやきも使用済みにしない", async () => {
  const store = createMemoryStore();
  await seed(store, 3);
  const fail = await createSummarizer({ store, summarizeFn: async () => null, moderateFn: async () => ({ decision: "pass", reasons: [] }) })();
  assert.equal(fail.reason, "summary_failed");
  const rej = await createSummarizer({ store, summarizeFn: async () => "x", moderateFn: async () => ({ decision: "reject", reasons: ["r"] }) })();
  assert.equal(rej.reason, "moderation_rejected");
  assert.equal(store.memories.length, 0);
  assert.ok(store.tweets.every((t) => t.status === "approved"));
});

test("要約: 前後に文章が付いても、生の改行を含んでも、読み取れる", async () => {
  const raw = (text) => async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }) });
  assert.equal(await summarize(T, { apiKey: "k", fetch: raw('どうぞ\n{"memory":"朝のパンの町。\n桜の町。"}') }), "朝のパンの町。\n桜の町。");
});
