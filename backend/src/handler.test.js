"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { createGame } = require("./game");
const { createMemoryRepo } = require("./memory-repo");
const { createHandler } = require("./handler");

const course = {
  meta: { roles: ["A役"], finalAnswers: ["千の釜"], radius: 50 },
  spots: [{ name: "地点1", lat: 35, lng: 139, question: "Q1", answers: ["いち"], hints: [] }],
};
const handler = createHandler(createGame(createMemoryRepo(course)));
const call = (method, path, token, body) =>
  handler({
    requestContext: { http: { method } },
    rawPath: path,
    headers: token ? { authorization: `Bearer ${token}` } : {},
    body: body ? JSON.stringify(body) : undefined,
  });

test("セッション発行から、役選択・到着・回答まで", async () => {
  const { token } = JSON.parse((await call("POST", "/session")).body);
  assert.ok(token.length >= 32);
  assert.equal((await call("POST", "/role", token, { role: "A役" })).statusCode, 200);
  const at = JSON.parse((await call("POST", "/locate", token, { lat: 35, lng: 139, accuracy: 5 })).body);
  assert.equal(at.status, "at");
  const ans = JSON.parse((await call("POST", "/answer", token, { answer: "いち" })).body);
  assert.equal(ans.correct, true);
});

test("トークンが無い、または短いと401。不明なパスは404、不正なJSONは400", async () => {
  assert.equal((await call("GET", "/state")).statusCode, 401);
  assert.equal((await call("GET", "/state", "short")).statusCode, 401);
  const token = "x".repeat(40);
  assert.equal((await call("GET", "/nothing", token)).statusCode, 404);
  const bad = await handler({ requestContext: { http: { method: "POST" } }, rawPath: "/role", headers: { authorization: `Bearer ${token}` }, body: "{" });
  assert.equal(bad.statusCode, 400);
});
