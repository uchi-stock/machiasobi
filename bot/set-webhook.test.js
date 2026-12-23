"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { describeResult } = require("./set-webhook");

// 公開リポジトリのActionsログとJob Summaryに、応答の中身(公式アカウントのIDなど)を出さない(#550)
const INFO = JSON.stringify({ userId: "Uaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", basicId: "@example", displayName: "表示名", pictureUrl: "https://example.test/p.png" });

test("describeResult: 成功のときは、状態だけを出し、応答の中身は出さない", () => {
  const line = describeResult("GET", "/info", { ok: true, status: 200 }, INFO);
  assert.equal(line, "GET /info -> HTTP 200");
  assert.ok(!line.includes("Uaaaa") && !line.includes("@example") && !line.includes("表示名"));
});

test("describeResult: 失敗のときは、原因をたどれるよう、応答の先頭を出す(300文字まで)", () => {
  const body = JSON.stringify({ message: "Authentication failed" }) + "x".repeat(500);
  const line = describeResult("PUT", "/channel/webhook/endpoint", { ok: false, status: 401 }, body);
  assert.match(line, /^PUT \/channel\/webhook\/endpoint -> HTTP 401 \{"message":"Authentication failed"\}/);
  assert.ok(line.length <= "PUT /channel/webhook/endpoint -> HTTP 401 ".length + 300);
});

test("describeResult: 失敗の応答が長い文字列(トークンの形)を含んでも、伏せる", () => {
  const line = describeResult("GET", "/info", { ok: false, status: 400 }, 'echo Bearer abcdefghijklmnopqrstuvwxyz0123456789ABCD');
  assert.ok(!line.includes("abcdefghijklmnopqrstuvwxyz0123456789ABCD"));
});
