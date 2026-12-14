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
const ok = (postKey) => async () => ({ sns: "X", status: "SUCCESS", postKey, postId: postKey.split("#")[1], postedAt: "2027-06-10", content: "仙川 #仙川謎解き", method: "API", account: "sengawa_fan" });

async function setup(verify) {
  const store = createMemoryShareStore();
  await store.putCampaign(CAMP);
  let n = 0;
  const share = createShare({ store, verify, now: () => NOW, newId: () => `id${++n}` });
  return { store, share };
}

test("SUCCESS: 当日のレーダーの権利を付与し、履歴に残す", async () => {
  const { store, share } = await setup(ok("X#1"));
  const r = await share.submit("u1", { campaignId: "pre1", postUrl: "https://x.com/a/status/1" });
  assert.deepEqual([r.status, r.radar], ["SUCCESS", true]);
  assert.equal(await store.hasRadar("u1"), true);
  assert.equal(await store.hasRadar("u2"), false);
  assert.equal(store.subs.length, 1);
  assert.equal(store.subs[0].account, "sengawa_fan"); // SNSのアカウント名は、ハッシュ化せず、そのまま履歴に残す(#358)
});

test("同じ投稿は、別のユーザーでも、2回目は付与しない（DUPLICATE_POST）", async () => {
  const { share, store } = await setup(ok("X#1"));
  await share.submit("u1", { campaignId: "pre1", postUrl: "x" });
  const r = await share.submit("u2", { campaignId: "pre1", postUrl: "x" });
  assert.deepEqual([r.status, r.reason], ["REJECTED", "DUPLICATE_POST"]);
  assert.equal(await store.hasRadar("u2"), false);
});

test("権利を得たあとの申請は、投稿を検証せず、すでに使えると返す（検証に使う回数も、消費しない）", async () => {
  let verified = 0;
  const { share } = await setup(async () => { verified += 1; return ok(`X#${verified}`)(); });
  await share.submit("u1", { campaignId: "pre1", postUrl: "x" });
  const r = await share.submit("u1", { campaignId: "pre1", postUrl: "x" });
  assert.equal(r.status, "SUCCESS");
  assert.match(r.message, /すでに/);
  assert.equal(verified, 1);
});

test("同時の申請でも、二重に付与しない", async () => {
  const { share, store } = await setup(ok("X#9"));
  const rs = await Promise.all([share.submit("u1", { campaignId: "pre1", postUrl: "x" }), share.submit("u2", { campaignId: "pre1", postUrl: "x" })]);
  assert.equal(rs.filter((r) => r.status === "SUCCESS").length, 1);
  assert.equal(Number(await store.hasRadar("u1")) + Number(await store.hasRadar("u2")), 1);
});

test("PENDING: 付与せず、再試行できる。取得回数も使わない", async () => {
  let call = 0;
  const { share, store } = await setup(async () => (++call === 1 ? { status: "PENDING", reason: "FETCH_FAILED" } : ok("X#2")()));
  const p = await share.submit("u1", { campaignId: "pre1", postUrl: "x" });
  assert.deepEqual([p.status, p.message], ["PENDING", "投稿を確認できませんでした。時間をおいて、もう一度試してください。"]);
  assert.equal(await store.hasRadar("u1"), false);
  assert.equal((await share.submit("u1", { campaignId: "pre1", postUrl: "x" })).status, "SUCCESS");
});

test("REJECTED: 理由と、メッセージを返す（付与しない）", async () => {
  const { share, store } = await setup(async () => ({ status: "REJECTED", reason: "HASHTAG_MISSING" }));
  const r = await share.submit("u1", { campaignId: "pre1", postUrl: "x" });
  assert.deepEqual([r.status, r.reason, r.message], ["REJECTED", "HASHTAG_MISSING", MESSAGES.HASHTAG_MISSING]);
  assert.equal(await store.hasRadar("u1"), false);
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
  assert.equal((await share.saveCampaign({ id: "a" })).points, 0); // ポイントは、使わない(省略できる)
  await share.saveCampaign({ id: "n1", name: "新", points: 50, requiredHashtags: ["#a"], startsAt: NOW - 1, endsAt: NOW + 1000 });
  const list = await share.campaignsFor("u1");
  assert.deepEqual(list.campaigns.map((c) => c.id).sort(), ["a", "n1", "pre1"]);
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
  assert.equal(r.ok, true);
  const items = sent[0].input.TransactItems;
  assert.equal(items.length, 4);
  assert.equal(items[2].Put.Item.PK, "RADAR#u1");
  assert.match(items[0].Put.ConditionExpression, /attribute_not_exists/);
  assert.match(items[1].Update.ConditionExpression, /n < :max/);
  mode = "dup";
  assert.deepEqual(await store.award(args), { ok: false, reason: "DUPLICATE_POST" });
  mode = "limit";
  assert.deepEqual(await store.award(args), { ok: false, reason: "LIMIT_REACHED" });
});

test("レーダーの権利: シェアした人は、LINE連携を通じて、別の端末でも使える（#379）", async () => {
  const { createRadar } = require("./radar");
  const store = createMemoryShareStore();
  const links = new Map();
  const radar = createRadar({ store, getLink: async (u) => links.get(u) || null });
  // 古い端末(old)で、LINE連携の前にシェアする
  await store.putCampaign(CAMP);
  const share = createShare({ store, verify: ok("X#7"), radar, now: () => NOW });
  const r = await share.submit("old", { campaignId: "pre1", postUrl: "x" });
  assert.deepEqual([r.status, r.radar], ["SUCCESS", true]);
  assert.equal(await radar.entitled("old"), true);
  assert.equal(await radar.entitled("new"), false); // まだ、別の端末は、未連携
  // 古い端末で、あとからLINE連携 → 権利を、LINE側へ写す
  links.set("old", { lineUserId: "L1" });
  await radar.onLinked("old");
  // 新しい端末が、同じLINEで連携 → 使える
  links.set("new", { lineUserId: "L1" });
  assert.equal(await radar.entitled("new"), true);
  assert.equal(await radar.entitled("other"), false);
});

test("レーダーの権利: 連携済みでシェアすると、LINE側にも書く。2回目のシェアは、すでに使えると返す", async () => {
  const { createRadar } = require("./radar");
  const store = createMemoryShareStore();
  const radar = createRadar({ store, getLink: async () => ({ lineUserId: "L9" }) });
  await store.putCampaign(CAMP);
  const share = createShare({ store, verify: ok("X#8"), radar, now: () => NOW });
  await share.submit("u1", { campaignId: "pre1", postUrl: "x" });
  assert.equal(await store.hasRadarLine("L9"), true);
  const again = await share.submit("u1", { campaignId: "pre1", postUrl: "x" });
  assert.equal(again.status, "SUCCESS");
  assert.match(again.message, /すでに/);
  assert.equal((await share.campaignsFor("u1")).radar, true);
});

test("レーダーの権利: 連携の読み取りに失敗しても、判定は、参加者idだけで続ける", async () => {
  const { createRadar } = require("./radar");
  const store = createMemoryShareStore();
  const radar = createRadar({ store, getLink: async () => { throw new Error("db"); } });
  assert.equal(await radar.entitled("u1"), false);
});

test("付与に成功したときだけ、解放した人数を数える。数えるのに失敗しても、付与は成功する(#358)", async () => {
  let granted = 0;
  const store = createMemoryShareStore();
  await store.putCampaign(CAMP);
  const share = createShare({ store, verify: ok("X#9"), onGranted: async () => { granted += 1; }, now: () => NOW });
  await share.submit("u1", { campaignId: "pre1", postUrl: "x" });
  await share.submit("u1", { campaignId: "pre1", postUrl: "x" }); // すでに解放ずみ: 数えない
  assert.equal(granted, 1);
  const store2 = createMemoryShareStore();
  await store2.putCampaign(CAMP);
  const failing = createShare({ store: store2, verify: ok("X#10"), onGranted: async () => { throw new Error("stat down"); }, now: () => NOW });
  const r = await failing.submit("u2", { campaignId: "pre1", postUrl: "x" });
  assert.equal(r.status, "SUCCESS");
  assert.equal(await store2.hasRadar("u2"), true);
});

// Instagram: スクリーンショットの提出(#363)
const JPEG = (n = 1) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from(String(n))]).toString("base64");
const shotSetup = async (verdict, extra = {}) => {
  const store = createMemoryShareStore();
  await store.putCampaign(CAMP);
  let n = 0;
  const calls = [];
  const judge = verdict === null ? null : async (a) => { calls.push(a); return { verdict }; };
  const share = createShare({ store, verify: ok("X#1"), judge, now: () => NOW, newId: () => `s${++n}`, ...extra });
  return { store, share, calls };
};
const shot = (share, image = JPEG(), mime = "image/jpeg", user = "u1") => share.submitScreenshot(user, { campaignId: "pre1", image, mime });

test("スクリーンショット: 判定が yes なら、レーダーを解放する。同じ画像は、使い回せない", async () => {
  const { store, share, calls } = await shotSetup("yes");
  const r = await shot(share);
  assert.deepEqual([r.status, r.radar], ["SUCCESS", true]);
  assert.equal(await store.hasRadar("u1"), true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].mime, "image/jpeg");
  const dup = await shot(share, JPEG(), "image/jpeg", "u2"); // 別の人が、同じ画像を出す
  assert.equal(dup.status, "REJECTED");
  assert.equal(dup.reason, "DUPLICATE_POST");
  assert.equal(await store.hasRadar("u2"), false);
});

test("スクリーンショット: no なら却下し、画像は保存しない", async () => {
  const { store, share } = await shotSetup("no");
  const r = await shot(share);
  assert.equal(r.status, "REJECTED");
  assert.equal(r.reason, "SCREENSHOT_MISMATCH");
  assert.equal((await store.listReviews()).length, 0);
  assert.equal(await store.hasRadar("u1"), false);
});

test("スクリーンショット: unsure・判定器なし・LLMの上限超えは、手動確認に回す。一覧に、画像は含めない", async () => {
  for (const [name, verdict, extra] of [["unsure", "unsure", {}], ["判定器なし", null, {}], ["上限", "yes", { llmCap: 0 }]]) {
    const { store, share, calls } = await shotSetup(verdict, extra);
    const r = await shot(share);
    assert.equal(r.status, "MANUAL_REVIEW", name);
    assert.equal(await store.hasRadar("u1"), false, name);
    const list = await share.listReviews();
    assert.equal(list.length, 1, name);
    assert.equal(list[0].image, undefined, name);
    assert.equal(calls.length, name === "上限" ? 0 : calls.length);
  }
});

test("スクリーンショット: 形式・大きさ・先頭の印が正しくない画像は、読めない。上限の回数にも、数えない", async () => {
  const { share, store } = await shotSetup("yes");
  for (const [image, mime] of [["!!", "image/jpeg"], [JPEG(), "image/gif"], [Buffer.from("not an image").toString("base64"), "image/jpeg"], [Buffer.alloc(260 * 1024, 1).toString("base64"), "image/jpeg"], [undefined, "image/png"]]) {
    const r = await shot(share, image, mime);
    assert.equal(r.reason, "SCREENSHOT_INVALID");
  }
  assert.equal(store.subs.length, 0);
});

test("スクリーンショット: 手動確認で承認すると解放し、画像を消す。却下しても、画像を消す", async () => {
  const { store, share } = await shotSetup("unsure");
  await shot(share, JPEG(1), "image/jpeg", "u1");
  await shot(share, JPEG(2), "image/jpeg", "u2");
  const [a, b] = await share.listReviews();
  assert.equal((await share.reviewImage(a.id)).image, JPEG(1));
  assert.deepEqual(await share.decideReview(a.id, "approve"), { status: "SUCCESS" });
  assert.equal(await store.hasRadar("u1"), true);
  assert.deepEqual(await share.decideReview(b.id, "reject"), { status: "REJECTED" });
  assert.equal(await store.hasRadar("u2"), false);
  assert.equal((await share.listReviews()).length, 0);
  await assert.rejects(() => share.decideReview(a.id, "approve"), /見つかりません/);
  await assert.rejects(() => share.reviewImage("nope"), /見つかりません/);
});

test("スクリーンショット: すでに解放ずみなら、判定せず成功を返す。操作が不正なら、400", async () => {
  const { share, calls } = await shotSetup("yes");
  await shot(share, JPEG(1));
  const again = await shot(share, JPEG(2));
  assert.equal(again.status, "SUCCESS");
  assert.equal(calls.length, 1);
  const s2 = await shotSetup("unsure");
  await shot(s2.share);
  const [r] = await s2.share.listReviews();
  await assert.rejects(() => s2.share.decideReview(r.id, "maybe"), /操作が不正/);
});
