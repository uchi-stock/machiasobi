"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createReports, deviceOf, scrub, DAILY_CAP } = require("./reports");
const { HttpError } = require("./lifecycle");

// クライアントのエラー報告。個人情報を保存しないことと、1日の上限を確かめる
test("端末の種類は、系統だけを取り出す", () => {
  assert.equal(deviceOf("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) AppleWebKit Safari/604.1 Line/14.0"), "iOS/LINE");
  assert.equal(deviceOf("Mozilla/5.0 (Linux; Android 15) Chrome/130 Mobile Safari/537.36"), "Android/Chrome");
  assert.equal(deviceOf(""), "不明/その他");
  assert.equal(deviceOf(undefined), "不明/その他");
});

test("長い英数字の並び(トークン・ID)は伏せ、長さを切る", () => {
  const token = "a".repeat(32);
  assert.equal(scrub(`error ${token} end`, 200), "error […] end");
  assert.equal(scrub("  a\n b  ", 200), "a b");
  assert.equal(scrub("あ".repeat(300), 200).length, 200);
  assert.equal(scrub(undefined, 200), "");
});

test("報告は、種類とメッセージを検証し、伏せた形で保存する", async () => {
  const saved = [];
  const repo = { takeDaily: async () => true, putClientError: async (item) => saved.push(item) };
  const r = createReports({ repo, now: () => Date.parse("2026-12-17T15:30:00+09:00"), HttpError });
  await assert.rejects(() => r.reportClientError({ kind: "hack", message: "x" }, ""), { status: 400 });
  await assert.rejects(() => r.reportClientError({ kind: "api", message: "  " }, ""), { status: 400 });
  const token = "b".repeat(40);
  assert.deepEqual(await r.reportClientError({ kind: "api", message: `failed ${token}`, where: "gps" }, "iPhone Safari"), { ok: true });
  assert.equal(saved.length, 1);
  assert.equal(saved[0].message.includes(token), false);
  assert.equal(saved[0].device, "iOS/Safari");
});

test("1日の上限を超えた報告は、保存せずに受け付けた形で返す", async () => {
  const saved = [];
  const keys = [];
  const repo = { takeDaily: async (key, cap) => { keys.push([key, cap]); return false; }, putClientError: async (item) => saved.push(item) };
  // 日本時間では、翌日の0時30分(UTCでは前日)。日付は、日本時間で数える
  const r = createReports({ repo, now: () => Date.parse("2026-12-17T15:30:00Z"), HttpError });
  assert.deepEqual(await r.reportClientError({ kind: "exception", message: "x" }, ""), { ok: true, dropped: true });
  assert.equal(saved.length, 0);
  assert.deepEqual(keys, [["clienterr#2026-12-18", DAILY_CAP]]);
});

test("運営用の一覧は、保存先が無ければ空を返す", async () => {
  const r = createReports({ repo: {}, now: () => 0, HttpError });
  assert.deepEqual(await r.listClientErrors(), { errors: [] });
});
