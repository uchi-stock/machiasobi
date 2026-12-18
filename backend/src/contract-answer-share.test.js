"use strict";

// 回答（contract/answer.json）とシェア（contract/share.json）の応答が、約束を満たすことを確かめる（#503）。
// 画面側は、frontend/src/contract.test.tsで、同じ約束を、テストの見本に対して確かめる
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createGame } = require("./game");
const { createMemoryRepo } = require("./memory-repo");
const { createHandler } = require("./handler");
const { createShare } = require("./share");
const { createMemoryShareStore } = require("./share-store");

const read = (n) => JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "contract", n), "utf8"));
const answerContract = read("answer.json");
const shareContract = read("share.json");

function typeOf(v) {
  if (v === null) return "null";
  if (Array.isArray(v)) return "array";
  return typeof v;
}
// 約束に合わない項目を、「項目: 見つかった型」の一覧で返す
const violations = (fields, obj) =>
  Object.entries(fields)
    .filter(([k, types]) => !(k in obj) || !types.includes(typeOf(obj[k])))
    .map(([k]) => `${k}: ${k in obj ? typeOf(obj[k]) : "なし"}`);

// ---- POST /answer
const course = { meta: { roles: ["A役"], finalAnswers: ["千の釜"], radius: 50 }, spots: [{ name: "地点1", lat: 35, lng: 139, question: "Q1", answers: ["いち"], hints: [] }] };
async function answerAs(text) {
  const handler = createHandler(createGame(createMemoryRepo(course)));
  const call = (p, token, body) =>
    handler({ requestContext: { http: { method: "POST" } }, rawPath: p, headers: token ? { authorization: `Bearer ${token}` } : {}, body: body ? JSON.stringify(body) : undefined });
  const { token } = JSON.parse((await call("/session")).body);
  await call("/role", token, { role: "A役" });
  await call("/locate", token, { lat: 35, lng: 139, accuracy: 5 });
  return JSON.parse((await call("/answer", token, { answer: text })).body);
}

test("POST /answer: 不正解の応答が、約束を満たす", async () => {
  const res = await answerAs("ちがう");
  assert.equal(res.correct, false);
  assert.deepEqual(violations(answerContract.correct, res), []);
});

test("POST /answer: 正解の応答が、約束を満たす（進み具合の項目を含む）", async () => {
  const res = await answerAs("いち");
  assert.equal(res.correct, true);
  assert.deepEqual(violations(answerContract.solved, res), []);
});

// ---- シェア
const NOW = Date.parse("2027-06-15T03:00:00Z");
const CAMP = { id: "pre1", name: "プレ", prompt: "お題", targetSns: "ANY", requiredText: "仙川", requiredHashtags: ["#仙川謎解き"], requiredUrl: "", points: 100, startsAt: NOW - 1000, endsAt: NOW + 100000, maxPerUser: 1 };
async function shareWith(verify) {
  const store = createMemoryShareStore();
  await store.putCampaign(CAMP);
  return createShare({ store, verify, now: () => NOW, newId: () => "id1" });
}
const verified = async () => ({ sns: "X", status: "SUCCESS", postKey: "X#1", postId: "1", postedAt: "2027-06-10", content: "仙川 #仙川謎解き", account: "a" });
const submit = (share) => share.submit("u1", { campaignId: "pre1", postUrl: "https://x.com/a/status/1" });

test("GET /share/campaigns: 応答と、キャンペーンの項目が、約束を満たす", async () => {
  const res = await (await shareWith(verified)).campaignsFor("u1");
  assert.deepEqual(violations(shareContract.campaigns, res), []);
  assert.equal(res.campaigns.length, 1);
  assert.deepEqual(violations(shareContract.campaign, res.campaigns[0]), []);
});

test("POST /share/submit: SUCCESS・PENDING・REJECTEDの応答が、約束を満たす", async () => {
  const ok = await submit(await shareWith(verified));
  assert.equal(ok.status, "SUCCESS");
  assert.deepEqual(violations(shareContract.submit.SUCCESS, ok), []);
  const pending = await submit(await shareWith(async () => ({ status: "PENDING", reason: "FETCH_FAILED" })));
  assert.equal(pending.status, "PENDING");
  assert.deepEqual(violations(shareContract.submit.PENDING, pending), []);
  const rejected = await submit(await shareWith(async () => ({ status: "REJECTED", reason: "CONTENT_MISMATCH" })));
  assert.equal(rejected.status, "REJECTED");
  assert.deepEqual(violations(shareContract.submit.REJECTED, rejected), []);
});

test("約束の検査自体が、欠けた項目と、違う型を見つける", () => {
  assert.deepEqual(violations(answerContract.correct, {}), ["correct: なし"]);
  assert.deepEqual(violations(shareContract.submit.SUCCESS, { message: "m", radar: "yes" }), ["radar: string"]);
});
