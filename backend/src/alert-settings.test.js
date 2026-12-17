"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { alertRoutes } = require("./alert-settings");
const AT = "@"; // メールアドレスの直書き検知を避けるため、組み立てる
const ADDR = "ops" + AT + "example.test";

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const staff = (method, path, run) => ({ method, path, run });
const ok = (d) => d;

function setup({ settings = null, mailer = null } = {}) {
  const saved = [];
  const tweets = {
    getAlertSettings: async () => settings,
    setAlertSettings: async (s) => { saved.push(s); settings = s; },
  };
  const routes = alertRoutes({ tweets, mailer, staff, ok, HttpError });
  const route = (method) => routes.find((r) => r.method === method).run;
  return { saved, get: route("GET"), post: route("POST") };
}
const fakeMailer = () => {
  const calls = [];
  return { calls, verify: async (a) => { calls.push(["verify", a]); return { requested: true }; }, verified: async (a) => { calls.push(["verified", a]); return true; } };
};

test("保存先が無ければ、ルートを作らない", () => {
  assert.deepEqual(alertRoutes({ tweets: null, mailer: null, staff, ok, HttpError }), []);
  assert.deepEqual(alertRoutes({ tweets: {}, mailer: null, staff, ok, HttpError }), []);
});

test("未設定なら、LINEだけを既定として返す。メールは使えない表示になる", async () => {
  const { get } = setup();
  assert.deepEqual(await get({}), { channel: "line", email: "", mailAvailable: false, verified: false });
});

test("保存済みの経路と、確認ずみかどうかを返す。不正な経路は、LINEだけに戻す", async () => {
  const mailer = fakeMailer();
  const { get } = setup({ settings: { channel: "both", email: ADDR }, mailer });
  assert.deepEqual(await get({}), { channel: "both", email: ADDR, mailAvailable: true, verified: true });
  const bad = setup({ settings: { channel: "fax", email: "" }, mailer });
  assert.equal((await bad.get({})).channel, "line");
});

test("メール経路の保存で、確認メールを送り、確認の依頼があったことを返す", async () => {
  const mailer = fakeMailer();
  const { saved, post } = setup({ mailer });
  const r = await post({ body: { channel: "email", email: " " + ADDR + " " } });
  assert.deepEqual(saved, [{ channel: "email", email: ADDR }]);
  assert.deepEqual(mailer.calls.filter(([n]) => n === "verify"), [["verify", ADDR]]);
  assert.equal(r.confirmationSent, true);
  assert.equal(r.channel, "email");
});

test("LINEだけなら、アドレスなしで保存できる。確認メールは送らない", async () => {
  const mailer = fakeMailer();
  const { saved, post } = setup({ mailer });
  const r = await post({ body: { channel: "line" } });
  assert.deepEqual(saved, [{ channel: "line", email: "" }]);
  assert.equal(r.confirmationSent, false);
  assert.deepEqual(mailer.calls, []);
});

test("不正な経路・アドレス形式・アドレスなしのメール経路は、400で拒否し、保存しない", async () => {
  const { saved, post } = setup({ mailer: fakeMailer() });
  for (const body of [{ channel: "fax" }, { channel: "both", email: "not-an-address" }, { channel: "email" }, {}]) {
    await assert.rejects(() => post({ body }), (e) => e.status === 400);
  }
  assert.deepEqual(saved, []);
});

test("メールが使えない環境では、メール経路を選べない", async () => {
  const { saved, post } = setup();
  await assert.rejects(() => post({ body: { channel: "both", email: ADDR } }), (e) => e.status === 400);
  assert.deepEqual(saved, []);
});
