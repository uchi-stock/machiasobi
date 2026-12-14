"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { normalizeSrc, validateSources, buildSourceStats } = require("./source");
const { createGame } = require("./game");
const { createMemoryRepo } = require("./memory-repo");

const META = { shops: [{ id: "shop-a" }], sources: [{ id: "flyer-orahoo", label: "チラシ" }] };

test("normalizeSrc: 付かない・形が合わないものは direct、未登録は other、登録ずみはそのまま", () => {
  assert.equal(normalizeSrc(undefined, META), "direct");
  assert.equal(normalizeSrc("", META), "direct");
  assert.equal(normalizeSrc("あ!?", META), "direct");
  assert.equal(normalizeSrc("A".repeat(31), META), "direct");
  assert.equal(normalizeSrc("unknown-x", META), "other");
  assert.equal(normalizeSrc("x-share", META), "x-share");
  assert.equal(normalizeSrc("qr-shop-a", META), "qr-shop-a"); // 店のIDは、qr-<id> として自動で登録ずみ
  assert.equal(normalizeSrc("flyer-orahoo", META), "flyer-orahoo");
  assert.equal(normalizeSrc("qr-shop-z", META), "other");
});

test("validateSources: 形・重複・件数を検証する", () => {
  const run = (v) => { const errs = []; validateSources(v, (ok, msg) => { if (!ok) errs.push(msg); }); return errs; };
  assert.deepEqual(run(undefined), []);
  assert.deepEqual(run([{ id: "a-1", label: "ラベル" }]), []);
  assert.ok(run([{ id: "A" }]).length);
  assert.ok(run([{ id: "a" }, { id: "a" }]).length);
  assert.ok(run(Array.from({ length: 61 }, (_, i) => ({ id: `s${i}` }))).length);
});

test("buildSourceStats: src#<id>#<種類> のキーを、経路ごとの行にまとめる", () => {
  const rows = buildSourceStats({ "src#a#started": 3, "src#a#done": 1, "src#b#view": 9, "started": 4, "src#bad id#done": 1 });
  assert.deepEqual(rows.map((r) => r.id), ["a", "b"]);
  assert.deepEqual(rows[0], { id: "a", view: 0, started: 3, done: 1, redeemed: 0, share: 0 });
});

const course = {
  meta: { roles: ["A役"], finalAnswers: ["千の釜"], radius: 50, sources: [{ id: "flyer-orahoo" }] },
  spots: [{ name: "地点1", lat: 35.0, lng: 139.0, question: "Q1", answers: ["いち"], hints: [] }],
};
const HERE = { lat: 35.0, lng: 139.0, accuracy: 10 };
const find = (stats, id) => stats.sources.find((r) => r.id === id) || {};

test("経路は、開始・完走・引換・表示・共有で、経路別に数える。初回接触だけを残す", async () => {
  const g = createGame(createMemoryRepo(course));
  await g.hit("landing", "view", "flyer-orahoo");
  await g.hit("share", "x", "x-share");
  await g.setRole("u", "A役", "flyer-orahoo");
  await g.setRole("u", "A役", "x-share"); // 2回目は、経路を上書きしない
  await g.locate("u", HERE);
  await g.answer("u", "いち");
  const code = (await g.final("u", "千の釜")).rewardCode;
  await g.redeem(code, true);
  const s = await g.stats();
  assert.deepEqual(find(s, "flyer-orahoo"), { id: "flyer-orahoo", view: 1, started: 1, done: 1, redeemed: 1, share: 0 });
  assert.equal(find(s, "x-share").share, 1);
  assert.equal(find(s, "x-share").started, 0); // 2回目の経路は、開始として数えない
});

test("経路が付かない開始は direct。未登録の経路は other にまとめる", async () => {
  const g = createGame(createMemoryRepo(course));
  await g.setRole("a", "A役");
  await g.setRole("b", "A役", "made-up-source");
  await g.setRole("c", "A役", "!!bad!!");
  const s = await g.stats();
  assert.equal(find(s, "direct").started, 2);
  assert.equal(find(s, "other").started, 1);
});
