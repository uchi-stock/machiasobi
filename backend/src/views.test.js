"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { rainy, sid, textsOf, finalAnswersFor, spotFor, atView, buildStats } = require("./views");

// 画面に返す形への変換。答えを返さないこと、区分(おとな・こども)の差し替え、集計を確かめる(#348・#349)
test("雨天コースは、屋内だけを並びのまま案内し、集計の番号は元のまま", () => {
  const raw = { meta: { rain: true }, spots: [{ name: "外" }, { name: "内1", indoor: true }, { name: "内2", indoor: true }] };
  const c = rainy(raw);
  assert.deepEqual(c.spots.map((s) => s.name), ["内1", "内2"]);
  assert.equal(sid(c, { index: 0 }), "002");
  assert.equal(c.all.length, 3);
  const noIndoor = { meta: { rain: true }, spots: [{ name: "外" }] };
  assert.equal(rainy(noIndoor), noIndoor); // 屋内が無ければ、切り替えない
  const sunny = { meta: {}, spots: raw.spots };
  assert.equal(rainy(sunny), sunny);
});

test("文言は、区分の差し替えを優先し、空白だけなら標準に戻す", () => {
  const meta = { texts: { finalQuestion: "共通の問い", doneTitle: "  " }, variants: { child: { texts: { finalQuestion: "こどもの問い" } } } };
  assert.equal(textsOf(meta, "child").finalQuestion, "こどもの問い");
  assert.equal(textsOf(meta, "adult").finalQuestion, "共通の問い");
  assert.equal(textsOf(meta).doneTitle, "千の釜に水が戻った");
});

test("最後の合言葉は、区分の差し替えがあれば、それを使う", () => {
  const meta = { finalAnswers: ["共通"], variants: { child: { finalAnswers: ["こども"] }, adult: { finalAnswers: [] } } };
  assert.deepEqual(finalAnswersFor(meta, "child"), ["こども"]);
  assert.deepEqual(finalAnswersFor(meta, "adult"), ["共通"]); // 空の差し替えは、使わない
  assert.deepEqual(finalAnswersFor({}, null), []);
});

test("スポットの差し替えは、許した項目だけを重ねる。おとなは協力の人数を外す", () => {
  const spot = { name: "場所", lat: 1, question: "共通", answers: ["a"], action: { type: "shake", count: 2, players: 2 }, variants: { child: { question: "こども", lat: 99 } } };
  const kid = spotFor(spot, "child");
  assert.equal(kid.question, "こども");
  assert.equal(kid.lat, 1); // 座標は、差し替えられない
  assert.equal(kid.action.players, 2);
  const adult = spotFor(spot, "adult");
  assert.equal(adult.action.players, undefined); // おとなは、同じ動作を一人で行う
  assert.equal(spotFor(null, "child"), null);
});

test("着いたときの出題は、答えを返さず、開いた分のヒントだけを返す", () => {
  const spot = { name: "場所", question: "問いは？", answers: ["ひみつ"], hints: ["h1", "h2"], roleHints: { "A役": "手がかり" } };
  const v = atView(spot, { role: "A役", hintLevel: 1 }, {});
  assert.equal(v.textAnswer, true);
  assert.deepEqual(v.hints, ["h1"]);
  assert.equal(v.roleHint, "手がかり");
  assert.equal(JSON.stringify(v).includes("ひみつ"), false);
  assert.equal(v.streetView, null); // 鍵が無ければ、ストリートビューは出さない
});

test("集計は、割合・所要時間の中央値・時間帯・経路別を、件数だけから出す", () => {
  const c = { meta: { shops: [{ id: "shop-a", name: "店" }] }, spots: [{ name: "一" }, { name: "二" }] };
  const raw = {
    started: 10, done: 4, redeemed: 2, "reached#001": 8, "solved#001": 6, "hint#001": 3, "shop#shop-a": 5,
    "dur#0": 1, "dur#30": 3, "hour#09": 2, "hour#14": 1, "survey#again#yes": 3, "survey#again#no": 1,
    "group#adult": 6, "group#child": 4, "landing#view": 20, "landing#go": 12, "pre#granted": 2, "share#x": 3,
    "src#x-share#started": 4, "src#x-share#done": 2,
  };
  const s = buildStats(c, raw);
  assert.equal(s.completionRate, 40);
  assert.equal(s.redemptionRate, 50);
  assert.equal(s.durationMedianMin, 32.5);
  assert.equal(s.durationCount, 4);
  assert.deepEqual(s.hours, [{ hour: 9, count: 2 }, { hour: 14, count: 1 }]);
  assert.deepEqual(s.spots[0], { name: "一", reached: 8, solved: 6, hints: 3, rescued: 0 });
  assert.deepEqual(s.shops, [{ id: "shop-a", name: "店", visits: 5 }]);
  assert.equal(s.sources.find((x) => x.id === "x-share").started, 4);
});

test("集計は、件数が無いとき、割合と中央値を空にする(0で割らない)", () => {
  const s = buildStats({ meta: {}, spots: [] }, {});
  assert.equal(s.completionRate, null);
  assert.equal(s.redemptionRate, null);
  assert.equal(s.durationMedianMin, null);
  assert.deepEqual(s.hours, []);
});
