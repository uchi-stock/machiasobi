"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { createStaffFlow, MAX_ATTEMPTS } = require("./staff");
const { createMemoryStore } = require("./store");

const make = () => {
  const store = createMemoryStore();
  let n = 0;
  const flow = createStaffFlow({ store, randomCode: () => String(10000000 + n++) });
  return { store, flow };
};

test("登録の受付が閉じているときは、オーナーになれず、存在も明かさない", async () => {
  const { flow, store } = make();
  assert.equal(await flow.handle("a", "スタッフ登録"), null);
  assert.equal(await store.getStaffRole("a"), null);
});

test("受付が開いている間の最初の1人が、オーナーになり、受付は閉じる", async () => {
  const { flow, store } = make();
  store.setup = true;
  assert.match(await flow.handle("a", "スタッフ登録"), /オーナー/);
  assert.equal(await store.getStaffRole("a"), "owner");
  assert.equal(store.setup, false);
  store.setup = true; // 再び開いても、オーナーは1人だけ
  assert.equal(await flow.handle("b", "スタッフ登録"), null);
  assert.equal(await store.getStaffRole("b"), null);
});

test("招待はオーナーだけ。コードで、スタッフが追加され、コードは1回しか使えない", async () => {
  const { flow, store } = make();
  store.setup = true;
  await flow.handle("owner", "スタッフ登録");
  assert.equal(await flow.handle("x", "スタッフ招待"), null);
  const msg = await flow.handle("owner", "スタッフ招待");
  const code = msg.match(/\d{8}/)[0];
  assert.match(await flow.handle("s1", `スタッフ ${code}`), /スタッフとして登録/);
  assert.equal(await store.getStaffRole("s1"), "staff");
  assert.match(await flow.handle("s2", `スタッフ ${code}`), /違う/);
  assert.equal(await store.getStaffRole("s2"), null);
});

test("コードの総当たりは、回数で止める", async () => {
  const { flow } = make();
  for (let i = 0; i < MAX_ATTEMPTS; i++) assert.match(await flow.handle("z", "スタッフ 00000000"), /違う/);
  assert.match(await flow.handle("z", "スタッフ 00000000"), /多すぎる/);
});

test("解除: スタッフは自分を解除できる。オーナーは、解除できない", async () => {
  const { flow, store } = make();
  store.setup = true;
  await flow.handle("owner", "スタッフ登録");
  assert.equal(await flow.handle("owner", "スタッフ解除"), null);
  assert.equal(await store.getStaffRole("owner"), "owner");
  const code = (await flow.handle("owner", "スタッフ招待")).match(/\d{8}/)[0];
  await flow.handle("s", `スタッフ ${code}`);
  assert.match(await flow.handle("s", "スタッフ解除"), /解除/);
  assert.equal(await store.getStaffRole("s"), null);
});

test("関係ないメッセージは、nullを返す", async () => {
  const { flow } = make();
  assert.equal(await flow.handle("a", "こんにちは"), null);
  assert.equal(await flow.handle("a", "スタッフ"), null);
});
