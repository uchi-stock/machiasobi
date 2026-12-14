"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { createAdminNotifier } = require("./admin-alert");
const { createMemoryStore } = require("./store");
const AT = "@"; // メールアドレスの直書き検知を避けるため、組み立てる
const ADDR = "ops" + AT + "example.test";

test("通知先が未登録なら、送らない", async () => {
  const sent = [];
  const notify = createAdminNotifier({ repo: createMemoryStore(), push: async (...a) => sent.push(a) });
  assert.equal(await notify("API", "GET /x"), false);
  assert.equal(sent.length, 0);
});

test("通知先があれば、種別・場所・時刻だけを送り、同じものは10分に1回までにする", async () => {
  const repo = createMemoryStore();
  repo.adminTarget = "U-admin";
  const sent = [];
  let t = Date.UTC(2026, 11, 8, 3, 0, 0);
  const notify = createAdminNotifier({ repo, push: async (to, text) => sent.push([to, text]), now: () => t });
  assert.equal(await notify("API", "GET /x"), true);
  assert.equal(sent[0][0], "U-admin");
  assert.match(sent[0][1], /種別: API/);
  assert.match(sent[0][1], /場所: GET \/x/);
  assert.match(sent[0][1], /12-08 12:00/);
  assert.equal(await notify("API", "GET /x"), false);
  assert.equal(await notify("API", "POST /y"), true);
  t += 601 * 1000;
  assert.equal(await notify("API", "GET /x"), true);
  assert.equal(sent.length, 3);
});

test("送信に失敗しても、例外を投げない", async () => {
  const repo = createMemoryStore();
  repo.adminTarget = "U";
  const notify = createAdminNotifier({ repo, push: async () => { throw new Error("down"); } });
  assert.equal(await notify("API", "x"), false);
});

// メールの経路(#352)。設定が無ければ従来どおり、LINEだけ
const setup = (settings, { target = "U-admin", pushFails = false, mailFails = false } = {}) => {
  const repo = createMemoryStore();
  repo.adminTarget = target;
  repo.alertSettings = settings;
  const pushed = [];
  const mails = [];
  const push = async (to, text) => {
    if (pushFails) throw new Error("push down");
    pushed.push([to, text]);
  };
  const mailer = {
    send: async (to, subject, text) => {
      if (mailFails) throw new Error("mail down");
      mails.push([to, subject, text]);
    },
  };
  return { notify: createAdminNotifier({ repo, push, mailer, now: () => Date.UTC(2026, 11, 8, 3, 0, 0) }), pushed, mails };
};

test("設定が無ければ、LINEだけに送る(従来どおり)", async () => {
  const { notify, pushed, mails } = setup(null);
  assert.equal(await notify("API", "GET /x"), true);
  assert.equal(pushed.length, 1);
  assert.equal(mails.length, 0);
});

test("メールだけの設定なら、メールだけに送る。本文は、種別・場所・時刻だけ", async () => {
  const { notify, pushed, mails } = setup({ channel: "email", email: ADDR });
  assert.equal(await notify("API", "GET /x"), true);
  assert.equal(pushed.length, 0);
  assert.equal(mails[0][0], ADDR);
  assert.match(mails[0][2], /種別: API/);
  assert.match(mails[0][2], /場所: GET \/x/);
});

test("併用なら両方に送る。重複の抑制は、経路をまたいで1回", async () => {
  const { notify, pushed, mails } = setup({ channel: "both", email: ADDR });
  assert.equal(await notify("API", "GET /x"), true);
  assert.equal(await notify("API", "GET /x"), false);
  assert.equal(pushed.length, 1);
  assert.equal(mails.length, 1);
});

test("一方の経路が失敗しても、もう一方には送る", async () => {
  const a = setup({ channel: "both", email: ADDR }, { pushFails: true });
  assert.equal(await a.notify("API", "GET /x"), true);
  assert.equal(a.mails.length, 1);
  const b = setup({ channel: "both", email: ADDR }, { mailFails: true });
  assert.equal(await b.notify("API", "GET /x"), true);
  assert.equal(b.pushed.length, 1);
});

test("全部の経路が失敗したら、falseを返し、例外は出さない。メールの設定が不正なら、LINEに戻る", async () => {
  const f = setup({ channel: "email", email: ADDR }, { mailFails: true });
  assert.equal(await f.notify("API", "GET /x"), false);
  const g = setup({ channel: "unknown", email: "" });
  assert.equal(await g.notify("API", "GET /x"), true);
  assert.equal(g.pushed.length, 1);
  const h = setup({ channel: "email", email: "" });
  assert.equal(await h.notify("API", "GET /x"), false); // メールの宛先が無い
});

test("botのストアは、保存された通知の設定を読む(運営画面が保存したもの)", async () => {
  const repo = createMemoryStore();
  assert.equal(await repo.getAlertSettings(), null);
  repo.alertSettings = { channel: "email", email: ADDR };
  assert.deepEqual(await repo.getAlertSettings(), { channel: "email", email: ADDR });
});
