"use strict";

// 画面との約束（contract/state.json）を、実際の応答が満たすことを確かめる（#503）。
// 画面のテストのモックも、同じ約束を、frontend/src/contract.test.tsで確かめる
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createGame } = require("./game");
const { createMemoryRepo } = require("./memory-repo");
const { createHandler } = require("./handler");

const contract = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "contract", "state.json"), "utf8"));

function typeOf(v) {
  if (v === null) return "null";
  if (Array.isArray(v)) return "array";
  return typeof v;
}
// 約束に合わない項目を、「項目: 見つかった型」の一覧で返す。余分な項目は、許す
const violations = (obj) =>
  Object.entries(contract.fields)
    .filter(([k, types]) => !(k in obj) || !types.includes(typeOf(obj[k])))
    .map(([k]) => `${k}: ${k in obj ? typeOf(obj[k]) : "なし"}`);

const course = {
  meta: { roles: ["A役"], finalAnswers: ["千の釜"], radius: 50 },
  spots: [{ name: "地点1", lat: 35, lng: 139, question: "Q1", answers: ["いち"], hints: [] }],
};
const handler = createHandler(createGame(createMemoryRepo(course)));
const call = (method, p, token, body) =>
  handler({
    requestContext: { http: { method } },
    rawPath: p,
    headers: token ? { authorization: `Bearer ${token}` } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
const getState = async (token) => JSON.parse((await call("GET", "/state", token)).body);

test("GET /state: 新規の参加者の応答が、約束を満たす", async () => {
  const { token } = JSON.parse((await call("POST", "/session")).body);
  assert.deepEqual(violations(await getState(token)), []);
});

test("GET /state: 役の選択・到着のあとの応答も、約束を満たす", async () => {
  const { token } = JSON.parse((await call("POST", "/session")).body);
  await call("POST", "/role", token, { role: "A役" });
  await call("POST", "/locate", token, { lat: 35, lng: 139, accuracy: 5 });
  assert.deepEqual(violations(await getState(token)), []);
});

test("約束の検査自体が、欠けた項目と、違う型を見つける", () => {
  assert.deepEqual(violations({}).length, Object.keys(contract.fields).length);
  assert.ok(violations({ rain: "yes" }).includes("rain: string"));
});
