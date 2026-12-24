"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { validateLanding, landingView, HITS } = require("./landing");

// 本体のcheckと同じ形（条件が偽なら例外）
const check = (cond, message) => {
  if (!cond) throw new Error(message);
};

test("ランディング検証: 未設定と、許可フィールドの文字列は通る", () => {
  assert.doesNotThrow(() => validateLanding(undefined, check));
  assert.doesNotThrow(() => validateLanding({ when: "12月20日", where: "商店街", prize: "", note: "雨天決行" }, check));
  assert.doesNotThrow(() => validateLanding({ when: "あ".repeat(200) }, check));
});

test("ランディング検証: 未知のキー・長すぎる値・文字列でない値は弾く", () => {
  assert.throws(() => validateLanding({ secret: "x" }, check), /meta\.landing\.secret/);
  assert.throws(() => validateLanding({ when: "あ".repeat(201) }, check), /200文字/);
  assert.throws(() => validateLanding({ when: 123 }, check), /文字列/);
  assert.throws(() => validateLanding([], check), /オブジェクト/);
  assert.throws(() => validateLanding(null, check), /オブジェクト/);
});

test("ランディング表示: 未設定は空文字、eventModeはpre以外をdayに寄せる", () => {
  const view = landingView({ meta: { eventMode: "pre", landing: { when: "明日" } } }, { status: "open" });
  assert.deepEqual(view, { eventMode: "pre", status: "open", when: "明日", where: "", prize: "", note: "", hosts: "" });
  const day = landingView({ meta: {} }, { status: "closed" });
  assert.deepEqual(day, { eventMode: "day", status: "closed", when: "", where: "", prize: "", note: "", hosts: "" });
});

test("主催・協力(hosts): 200文字まで通り、201文字は断る。値は応答に出て、空・未設定は空文字(#590)", () => {
  assert.doesNotThrow(() => validateLanding({ hosts: "あ".repeat(200) }, check));
  assert.throws(() => validateLanding({ hosts: "あ".repeat(201) }, check), /meta\.landing\.hostsは、200文字/);
  const hostsOf = (landing) => landingView({ meta: { landing } }, { status: "open" }).hosts;
  assert.equal(hostsOf({ hosts: "テスト用の団体" }), "テスト用の団体");
  assert.equal(hostsOf({ hosts: "" }), "");
  assert.equal(hostsOf(undefined), "");
});

test("計測の種類: landingはview/go、shareはx/instagramだけを数える", () => {
  assert.deepEqual([...HITS.landing], ["view", "go"]);
  assert.deepEqual([...HITS.share], ["x", "instagram"]);
});
