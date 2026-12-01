"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const { buildItems, validate } = require("./seed");

const sample = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "content.sample.json"), "utf-8"));

test("サンプルのコンテンツが、DynamoDBのアイテムに変換できる", () => {
  const items = buildItems(sample);
  assert.equal(items[0].SK, "META");
  assert.deepEqual(items.slice(1).map((i) => i.SK), ["SPOT#001", "SPOT#002", "SPOT#003", "SPOT#004"]);
  assert.ok(items.every((i) => i.PK === "COURSE#main"));
});

test("必須項目が欠けると、同期前に失敗する", () => {
  assert.throws(() => validate({}), /meta.roles/);
  assert.throws(() => validate({ ...sample, spots: [{ name: "x", question: "q", lat: 1, lng: 1, answers: [] }] }), /answers/);
  assert.throws(() => validate({ ...sample, spots: [] }), /spots/);
});

test("画像・動作の検証: 正しいものは通り、不正なものは拒否する", () => {
  const spot = (extra) => ({ ...sample, spots: [{ name: "x", question: "q", lat: 1, lng: 1, answers: ["a"], ...extra }] });
  assert.doesNotThrow(() => validate(spot({ image: "img/a.png", imageAlt: "絵" })));
  assert.doesNotThrow(() => validate(spot({ image: "https://example.com/a.jpg" })));
  assert.throws(() => validate(spot({ image: "javascript:alert(1)" })), /image/);
  assert.throws(() => validate(spot({ image: "http://example.com/a.jpg" })), /image/);
  assert.throws(() => validate(spot({ imageAlt: "あ".repeat(101) })), /imageAlt/);
  assert.doesNotThrow(() => validate(spot({ answers: undefined, action: { type: "shake", count: 5 } })));
  assert.throws(() => validate(spot({ action: { type: "jump" } })), /action.type/);
  assert.throws(() => validate(spot({ action: { type: "shake", count: 0 } })), /count/);
  assert.throws(() => validate(spot({ action: { type: "still", seconds: 99 } })), /seconds/);
  assert.throws(() => validate(spot({ answers: undefined })), /answers/);
});

test("店の検証: 正しい店は通り、不正なid・重複・長すぎる文は拒否する", () => {
  const shops = (list) => ({ ...sample, meta: { ...sample.meta, shops: list } });
  assert.doesNotThrow(() => validate(shops([{ id: "pan-ya", name: "パン屋", line: "いらっしゃい" }])));
  assert.throws(() => validate(shops([{ id: "Pan", name: "x", line: "y" }])), /id/);
  assert.throws(() => validate(shops([{ id: "a", name: "x", line: "y" }, { id: "a", name: "x", line: "y" }])), /重複/);
  assert.throws(() => validate(shops([{ id: "a", name: "x", line: "あ".repeat(81) }])), /line/);
  assert.throws(() => validate(shops("x")), /配列/);
});

test("半径・緯度経度の検証", () => {
  const spot = (extra) => ({ ...sample, spots: [{ name: "x", question: "q", lat: 35, lng: 139, answers: ["a"], ...extra }] });
  assert.doesNotThrow(() => validate(spot({ radius: 80 })));
  assert.throws(() => validate(spot({ radius: 5 })), /radius/);
  assert.throws(() => validate(spot({ lat: 200 })), /緯度/);
  assert.throws(() => validate(spot({ lng: NaN })), /緯度/);
});

test("協力の検証: playersは、振る動作の2〜4人。協力の回数は20回まで", () => {
  const spot = (action) => ({ ...sample, spots: [{ name: "x", question: "q", lat: 1, lng: 1, action }] });
  assert.doesNotThrow(() => validate(spot({ type: "shake", count: 3, players: 2 })));
  assert.throws(() => validate(spot({ type: "shake", count: 3, players: 1 })), /players/);
  assert.throws(() => validate(spot({ type: "shake", count: 3, players: 5 })), /players/);
  assert.throws(() => validate(spot({ type: "still", seconds: 3, players: 2 })), /players/);
  assert.throws(() => validate(spot({ type: "shake", count: 21, players: 2 })), /20/);
});
