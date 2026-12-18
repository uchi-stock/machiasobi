"use strict";

// serverless.ymlのTableと、table.jsの定義が、ずれていないことを確かめる（#498）。
// キーの構成・TTLの属性を変えたら、table.jsも直す。GSIを足したら、保存層のテストも足す
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const yml = fs.readFileSync(path.join(__dirname, "..", "serverless.yml"), "utf8");
const tableBlock = yml.slice(yml.indexOf("    Table:\n"), yml.indexOf("    LambdaErrorsAlarm:"));

test("serverless.ymlのTableは、PK(HASH)とSK(RANGE)の2つのキーと、expiresAtのTTLを持つ", () => {
  assert.match(tableBlock, /AttributeName: PK\s+KeyType: HASH/);
  assert.match(tableBlock, /AttributeName: SK\s+KeyType: RANGE/);
  assert.match(tableBlock, /TimeToLiveSpecification:\s+AttributeName: expiresAt\s+Enabled: true/);
});

test("serverless.ymlのTableに、GSIが無い（足したら、table.jsと、保存層のテストも足す）", () => {
  assert.doesNotMatch(tableBlock, /GlobalSecondaryIndexes|LocalSecondaryIndexes/);
});
