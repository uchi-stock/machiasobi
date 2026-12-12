"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { createLineStaffVerifier, createLineUserResolver, hashUser } = require("./line-staff");

const ev = (token) => ({ headers: token ? { "x-line-access-token": token } : {} });
const line = ({ clientId = "111", expires = 100, userId = "Uabc123", profileOk = true, verifyOk = true } = {}) => async (url) => {
  if (url.includes("/verify")) return { ok: verifyOk, json: async () => ({ client_id: clientId, expires_in: expires }) };
  return { ok: profileOk, json: async () => ({ userId }) };
};
const make = (fetch, staff = { [hashUser("Uabc123", "salt")]: "staff" }) =>
  createLineStaffVerifier({ fetch, loginChannelId: "111", salt: "salt", getStaff: async (h) => staff[h] || null });

test("ハッシュは、botと同じ方式（既知の値）で、元のIDを含まない", () => {
  // bot/store.js の hashUser と、同じ値になること（名簿の照合の前提）
  assert.equal(hashUser("Uabc123", "salt"), "342fb93f2b0ff47c361be47d7f0b2971");
  assert.equal(hashUser("Uabc123", "salt").length, 32);
  assert.ok(!hashUser("Uabc123", "salt").includes("abc123"));
});

test("名簿にいるLINEユーザーは、スタッフとして通る", async () => {
  assert.equal(await make(line())(ev("tok")), true);
});

test("トークンが無い・別のチャネルのもの・期限切れ・検証失敗は、通さない", async () => {
  assert.equal(await make(line())(ev()), false);
  assert.equal(await make(line({ clientId: "999" }))(ev("tok")), false);
  assert.equal(await make(line({ expires: 0 }))(ev("tok")), false);
  assert.equal(await make(line({ verifyOk: false }))(ev("tok")), false);
  assert.equal(await make(line({ profileOk: false }))(ev("tok")), false);
});

test("名簿にいないユーザー・通信の失敗は、通さない", async () => {
  assert.equal(await make(line({ userId: "Uother" }))(ev("tok")), false);
  assert.equal(await make(async () => { throw new Error("net"); })(ev("tok")), false);
});

test("ソルトまたはチャネルidが未設定なら、通さない", async () => {
  const v = createLineStaffVerifier({ fetch: line(), loginChannelId: "", salt: "s", getStaff: async () => "staff" });
  assert.equal(await v(ev("tok")), false);
});

test("チャネルidを複数指定すると、どれのトークンでも通る(LIFFアプリ・ミニアプリ)", async () => {
  const mk = (id) => createLineStaffVerifier({ fetch: line({ clientId: id }), loginChannelId: "111, 222", salt: "salt", getStaff: async () => "staff" });
  assert.equal(await mk("111")(ev("tok")), true);
  assert.equal(await mk("222")(ev("tok")), true);
  assert.equal(await mk("333")(ev("tok")), false);
});

test("LINEのユーザーIDを返す。トークン無し・別チャネル・期限切れ・通信失敗は、nullを返す", async () => {
  const r = (f) => createLineUserResolver({ fetch: f, loginChannelId: "111" });
  assert.equal(await r(line())(ev("tok")), "Uabc123");
  assert.equal(await r(line())(ev()), null);
  assert.equal(await r(line({ clientId: "999" }))(ev("tok")), null);
  assert.equal(await r(line({ expires: 0 }))(ev("tok")), null);
  assert.equal(await r(async () => { throw new Error("net"); })(ev("tok")), null);
});

test("プロフィールの表示名も返す（あだ名の元にだけ使う）", async () => {
  const { createLineIdentityResolver } = require("./line-staff");
  const f = async (url) => (String(url).includes("verify") ? { ok: true, json: async () => ({ client_id: "111", expires_in: 100 }) } : { ok: true, json: async () => ({ userId: "U1", displayName: "千尋" }) });
  assert.deepEqual(await createLineIdentityResolver({ fetch: f, loginChannelId: "111" })(ev("tok")), { userId: "U1", displayName: "千尋" });
});
