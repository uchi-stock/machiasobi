"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createLifecycle } = require("./lifecycle");

// 保持期間とイベント期間。個人情報の方針(終了から30日)と、開始前・終了後の扱いを確かめる
const DAY = 86400;
const setup = (cache, t = Date.parse("2026-12-17T12:00:00+09:00")) => {
  const saved = [];
  const baseRepo = {
    putProgress: async (userId, p, expiresAt) => saved.push(["progress", userId, expiresAt]),
    putReward: async (code, data) => saved.push(["reward", code, data.expiresAt]),
    putClientError: async (item) => saved.push(["error", item.id, item.expiresAt]),
  };
  return { saved, t, ...createLifecycle({ baseRepo, now: () => t, getCache: () => cache }) };
};

test("保持期間は、コースの終了から30日。終了日が無ければ、最後の操作から60日", async () => {
  const closesAt = "2027-08-08T18:00:00+09:00";
  const withClose = setup({ value: { meta: { schedule: { closesAt } } } });
  await withClose.repo.putProgress("u", {});
  assert.equal(withClose.saved[0][2], Math.floor(Date.parse(closesAt) / 1000) + 30 * DAY);
  const noClose = setup(null);
  await noClose.repo.putReward("code", {});
  assert.equal(noClose.saved[0][2], Math.floor(noClose.t / 1000) + 60 * DAY);
});

test("クライアントのエラー報告は、14日で消える期限が付く", async () => {
  const s = setup(null);
  await s.repo.putClientError({ id: "abc" });
  assert.equal(s.saved[0][2], Math.floor(s.t / 1000) + 14 * DAY);
});

test("イベントの期間は、開始前・開催中・終了後を分ける。テストモードでは見ない", () => {
  const s = setup(null);
  const c = { meta: { schedule: { opensAt: "2026-12-17T09:00:00+09:00", closesAt: "2026-12-17T18:00:00+09:00" } } };
  assert.equal(s.eventOf(c).status, "open");
  const before = { meta: { schedule: { opensAt: "2026-12-18T09:00:00+09:00" } } };
  assert.equal(s.eventOf(before).status, "before");
  assert.throws(() => s.requireOpen(before), { status: 409 });
  const closed = { meta: { schedule: { closesAt: "2026-12-17T12:00:00+09:00" } } }; // 終了の時刻ちょうどは、終了
  assert.equal(s.eventOf(closed).status, "closed");
  assert.throws(() => s.requireOpen(closed), { status: 409 });
  assert.equal(s.eventOf({ meta: { testMode: true, schedule: closed.meta.schedule } }).status, "open");
  assert.deepEqual(s.eventOf({ meta: {} }), { status: "open", opensAt: null, closesAt: null });
});
