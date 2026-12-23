"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { createAnswerGuard, MAX_TRIES, TTL_SEC, WINDOW_MS } = require("./answer-guard");

class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }

test("回答の上限: 区間・人・問題ごとの名前で数え、期限(1時間)を付ける", async () => {
  const calls = [];
  const repo = { takeDaily: async (name, cap, ttl) => { calls.push([name, cap, ttl]); return true; } };
  const t = 7 * WINDOW_MS + 1000;
  await createAnswerGuard({ repo, now: () => t, HttpError }).take("user1", "s2");
  assert.deepEqual(calls, [["try#7#user1#s2", MAX_TRIES, TTL_SEC]]);
  assert.equal(TTL_SEC, 3600);
});

test("回答の上限: 数え上げの保存先が無いとき(上限なしの保存先)は、通す", async () => {
  await assert.doesNotReject(() => createAnswerGuard({ repo: {}, now: () => 0, HttpError }).take("u", "s0"));
});

test("回答の上限: 断るときの待ち時間は、区間の終わりまでを、切り上げた分で伝える", async () => {
  const repo = { takeDaily: async () => false };
  const at = (ms) => createAnswerGuard({ repo, now: () => ms, HttpError }).take("u", "final");
  await assert.rejects(() => at(0), (e) => e.status === 429 && /あと約5分/.test(e.message));
  await assert.rejects(() => at(WINDOW_MS - 1), (e) => /あと約1分/.test(e.message));
  await assert.rejects(() => at(WINDOW_MS - 61000), (e) => /あと約2分/.test(e.message));
});
