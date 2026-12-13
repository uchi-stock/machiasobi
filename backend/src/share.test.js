"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createShare, MESSAGES, DAILY_ATTEMPTS } = require("./share");
const { createMemoryShareStore, createDynamoShareStore } = require("./share-store");
const { createHandler } = require("./handler");
const { createGame } = require("./game");
const { createMemoryRepo } = require("./memory-repo");

const NOW = Date.parse("2027-06-15T03:00:00Z");
const CAMP = { id: "pre1", name: "プレ", targetSns: "ANY", requiredText: "仙川", requiredHashtags: ["#仙川謎解き"], requiredUrl: "", points: 100, startsAt: Date.parse("2027-06-01T00:00:00Z"), endsAt: Date.parse("2027-08-31T00:00:00Z"), maxPerUser: 2, isActive: true };
const ok = (postKey) => async () => ({ sns: "X", status: "SUCCESS", postKey, postId: postKey.split("#")[1], postedAt: "2027-06-10", content: "仙川 #仙川謎解き", method: "API" });

async function setup(verify) {
  const store = createMemoryShareStore();
  await store.putCampaign(CAMP);
  let n = 0;
  const share = createShare({ store, verify, now: () => NOW, newId: () => `id${++n}` });
  return { store, share };
}

test("SUCCESS: ポイントを付与し、残高・台帳・履歴に残す", async () => {
  const { store, share } = await setup(ok("X#1"));
  const r = await share.submit("u1", { campaignId: "pre1", postUrl: "https://x.com/a/status/1" });
  assert.deepEqual([r.status, r.pointsAwarded, r.totalPoints], ["SUCCESS", 100, 100]);
  assert.equal((await store.listLedger("u1")).length, 1);
  assert.equal(store.subs.length, 1);
});

test("同じ投稿は、別のユーザーでも、2回目は付与しない（DUPLICATE_POST）", async () => {
  const { share, store } = await setup(ok("X#1"));
  await share.submit("u1", { campaignId: "pre1", postUrl: "x" });
  const r = await share.submit("u2", { campaignId: "pre1", postUrl: "x" });
  assert.deepEqual([r.status, r.reason], ["REJECTED", "DUPLICATE_POST"]);
  assert.equal(await store.getPoints("u2"), 0);
});

test("取得回数の上限（maxPerUser）を超えると、付与しない", async () => {
  let i = 0;
  const { share } = await setup(async () => ok(`X#${++i}`)());
  await share.submit("u1", { campaignId: "pre1", postUrl: "x" });
  await share.submit("u1", { campaignId: "pre1", postUrl: "x" });
  const r = await share.submit("u1", { campaignId: "pre1", postUrl: "x" });
  assert.equal(r.reason, "LIMIT_REACHED");
});

test("同時の申請でも、二重に付与しない", async () => {
  const { share, store } = await setup(ok("X#9"));
  const rs = await Promise.all([share.submit("u1", { campaignId: "pre1", postUrl: "x" }), share.submit("u2", { campaignId: "pre1", postUrl: "x" })]);
  assert.equal(rs.filter((r) => r.status === "SUCCESS").length, 1);
  assert.equal((await store.getPoints("u1")) + (await store.getPoints("u2")), 100);
});

test("PENDING: 付与せず、再試行できる。取得回数も使わない", async () => {
  let call = 0;
  const { share, store } = await setup(async () => (++call === 1 ? { status: "PENDING", reason: "FETCH_FAILED" } : ok("X#2")()));
  const p = await share.submit("u1", { campaignId: "pre1", postUrl: "x" });
  assert.deepEqual([p.status, p.message], ["PENDING", "投稿を確認できませんでした。時間をおいて、もう一度試してください。"]);
  assert.equal(await store.getPoints("u1"), 0);
  assert.equal((await share.submit("u1", { campaignId: "pre1", postUrl: "x" })).status, "SUCCESS");
});

test("REJECTED: 理由と、メッセージを返す（付与しない）", async () => {
  const { share, store } = await setup(async () => ({ status: "REJECTED", reason: "HASHTAG_MISSING" }));
  const r = await share.submit("u1", { campaignId: "pre1", postUrl: "x" });
  assert.deepEqual([r.status, r.reason, r.message], ["REJECTED", "HASHTAG_MISSING", MESSAGES.HASHTAG_MISSING]);
  assert.equal(await store.getPoints("u1"), 0);
});

test("期間外・無効・存在しないキャンペーンは、検証へ進まない", async () => {
  let called = 0;
  const { share, store } = await setup(async () => { called += 1; return ok("X#1")(); });
  assert.equal((await share.submit("u1", { campaignId: "none", postUrl: "x" })).reason, "CAMPAIGN_NOT_FOUND");
  await store.putCampaign({ ...CAMP, id: "old", endsAt: NOW - 1 });
  assert.equal((await share.submit("u1", { campaignId: "old", postUrl: "x" })).reason, "CAMPAIGN_ENDED");
  await store.putCampaign({ ...CAMP, id: "off", isActive: false });
  assert.equal((await share.submit("u1", { campaignId: "off", postUrl: "x" })).reason, "CAMPAIGN_ENDED");
  await store.putCampaign({ ...CAMP, id: "soon", startsAt: NOW + 1000 });
  assert.equal((await share.submit("u1", { campaignId: "soon", postUrl: "x" })).reason, "CAMPAIGN_NOT_STARTED");
  assert.equal(called, 0);
});

test("1日の申請の上限を超えると、429（検証へ進まない）", async () => {
  const { share } = await setup(async () => ({ status: "PENDING", reason: "FETCH_FAILED" }));
  for (let i = 0; i < DAILY_ATTEMPTS; i += 1) await share.submit("u1", { campaignId: "pre1", postUrl: "x" });
  await assert.rejects(() => share.submit("u1", { campaignId: "pre1", postUrl: "x" }), (e) => e.status === 429);
});

test("saveCampaign: 入力を検証して保存し、利用者の一覧には、公開の項目だけを出す", async () => {
  const { share } = await setup(ok("X#1"));
  await assert.rejects(() => share.saveCampaign({ id: "bad id", points: 1 }), (e) => e.status === 400);
  await assert.rejects(() => share.saveCampaign({ id: "a", points: 0 }), (e) => e.status === 400);
  await share.saveCampaign({ id: "n1", name: "新", points: 50, requiredHashtags: ["#a"], startsAt: NOW - 1, endsAt: NOW + 1000 });
  const list = await share.campaignsFor("u1");
  assert.deepEqual(list.campaigns.map((c) => c.id).sort(), ["n1", "pre1"]);
  assert.equal("isActive" in list.campaigns[0], false);
  await share.saveCampaign({ id: "p1", points: 5, prompt: "仙川で見つけた、好きな場所を撮ろう", startsAt: NOW - 1, endsAt: NOW + 1000 });
  assert.equal((await share.campaignsFor("u1")).campaigns.find((c) => c.id === "p1").prompt, "仙川で見つけた、好きな場所を撮ろう");
});

test("API: 参加者のトークンが要り、運営の経路は、運営の認証が要る", async () => {
  const { share } = await setup(ok("X#1"));
  const game = createGame(createMemoryRepo({ meta: { roles: [{ id: "a", label: "A" }], finalAnswers: ["x"] }, spots: [] }));
  const h = createHandler(game, { share, staffKey: "k" });
  const ev = (method, path, headers = {}, body) => ({ requestContext: { http: { method } }, rawPath: path, headers, body: body ? JSON.stringify(body) : undefined });
  assert.equal((await h(ev("POST", "/share/submit"))).statusCode, 401);
  assert.equal((await h(ev("POST", "/staff/share/campaign", {}, { id: "z", points: 1 }))).statusCode, 401);
  const res = await h(ev("POST", "/share/submit", { authorization: `Bearer ${"t".repeat(40)}` }, { campaignId: "pre1", postUrl: "x" }));
  assert.equal(res.statusCode, 200);
  assert.equal(JSON.parse(res.body).status, "SUCCESS");
  const staff = await h(ev("POST", "/staff/share/campaign", { "x-staff-key": "k" }, { id: "z", points: 5 }));
  assert.equal(staff.statusCode, 200);
});

test("DynamoDB: 付与は1つのトランザクションで書き、条件の失敗は、理由に直す", async () => {
  const sent = [];
  const fail = (idx) => Object.assign(new Error("x"), { name: "TransactionCanceledException", CancellationReasons: [0, 1].map((i) => ({ Code: i === idx ? "ConditionalCheckFailed" : "None" })) });
  let mode = "ok";
  const client = { send: async (cmd) => {
    sent.push(cmd);
    if (cmd.input.TransactItems && mode === "dup") throw fail(0);
    if (cmd.input.TransactItems && mode === "limit") throw fail(1);
    return { Item: { balance: 100 } };
  } };
  const store = createDynamoShareStore({ tableName: "T", client });
  const args = { userId: "u1", campaign: CAMP, postKey: "X#1", submission: { id: "s1", submittedAt: "2027-06-15T03:00:00.000Z" } };
  const r = await store.award(args);
  assert.deepEqual([r.ok, r.balance], [true, 100]);
  const items = sent[0].input.TransactItems;
  assert.equal(items.length, 5);
  assert.match(items[0].Put.ConditionExpression, /attribute_not_exists/);
  assert.match(items[1].Update.ConditionExpression, /n < :max/);
  mode = "dup";
  assert.deepEqual(await store.award(args), { ok: false, reason: "DUPLICATE_POST" });
  mode = "limit";
  assert.deepEqual(await store.award(args), { ok: false, reason: "LIMIT_REACHED" });
});
