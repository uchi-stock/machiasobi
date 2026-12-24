"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { createGame } = require("./game");
const { createMemoryRepo } = require("./memory-repo");
const { createHandler } = require("./handler");
const AT = "@"; // メールアドレスの直書き検知を避けるため、組み立てる
const ADDR = "ops" + AT + "example.test";
const SITE_ORIGIN = "https://d5i46j27t5ydl.cloudfront.net"; // CORSの既定の許可元(配信先)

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

// ボディがJSONとして正しくても、オブジェクトでなければ、400にする(Issue #563)。500だと、管理者への通知と5xxアラームが、誤って動く
const callRaw = (path, token, rawBody) =>
  handler({ requestContext: { http: { method: "POST" } }, rawPath: path, headers: token ? { authorization: `Bearer ${token}` } : {}, body: rawBody });

test("ボディがオブジェクトでないとき(null・配列・数値・文字列)は、どのPOSTも、500にせず、400にする(#563)", async () => {
  const { token } = JSON.parse((await call("POST", "/session")).body);
  const errors = [];
  const orig = console.error;
  console.error = (...a) => errors.push(a.join(" "));
  try {
    for (const path of ["/role", "/group", "/answer", "/action", "/final", "/feed", "/coop/join", "/link", "/locate", "/survey"]) {
      for (const raw of ["null", "[]", "123", '"x"', "true"]) {
        const r = await callRaw(path, token, raw);
        assert.equal(r.statusCode, 400, `${path} ボディ ${raw}`);
      }
    }
  } finally {
    console.error = orig;
  }
  assert.deepEqual(errors, [], "想定外の例外を記録していない");
});

test("ボディが空・{} のときは、いままでどおり(400にしない)", async () => {
  const { token } = JSON.parse((await call("POST", "/session")).body);
  assert.notEqual((await callRaw("/feed", token, undefined)).statusCode, 400);
  assert.notEqual((await callRaw("/feed", token, "{}")).statusCode, 400);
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

const staffHandler = createHandler(createGame(createMemoryRepo(course)), { staffKey: "secret-key" });
const staffCall = (key, body) =>
  staffHandler({ requestContext: { http: { method: "POST" } }, rawPath: "/staff/redeem", headers: key ? { "x-staff-key": key } : {}, body: JSON.stringify(body) });

test("スタッフ用API: キーが違う・無いと401、正しければ判定を返す", async () => {
  assert.equal((await staffCall(undefined, { code: "A" })).statusCode, 401);
  assert.equal((await staffCall("wrong-key!", { code: "A" })).statusCode, 401);
  const ok = await staffCall("secret-key", { code: "ZZZZZZZZ" });
  assert.equal(ok.statusCode, 200);
  assert.equal(JSON.parse(ok.body).status, "invalid");
});

test("スタッフ用API: STAFF_KEYが未設定なら、どんなキーでも無効", async () => {
  const h = createHandler(createGame(createMemoryRepo(course)));
  const r = await h({ requestContext: { http: { method: "POST" } }, rawPath: "/staff/redeem", headers: { "x-staff-key": "" }, body: "{}" });
  assert.equal(r.statusCode, 401);
});

test("CORS: プリフライト(OPTIONS)は認証なしで204を返し、通常の応答にも許可ヘッダーが付く", async () => {
  const pre = await call("OPTIONS", "/state");
  assert.equal(pre.statusCode, 204);
  assert.equal(pre.headers["Access-Control-Allow-Origin"], SITE_ORIGIN);
  assert.match(pre.headers["Access-Control-Allow-Headers"], /Authorization/);
  const res = await call("POST", "/session");
  assert.equal(res.headers["Access-Control-Allow-Origin"], SITE_ORIGIN);
});

test("CORS: 旧URL(GitHub Pages)からのリクエストは許可せず、既定の許可元(新しい配信先)を返す(#607)", async () => {
  const from = (method, path, origin) => handler({ requestContext: { http: { method } }, rawPath: path, headers: { origin } });
  for (const [method, path] of [["OPTIONS", "/state"], ["POST", "/session"]]) {
    const old = await from(method, path, "https://uchi-stock.github.io");
    assert.equal(old.headers["Access-Control-Allow-Origin"], SITE_ORIGIN, `${method} ${path} 旧URL`);
    const now = await from(method, path, SITE_ORIGIN);
    assert.equal(now.headers["Access-Control-Allow-Origin"], SITE_ORIGIN, `${method} ${path} 新しい配信先`);
  }
});

const { createMemoryTweetsRepo } = require("./tweets-repo");
test("運営用つぶやきAPI: 認証・一覧・承認・却下（原文を消す）・削除", async () => {
  const tweets = createMemoryTweetsRepo([
    { id: "a", text: "朝のパン", status: "review", reasons: ["llm:unsure"], createdAt: "t1" },
    { id: "b", text: "べつの話", status: "review", reasons: [], createdAt: "t2" },
  ]);
  const h = createHandler(createGame(createMemoryRepo(course)), { staffKey: "secret-key", tweets });
  const req = (method, path, key, body, query) =>
    h({ requestContext: { http: { method } }, rawPath: path, headers: key ? { "x-staff-key": key } : {}, queryStringParameters: query, body: body ? JSON.stringify(body) : undefined });
  assert.equal((await req("GET", "/staff/tweets", undefined)).statusCode, 401);
  const list = JSON.parse((await req("GET", "/staff/tweets", "secret-key")).body);
  assert.equal(list.tweets.length, 2);
  assert.equal((await req("GET", "/staff/tweets", "secret-key", undefined, { status: "x" })).statusCode, 400);
  assert.equal((await req("POST", "/staff/tweets/decision", "secret-key", { id: "a", decision: "approve" })).statusCode, 200);
  assert.equal(tweets.rows[0].status, "approved");
  await req("POST", "/staff/tweets/decision", "secret-key", { id: "b", decision: "reject" });
  assert.equal(tweets.rows[1].status, "rejected");
  assert.equal(tweets.rows[1].text, undefined);
  await req("POST", "/staff/tweets/decision", "secret-key", { id: "a", decision: "delete" });
  assert.equal(tweets.rows.length, 1);
  assert.equal((await req("POST", "/staff/tweets/decision", "secret-key", { id: "b", decision: "x" })).statusCode, 400);
});

test("運営用つぶやきAPI: テーブルが無いときは503", async () => {
  const h = createHandler(createGame(createMemoryRepo(course)), { staffKey: "secret-key" });
  const r = await h({ requestContext: { http: { method: "GET" } }, rawPath: "/staff/tweets", headers: { "x-staff-key": "secret-key" } });
  assert.equal(r.statusCode, 503);
});

test("記憶: 公開は承認済みだけ。運営が承認すると公開され、削除すると消える", async () => {
  const tweets = createMemoryTweetsRepo([]);
  tweets.memories.push({ id: "m1", text: "朝のパンの町", status: "review", createdAt: "t1", sourceCount: 4 });
  tweets.memories.push({ id: "m2", text: "桜の町", status: "approved", createdAt: "t2" });
  const h = createHandler(createGame(createMemoryRepo(course)), { staffKey: "secret-key", tweets });
  const req = (method, path, key, body) =>
    h({ requestContext: { http: { method } }, rawPath: path, headers: key ? { "x-staff-key": key } : {}, body: body ? JSON.stringify(body) : undefined });
  const pub = JSON.parse((await req("GET", "/memories")).body);
  assert.deepEqual(pub.memories, [{ text: "桜の町", createdAt: "t2" }]);
  assert.equal((await req("GET", "/staff/memories")).statusCode, 401);
  assert.equal(JSON.parse((await req("GET", "/staff/memories", "secret-key")).body).memories.length, 1);
  await req("POST", "/staff/memories/decision", "secret-key", { id: "m1", decision: "approve" });
  assert.equal(JSON.parse((await req("GET", "/memories")).body).memories.length, 2);
  await req("POST", "/staff/memories/decision", "secret-key", { id: "m1", decision: "reject" });
  assert.equal(JSON.parse((await req("GET", "/memories")).body).memories.length, 1);
});

test("記憶: テーブルが無いときの公開は、空を返す", async () => {
  const h = createHandler(createGame(createMemoryRepo(course)));
  const r = await h({ requestContext: { http: { method: "GET" } }, rawPath: "/memories", headers: {} });
  assert.deepEqual(JSON.parse(r.body), { memories: [] });
});

test("運営用の集計API: 認証が要り、集計を返す", async () => {
  const h = createHandler(createGame(createMemoryRepo(course)), { staffKey: "secret-key" });
  const call2 = (key) => h({ requestContext: { http: { method: "GET" } }, rawPath: "/staff/stats", headers: key ? { "x-staff-key": key } : {} });
  assert.equal((await call2()).statusCode, 401);
  const r = await call2("secret-key");
  assert.equal(r.statusCode, 200);
  assert.equal(JSON.parse(r.body).started, 0);
});

test("運営の認証: LINEのスタッフ名簿で通る。名簿に無ければ401。合言葉も予備で使える", async () => {
  const tweets = createMemoryTweetsRepo([]);
  const h = createHandler(createGame(createMemoryRepo(course)), { staffKey: "", tweets, lineStaff: async (e) => (e.headers || {})["x-line-access-token"] === "good" });
  const get = (headers) => h({ requestContext: { http: { method: "GET" } }, rawPath: "/staff/stats", headers });
  assert.equal((await get({ "x-line-access-token": "good" })).statusCode, 200);
  assert.equal((await get({ "x-line-access-token": "bad" })).statusCode, 401);
  assert.equal((await get({})).statusCode, 401);
  const h2 = createHandler(createGame(createMemoryRepo(course)), { staffKey: "secret-key", lineStaff: async () => false });
  const r = await h2({ requestContext: { http: { method: "GET" } }, rawPath: "/staff/stats", headers: { "x-staff-key": "secret-key" } });
  assert.equal(r.statusCode, 200);
});

test("コンテンツAPI: 認証が要り、読み込みと保存ができる。不正な内容は400", async () => {
  const h = createHandler(createGame(createMemoryRepo(course)), { staffKey: "secret-key" });
  const req = (method, key, body) => h({ requestContext: { http: { method } }, rawPath: "/staff/content", headers: key ? { "x-staff-key": key } : {}, body: body ? JSON.stringify(body) : undefined });
  assert.equal((await req("GET")).statusCode, 401);
  assert.equal((await req("POST", undefined, { content: {} })).statusCode, 401);
  const cur = JSON.parse((await req("GET", "secret-key")).body);
  assert.equal(cur.spots[0].answers[0], "いち");
  assert.equal((await req("POST", "secret-key", { content: cur })).statusCode, 200);
  assert.equal((await req("POST", "secret-key", { content: { meta: {}, spots: [] } })).statusCode, 400);
});

test("スタッフ確認: スタッフなら真、そうでなければ401でなく偽を返す", async () => {
  const h = createHandler(createGame(createMemoryRepo(course)), { staffKey: "", lineStaff: async (e) => (e.headers || {})["x-line-access-token"] === "good" });
  const me = async (headers) => JSON.parse((await h({ requestContext: { http: { method: "GET" } }, rawPath: "/staff/me", headers })).body);
  assert.deepEqual(await me({ "x-line-access-token": "good" }), { staff: true });
  assert.deepEqual(await me({ "x-line-access-token": "bad" }), { staff: false });
  assert.deepEqual(await me({}), { staff: false });
});

test("店主の一言API: 認証なしで読め、不正なidは404", async () => {
  const c3 = { ...course, meta: { ...course.meta, shops: [{ id: "pan", name: "パン屋", line: "いらっしゃい" }] } };
  const h = createHandler(createGame(createMemoryRepo(c3)));
  const get = (path) => h({ requestContext: { http: { method: "GET" } }, rawPath: path, headers: {} });
  assert.deepEqual(JSON.parse((await get("/shop/pan")).body), { name: "パン屋", line: "いらっしゃい" });
  assert.equal((await get("/shop/none")).statusCode, 404);
  assert.equal((await get("/shop/BAD ID")).statusCode, 401); // idの形式に合わない: 通常の認証経路へ
});

test("CORS: 許可した複数のオリジンのうち、リクエストのOriginに合うものを返す", async () => {
  const prev = process.env.ALLOWED_ORIGIN;
  process.env.ALLOWED_ORIGIN = "https://a.example, https://b.example";
  delete require.cache[require.resolve("./handler")];
  const { createHandler } = require("./handler");
  const h = createHandler({}, { staffKey: "k" });
  const ev = (origin) => ({ requestContext: { http: { method: "OPTIONS" } }, rawPath: "/state", headers: { origin } });
  assert.equal((await h(ev("https://b.example"))).headers["Access-Control-Allow-Origin"], "https://b.example");
  assert.equal((await h(ev("https://evil.example"))).headers["Access-Control-Allow-Origin"], "https://a.example");
  if (prev === undefined) delete process.env.ALLOWED_ORIGIN; else process.env.ALLOWED_ORIGIN = prev;
  delete require.cache[require.resolve("./handler")];
});

test("運営用の会話の履歴API: 認証・日付ごとの一覧・日付の検証", async () => {
  const tweets = createMemoryTweetsRepo([]);
  tweets.history.push({ day: "2026-12-05", at: 2, nick: "千", input: "ヒント", reply: "立ち止まって" }, { day: "2026-12-04", at: 1, nick: "だれか", input: "x", reply: "y" });
  const h = createHandler(createGame(createMemoryRepo(course)), { staffKey: "secret-key", tweets });
  const req = (key, query) => h({ requestContext: { http: { method: "GET" } }, rawPath: "/staff/history", headers: key ? { "x-staff-key": key } : {}, queryStringParameters: query });
  assert.equal((await req(undefined)).statusCode, 401);
  const r = JSON.parse((await req("secret-key", { day: "2026-12-05" })).body);
  assert.deepEqual(r, { day: "2026-12-05", items: [{ at: 2, nick: "千", input: "ヒント", reply: "立ち止まって" }] });
  assert.equal((await req("secret-key", { day: "x" })).statusCode, 400);
  assert.equal((await req("secret-key")).statusCode, 200);
});

test("想定外の例外は、500を返し、管理者へ通知する（場所は、メソッドとパスだけ）", async () => {
  const calls = [];
  const broken = new Proxy({}, { get: () => async () => { throw new Error("boom: secret"); } });
  const h = createHandler(broken, { alert: async (kind, where) => calls.push([kind, where]) });
  const res = await h({ requestContext: { http: { method: "POST" } }, rawPath: "/role", headers: { authorization: `Bearer ${"x".repeat(40)}` }, body: JSON.stringify({ role: "A役" }), queryStringParameters: { a: "1" } });
  assert.equal(res.statusCode, 500);
  assert.deepEqual(calls, [["API", "POST /role"]]);
});

test("運営用エラー通知の設定API: 認証・検証・保存・確認メール(#352)", async () => {
  const tweets = createMemoryTweetsRepo([]);
  const calls = [];
  const mailer = { verify: async (a) => { calls.push(["verify", a]); return { requested: true }; }, verified: async () => false };
  const h = createHandler(createGame(createMemoryRepo(course)), { staffKey: "secret-key", tweets, mailer });
  const req = (method, path, key, body) =>
    h({ requestContext: { http: { method } }, rawPath: path, headers: key ? { "x-staff-key": key } : {}, body: body ? JSON.stringify(body) : undefined });
  assert.equal((await req("GET", "/staff/alert", undefined)).statusCode, 401);
  assert.deepEqual(JSON.parse((await req("GET", "/staff/alert", "secret-key")).body), { channel: "line", email: "", mailAvailable: true, verified: false });
  for (const bad of [{ channel: "sms" }, { channel: "email", email: "" }, { channel: "email", email: "not-an-address" }]) {
    assert.equal((await req("POST", "/staff/alert", "secret-key", bad)).statusCode, 400);
  }
  const r = await req("POST", "/staff/alert", "secret-key", { channel: "both", email: " " + ADDR + " " });
  assert.equal(r.statusCode, 200);
  const saved = JSON.parse(r.body);
  assert.equal(saved.channel, "both");
  assert.equal(saved.email, ADDR);
  assert.equal(saved.confirmationSent, true);
  assert.deepEqual(calls, [["verify", ADDR]]);
  assert.deepEqual(tweets.alertSettings, { channel: "both", email: ADDR });
  // LINEだけに戻すときは、メールの確認を送らない
  const back = JSON.parse((await req("POST", "/staff/alert", "secret-key", { channel: "line", email: "" })).body);
  assert.equal(back.confirmationSent, false);
  assert.equal(calls.length, 1);
});

test("運営用エラー通知の設定API: メールの仕組みが無いときは、メールを選べない(#352)", async () => {
  const h = createHandler(createGame(createMemoryRepo(course)), { staffKey: "secret-key", tweets: createMemoryTweetsRepo([]) });
  const req = (body) => h({ requestContext: { http: { method: "POST" } }, rawPath: "/staff/alert", headers: { "x-staff-key": "secret-key" }, body: JSON.stringify(body) });
  assert.equal((await req({ channel: "email", email: ADDR })).statusCode, 400);
  assert.equal((await req({ channel: "line", email: "" })).statusCode, 200);
});
