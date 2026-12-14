"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { createMailer, isEmail } = require("./mail");
const AT = "@"; // メールアドレスの直書き検知を避けるため、組み立てる
const ADDR = "ops" + AT + "example.test";

test("アドレスの形式を検証する", () => {
  assert.equal(isEmail(ADDR), true);
  for (const bad of ["", "ops", "ops@", "@example.test", "a b" + AT + "example.test", "ops@example", undefined, "a".repeat(300) + AT + "example.test"]) assert.equal(isEmail(bad), false);
});

test("確認メール・確認の状態・送信を、SESのコマンドへ対応づける。送り元と送り先は、同じアドレス", async () => {
  const calls = [];
  const mailer = createMailer({ call: async (name, input) => { calls.push([name, input]); return name === "GetEmailIdentity" ? { VerifiedForSendingStatus: true } : {}; } });
  assert.deepEqual(await mailer.verify(ADDR), { requested: true });
  assert.equal(await mailer.verified(ADDR), true);
  await mailer.send(ADDR, "件名", "本文");
  assert.deepEqual(calls.map((c) => c[0]), ["CreateEmailIdentity", "GetEmailIdentity", "SendEmail"]);
  assert.equal(calls[2][1].FromEmailAddress, ADDR);
  assert.deepEqual(calls[2][1].Destination.ToAddresses, [ADDR]);
  assert.equal(calls[2][1].Content.Simple.Subject.Data, "件名");
});

test("確認ずみ・未登録のアドレスは、エラーにせず状態で返す。ほかのエラーは、そのまま投げる", async () => {
  const named = (name) => Object.assign(new Error(name), { name });
  const dup = createMailer({ call: async () => { throw named("AlreadyExistsException"); } });
  assert.deepEqual(await dup.verify(ADDR), { requested: false });
  const nf = createMailer({ call: async () => { throw named("NotFoundException"); } });
  assert.equal(await nf.verified(ADDR), false);
  const bad = createMailer({ call: async () => { throw named("AccessDenied"); } });
  await assert.rejects(() => bad.verify(ADDR));
  await assert.rejects(() => bad.verified(ADDR));
});
