"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { introText, createNicknamer, createResetFlow, nickWithLlm, fallbackNick, validNick } = require("./nickname");
const { createMemoryStore } = require("./store");

test("1文字目を、代わりのあだ名にする", () => {
  assert.equal(fallbackNick("千尋"), "千");
  assert.equal(fallbackNick("  Sakura"), "S");
  assert.equal(fallbackNick("😀"), null);
  assert.equal(fallbackNick(""), null);
});

test("本名そのもの・長すぎるもの・記号やURLを含むものは、使わない", () => {
  assert.equal(validNick("千", "千尋"), "千");
  assert.equal(validNick("千尋", "千尋"), null);
  assert.equal(validNick("あいうえおかき", "千尋"), null);
  assert.equal(validNick("http://x", "千尋"), null);
  assert.equal(validNick("千!", "千尋"), null);
});

test("LLMの出力から、あだ名を取る。キー無し・失敗・不正な出力は、nullを返す", async () => {
  const ok = async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: '{"nick":"千"}' }] } }] }) });
  assert.equal(await nickWithLlm("千尋", { fetch: ok, apiKey: "k" }), "千");
  assert.equal(await nickWithLlm("千尋", { fetch: ok }), null);
  assert.equal(await nickWithLlm("千尋", { fetch: async () => ({ ok: false }), apiKey: "k" }), null);
  const bad = async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: "いいえ" }] } }] }) });
  assert.equal(await nickWithLlm("千尋", { fetch: bad, apiKey: "k" }), null);
});

test("あだ名を作って保存し、2回目は作り直さない。予算が無いときは、1文字目を使う", async () => {
  const store = createMemoryStore();
  let calls = 0;
  const n = createNicknamer({ store, llm: async () => { calls += 1; return "千"; }, takeBudget: async () => true });
  assert.equal(await n.ensure("U1", async () => "千尋"), "千");
  assert.equal(await n.ensure("U1", async () => { throw new Error("呼ばない"); }), "千");
  assert.equal(calls, 1);
  const noBudget = createNicknamer({ store: createMemoryStore(), llm: async () => { throw new Error("呼ばない"); }, takeBudget: async () => false });
  assert.equal(await noBudget.ensure("U2", async () => "ゆうこ"), "ゆ");
  assert.equal(await noBudget.ensure("U3", async () => null), null);
});

test("delNickは、あだ名だけを消す", async () => {
  const store = createMemoryStore();
  await store.setNick("U1", "千");
  await store.delNick("U1");
  assert.equal(await store.getNick("U1"), null);
});

test("リセットは、確認してから、あだ名だけを消す", async () => {
  const store = createMemoryStore();
  await store.setNick("U1", "千");
  const f = createResetFlow({ store });
  assert.equal(await f.handle("U1", "こんにちは"), null);
  assert.match(await f.handle("U1", "リセット"), /本当にリセット/);
  assert.match(await f.handle("U1", "いいえ"), /やめておく/);
  assert.equal(await store.getNick("U1"), "千");
  await f.handle("U1", "リセット");
  assert.match(await f.handle("U1", "はい"), /消した/);
  assert.equal(await store.getNick("U1"), null);
  assert.equal(await f.handle("U1", "はい"), null);
});

test("初めて作ったときだけ、導入の台詞を出す", async () => {
  const n = createNicknamer({ store: createMemoryStore(), llm: async () => "千", takeBudget: async () => true });
  const seen = [];
  await n.ensure("U1", async () => "千尋", (a, b) => seen.push([a, b]));
  await n.ensure("U1", async () => "千尋", (a, b) => seen.push([a, b]));
  assert.deepEqual(seen, [["千尋", "千"]]);
  assert.match(introText("千尋", "千"), /おたくの名前は千尋かい[\s\S]*贅沢な名だねぇ[\s\S]*千と呼ぶ/);
});
