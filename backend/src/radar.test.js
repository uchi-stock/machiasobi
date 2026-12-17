"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { createRadar } = require("./radar");

function fakeStore() {
  const users = new Set();
  const lines = new Set();
  return {
    users,
    lines,
    hasRadar: async (id) => users.has(id),
    putRadar: async (id) => users.add(id),
    hasRadarLine: async (id) => lines.has(id),
    putRadarLine: async (id) => lines.add(id),
  };
}

test("レーダー権利: 参加者idに権利があれば、連携なしでも解放される", async () => {
  const store = fakeStore();
  store.users.add("u1");
  const radar = createRadar({ store, getLink: async () => null });
  assert.equal(await radar.entitled("u1"), true);
  assert.equal(await radar.entitled("u2"), false);
});

test("レーダー権利: LINE側に権利があれば、連携した参加者も解放される", async () => {
  const store = fakeStore();
  store.lines.add("line1");
  const radar = createRadar({ store, getLink: async () => ({ lineUserId: "line1" }) });
  assert.equal(await radar.entitled("u1"), true);
});

test("レーダー権利: 付与時に連携済みなら、LINE側にも書く", async () => {
  const store = fakeStore();
  const radar = createRadar({ store, getLink: async () => ({ lineUserId: "line1" }) });
  await radar.onGranted("u1");
  assert.deepEqual([...store.lines], ["line1"]);
});

test("レーダー権利: 連携前にシェアしていた権利は、連携時にLINE側へ写る", async () => {
  const store = fakeStore();
  store.users.add("u1");
  const radar = createRadar({ store, getLink: async () => ({ lineUserId: "line1" }) });
  await radar.onLinked("u1");
  assert.deepEqual([...store.lines], ["line1"]);
  // 権利が無い参加者の連携では、何も書かない
  const store2 = fakeStore();
  const radar2 = createRadar({ store: store2, getLink: async () => ({ lineUserId: "line2" }) });
  await radar2.onLinked("u9");
  assert.equal(store2.lines.size, 0);
});

test("レーダー権利: 連携の読み取りに失敗しても、参加者idだけで判定する", async () => {
  const store = fakeStore();
  store.users.add("u1");
  const radar = createRadar({
    store,
    getLink: async () => {
      throw new Error("db down");
    },
  });
  assert.equal(await radar.entitled("u1"), true);
  assert.equal(await radar.entitled("u2"), false);
  await radar.onGranted("u1"); // 例外にならない
  assert.equal(store.lines.size, 0);
});
