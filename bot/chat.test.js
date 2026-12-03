"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { createChat, pick, trivia } = require("./chat");
const { createMemoryStore } = require("./store");

const llm = (reply) => async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ reply }) }] } }] }) });
const fixed = () => new Date("2026-12-03T00:00:00Z");

test("雑学データは、すべて必須項目を持ち、画像はhttpsだけ", () => {
  const ids = new Set();
  for (const t of trivia) {
    assert.ok(t.id && t.fact && t.source.startsWith("https://") && t.keywords.length > 0);
    assert.ok(t.image === "" || t.image.startsWith("https://"));
    ids.add(t.id);
  }
  assert.equal(ids.size, trivia.length);
});

test("キーワードが合う雑学を選ぶ", () => {
  assert.equal(pick("駅まで歩いた", "2026-12-03").id, "station");
  assert.equal(pick("ぜんぜん関係ない", "2026-12-03").id.length > 0, true);
});

test("キー無しは、定型文で雑学を返し、画像も付く", async () => {
  const chat = createChat({ store: createMemoryStore(), now: fixed });
  const r = await chat.handle("実篤公園に行きたい");
  assert.match(r.text, /武者小路実篤/);
  assert.match(r.image, /^https:\/\//);
});

test("LLMの返事を使い、上限に達したら定型文になる", async () => {
  const store = createMemoryStore();
  const chat = createChat({ store, apiKey: "k", fetch: llm("いい散歩だね。実篤公園の話をしよう。"), cap: 1, now: fixed });
  assert.match((await chat.handle("公園で散歩した")).text, /いい散歩/);
  assert.match((await chat.handle("公園で散歩した")).text, /実篤/);
  assert.equal(store.llmCalls, 1);
});

test("LLMの失敗・不正な出力は、定型文に倒す", async () => {
  const bad = async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: "not json" }] } }] }) });
  const chat = createChat({ store: createMemoryStore(), apiKey: "k", fetch: bad, now: fixed });
  assert.match((await chat.handle("駅")).text, /下仙川駅/);
  const boom = async () => { throw new Error("x"); };
  const chat2 = createChat({ store: createMemoryStore(), apiKey: "k", fetch: boom, now: fixed });
  assert.match((await chat2.handle("駅")).text, /下仙川駅/);
});

test("個人情報や禁止語を含む入力は、LLMを呼ばず、発言を返さない", async () => {
  let called = 0;
  const chat = createChat({ store: createMemoryStore(), apiKey: "k", fetch: async () => { called += 1; return llm("x")(); }, now: fixed });
  const r = await chat.handle("090-1234-5678 に電話して");
  assert.equal(called, 0);
  assert.doesNotMatch(r.text, /090/);
});

test("LLMの返事にURLが混じったら、捨てる", async () => {
  const chat = createChat({ store: createMemoryStore(), apiKey: "k", fetch: llm("ここを見て https://example.com"), now: fixed });
  assert.doesNotMatch((await chat.handle("駅")).text, /example/);
});
