"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { deployRichMenu, menuBody, NAME } = require("./richmenu");

test("メニュー: 3つの領域が、横幅いっぱいに並び、動作が正しい", () => {
  const b = menuBody("https://example.test/");
  assert.equal(b.areas.length, 3);
  assert.equal(b.areas[0].action.type, "uri");
  assert.equal(b.areas[1].action.text, "つぶやく");
  assert.equal(b.areas[2].action.text, "ヒント");
  const last = b.areas[2].bounds;
  assert.equal(last.x + last.width, 2500);
  assert.equal(b.areas[0].bounds.x + b.areas[0].bounds.width, b.areas[1].bounds.x);
});

test("設定: 作成→画像→既定→古い同名メニューだけ削除、の順に呼ぶ", async () => {
  const calls = [];
  const f = async (url, opts = {}) => {
    calls.push(`${opts.method || "GET"} ${url.replace(/https:\/\/api(-data)?\.line\.me\/v2\/bot/, "")}`);
    if (url.endsWith("/richmenu/list")) return { ok: true, json: async () => ({ richmenus: [{ richMenuId: "old", name: NAME }, { richMenuId: "other", name: "別のメニュー" }] }) };
    if (url.endsWith("/richmenu") && opts.method === "POST") return { ok: true, json: async () => ({ richMenuId: "new" }) };
    return { ok: true, json: async () => ({}), text: async () => "" };
  };
  const id = await deployRichMenu({ fetch: f, token: "t", png: Buffer.from("x"), startUrl: "https://example.test/" });
  assert.equal(id, "new");
  assert.deepEqual(calls, ["GET /richmenu/list", "POST /richmenu", "POST /richmenu/new/content", "POST /user/all/richmenu/new", "DELETE /richmenu/old"]);
});

test("設定: LINEがエラーを返したら、理由つきで失敗する", async () => {
  const f = async (url) => (url.endsWith("/list") ? { ok: true, json: async () => ({}) } : { ok: false, status: 400, text: async () => "bad" });
  await assert.rejects(() => deployRichMenu({ fetch: f, token: "t", png: Buffer.from("x"), startUrl: "u" }), /作成: HTTP 400/);
});
