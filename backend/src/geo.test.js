"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { distance, bearing, normalize, isCorrect } = require("./geo");

test("距離: 同じ点は0、約111m（緯度0.001度）", () => {
  assert.equal(distance({ lat: 35, lng: 139 }, { lat: 35, lng: 139 }), 0);
  const d = distance({ lat: 35, lng: 139 }, { lat: 35.001, lng: 139 });
  assert.ok(d > 110 && d < 112, String(d));
});

test("方位: 真北は0、真東は約90度", () => {
  assert.ok(Math.abs(bearing({ lat: 35, lng: 139 }, { lat: 36, lng: 139 })) < 0.01);
  assert.ok(Math.abs(bearing({ lat: 0, lng: 139 }, { lat: 0, lng: 140 }) - Math.PI / 2) < 0.01);
});

test("正規化: 全半角・大文字小文字・空白・ひらがなカタカナ", () => {
  assert.equal(normalize(" ＡＢｃ "), "abc");
  assert.equal(normalize("サンバ"), "さんば");
  assert.equal(normalize("ｻﾝﾊﾞ"), "さんば");
  assert.equal(normalize("１９５０"), "1950");
});

test("判定: 複数の正解、空文字は不正解", () => {
  assert.ok(isCorrect("ハタケ", ["畑", "はたけ"]));
  assert.ok(isCorrect("畑", ["畑", "はたけ"]));
  assert.ok(!isCorrect("", ["畑"]));
  assert.ok(!isCorrect("山", ["畑"]));
});
