"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { createNotifyFlow } = require("./notify");

test("「通知」で6桁のコードを出し、保存する。関係ない文は、nullを返す", async () => {
  const saved = [];
  const flow = createNotifyFlow({ store: { createLink: async (c, u) => saved.push([c, u]) }, randomCode: () => "012345" });
  const r = await flow.handle("U1", " 通知 ");
  assert.match(r, /012345/);
  assert.deepEqual(saved, [["012345", "U1"]]);
  assert.equal(await flow.handle("U1", "通知して"), null);
  assert.equal(await flow.handle("U1", "こんにちは"), null);
});
