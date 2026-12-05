"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { createHistory, maskPii } = require("./history");
const { createMemoryStore } = require("./store");

test("メール・4桁以上の数字の並びを伏せる。長さを切る", () => {
  assert.equal(maskPii("連絡は a.b@example.com へ"), "連絡は [メール] へ");
  assert.equal(maskPii("電話 03-1234-5678 です"), "電話 [数字] です");
  assert.equal(maskPii("コードは 123456"), "コードは [数字]");
  assert.equal(maskPii("3回目"), "3回目");
  assert.equal(maskPii("あ".repeat(600)).length, 500);
});

test("あだ名・日時・入力・返答を記録する。あだ名が無いときは、だれか", async () => {
  const store = createMemoryStore();
  const h = createHistory({ store, now: () => 1000 });
  await store.setNick("U1", "千");
  await h.record("U1", "ヒント", "立ち止まって");
  await h.record("U2", "こんにちは", "やあ");
  assert.deepEqual(store.history, [
    { at: 1000, nick: "千", input: "ヒント", reply: "立ち止まって" },
    { at: 1000, nick: "だれか", input: "こんにちは", reply: "やあ" },
  ]);
});
