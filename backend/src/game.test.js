"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { createGame } = require("./game");
const { createMemoryRepo } = require("./memory-repo");

const course = {
  meta: { roles: ["A役", "B役"], finalAnswers: ["千の釜"], radius: 50 },
  spots: [
    { name: "地点1", lat: 35.0, lng: 139.0, question: "Q1", answers: ["いち"], hints: ["h1", "h2"], roleHints: { A役: "Aだけのヒント" } },
    { name: "地点2", lat: 35.01, lng: 139.0, question: "Q2", answers: ["に"], hints: [] },
  ],
};
const make = () => createGame(createMemoryRepo(course));
const HERE = { lat: 35.0, lng: 139.0, accuracy: 10 };

test("役を選ぶまで進めない", async () => {
  const g = make();
  await assert.rejects(() => g.locate("u", HERE), { status: 409 });
  await assert.rejects(() => g.setRole("u", "存在しない役"), { status: 400 });
});

test("離れているときは問題を出さず、方位と距離だけ返す", async () => {
  const g = make();
  await g.setRole("u", "A役");
  const r = await g.locate("u", { lat: 35.002, lng: 139.0, accuracy: 10 });
  assert.equal(r.status, "far");
  assert.ok(r.distance > 100);
  assert.equal(r.question, undefined);
  await assert.rejects(() => g.answer("u", "いち"), { status: 409 });
});

test("精度が悪いときは再取得を促す", async () => {
  const g = make();
  await g.setRole("u", "A役");
  assert.equal((await g.locate("u", { ...HERE, accuracy: 80 })).status, "low_accuracy");
});

test("到着で問題が開き、役別ヒントが付く。答えは返さない", async () => {
  const g = make();
  await g.setRole("u", "A役");
  const r = await g.locate("u", HERE);
  assert.equal(r.status, "at");
  assert.equal(r.question, "Q1");
  assert.equal(r.roleHint, "Aだけのヒント");
  assert.ok(!JSON.stringify(r).includes("いち"));
});

test("正解で次へ進み、誤答では進まない。ヒントは段階的", async () => {
  const g = make();
  await g.setRole("u", "B役");
  await g.locate("u", HERE);
  assert.equal((await g.answer("u", "ちがう")).correct, false);
  assert.deepEqual((await g.hint("u")).hints, ["h1"]);
  assert.deepEqual((await g.hint("u")).hints, ["h1", "h2"]);
  const ok = await g.answer("u", "イチ");
  assert.equal(ok.correct, true);
  assert.equal(ok.index, 1);
  assert.equal(ok.unlocked, false);
});

test("通しで完走すると、引換コードが一回だけ発行される", async () => {
  const g = make();
  await g.setRole("u", "A役");
  await g.locate("u", HERE);
  await g.answer("u", "いち");
  await assert.rejects(() => g.final("u", "千の釜"), { status: 409 });
  await g.locate("u", { lat: 35.01, lng: 139.0, accuracy: 5 });
  await g.answer("u", "に");
  assert.equal((await g.final("u", "ちがう")).correct, false);
  const done = await g.final("u", "千の釜");
  assert.equal(done.correct, true);
  assert.match(done.rewardCode, /^[0-9A-F]{8}$/);
  assert.equal((await g.final("u", "千の釜")).rewardCode, done.rewardCode);
});

test("参加者ごとに進捗が分かれる", async () => {
  const g = make();
  await g.setRole("u1", "A役");
  await g.locate("u1", HERE);
  await g.answer("u1", "いち");
  assert.equal((await g.getState("u1")).index, 1);
  assert.equal((await g.getState("u2")).index, 0);
});

test("testModeが無ければ座標を返さず、有れば次のスポットの座標だけ返す", async () => {
  const g = make();
  assert.equal((await g.getState("u")).testSpot, null);
  const t = createGame(createMemoryRepo({ ...course, meta: { ...course.meta, testMode: true } }));
  const s = await t.getState("u");
  assert.deepEqual(s.testSpot, { lat: 35.0, lng: 139.0 });
  assert.ok(!JSON.stringify(s).includes("いち"));
});

async function finish(g, u) {
  await g.setRole(u, "A役");
  await g.locate(u, HERE);
  await g.answer(u, "いち");
  await g.locate(u, { lat: 35.01, lng: 139.0, accuracy: 5 });
  await g.answer(u, "に");
  return (await g.final(u, "千の釜")).rewardCode;
}

test("引換コード: 確認だけでは使用済みにならず、確定で一回だけ使用済みになる", async () => {
  const g = make();
  const code = await finish(g, "u");
  assert.equal((await g.redeem(code, false)).status, "valid");
  assert.equal((await g.redeem(code.toLowerCase(), true)).status, "redeemed");
  assert.equal((await g.redeem(code, true)).status, "used");
  assert.equal((await g.redeem(code, false)).status, "used");
});

test("引換コード: 存在しない・空のコードは無効", async () => {
  const g = make();
  assert.equal((await g.redeem("ZZZZZZZZ", true)).status, "invalid");
  assert.equal((await g.redeem("", true)).status, "invalid");
});

test("計測: 開始・到達・正解・ヒント・完走を数え、完走率を出す。個人は特定しない", async () => {
  const g = make();
  await g.stats(); // 空でも動く
  await g.setRole("u1", "A役");
  await g.setRole("u1", "B役"); // 役の選び直しは、開始に数えない
  await g.setRole("u2", "A役");
  await g.locate("u1", HERE);
  await g.locate("u1", HERE); // 同じ到着は、重ねて数えない
  await g.hint("u1");
  await g.answer("u1", "いち");
  await g.locate("u1", { lat: 35.01, lng: 139.0, accuracy: 5 });
  await g.answer("u1", "に");
  await g.final("u1", "千の釜");
  const s = await g.stats();
  assert.equal(s.started, 2);
  assert.equal(s.done, 1);
  assert.equal(s.completionRate, 50);
  assert.deepEqual(s.spots.map((x) => [x.reached, x.solved, x.hints]), [[1, 1, 1], [1, 1, 0]]);
  assert.ok(!JSON.stringify(s).includes("u1"));
});

test("計測: 集計に失敗しても、ゲームは止まらない", async () => {
  const repo = createMemoryRepo(course);
  repo.incrStat = async () => { throw new Error("boom"); };
  const g = createGame(repo);
  assert.equal((await g.setRole("u", "A役")).role, "A役");
});

test("コンテンツ: 保存すると、ゲームに反映される。不正な内容は、保存されない", async () => {
  const g = make();
  const cur = await g.getContent();
  assert.equal(cur.spots.length, 2);
  assert.equal(cur.meta.PK, undefined);
  const next = { meta: { roles: ["X役"], finalAnswers: ["ひみつ"] }, spots: [{ name: "新地点", lat: 35, lng: 139, question: "Q", answers: ["こたえ"] }] };
  assert.deepEqual(await g.setContent(next), { ok: true, spots: 1 });
  const s = await g.getState("u");
  assert.equal(s.total, 1);
  assert.deepEqual(s.roles, ["X役"]);
  await assert.rejects(() => g.setContent({ meta: {}, spots: [] }), { status: 400 });
  await assert.rejects(() => g.setContent({ ...next, spots: [{ name: "x", question: "q", lat: 1, lng: 1, answers: [] }] }), { status: 400 });
  assert.equal((await g.getState("u")).total, 1);
});
