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

test("簡易表示のあいだは、距離を返さず、方向と強さの段階だけ返す(#379)", async () => {
  const simpleCourse = { ...course, meta: { ...course.meta, radarSimpleUntil: 1 } };
  const g = createGame(createMemoryRepo(simpleCourse));
  await g.setRole("u", "A役");
  const far = await g.locate("u", { lat: 35.01, lng: 139.0, accuracy: 10 }); // 約1.1km先
  assert.equal(far.status, "far");
  assert.equal(far.distance, undefined);
  assert.equal(far.strength, 1);
  assert.equal(typeof far.bearing, "number");
  const near = await g.locate("u", { lat: 35.001, lng: 139.0, accuracy: 10 }); // 約110m先
  assert.equal(near.distance, undefined);
  assert.equal(near.strength, 3);
  // シェアで解放済みなら、簡易表示の期間でも距離を返す
  const full = await g.locate("u", { lat: 35.001, lng: 139.0, accuracy: 10 }, true);
  assert.ok(full.distance > 100);
  assert.equal(full.strength, undefined);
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

// 店の中などで位置がずれても、着いたあとは、問題を開いたままにする(#601)
const FAR = { lat: 35.005, lng: 139.0, accuracy: 10 }; // 地点1から約550m
const ROUGH = { ...HERE, accuracy: 80 };

test("着いたあとは、範囲の外・精度の低い位置を受けても、問題と開いたヒントを返す。到着は数え直さない(#601)", async () => {
  const g = make();
  await g.setRole("u", "A役");
  await g.locate("u", HERE);
  await g.hint("u");
  const at = await g.locate("u", HERE);
  assert.deepEqual(at.hints, ["h1"]);
  assert.deepEqual(await g.locate("u", FAR), at);
  assert.deepEqual(await g.locate("u", ROUGH), at);
  assert.equal((await g.stats()).spots[0].reached, 1);
});

test("次の問題へ進むと、前の問題は消え、位置の判定に戻る(#601)", async () => {
  const g = make();
  await g.setRole("u", "A役");
  await g.locate("u", HERE);
  await g.locate("u", FAR);
  assert.equal((await g.answer("u", "いち")).correct, true);
  const far = await g.locate("u", HERE); // 地点2からは、遠い
  assert.equal(far.status, "far");
  assert.equal(far.question, undefined);
  assert.equal((await g.locate("u", ROUGH)).status, "low_accuracy");
  assert.equal((await g.locate("u", { lat: 35.01, lng: 139.0, accuracy: 10 })).question, "Q2");
});

test("着いたあとでも、不正な位置は断る(#601)", async () => {
  const g = make();
  await g.setRole("u", "A役");
  await g.locate("u", HERE);
  await assert.rejects(() => g.locate("u", { lat: "x", lng: 139 }), { status: 400 });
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

test("やり直し: テストモードで、最後まで終わった人だけ、最初の状態へ戻れる。引換コードは、残る", async () => {
  const t = createGame(createMemoryRepo({ ...course, meta: { ...course.meta, testMode: true } }));
  assert.equal((await t.getState("u")).testMode, true);
  await assert.rejects(() => t.restart("u"), { status: 409 }); // まだ終わっていない
  await t.setRole("u", "A役");
  await t.locate("u", HERE);
  await t.answer("u", "いち");
  await t.locate("u", { lat: 35.01, lng: 139.0, accuracy: 5 });
  await t.answer("u", "に");
  const done = await t.final("u", "千の釜");
  const s = await t.restart("u");
  assert.equal(s.index, 0);
  assert.equal(s.done, false);
  assert.equal(s.rewardCode, null);
  assert.equal(s.role, null);
  assert.match(done.rewardCode, /^[0-9A-F]{8}$/); // 発行済みの引換コード(窓口の確認用)は、別に残る
});

test("やり直し: テストモードでなければ、受け付けない", async () => {
  const g = make();
  assert.equal((await g.getState("u")).testMode, false);
  await assert.rejects(() => g.restart("u"), { status: 403 });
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

const actionCourse = {
  meta: { roles: ["A役"], finalAnswers: ["千の釜"] },
  spots: [
    { name: "振る地点", lat: 35, lng: 139, question: "スマホを3回振ろう", image: "img/a.svg", imageAlt: "絵", action: { type: "shake", count: 3, prompt: "振る" } },
    { name: "静かな地点", lat: 35, lng: 139, question: "5秒じっと", action: { type: "still", seconds: 5 } },
  ],
};

test("動作: 経過時間が足りないと進めず、足りれば進む。答えや時間は返さない", async () => {
  const clock = { t: 1_000_000 };
  const g = createGame(createMemoryRepo(actionCourse), () => clock.t);
  await g.setRole("u", "A役");
  const at = await g.locate("u", { lat: 35, lng: 139, accuracy: 5 });
  assert.equal(at.image, "img/a.svg");
  assert.equal(at.imageAlt, "絵");
  assert.deepEqual(at.action, { type: "shake", count: 3, seconds: null, players: null, prompt: "振る" });
  assert.ok(!JSON.stringify(at).includes("needMs"));
  assert.deepEqual(await g.action("u", "done"), { correct: false, wait: true }); // startなし
  await g.action("u", "start");
  clock.t += 200;
  assert.equal((await g.action("u", "done")).wait, true); // 早すぎる
  clock.t += 2000;
  const ok = await g.action("u", "done");
  assert.equal(ok.correct, true);
  assert.equal(ok.index, 1);
});

test("動作: じっとする秒数が足りないと進めない。動作の無いスポット・不正なphaseは拒否", async () => {
  const clock = { t: 1_000_000 };
  const g = createGame(createMemoryRepo(actionCourse), () => clock.t);
  await g.setRole("u", "A役");
  await g.locate("u", { lat: 35, lng: 139, accuracy: 5 });
  await g.action("u", "start"); clock.t += 3000; await g.action("u", "done");
  await g.locate("u", { lat: 35, lng: 139, accuracy: 5 });
  await g.action("u", "start");
  clock.t += 2000;
  assert.equal((await g.action("u", "done")).wait, true);
  clock.t += 3000;
  assert.equal((await g.action("u", "done")).correct, true);
  await assert.rejects(() => g.action("u", "bad"), { status: 409 }); // 全問終了後は、まだ着いていない扱い
  const plain = make();
  await plain.setRole("p", "A役");
  await plain.locate("p", HERE);
  await assert.rejects(() => plain.action("p", "start"), { status: 409 });
});

test("ソロの救済: ヒントを使い切ると、ほかの役の手がかりが出る。使い切るまでは出ない", async () => {
  const roleHints = { A役: "Aの手がかり", B役: "Bの手がかり", C役: "Cの手がかり" };
  const c2 = { meta: { roles: ["A役", "B役", "C役"], finalAnswers: ["x"] }, spots: [
    { name: "s1", lat: 35, lng: 139, question: "q", answers: ["a"], hints: ["h1", "h2"], roleHints },
    { name: "s2", lat: 35, lng: 139, question: "q", answers: ["a"], roleHints },
  ] };
  const g = createGame(createMemoryRepo(c2));
  await g.setRole("u", "A役");
  await g.locate("u", { lat: 35, lng: 139, accuracy: 5 });
  const r1 = await g.hint("u");
  assert.equal(r1.more, true);
  assert.deepEqual(r1.others, []); // まだ、使い切っていない
  const r2 = await g.hint("u");
  assert.equal(r2.more, false);
  assert.deepEqual(r2.others.map((o) => o.role), ["B役", "C役"]); // 自分の役は、含めない
  await g.answer("u", "a");
  await g.locate("u", { lat: 35, lng: 139, accuracy: 5 });
  const r3 = await g.hint("u"); // ヒントが無いスポットは、すぐに救済が出る
  assert.equal(r3.hints.length, 0);
  assert.equal(r3.others.length, 2);
  assert.equal((await g.stats()).spots[0].rescued, 1);
});

test("店主の一言: 店のidで返し、来店を数える。無い店は404", async () => {
  const c3 = { ...course, meta: { ...course.meta, shops: [{ id: "pan", name: "パン屋", line: "いらっしゃい。朝は焼きたてだよ。" }] } };
  const g = createGame(createMemoryRepo(c3));
  assert.deepEqual(await g.shop("pan"), { name: "パン屋", line: "いらっしゃい。朝は焼きたてだよ。" });
  await g.shop("pan");
  await assert.rejects(() => g.shop("none"), { status: 404 });
  assert.deepEqual((await g.stats()).shops, [{ id: "pan", name: "パン屋", visits: 2 }]);
});

test("1問ずつの編集: 追加・更新・並べ替え・削除ができ、不正な内容は保存されない", async () => {
  const g = make();
  const spot = { name: "新地点", lat: 35.1, lng: 139.1, question: "新問題", answers: ["こたえ"] };
  assert.equal((await g.upsertSpot(null, spot)).spots, 3);
  assert.equal((await g.getContent()).spots[2].name, "新地点");
  await g.upsertSpot(2, { ...spot, name: "直した地点" });
  assert.equal((await g.getContent()).spots[2].name, "直した地点");
  await g.moveSpot(2, "up");
  assert.deepEqual((await g.getContent()).spots.map((s) => s.name), ["地点1", "直した地点", "地点2"]);
  await assert.rejects(() => g.moveSpot(0, "up"), { status: 400 });
  await assert.rejects(() => g.upsertSpot(null, { name: "x", question: "q", lat: 1, lng: 1, answers: [] }), { status: 400 });
  await assert.rejects(() => g.upsertSpot(9, spot), { status: 400 });
  await g.deleteSpot(1);
  assert.deepEqual((await g.getContent()).spots.map((s) => s.name), ["地点1", "地点2"]);
  assert.equal((await g.getContent()).spots.length, 2);
});

test("1問ずつの編集: 最後の1問は削除できない。全体の設定は、知らない項目を残して更新できる", async () => {
  const one = { meta: { roles: ["A役"], finalAnswers: ["x"], custom: 1 }, spots: [{ name: "s", lat: 1, lng: 1, question: "q", answers: ["a"] }] };
  const g = createGame(createMemoryRepo(one));
  await assert.rejects(() => g.deleteSpot(0), { status: 400 });
  await g.updateMeta({ finalAnswers: ["ひみつ"], testMode: true });
  const m = (await g.getContent()).meta;
  assert.deepEqual(m.finalAnswers, ["ひみつ"]);
  assert.equal(m.testMode, true);
  assert.equal(m.custom, 1);
  await assert.rejects(() => g.updateMeta({ roles: [] }), { status: 400 });
});

test("計測の拡充: 所要時間の中央値・時間帯・引換率・体験後の質問を、個人を特定せずに数える", async () => {
  const clock = { t: Date.parse("2026-12-01T03:00:00Z") }; // 日本時間12時
  const g = createGame(createMemoryRepo(course), () => clock.t);
  const finish = async (u, mins) => {
    await g.setRole(u, "A役");
    clock.t += mins * 60000;
    await g.locate(u, HERE); await g.answer(u, "いち");
    await g.locate(u, { lat: 35.01, lng: 139.0, accuracy: 5 }); await g.answer(u, "に");
    return (await g.final(u, "千の釜")).rewardCode;
  };
  const c1 = await finish("u1", 12); // 10〜14分: 中心12.5
  const c2 = await finish("u2", 14);
  await finish("u3", 31); // 30〜34分
  await g.setRole("u4", "A役"); // 開始のみ
  await g.redeem(c1, true);
  await g.survey("u1", { again: true, learned: false });
  await g.survey("u1", { again: false, learned: true }); // 2回目は、数えない
  await assert.rejects(() => g.survey("u4", { again: true }), { status: 409 }); // 完走前は、答えられない
  const s = await g.stats();
  assert.equal(s.started, 4);
  assert.equal(s.done, 3);
  assert.equal(s.durationCount, 3);
  assert.equal(s.durationMedianMin, 12.5); // 3件の中央(2件目)は、10〜14分の区間
  assert.deepEqual(s.hours.map((h) => h.hour).includes(12), true);
  assert.equal(s.redeemed, 1);
  assert.equal(s.redemptionRate, 33);
  assert.deepEqual(s.survey, { again: { yes: 1, no: 0 }, learned: { yes: 0, no: 1 } });
  assert.ok(!JSON.stringify(s).includes("u1") && c2);
});

const coopCourse = {
  meta: { roles: ["A役"], finalAnswers: ["x"] },
  spots: [
    { name: "協力の地点", lat: 35, lng: 139, question: "二人で、同時に振ろう", hints: ["せーの、で。"], action: { type: "shake", count: 2, players: 2, prompt: "二人で振る" } },
    { name: "次の地点", lat: 35, lng: 139, question: "q", answers: ["a"] },
  ],
};
const HERE2 = { lat: 35, lng: 139, accuracy: 5 };
async function arrive(g, u) { await g.setRole(u, "A役"); await g.locate(u, HERE2); }

test("任意の3問: 決まった選択肢だけを、項目ごとに数える。組み合わせは保存せず、1人1回(#410)", async () => {
  const g = createGame(createMemoryRepo(course));
  for (const u of ["p1", "p2", "p3"]) await finish(g, u);
  await g.survey("p1", { again: true, companion: "family", area: "near", purpose: "festival" });
  await g.survey("p1", { companion: "alone" }); // 2回目は、数えない
  await g.survey("p2", { companion: "family", area: "ほか", purpose: "<script>" }); // 選択肢にない値は、数えない
  await g.survey("p3", {}); // 答えなくても、答え終わりにできる
  const s = await g.stats();
  assert.deepEqual(s.profile.companion, { alone: 0, family: 2, friends: 0, other: 0 });
  assert.deepEqual(s.profile.area, { near: 1, city: 0, outside: 0 });
  assert.deepEqual(s.profile.purpose, { festival: 1, puzzle: 0, shop: 0, other: 0 });
  const json = JSON.stringify(s);
  assert.ok(!json.includes("p1") && !json.includes("<script>")); // 個人も、変な値も、集計に出ない
});

test("協力: 合言葉でペアになり、同時に振ると、二人とも先へ進める。同時でなければ、進まない", async () => {
  const clock = { t: 1_000_000 };
  const g = createGame(createMemoryRepo(coopCourse), () => clock.t);
  await arrive(g, "a"); await arrive(g, "b"); await arrive(g, "c");
  const at = await g.locate("a", HERE2);
  assert.equal(at.action.players, 2); // 人数は、クライアントへ返す
  const room = await g.coopOpen("a");
  assert.match(room.code, /^\d{4}$/);
  assert.deepEqual([room.members, room.need, room.rounds, room.count], [1, 2, 0, 2]);
  assert.ok(!JSON.stringify(room).includes('"a"')); // 参加者のIDは、返さない
  assert.equal((await g.coopJoin("b", room.code)).members, 2);
  await assert.rejects(() => g.coopJoin("c", room.code), { status: 409 }); // 満員
  await assert.rejects(() => g.coopJoin("b", "9999"), { status: 410 }); // 存在しない合言葉
  // 同時でない（3秒あく）→ 成功にならない
  await g.coopPulse("a"); clock.t += 3000; assert.equal((await g.coopPulse("b")).rounds, 0);
  // 2秒以内にそろう → 1回成功
  clock.t += 500; assert.equal((await g.coopPulse("a")).rounds, 1);
  // 1回成功の直後は、合図が空になり、片方だけが振り続けても、進まない
  assert.equal((await g.coopPulse("a")).rounds, 1);
  assert.equal((await g.coopFinish("a")).wait, true); // まだ、終わっていない
  clock.t += 500; assert.equal((await g.coopPulse("b")).rounds, 2);
  assert.equal((await g.coopState("a")).done, true);
  const fa = await g.coopFinish("a"), fb = await g.coopFinish("b");
  assert.equal(fa.correct, true); assert.equal(fb.correct, true);
  assert.equal(fa.index, 1);
  await assert.rejects(() => g.coopFinish("c"), { status: 409 }); // 部屋に入っていない人は、進めない
});

test("協力: そのスポットに着いていない人・協力でないスポット・別のスポットの合言葉は、拒否する", async () => {
  const g = createGame(createMemoryRepo(coopCourse), () => 1_000_000);
  await g.setRole("far", "A役"); // 着いていない
  await assert.rejects(() => g.coopOpen("far"), { status: 409 });
  const plainCourse = { meta: coopCourse.meta, spots: [{ name: "s", lat: 35, lng: 139, question: "q", answers: ["a"] }] };
  const g2 = createGame(createMemoryRepo(plainCourse), () => 1_000_000);
  await arrive(g2, "p");
  await assert.rejects(() => g2.coopOpen("p"), { status: 409 });
});

test("協力: 仲間がいないときは、ヒントを使い切り、1分待つと、一人で進める", async () => {
  const clock = { t: 1_000_000 };
  const g = createGame(createMemoryRepo(coopCourse), () => clock.t);
  await arrive(g, "a");
  const room = await g.coopOpen("a");
  await assert.rejects(() => g.coopSolo("a"), { status: 409 }); // ヒントが、まだ
  await g.hint("a");
  await assert.rejects(() => g.coopSolo("a"), { status: 409 }); // 1分、まだ
  clock.t += 61000;
  assert.equal((await g.coopSolo("a")).need, 1);
  assert.equal((await g.coopPulse("a")).rounds, 1);
  assert.equal((await g.coopPulse("a")).rounds, 2);
  assert.equal((await g.coopFinish("a")).correct, true);
  assert.equal((await g.stats()).spots[0].rescued, 1);
  assert.ok(room.code);
});

test("協力: 期限が切れた部屋は、使えない", async () => {
  const clock = { t: 1_000_000 };
  const g = createGame(createMemoryRepo(coopCourse), () => clock.t);
  await arrive(g, "a");
  await g.coopOpen("a");
  clock.t += 11 * 60 * 1000;
  await assert.rejects(() => g.coopState("a"), { status: 410 });
});

test("画面の文言は、未設定なら標準、設定すればその文言になる", async () => {
  const g = make();
  const s0 = await g.getState("u1");
  assert.equal(s0.texts.finalQuestion, "この街の名前は何から生まれた？");
  const g2 = createGame(createMemoryRepo({ ...course, meta: { ...course.meta, texts: { finalQuestion: "新しい問い", doneTitle: "  " } } }));
  const s1 = await g2.getState("u2");
  assert.equal(s1.texts.finalQuestion, "新しい問い");
  assert.equal(s1.texts.doneTitle, "千の釜に水が戻った"); // 空白だけは、標準に戻す
});

test("文言は、保存の前に検証する(200文字まで)", async () => {
  const g = make();
  await g.updateMeta({ texts: { finalQuestion: "ok" } });
  await assert.rejects(() => g.updateMeta({ texts: { finalQuestion: "あ".repeat(201) } }), { status: 400 });
});

test("運営用の参加者一覧は、進んだ順に並び、答えや引換コードを含まない", async () => {
  const g = make();
  await g.setRole("userAAAAAA1", "A役");
  await g.setRole("userBBBBBB2", "B役");
  await g.locate("userBBBBBB2", HERE);
  await g.answer("userBBBBBB2", "いち");
  const r = await g.players();
  assert.equal(r.count, 2);
  assert.equal(r.players[0].index, 1); // 進んだ人が先
  assert.equal(r.players[0].id, "userBB");
  assert.equal(r.players[0].total, 2);
  const s = JSON.stringify(r);
  assert.ok(!s.includes("いち") && !/rewardCode|userBBBBBB2/.test(s));
});

// おとな・こどもの区分(#179)
const groupCourse = {
  meta: {
    roles: ["A役"],
    finalAnswers: ["きょうつう"],
    radius: 50,
    texts: { finalQuestion: "共通の問い" },
    variants: { child: { finalAnswers: ["こども"], texts: { finalQuestion: "こどもの問い" } }, adult: { finalAnswers: ["おとな"] } },
  },
  spots: [
    {
      name: "地点1", lat: 35.0, lng: 139.0, question: "共通Q", answers: ["共通A"], hints: ["共通ヒント"],
      variants: { child: { question: "こどもQ", answers: ["こどもA"], hints: ["こどもヒント"] }, adult: { question: "おとなQ" } },
    },
    { name: "地点2", lat: 35.01, lng: 139.0, question: "Q2", intro: "i", action: { type: "shake", count: 2, players: 2 } },
  ],
};
const makeGroup = () => createGame(createMemoryRepo(groupCourse));

test("区分: おとな・こども以外は、選べない。選ぶと、状態に出る。進めたあとは、変えられない", async () => {
  const g = makeGroup();
  await assert.rejects(() => g.setGroup("u1", "teen"), { status: 400 });
  assert.equal((await g.setGroup("u1", "child")).group, "child");
  assert.equal((await g.setGroup("u1", "adult")).group, "adult"); // 進める前は、選び直せる
  await g.setRole("u1", "A役");
  await g.locate("u1", HERE);
  await g.answer("u1", "おとなQ"); // 誤答でも、進んではいない
  await g.answer("u1", "共通A");
  await assert.rejects(() => g.setGroup("u1", "child"), { status: 409 });
});

test("区分: 問題・答え・ヒントが、区分ごとに差し替わる。未選択は、共通のまま", async () => {
  const g = makeGroup();
  await g.setGroup("kid", "child");
  await g.setRole("kid", "A役");
  const at = await g.locate("kid", HERE);
  assert.equal(at.question, "こどもQ");
  assert.deepEqual(at.hints, []);
  assert.equal((await g.answer("kid", "共通A")).correct, false); // 共通の答えは、こども向けの答えに置き換わる
  assert.equal((await g.answer("kid", "こどもA")).correct, true);
  // おとな: 問題だけ差し替え。答えは、共通
  await g.setGroup("adult1", "adult");
  await g.setRole("adult1", "A役");
  assert.equal((await g.locate("adult1", HERE)).question, "おとなQ");
  assert.equal((await g.answer("adult1", "共通A")).correct, true);
  // 未選択(現行の画面)
  await g.setRole("old", "A役");
  assert.equal((await g.locate("old", HERE)).question, "共通Q");
});

test("区分: 最後の合言葉と文言も、区分ごとに分かれる", async () => {
  const g = makeGroup();
  assert.equal((await g.getState("none")).texts.finalQuestion, "共通の問い");
  const kid = await g.setGroup("kid", "child");
  assert.equal(kid.texts.finalQuestion, "こどもの問い");
  const adult = await g.setGroup("ad", "adult");
  assert.equal(adult.texts.finalQuestion, "共通の問い"); // おとなは、文言の差し替えが無いので共通
});

test("区分: 協力の出題は、こどもだけ。おとなは、同じ動作を一人で行う", async () => {
  const g = makeGroup();
  const finishFirst = async (id) => {
    await g.setRole(id, "A役");
    await g.locate(id, HERE);
    await g.answer(id, id === "kid" ? "こどもA" : "共通A");
    return g.locate(id, { lat: 35.01, lng: 139.0, accuracy: 10 });
  };
  await g.setGroup("kid", "child");
  assert.equal((await finishFirst("kid")).action.players, 2);
  await g.setGroup("ad", "adult");
  const at = await finishFirst("ad");
  assert.equal(at.action.players, null); // 協力ではない
  assert.equal(at.action.count, 2);
  await assert.rejects(() => g.coopOpen("ad"), { status: 409 }); // 協力の部屋は、開けない
});

test("区分: 集計に、区分ごとの開始数が出る。差し替えの形は、保存前に検証する", async () => {
  const g = makeGroup();
  await g.setGroup("a", "adult");
  await g.setGroup("b", "child");
  await g.setGroup("b", "child"); // 選び直しは、数え直さない
  assert.deepEqual((await g.stats()).groups, { adult: 1, child: 1 });
  const bad = (variants) => ({ meta: { ...groupCourse.meta }, spots: [{ ...groupCourse.spots[0], variants }] });
  await assert.rejects(() => g.setContent(bad({ teen: { question: "x" } })), { status: 400 });
  await assert.rejects(() => g.setContent(bad({ child: { answers: [] } })), { status: 400 });
  await assert.rejects(() => g.setContent({ meta: { ...groupCourse.meta, variants: { child: { finalAnswers: [] } } }, spots: groupCourse.spots }), { status: 400 });
});

// イベント期間(meta.schedule)と、保持期間(expiresAt)
const sched = (schedule, extra = {}) => ({ ...course, meta: { ...course.meta, schedule, ...extra } });
const at = (iso) => () => Date.parse(iso);

test("期間の前と後は、操作を止める。状態の取得はできる", async () => {
  const sc = { opensAt: "2026-12-20T09:00:00+09:00", closesAt: "2026-12-21T09:00:00+09:00" };
  const before = createGame(createMemoryRepo(sched(sc)), at("2026-12-19T00:00:00+09:00"));
  await assert.rejects(() => before.setRole("u", "A役"), { status: 409 });
  assert.equal((await before.getState("u")).event.status, "before");
  const open = createGame(createMemoryRepo(sched(sc)), at("2026-12-20T12:00:00+09:00"));
  assert.equal((await open.setRole("u", "A役")).event.status, "open");
  const closed = createGame(createMemoryRepo(sched(sc)), at("2026-12-21T09:00:00+09:00"));
  await assert.rejects(() => closed.locate("u", HERE), { status: 409 });
});

test("テストモードは、期間を見ない", async () => {
  const g = createGame(createMemoryRepo(sched({ closesAt: "2020-01-01T00:00:00+09:00" }, { testMode: true })), at("2026-12-20T00:00:00+09:00"));
  assert.equal((await g.setRole("u", "A役")).event.status, "open");
});

test("進捗の保持期限は、終了日の30日後。終了日が無ければ60日後", async () => {
  const seen = [];
  const mk = (schedule) => {
    const repo = createMemoryRepo(sched(schedule));
    const put = repo.putProgress;
    repo.putProgress = (id, p, exp) => (seen.push(exp), put(id, p, exp));
    return createGame(repo, at("2026-12-20T00:00:00Z"));
  };
  await mk({ closesAt: "2026-12-31T00:00:00Z" }).setRole("u", "A役");
  await mk(undefined).setRole("u", "A役");
  assert.equal(seen[0], Date.parse("2026-12-31T00:00:00Z") / 1000 + 30 * 86400);
  assert.equal(seen[1], Date.parse("2026-12-20T00:00:00Z") / 1000 + 60 * 86400);
});

// クライアントのエラーの報告(#110)
test("エラーの報告: 種類を検査し、トークンのような長い文字列は伏せ、端末は系統だけ保存する", async () => {
  const g = make();
  await assert.rejects(() => g.reportClientError({ kind: "x", message: "m" }, ""), { status: 400 });
  await assert.rejects(() => g.reportClientError({ kind: "api", message: "  " }, ""), { status: 400 });
  const ua = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Line/14.0.0 Safari/604.1";
  await g.reportClientError({ kind: "exception", message: "失敗 Bearer abcdefghijklmnopqrstuvwxyz0123456789 token", where: "play" }, ua);
  const { errors } = await g.listClientErrors();
  assert.equal(errors.length, 1);
  assert.equal(errors[0].device, "iOS/LINE");
  assert.ok(!errors[0].message.includes("abcdefghijklmnopqrstuvwxyz0123456789"));
  assert.equal(errors[0].where, "play");
});

test("エラーの報告: 1日の上限を超えたら、保存せずに、受け取ったことにする", async () => {
  const g = make();
  for (let i = 0; i < 100; i++) await g.reportClientError({ kind: "api", message: "m" + i }, "");
  const over = await g.reportClientError({ kind: "api", message: "超過" }, "");
  assert.equal(over.dropped, true);
  assert.equal((await g.listClientErrors()).errors.length, 50); // 一覧は、直近50件まで
});

// 雨天コース(meta.rain): 屋内のスポットだけを案内する
const rainCourse = (rain) => ({
  meta: { ...course.meta, rain },
  spots: [
    { ...course.spots[0], indoor: false },
    { ...course.spots[1], name: "屋内の地点", lat: 35.0, lng: 139.0, indoor: true },
  ],
});

test("雨天コースでは、屋内のスポットだけを案内し、集計は、元の番号で数える", async () => {
  const repo = createMemoryRepo(rainCourse(true));
  const g = createGame(repo);
  const s = await g.setRole("u", "A役");
  assert.equal(s.total, 1);
  assert.equal(s.rain, true);
  await g.locate("u", HERE);
  await g.answer("u", "に");
  const stats = await g.stats();
  assert.equal(stats.spots.length, 2); // 集計は、全スポット
  assert.equal(stats.spots[1].solved, 1);
  assert.equal(stats.spots[0].solved, 0);
});

test("雨天でなければ、全スポットを案内する。編集用の内容は、常に全スポット", async () => {
  const g = createGame(createMemoryRepo(rainCourse(false)));
  assert.equal((await g.setRole("u", "A役")).total, 2);
  const rainy = createGame(createMemoryRepo(rainCourse(true)));
  assert.equal((await rainy.getContent()).spots.length, 2);
});

// レーダーの見た目(meta.radarSimpleUntil): 序盤は、方向と強さだけ
test("radarSimpleUntilは、状態に出る。未設定は0(最初から現行の見た目)", async () => {
  const plain = createGame(createMemoryRepo(course));
  assert.equal((await plain.setRole("u", "A役")).radarSimpleUntil, 0);
  const g = createGame(createMemoryRepo({ ...course, meta: { ...course.meta, radarSimpleUntil: 2 } }));
  assert.equal((await g.setRole("u", "A役")).radarSimpleUntil, 2);
});

test("radarSimpleUntilは、0〜20の整数だけを保存できる", () => {
  const { validate } = require("./content");
  const ok = (v) => validate({ meta: { ...course.meta, radarSimpleUntil: v }, spots: course.spots });
  assert.doesNotThrow(() => ok(3));
  assert.throws(() => ok(-1), /radarSimpleUntil/);
  assert.throws(() => ok(1.5), /radarSimpleUntil/);
  assert.throws(() => ok(21), /radarSimpleUntil/);
});

// ストリートビュー出題(#291)
test("streetViewは、視点があれば出題に出る。鍵が空なら、鍵は空で返る(画面は、リンクで見せる)", async () => {
  const sv = { lat: 35.1, lng: 139.2 };
  const withSv = { ...course, spots: course.spots.map((x, i) => (i === 0 ? { ...x, streetView: sv } : x)) };
  const key = "AIzaSyDUMMYDUMMYDUMMYDUMMY1234";
  const at = async (c) => {
    const g = createGame(createMemoryRepo(c));
    await g.setRole("u", "A役");
    return g.locate("u", { lat: withSv.spots[0].lat, lng: withSv.spots[0].lng, accuracy: 10 });
  };
  assert.deepEqual((await at(withSv)).streetView, { ...sv, key: "" });
  assert.equal((await at(course)).streetView, null); // 視点が無い出題には、出ない
  const res = await at({ ...withSv, meta: { ...withSv.meta, mapsApiKey: key } });
  assert.deepEqual(res.streetView, { ...sv, key });
});

test("streetViewとmapsApiKeyは、形式を検証する", () => {
  const { validate } = require("./content");
  const run = (spot, meta) => validate({ meta: { ...course.meta, ...meta }, spots: [{ ...course.spots[0], ...spot }, ...course.spots.slice(1)] });
  assert.doesNotThrow(() => run({ streetView: { lat: 35, lng: 139 } }, { mapsApiKey: "AIzaSyDUMMYDUMMYDUMMYDUMMY1234" }));
  assert.throws(() => run({ streetView: { lat: 99, lng: 139 } }, {}), /streetView/);
  assert.throws(() => run({}, { mapsApiKey: "bad key" }), /mapsApiKey/);
});

test("スポットの mapUrl は任意。GoogleマップのhttpsのURLだけを保存できる(#435)", () => {
  const { validate } = require("./content");
  const run = (mapUrl) => validate({ meta: course.meta, spots: [{ ...course.spots[0], mapUrl }, ...course.spots.slice(1)] });
  assert.doesNotThrow(() => run(undefined));
  assert.doesNotThrow(() => run("https://maps.app.goo.gl/AbCd1234"));
  for (const bad of ["http://maps.app.goo.gl/x", "https://evil.example/maps", "javascript:alert(1)", 123, "https://maps.app.goo.gl/" + "a".repeat(400)]) {
    assert.throws(() => run(bad), /mapUrl/, String(bad));
  }
});

// 自動の協力(#300): 部屋なし。同じスポットで、2秒以内に、人数分が振ると、全員が1回ずつ数える
test("自動の協力: 同時に振った人だけが数える。ずれたら数えない。それぞれが先へ進む", async () => {
  const clock = { t: 1_000_000 };
  const g = createGame(createMemoryRepo(coopCourse), () => clock.t);
  await arrive(g, "a"); await arrive(g, "b");
  assert.equal((await g.autoPulse("a")).rounds, 0);
  clock.t += 3000;
  assert.equal((await g.autoPulse("b")).rounds, 0); // 3秒ずれ: 数えない
  clock.t += 500;
  assert.equal((await g.autoPulse("a")).rounds, 1); // bの0.5秒後: そろった
  assert.equal((await g.autoState("b")).rounds, 1);
  assert.equal((await g.autoFinish("a")).wait, true); // まだ、2回に足りない
  clock.t += 500; await g.autoPulse("b"); clock.t += 500; assert.equal((await g.autoPulse("a")).done, true);
  assert.equal((await g.autoFinish("a")).correct, true);
  assert.equal((await g.autoFinish("b")).correct, true);
});

test("自動の協力: テストモードは、一人でも数える。協力でない出題では使えない", async () => {
  const testCourse = { ...coopCourse, meta: { ...coopCourse.meta, testMode: true } };
  const g = createGame(createMemoryRepo(testCourse), () => 1_000_000);
  await arrive(g, "solo");
  assert.equal((await g.autoPulse("solo")).rounds, 1);
  assert.equal((await g.autoPulse("solo")).done, true);
  assert.equal((await g.autoFinish("solo")).correct, true);
  const plain = createGame(createMemoryRepo({ meta: coopCourse.meta, spots: [{ name: "s", lat: 35, lng: 139, question: "q", answers: ["a"] }] }), () => 1_000_000);
  await arrive(plain, "p");
  await assert.rejects(() => plain.autoPulse("p"), { status: 409 });
});

test("自動の協力: 仲間がいないときは、ヒントを使い切り1分たてば、一人でも数えられる", async () => {
  const clock = { t: 1_000_000 };
  const g = createGame(createMemoryRepo(coopCourse), () => clock.t);
  await arrive(g, "a");
  await g.autoState("a");
  await assert.rejects(() => g.autoSolo("a"), { status: 409 }); // ヒントが、まだ
  await g.hint("a");
  await assert.rejects(() => g.autoSolo("a"), { status: 409 }); // 1分、まだ
  clock.t += 61_000;
  await g.autoSolo("a");
  assert.equal((await g.autoPulse("a")).rounds, 1);
  assert.equal((await g.autoPulse("a")).done, true);
  assert.equal((await g.autoFinish("a")).correct, true);
});

test("イベントのモード: 既定は当日（day）。運営の設定でプレ参加（pre）にでき、不正な値は保存できない", async () => {
  const repo = createMemoryRepo(course);
  const g = createGame(repo);
  assert.equal((await g.getState("u")).eventMode, "day");
  await g.updateMeta({ eventMode: "pre" });
  assert.equal((await g.getState("u")).eventMode, "pre");
  await g.updateMeta({ eventMode: "day" });
  assert.equal((await g.getState("u")).eventMode, "day");
  await assert.rejects(() => g.updateMeta({ eventMode: "other" }), { status: 400 });
  assert.equal((await g.getState("u")).eventMode, "day");
});

test("ランディング用の公開API: モード・開催状態・運営の文面を返し、秘密は含めない(#365)", async () => {
  const { landingView } = require("./landing");
  const base = { meta: { eventMode: "pre", landing: { when: "8月初旬", where: "仙川", extra: "x" } } };
  const v = landingView(base, { status: "before" });
  assert.deepEqual(v, { eventMode: "pre", status: "before", when: "8月初旬", where: "仙川", prize: "", note: "", hosts: "" });
  assert.equal(landingView({ meta: {} }, { status: "open" }).eventMode, "day");
});

test("meta.landingは、使える項目と文字数を検証する(#365)", () => {
  const { validateLanding } = require("./landing");
  const errs = [];
  const check = (ok, msg) => { if (!ok) errs.push(msg); };
  validateLanding({ when: "a", bad: "x", note: "あ".repeat(201) }, check);
  assert.equal(errs.length, 2);
  validateLanding(undefined, check);
  assert.equal(errs.length, 2);
});

test("主催・協力(hosts)は、運営の設定から保存すると公開の応答に出る。空は空文字、201文字は断る(#590)", async () => {
  const g = make();
  assert.equal((await g.landing()).hosts, "");
  await g.updateMeta({ landing: { hosts: "テスト用の団体" } });
  assert.equal((await g.landing()).hosts, "テスト用の団体");
  await assert.rejects(() => g.updateMeta({ landing: { hosts: "あ".repeat(201) } }), { status: 400 });
  assert.equal((await g.landing()).hosts, "テスト用の団体"); // 断られた保存は、反映されない
  await g.updateMeta({ landing: { hosts: "" } });
  assert.equal((await g.landing()).hosts, "");
});

test("ランディングの表示数・遊ぶ数を数える。決めた種類だけ数え、統計に出る(#365)", async () => {
  const g = make();
  assert.deepEqual((await g.stats()).landing, { views: 0, goes: 0 });
  await g.hit("landing", "view");
  await g.hit("landing", "view");
  await g.hit("landing", "go");
  await g.hit("landing", "hack"); // 想定外の種類は、数えない
  await g.hit("landing", undefined);
  assert.deepEqual((await g.stats()).landing, { views: 2, goes: 1 });
});

test("共有アイコンを押した数を数える。XとInstagramだけで、統計に出る(#349)", async () => {
  const g = make();
  assert.deepEqual((await g.stats()).shares, { x: 0, instagram: 0 });
  await g.hit("share", "x");
  await g.hit("share", "x");
  await g.hit("share", "instagram");
  await g.hit("share", "threads"); // 対象外は、数えない
  await g.hit("share", undefined);
  assert.deepEqual((await g.stats()).shares, { x: 2, instagram: 1 });
});

test("統計に、プレ参加でレーダーを解放した人数が出る(#358)", async () => {
  const repo = createMemoryRepo(course);
  const g = createGame(repo);
  assert.deepEqual((await g.stats()).pre, { granted: 0 });
  await repo.incrStat("pre#granted");
  await repo.incrStat("pre#granted");
  assert.deepEqual((await g.stats()).pre, { granted: 2 });
});

// 回答の上限(#564): 同じ問題には、5分に10回まで答えられる。超えたら、次の5分まで、正解でも受け付けない
const T0 = Date.UTC(2026, 11, 23, 0, 0, 0);
function makeClocked() {
  const clock = { t: T0 };
  return { clock, g: createGame(createMemoryRepo(course), () => clock.t) };
}
async function atFirstSpot(g, user) {
  await g.setRole(user, "A役");
  await g.locate(user, HERE);
}

test("回答の上限: 5分に10回までは受け付け、11回目は、正解でも断る(429)", async () => {
  const { g } = makeClocked();
  await atFirstSpot(g, "u");
  for (let i = 0; i < 10; i++) assert.deepEqual(await g.answer("u", `まちがい${i}`), { correct: false });
  await assert.rejects(() => g.answer("u", "いち"), (e) => e.status === 429 && /休/.test(e.message) && /分/.test(e.message));
  await assert.rejects(() => g.answer("u", "まちがい"), { status: 429 });
});

test("回答の上限: 次の5分になれば、また答えられ、正解で進む", async () => {
  const { clock, g } = makeClocked();
  await atFirstSpot(g, "u");
  for (let i = 0; i < 10; i++) await g.answer("u", "x");
  await assert.rejects(() => g.answer("u", "いち"), { status: 429 });
  clock.t = T0 + 5 * 60 * 1000;
  const r = await g.answer("u", "いち");
  assert.equal(r.correct, true);
});

test("回答の上限: 同時に大量に送っても、受け付けるのは10回まで(すり抜けない)", async () => {
  const { g } = makeClocked();
  await atFirstSpot(g, "u");
  const results = await Promise.allSettled(Array.from({ length: 200 }, (_, i) => g.answer("u", `x${i}`)));
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 10);
  assert.equal(results.filter((r) => r.status === "rejected" && r.reason.status === 429).length, 190);
});

test("回答の上限: ほかの参加者には、影響しない", async () => {
  const { g } = makeClocked();
  await atFirstSpot(g, "u");
  await atFirstSpot(g, "v");
  for (let i = 0; i < 10; i++) await g.answer("u", "x");
  await assert.rejects(() => g.answer("u", "いち"), { status: 429 });
  assert.equal((await g.answer("v", "いち")).correct, true);
});

test("回答の上限: 最終問題の合言葉にも、同じ上限が効く(引換コードを、当て推量で出させない)", async () => {
  const { clock, g } = makeClocked();
  await atFirstSpot(g, "u");
  assert.equal((await g.answer("u", "いち")).correct, true);
  await g.locate("u", { lat: 35.01, lng: 139.0, accuracy: 10 });
  assert.equal((await g.answer("u", "に")).correct, true);
  for (let i = 0; i < 10; i++) assert.deepEqual(await g.final("u", `ちがう${i}`), { correct: false });
  await assert.rejects(() => g.final("u", "千の釜"), { status: 429 });
  clock.t = T0 + 5 * 60 * 1000;
  const r = await g.final("u", "千の釜");
  assert.equal(r.correct, true);
  assert.ok(r.rewardCode);
});

test("回答の上限: 待つ時間は、区間の終わりまで(最長5分)で、メッセージに分で出る", async () => {
  const { clock, g } = makeClocked();
  await atFirstSpot(g, "u");
  clock.t = T0 + 4 * 60 * 1000 + 30 * 1000; // 区間の終わりの30秒前
  for (let i = 0; i < 10; i++) await g.answer("u", "x");
  await assert.rejects(() => g.answer("u", "いち"), (e) => e.status === 429 && /1分/.test(e.message));
});
