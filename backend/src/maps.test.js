"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { allowedUrl, parseCoords, parseName, resolveMapUrl, mapsRoutes } = require("./maps");

const LONG = "https://www.google.com/maps/place/%E4%BB%99%E5%B7%9D%E9%A7%85/@35.6616,139.5766,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d35.66171!4d139.57672!16s";

test("許可するURLは、httpsのGoogleマップだけ。他のホスト・http・認証つき・ポートつきは、断る", () => {
  assert.ok(allowedUrl("https://maps.app.goo.gl/AbCd1234"));
  assert.ok(allowedUrl(LONG));
  assert.ok(allowedUrl("https://goo.gl/maps/abc"));
  for (const bad of ["http://maps.app.goo.gl/x", "https://goo.gl/other", "https://evil.example/maps", "https://maps.app.goo.gl.evil.example/x", "https://user:pw" + "@" + "maps.app.goo.gl/x", "https://maps.app.goo.gl:8443/x", "https://169.254.169.254/", "file:///etc/passwd", "", null]) {
    assert.equal(allowedUrl(bad), false, String(bad));
  }
});

test("座標は、ピンの位置(!3d!4d)を優先し、なければ @ 、q= の順に読む", () => {
  assert.deepEqual(parseCoords(LONG), { lat: 35.66171, lng: 139.57672 });
  assert.deepEqual(parseCoords("https://www.google.com/maps/@35.6616,139.5766,17z"), { lat: 35.6616, lng: 139.5766 });
  assert.deepEqual(parseCoords("https://www.google.com/maps?q=35.66,139.57"), { lat: 35.66, lng: 139.57 });
  assert.equal(parseCoords("https://www.google.com/maps/@95.0,139.5,17z"), null);
  assert.equal(parseCoords("https://www.google.com/maps/place/x"), null);
});

test("施設名は /place/ から読む。+ は空白。座標だけの名前は、名前にしない", () => {
  assert.equal(parseName(LONG), "仙川駅");
  assert.equal(parseName("https://www.google.com/maps/place/Tsuburaya+Studio/@35.6,139.5,17z"), "Tsuburaya Studio");
  assert.equal(parseName("https://www.google.com/maps/place/35.66171,139.57672/@35.6,139.5,17z"), "");
  assert.equal(parseName("https://www.google.com/maps/@35.6,139.5,17z"), "");
});

const redirect = (to) => ({ status: 302, headers: new Headers({ location: to }) });
const page = () => ({ status: 200, headers: new Headers() });

test("短縮URLは、転送先をたどって、座標と施設名を返す", async () => {
  const seen = [];
  const fetchFn = async (url) => { seen.push(url); return url.startsWith("https://maps.app.goo.gl/") ? redirect(LONG) : page(); };
  const r = await resolveMapUrl("https://maps.app.goo.gl/AbCd1234", fetchFn);
  assert.deepEqual(r, { lat: 35.66171, lng: 139.57672, name: "仙川駅", url: "https://maps.app.goo.gl/AbCd1234" });
  assert.deepEqual(seen, ["https://maps.app.goo.gl/AbCd1234"]); // 長いURLに着いたら、ページは取りに行かない
});

test("同意画面(consent.google.com)に飛ばされても、continue= の元のURLに戻る", async () => {
  const consent = "https://consent.google.com/m?continue=" + encodeURIComponent(LONG) + "&gl=DE";
  const fetchFn = async (url) => (url.startsWith("https://maps.app.goo.gl/") ? redirect(consent) : page());
  assert.equal((await resolveMapUrl("https://maps.app.goo.gl/x", fetchFn)).name, "仙川駅");
});

test("転送先が許可ホスト以外なら、取りに行かず、断る(SSRF)", async () => {
  let calls = 0;
  const fetchFn = async () => { calls++; return redirect("http://169.254.169.254/latest/meta-data/"); };
  await assert.rejects(resolveMapUrl("https://maps.app.goo.gl/x", fetchFn), { message: "HOST" });
  assert.equal(calls, 1);
});

test("転送が続きすぎる・取得に失敗・座標なしは、それぞれ別のコードで断る", async () => {
  await assert.rejects(resolveMapUrl("https://maps.app.goo.gl/x", async () => redirect("https://maps.app.goo.gl/y")), { message: "FETCH" });
  await assert.rejects(resolveMapUrl("https://maps.app.goo.gl/x", async () => { throw new Error("network"); }), { message: "FETCH" });
  await assert.rejects(resolveMapUrl("https://maps.app.goo.gl/x", async () => page()), { message: "NOCOORDS" });
  await assert.rejects(resolveMapUrl("https://example.com/", async () => page()), { message: "HOST" });
  await assert.rejects(resolveMapUrl("https://maps.app.goo.gl/" + "a".repeat(400), async () => page()), { message: "HOST" });
});

test("ルート: 成功は200、URLの誤りは400、取得の失敗は502。メッセージは、運営向けの文", async () => {
  class HttpError extends Error { constructor(s, m) { super(m); this.statusCode = s; } }
  const staff = (method, path, run) => ({ method, path, staff: true, run });
  const [route] = mapsRoutes({ staff, ok: (d) => ({ statusCode: 200, d }), HttpError, fetch: async (u) => (u.includes("goo.gl") ? redirect(LONG) : page()) });
  assert.equal(route.path, "/staff/spot/resolve");
  assert.equal((await route.run({ body: { url: "https://maps.app.goo.gl/x" } })).d.name, "仙川駅");
  await assert.rejects(route.run({ body: { url: "https://evil.example/" } }), (e) => e.statusCode === 400 && /GoogleマップのURL/.test(e.message));
  const [bad] = mapsRoutes({ staff, ok: (d) => d, HttpError, fetch: async () => { throw new Error("x"); } });
  await assert.rejects(bad.run({ body: { url: "https://maps.app.goo.gl/x" } }), (e) => e.statusCode === 502);
});
