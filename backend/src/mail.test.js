"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { createMailer, isEmail } = require("./mail");

test("アドレスの形式を検証する", () => {
  assert.equal(isEmail("ops@example.test"), true);
  for (const bad of ["", "ops", "ops@", "@example.test", "a b@example.test", "ops@example", undefined, "a".repeat(300) + "@example.test"]) assert.equal(isEmail(bad), false);
});

test("確認メール・確認の状態・送信を、SESのコマンドへ対応づける。送り元と送り先は、同じアドレス", async () => {
  const calls = [];
  const mailer = createMailer({ call: async (name, input) => { calls.push([name, input]); return name === "GetEmailIdentity" ? { VerifiedForSendingStatus: true } : {}; } });
  assert.deepEqual(await mailer.verify("ops@example.test"), { requested: true });
  assert.equal(await mailer.verified("ops@example.test"), true);
  await mailer.send("ops@example.test", "件名", "本文");
  assert.deepEqual(calls.map((c) => c[0]), ["CreateEmailIdentity", "GetEmailIdentity", "SendEmail"]);
  assert.equal(calls[2][1].FromEmailAddress, "ops@example.test");
  assert.deepEqual(calls[2][1].Destination.ToAddresses, ["ops@example.test"]);
  assert.equal(calls[2][1].Content.Simple.Subject.Data, "件名");
});

test("確認ずみ・未登録のアドレスは、エラーにせず状態で返す。ほかのエラーは、そのまま投げる", async () => {
  const named = (name) => Object.assign(new Error(name), { name });
  const dup = createMailer({ call: async () => { throw named("AlreadyExistsException"); } });
  assert.deepEqual(await dup.verify("ops@example.test"), { requested: false });
  const nf = createMailer({ call: async () => { throw named("NotFoundException"); } });
  assert.equal(await nf.verified("ops@example.test"), false);
  const bad = createMailer({ call: async () => { throw named("AccessDenied"); } });
  await assert.rejects(() => bad.verify("ops@example.test"));
  await assert.rejects(() => bad.verified("ops@example.test"));
});
