"use strict";
const test = require("node:test");
const assert = require("node:assert");
const crypto = require("crypto");
process.env.LINE_CHANNEL_SECRET = "secret";
const { answer, verify } = require("./index.js");

test("署名の検証", () => {
  const sig = crypto.createHmac("sha256", "secret").update("body").digest("base64");
  assert.ok(verify("body", sig));
  assert.ok(!verify("body", "x"));
});

test("返信の分岐", () => {
  assert.match(answer({ type: "follow" }), /友だち追加/);
  assert.match(answer({ type: "message", message: { type: "text", text: "スタート" } }), /https:/);
  assert.match(answer({ type: "message", message: { type: "text", text: "ヒント" } }), /立ち止まって/);
  assert.equal(answer({ type: "message", message: { type: "image" } }), null);
  assert.match(answer({ type: "follow" }, "テスト"), /テストさん/);
  assert.match(answer({ type: "message", message: { type: "text", text: "スタート" } }, "テスト"), /テストさん/);
  assert.match(answer({ type: "follow" }), /^あなた、/);
});
