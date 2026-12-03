"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { createFeed, SIX_HOURS_MS } = require("./feed");
const { createMemoryRepo } = require("./memory-repo");

function setup(progress) {
  let clock = 10_000_000_000;
  const repo = createMemoryRepo({ meta: { roles: ["a"] }, spots: [] });
  const feed = createFeed({ repo, now: () => clock, load: async (u) => progress[u] || {} });
  return { repo, feed, tick: (ms) => { clock += ms; }, now: () => clock };
}

test("他の参加者の進行は、遊んでいる人へ届く。自分の進行は、届かない", async () => {
  const { feed, tick, now } = setup({ me: { role: "a", startedAt: 10_000_000_000 }, other: { role: "a", startedAt: 10_000_000_000 } });
  const first = await feed.feed("me", undefined); // 最初の確認は、時刻だけ
  assert.deepEqual(first.events, []);
  tick(1000);
  await feed.stat("solved#001", "other");
  await feed.stat("solved#001", "me");
  await feed.stat("hint#001", "other"); // 知らせない種類
  const r = await feed.feed("me", first.now);
  assert.deepEqual(r.events.map((e) => e.kind), ["solved"]);
  assert.equal(r.now, now());
});

test("最後まで終わった人には、送らない", async () => {
  const { feed, tick } = setup({ me: { role: "a", startedAt: 10_000_000_000, doneAt: "x" } });
  tick(1000);
  await feed.stat("started", "other");
  const r = await feed.feed("me", 1);
  assert.deepEqual(r.events, []);
});

test("始めてから6時間以上たった人には、送らない", async () => {
  const { feed, tick } = setup({ me: { role: "a", startedAt: 10_000_000_000 } });
  await feed.stat("started", "other");
  tick(SIX_HOURS_MS - 1);
  assert.equal((await feed.feed("me", 10_000_000_000 - 1)).events.length, 1); // 6時間の手前は、届く
  tick(1);
  assert.deepEqual((await feed.feed("me", 10_000_000_000 - 1)).events, []); // 6時間で、止まる
});

test("始めていない人にも届く。計測の失敗は、ゲームを止めない", async () => {
  const { repo, feed, tick } = setup({});
  await feed.stat("done", "other");
  tick(5);
  assert.equal((await feed.feed("newcomer", 10_000_000_000 - 1)).events[0].kind, "done");
  repo.incrStat = async () => { throw new Error("x"); };
  await assert.doesNotReject(feed.stat("started", "z"));
});
