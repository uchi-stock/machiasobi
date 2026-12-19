"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { createMailer, isEmail } = require("./mail");

// Issue #352: 管理者へのエラー通知メール（SES）。実SESへは接続せず、
// call の置き換えでコマンド名・入力と例外の扱いを固定する。
test("isEmailは通常のアドレスだけを通す", () => {
  assert.equal(isEmail("admin@example.com"), true);
  assert.equal(isEmail("a.b+tag@sub.example.co.jp"), true);
  for (const bad of ["", "admin", "admin@", "@example.com", "a b@example.com", "a@example", null, 42]) {
    assert.equal(isEmail(bad), false, String(bad));
  }
  assert.equal(isEmail(`${"a".repeat(65)}@example.com`), false);
});

test("verifyはCreateEmailIdentityを呼び、既存ならrequested:falseを返す", async () => {
  const calls = [];
  const mailer = createMailer({ call: async (name, input) => calls.push([name, input]) });
  assert.deepEqual(await mailer.verify("admin@example.com"), { requested: true });
  assert.deepEqual(calls, [["CreateEmailIdentity", { EmailIdentity: "admin@example.com" }]]);

  const exists = createMailer({
    call: async () => { throw Object.assign(new Error("exists"), { name: "AlreadyExistsException" }); },
  });
  assert.deepEqual(await exists.verify("admin@example.com"), { requested: false });

  const other = createMailer({ call: async () => { throw new Error("boom"); } });
  await assert.rejects(() => other.verify("admin@example.com"), /boom/);
});

test("verifiedは確認状態を返し、未登録ならfalse、その他は伝播する", async () => {
  const ok = createMailer({ call: async () => ({ VerifiedForSendingStatus: true }) });
  assert.equal(await ok.verified("admin@example.com"), true);
  const pending = createMailer({ call: async () => ({ VerifiedForSendingStatus: false }) });
  assert.equal(await pending.verified("admin@example.com"), false);
  const missing = createMailer({
    call: async () => { throw Object.assign(new Error("nf"), { name: "NotFoundException" }); },
  });
  assert.equal(await missing.verified("admin@example.com"), false);
  const other = createMailer({ call: async () => { throw new Error("boom"); } });
  await assert.rejects(() => other.verified("admin@example.com"), /boom/);
});

test("sendは送り元と送り先を同じアドレスにしてUTF-8で送る", async () => {
  const calls = [];
  const mailer = createMailer({ call: async (name, input) => calls.push([name, input]) });
  await mailer.send("admin@example.com", "件名", "本文");
  assert.deepEqual(calls, [[
    "SendEmail",
    {
      FromEmailAddress: "admin@example.com",
      Destination: { ToAddresses: ["admin@example.com"] },
      Content: { Simple: { Subject: { Data: "件名", Charset: "UTF-8" }, Body: { Text: { Data: "本文", Charset: "UTF-8" } } } },
    },
  ]]);
});
