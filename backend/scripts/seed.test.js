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
  assert.deepEqual(items.slice(1).map((i) => i.SK), ["SPOT#001", "SPOT#002"]);
  assert.ok(items.every((i) => i.PK === "COURSE#main"));
});

test("必須項目が欠けると、同期前に失敗する", () => {
  assert.throws(() => validate({}), /meta.roles/);
  assert.throws(() => validate({ ...sample, spots: [{ name: "x", question: "q", lat: 1, lng: 1, answers: [] }] }), /answers/);
  assert.throws(() => validate({ ...sample, spots: [] }), /spots/);
});
