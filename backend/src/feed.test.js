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

test("連携した参加者へ、LINEで個別に知らせる(自分・完走済み・直前に送った人には送らない)", async () => {
  const { createGame } = require("./game");
  const { createMemoryRepo } = require("./memory-repo");
  const sample = require("../content.sample.json");
  let clock = 1_000_000;
  const sent = [];
  const line = { consume: async (c) => (c === "123456" ? "Uline" : null), push: async (to, text) => sent.push([to, text]) };
  const repo = createMemoryRepo(sample);
  const g = createGame(repo, () => clock, line);
  assert.deepEqual(await g.link("b", "000000"), { linked: false, reason: "invalid" });
  assert.deepEqual(await g.link("b", "12"), { linked: false, reason: "invalid" });
  assert.deepEqual(await g.link("b", "123456"), { linked: true });
  await repo.putProgress("b", { startedAt: clock });
  await repo.putEvent({ at: clock, kind: "started", by: "a" });
  const { createFeed } = require("./feed");
  const f = createFeed({ repo, now: () => clock, load: async (u) => (await repo.getProgress(u)) || {}, line });
  await f.notify("started", "a");
  assert.equal(sent.length, 1);
  assert.equal(sent[0][0], "Uline");
  await f.notify("solved", "a"); // 3分以内は、送らない
  assert.equal(sent.length, 1);
  clock += 4 * 60 * 1000;
  await f.notify("solved", "b"); // 自分の進行は、自分には送らない
  assert.equal(sent.length, 1);
  await repo.putProgress("b", { startedAt: 1_000_000, doneAt: clock });
  await f.notify("done", "a"); // 完走済みには、送らない
  assert.equal(sent.length, 1);
  await g.unlink("b");
  assert.equal((await repo.listLinks()).length, 0);
});

test("LINEの中では、検証済みのIDで、コード無しに連携する。LINE通知が無効なら、連携しない", async () => {
  const { createGame } = require("./game");
  const { createMemoryRepo } = require("./memory-repo");
  const sample = require("../content.sample.json");
  const line = { consume: async () => null, push: async () => {} };
  const repo = createMemoryRepo(sample);
  const g = createGame(repo, () => 1_000_000, line);
  assert.deepEqual(await g.linkAuto("p1", "Uline"), { linked: true });
  assert.deepEqual(await repo.listLinks(), [{ player: "p1", lineUserId: "Uline", pushedAt: 0 }]);
  assert.deepEqual(await g.linkAuto("p2", ""), { linked: false, reason: "unavailable" });
  const off = createGame(createMemoryRepo(sample), () => 1_000_000, null);
  assert.deepEqual(await off.linkAuto("p1", "Uline"), { linked: false, reason: "unavailable" });
});

test("連携した参加者のあだ名が、進行の記録とLINE通知に付く。無ければ、だれか", async () => {
  const { createMemoryRepo } = require("./memory-repo");
  const repo = createMemoryRepo();
  const pushed = [];
  const line = { consume: async () => null, push: async (to, text) => pushed.push([to, text]), nick: async (u) => (u === "LA" ? "千" : null) };
  let t = 1_000_000;
  const f = createFeed({ repo, now: () => t, load: async () => ({}), line });
  await repo.putLink("a", { lineUserId: "LA", pushedAt: 0 });
  await repo.putLink("b", { lineUserId: "LB", pushedAt: 0 });
  await f.record("solved", "a");
  assert.deepEqual(pushed, [["LB", "千さんが、謎を解いたよ。"]]);
  const r = await f.feed("c", 1);
  assert.equal(r.events[0].nick, "千");
  t += 10 * 60 * 1000;
  await f.record("started", "b");
  assert.equal(pushed[1][1], "だれかが、旅を始めたよ。");
});

test("解いた問題の番号が、通知に付く。協力クリアも通知する", async () => {
  const { createMemoryRepo } = require("./memory-repo");
  const repo = createMemoryRepo();
  const pushed = [];
  const line = { consume: async () => null, push: async (to, text) => pushed.push([to, text]), nick: async () => "千" };
  const f = createFeed({ repo, now: () => 1_000_000, load: async () => ({}), line });
  await repo.putLink("a", { lineUserId: "LA", pushedAt: 0 });
  await repo.putLink("b", { lineUserId: "LB", pushedAt: 0 });
  await f.record("solved", "a", 3);
  assert.deepEqual(pushed, [["LB", "千さんが、3問目の謎を解いたよ。"]]);
  assert.equal((await f.feed("c", 1)).events[0].spot, 3);
});

test("連携時に、表示名の1文字目から、あだ名を作る。使えない文字なら、旅人。表示名は渡さない", async () => {
  const { createMemoryRepo } = require("./memory-repo");
  const saved = [];
  const line = { consume: async () => null, push: async () => {}, nick: async () => null, ensureNick: async (u, n) => saved.push([u, n]) };
  const f = createFeed({ repo: createMemoryRepo(), now: () => 1, load: async () => ({}), line });
  await f.linkAuto("p1", "L1", "千尋");
  await f.linkAuto("p2", "L2", "😀smile");
  await f.linkAuto("p3", "L3", "");
  assert.deepEqual(saved, [["L1", "千"], ["L2", "旅人"]]);
});

test("1人へのLINE通知は、1日5通まで。翌日に戻る(#351)", async () => {
  const { createMemoryRepo } = require("./memory-repo");
  const repo = createMemoryRepo();
  const pushed = [];
  const line = { consume: async () => null, push: async (to, text) => pushed.push([to, text]) };
  let t = Date.UTC(2026, 11, 20, 0, 0, 0); // 日本時間の午前9時
  const f = createFeed({ repo, now: () => t, load: async () => ({}), line });
  await repo.putLink("a", { lineUserId: "LA", pushedAt: 0 });
  await repo.putLink("b", { lineUserId: "LB", pushedAt: 0 });
  const sentToB = () => pushed.filter(([to]) => to === "LB").length;
  for (let i = 0; i < 5; i++) {
    await f.record("solved", "a");
    t += 4 * 60 * 1000; // 3分の間隔は、守る
  }
  assert.equal(sentToB(), 5);
  await f.record("solved", "a"); // 6通目は、送らない
  assert.equal(sentToB(), 5);
  t = Date.UTC(2026, 11, 20, 15, 30, 0); // 日本時間の翌日の0時30分
  await f.record("solved", "a");
  assert.equal(sentToB(), 6);
});

test("連携コードの試行は、1日5回まで。翌日に戻る(#480)", async () => {
  const { createMemoryRepo } = require("./memory-repo");
  const repo = createMemoryRepo();
  const line = { consume: async () => null, push: async () => {} };
  let t = Date.UTC(2026, 11, 20, 0, 0, 0);
  const f = createFeed({ repo, now: () => t, load: async () => ({}), line });
  for (let i = 0; i < 5; i++) assert.deepEqual(await f.link("p", "000000"), { linked: false, reason: "invalid" });
  assert.deepEqual(await f.link("p", "000000"), { linked: false, reason: "limited" });
  t = Date.UTC(2026, 11, 20, 15, 30, 0); // 日本時間の翌日
  assert.deepEqual(await f.link("p", "000000"), { linked: false, reason: "invalid" });
});
