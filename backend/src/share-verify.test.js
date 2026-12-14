"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { parsePostUrl, postedAtOf, contentMismatch, accountOf, verifyShare } = require("./share-verify");

const CAMP = {
  targetSns: "ANY",
  requiredText: "仙川",
  requiredHashtags: ["#仙川謎解き"],
  requiredUrl: "https://example.com/next",
  startsAt: Date.parse("2027-06-01T00:00:00+09:00"),
  endsAt: Date.parse("2027-08-31T23:59:59+09:00"),
};
const html = (body, date = "June 10, 2027") =>
  `<blockquote class="twitter-tweet"><p lang="ja" dir="ltr">${body}</p>&mdash; a (@a) <a href="https://x.com/a/status/1?ref_src=twsrc%5Etfw">${date}</a></blockquote>\n`;
const okFetch = (h) => async () => ({ ok: true, status: 200, json: async () => ({ html: h, author_url: "https://x.com/a" }) });
const statusFetch = (status) => async () => ({ ok: false, status, json: async () => ({}) });
const GOOD = html('仙川で遊んだ！ <a href="https://t.co/x">example.com/next</a> <a href="https://twitter.com/hashtag/%E4%BB%99%E5%B7%9D%E8%AC%8E%E8%A7%A3%E3%81%8D">#仙川謎解き</a>');

test("parsePostUrl: X の形は、正規のURLに直る（twitter.com・モバイルも）", () => {
  const p = parsePostUrl("https://twitter.com/jack/status/20?s=20");
  assert.deepEqual([p.sns, p.postId, p.url], ["X", "20", "https://x.com/jack/status/20"]);
  assert.equal(parsePostUrl("https://mobile.twitter.com/jack/status/20").postId, "20");
});

test("parsePostUrl: Instagram の投稿・リール", () => {
  assert.equal(parsePostUrl("https://www.instagram.com/p/Cabc_123-x/").postId, "Cabc_123-x");
  assert.equal(parsePostUrl("https://instagram.com/reel/Cabc_123-x/?igsh=1").url, "https://www.instagram.com/reel/Cabc_123-x/");
});

test("parsePostUrl: 許可しない形は null（http・認証情報・ポート・別ドメイン・なりすまし）", () => {
  for (const u of [
    "http://x.com/a/status/1", `https://u:p${"@"}x.com/a/status/1`, "https://x.com:8080/a/status/1",
    "https://evil.example/x.com/a/status/1", "https://x.com.evil.example/a/status/1", "https://x.com/a/status/abc",
    "https://x.com/a/likes", "javascript:alert(1)", "", null, "https://www.instagram.com/explore/",
  ]) assert.equal(parsePostUrl(u), null, String(u));
});

test("postedAtOf: 日付の文字列を YYYY-MM-DD にする", () => {
  assert.equal(postedAtOf(html("x", "March 21, 2006")), "2006-03-21");
  assert.equal(postedAtOf("<p>no date</p>"), null);
});

test("contentMismatch: 文言・ハッシュタグ・URL", () => {
  assert.equal(contentMismatch("仙川 example.com/next #仙川謎解き", CAMP), null);
  assert.equal(contentMismatch("example.com/next #仙川謎解き", { ...CAMP, requiredText: "ひみつ" }), "TEXT_MISSING");
  assert.equal(contentMismatch("仙川 example.com/next", CAMP), "HASHTAG_MISSING");
  assert.equal(contentMismatch("仙川 #仙川謎解きの旅 example.com/next", CAMP), "HASHTAG_MISSING"); // 別のタグの前方一致は、不可
  assert.equal(contentMismatch("仙川 #仙川謎解き", CAMP), "URL_MISSING");
});

test("verifyShare: 条件を満たす X の投稿は SUCCESS", async () => {
  const r = await verifyShare({ postUrl: "https://x.com/a/status/1", campaign: CAMP, fetchImpl: okFetch(GOOD) });
  assert.equal(r.status, "SUCCESS");
  assert.equal(r.postKey, "X#1");
  assert.equal(r.postedAt, "2027-06-10");
  assert.equal(r.account, "a"); // 投稿者のアカウント名は、そのまま(ハッシュ化せず)取れる(#358)
});

test("accountOf: Xのauthor_urlから、アカウント名を取り出す。取れない形はnull", () => {
  assert.equal(accountOf("https://x.com/Sengawa_ev"), "Sengawa_ev");
  assert.equal(accountOf("https://twitter.com/a_b/"), "a_b");
  assert.equal(accountOf("https://www.x.com/abc"), "abc");
  assert.equal(accountOf("https://x.com/a/status/1"), null);
  assert.equal(accountOf("https://example.com/a"), null);
  assert.equal(accountOf(null), null);
});

test("verifyShare: 存在しない投稿は REJECTED（NOT_FOUND）", async () => {
  const r = await verifyShare({ postUrl: "https://x.com/a/status/1", campaign: CAMP, fetchImpl: statusFetch(404) });
  assert.deepEqual([r.status, r.reason], ["REJECTED", "NOT_FOUND"]);
});

test("verifyShare: 一時的な失敗（429・500・例外）は PENDING。不正扱いにしない", async () => {
  for (const f of [statusFetch(429), statusFetch(500), async () => { throw new Error("timeout"); }]) {
    const r = await verifyShare({ postUrl: "https://x.com/a/status/1", campaign: CAMP, fetchImpl: f });
    assert.equal(r.status, "PENDING");
  }
});

test("verifyShare: 期間外・本文の不一致は REJECTED", async () => {
  const before = await verifyShare({ postUrl: "https://x.com/a/status/1", campaign: CAMP, fetchImpl: okFetch(html("仙川 example.com/next #仙川謎解き", "May 1, 2027")) });
  assert.deepEqual([before.status, before.reason], ["REJECTED", "BEFORE_PERIOD"]);
  const after = await verifyShare({ postUrl: "https://x.com/a/status/1", campaign: CAMP, fetchImpl: okFetch(html("仙川 example.com/next #仙川謎解き", "September 1, 2027")) });
  assert.equal(after.reason, "AFTER_PERIOD");
  const text = await verifyShare({ postUrl: "https://x.com/a/status/1", campaign: CAMP, fetchImpl: okFetch(html("こんにちは")) });
  assert.equal(text.reason, "TEXT_MISSING");
});

test("verifyShare: 日付が読めないときは PENDING", async () => {
  const r = await verifyShare({ postUrl: "https://x.com/a/status/1", campaign: CAMP, fetchImpl: okFetch(html("仙川 example.com/next #仙川謎解き", "不明")) });
  assert.deepEqual([r.status, r.reason], ["PENDING", "DATE_UNKNOWN"]);
});

test("verifyShare: 対象外のSNS・不正なURL・Instagramは、サーバーから接続しない", async () => {
  let called = 0;
  const f = async () => { called += 1; return { ok: true, status: 200, json: async () => ({}) }; };
  assert.equal((await verifyShare({ postUrl: "https://evil.example/", campaign: CAMP, fetchImpl: f })).reason, "INVALID_URL");
  assert.equal((await verifyShare({ postUrl: "https://x.com/a/status/1", campaign: { ...CAMP, targetSns: "INSTAGRAM" }, fetchImpl: f })).reason, "SNS_NOT_TARGET");
  const ig = await verifyShare({ postUrl: "https://www.instagram.com/p/Cabc_123/", campaign: CAMP, fetchImpl: f });
  assert.deepEqual([ig.status, ig.reason], ["PENDING", "SNS_NOT_SUPPORTED_YET"]);
  assert.equal(called, 0);
});

test("verifyShare: リダイレクトは追わず、接続先は固定のoEmbedだけ", async () => {
  let seen;
  await verifyShare({ postUrl: "https://x.com/a/status/1", campaign: CAMP, fetchImpl: async (url, opt) => { seen = [url, opt.redirect]; return { ok: false, status: 404 }; } });
  assert.match(seen[0], /^https:\/\/publish\.x\.com\/oembed\?/);
  assert.equal(seen[1], "error");
});
