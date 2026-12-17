"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { validate, buildItems } = require("./content");

// 運営画面から保存するコンテンツの検証。型が崩れた値は、保存の時点で弾く(#51)
const base = () => ({
  meta: { roles: ["A役", "B役"], finalAnswers: ["せんがわ"] },
  spots: [{ name: "場所", lat: 35.6, lng: 139.6, question: "問いは？", answers: ["こたえ"], hints: ["ヒント"], roleHints: { "A役": "手がかり" } }],
});
const withSpot = (patch) => { const c = base(); Object.assign(c.spots[0], patch); return c; };
const withMeta = (patch) => { const c = base(); Object.assign(c.meta, patch); return c; };

test("正しいコンテンツは通り、アイテムに変換できる", () => {
  assert.doesNotThrow(() => validate(base()));
  const items = buildItems(base());
  assert.deepEqual(items.map((i) => i.SK), ["META", "SPOT#001"]);
});

test("答え・ヒント・最後の合言葉に、数値や空文字は入れられない", () => {
  assert.throws(() => validate(withSpot({ answers: [123] })), /answers/);
  assert.throws(() => validate(withSpot({ answers: [""] })), /answers/);
  assert.throws(() => validate(withSpot({ hints: ["ok", null] })), /hints/);
  assert.throws(() => validate(withMeta({ finalAnswers: [42] })), /finalAnswers/);
  assert.throws(() => validate(withMeta({ variants: { child: { finalAnswers: [""] } } })), /finalAnswers/);
  assert.throws(() => validate(withSpot({ variants: { child: { answers: [0] } } })), /answers/);
});

test("役は、空でない文字列で、重複できない", () => {
  assert.throws(() => validate(withMeta({ roles: ["A役", "A役"] })), /roles/);
  assert.throws(() => validate(withMeta({ roles: [""] })), /roles/);
  assert.throws(() => validate(withMeta({ roles: [1] })), /roles/);
});

test("スポットの名前・問い・導入・役ごとの手がかりは、文字列だけ", () => {
  assert.throws(() => validate(withSpot({ name: 123 })), /name/);
  assert.throws(() => validate(withSpot({ question: "  " })), /question/);
  assert.throws(() => validate(withSpot({ intro: 1 })), /intro/);
  assert.throws(() => validate(withSpot({ roleHints: { "A役": 1 } })), /roleHints/);
  assert.throws(() => validate(withSpot({ roleHints: ["A役"] })), /roleHints/);
  assert.throws(() => validate(withSpot({ imageAlt: 1 })), /imageAlt/);
  assert.doesNotThrow(() => validate(withSpot({ intro: "", hints: [], roleHints: {} })));
});

test("協力店の名前と一言は、文字列だけ", () => {
  assert.throws(() => validate(withMeta({ shops: [{ id: "shop-a", name: 1, line: "一言" }] })), /name/);
  assert.throws(() => validate(withMeta({ shops: [{ id: "shop-a", name: "店", line: 1 }] })), /line/);
  assert.doesNotThrow(() => validate(withMeta({ shops: [{ id: "shop-a", name: "店", line: "一言" }] })));
});

test("動作の案内文は、文字列だけ", () => {
  const spot = { answers: undefined, action: { type: "shake", count: 3, prompt: 1 } };
  assert.throws(() => validate(withSpot(spot)), /prompt/);
  assert.doesNotThrow(() => validate(withSpot({ answers: undefined, action: { type: "shake", count: 3, prompt: "振って" } })));
});
