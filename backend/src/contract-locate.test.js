"use strict";

// 位置判定の応答の約束（contract/locate.json）を、実際の応答が満たすことを確かめる（#503）。
// 画面側は、frontend/src/contract.test.tsで、同じ約束を確かめる
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createGame } = require("./game");
const { createMemoryRepo } = require("./memory-repo");
const { createHandler } = require("./handler");

const contract = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "contract", "locate.json"), "utf8"));

function typeOf(v) {
  if (v === null) return "null";
  if (Array.isArray(v)) return "array";
  return typeof v;
}
// 約束に合わない項目を、「項目: 見つかった型」の一覧で返す。status が約束に無ければ、その旨を返す
function violations(res) {
  const fields = contract.statuses[res.status];
  if (!fields) return [`status: ${res.status}`];
  return Object.entries(fields)
    .filter(([k, types]) => !(k in res) || !types.includes(typeOf(res[k])))
    .map(([k]) => `${k}: ${k in res ? typeOf(res[k]) : "なし"}`);
}
// 遠いときの、distance と strength の組み合わせの違反
function farViolations(res, mode) {
  const rule = contract.far[mode];
  return [
    ...rule.required.filter((k) => typeof res[k] !== "number").map((k) => `${k}: なし`),
    ...rule.forbidden.filter((k) => k in res).map((k) => `${k}: 返してはいけない`),
  ];
}

const spot = { name: "地点1", lat: 35, lng: 139, question: "Q1", answers: ["いち"], hints: [] };
function setup(meta = {}) {
  const course = { meta: { roles: ["A役"], finalAnswers: ["千の釜"], radius: 50, ...meta }, spots: [spot] };
  const handler = createHandler(createGame(createMemoryRepo(course)));
  const call = (p, token, body) =>
    handler({ requestContext: { http: { method: "POST" } }, rawPath: p, headers: token ? { authorization: `Bearer ${token}` } : {}, body: body ? JSON.stringify(body) : undefined });
  return async (pos) => {
    const { token } = JSON.parse((await call("/session")).body);
    await call("/role", token, { role: "A役" });
    return JSON.parse((await call("/locate", token, pos)).body);
  };
}
const near = { lat: 35, lng: 139, accuracy: 5 };
const far = { lat: 35.01, lng: 139, accuracy: 5 };

test("POST /locate: 着いたとき（at）が、約束を満たす", async () => {
  const res = await setup()(near);
  assert.equal(res.status, "at");
  assert.deepEqual(violations(res), []);
});

test("POST /locate: 遠いとき、解放後は distance を返し、strength は返さない", async () => {
  const res = await setup()(far);
  assert.equal(res.status, "far");
  assert.deepEqual(violations(res), []);
  assert.deepEqual(farViolations(res, "full"), []);
});

test("POST /locate: 遠いとき、簡易表示は strength だけ。distance を返さない（#379）", async () => {
  const res = await setup({ radarSimpleUntil: 1 })(far);
  assert.equal(res.status, "far");
  assert.deepEqual(violations(res), []);
  assert.deepEqual(farViolations(res, "simple"), []);
});

test("POST /locate: 位置の精度が低いとき（low_accuracy）が、約束を満たす", async () => {
  const res = await setup()({ ...near, accuracy: 100000 });
  assert.equal(res.status, "low_accuracy");
  assert.deepEqual(violations(res), []);
});

test("約束の検査自体が、欠けた項目・違う型・知らない status を見つける", () => {
  assert.ok(violations({ status: "far" }).includes("bearing: なし"));
  assert.ok(violations({ status: "far", bearing: "x" }).includes("bearing: string"));
  assert.deepEqual(violations({ status: "nothing" }), ["status: nothing"]);
  assert.deepEqual(farViolations({ distance: 100, strength: 2 }, "full"), ["strength: 返してはいけない"]);
  assert.deepEqual(farViolations({ bearing: 1 }, "simple"), ["strength: なし"]);
});
