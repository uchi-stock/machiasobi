"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { retentionSec, DAY_S } = require("./retention");

const NOW = Date.parse("2027-01-10T00:00:00Z");

test("retentionSec: 終了日があれば、終了日から30日後（秒）", () => {
  const closesAt = "2027-02-01T00:00:00Z";
  const meta = { schedule: { closesAt } };
  assert.equal(retentionSec(meta, NOW), Math.floor(Date.parse(closesAt) / 1000) + 30 * DAY_S);
});

test("retentionSec: 終了日が無い・不正なら、いまから60日後（秒）", () => {
  const want = Math.floor(NOW / 1000) + 60 * DAY_S;
  assert.equal(retentionSec({}, NOW), want);
  assert.equal(retentionSec({ schedule: {} }, NOW), want);
  assert.equal(retentionSec({ schedule: { closesAt: "でたらめ" } }, NOW), want);
  assert.equal(retentionSec(undefined, NOW), want);
});
