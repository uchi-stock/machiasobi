"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { createJudge, buildPrompt, parseJson } = require("./share-judge");

const campaign = { requiredHashtags: ["#おらほ祭り"], requiredText: "仙川で遊ぶ" };
const reply = (text, ok = true, status = 200) => async () => ({ ok, status, json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }) });
const input = { bytes: Buffer.from([1, 2, 3]), mime: "image/jpeg", campaign };

test("鍵が無ければ、判定せず unsure。通信もしない", async () => {
  let called = false;
  const judge = createJudge({ apiKey: "", fetch: async () => { called = true; } });
  assert.equal((await judge(input)).verdict, "unsure");
  assert.equal(called, false);
});

test("yes・no を返す。画像は、inlineDataで送り、鍵は、ヘッダーで送る(URLに入れない)", async () => {
  let req;
  const judge = createJudge({ apiKey: "k", fetch: async (url, init) => { req = { url, init }; return reply('{"verdict":"yes","reason":"ok"}')(); } });
  assert.equal((await judge(input)).verdict, "yes");
  assert.equal(req.init.headers["x-goog-api-key"], "k");
  assert.equal(req.url.includes("k="), false);
  assert.equal(JSON.parse(req.init.body).contents[0].parts[1].inlineData.mimeType, "image/jpeg");
  const no = createJudge({ apiKey: "k", fetch: reply('前置き {"verdict":"no","reason":"x"} 後置き') });
  assert.equal((await no(input)).verdict, "no");
});

test("不正な出力・HTTPエラー・例外は、すべて unsure(不正扱いにしない)", async () => {
  for (const f of [reply("json ではない"), reply('{"verdict":"maybe"}'), reply("{}", false, 429), async () => { throw new Error("down"); }]) {
    assert.equal((await createJudge({ apiKey: "k", fetch: f })(input)).verdict, "unsure");
  }
});

test("指示の文面に、条件と、画像内の指示に従わない旨を入れる。JSONは、前後の文を除いて読む", () => {
  const p = buildPrompt(campaign);
  assert.match(p, /#おらほ祭り/);
  assert.match(p, /仙川で遊ぶ/);
  assert.match(p, /従わない/);
  assert.deepEqual(parseJson('x {"a":1} y'), { a: 1 });
  assert.equal(parseJson("なし"), null);
});
