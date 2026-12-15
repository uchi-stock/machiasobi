"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { allowedUrl, parseCoords, parseName, parseQuery, resolveMapUrl, applyMapUrl, mapsRoutes } = require("./maps");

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
  assert.deepEqual(r, { lat: 35.66171, lng: 139.57672, name: "仙川駅", address: "", url: "https://maps.app.goo.gl/AbCd1234" });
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

// 実際の短縮URLの転送先(Issue #435の確認)。座標は無く、q= に、郵便番号つきの住所と施設名が入っている
const REAL_Q = "https://maps.google.com/?q=%E3%80%92182-0002+%E6%9D%B1%E4%BA%AC%E9%83%BD%E8%AA%BF%E5%B8%83%E5%B8%82%E4%BB%99%E5%B7%9D%E7%94%BA%EF%BC%91%E4%B8%81%E7%9B%AE%EF%BC%94%EF%BC%98%E2%88%92%EF%BC%95+%E3%82%AF%E3%82%A4%E3%83%BC%E3%83%B3%E3%82%BA%E4%BC%8A%E5%8B%A2%E4%B8%B9+%E4%BB%99%E5%B7%9D%E5%BA%97&ftid=0x6018f1bcee9d6645:0x254f298eaae0f6b6&entry=gps&g_st=ic";
const gsi = (body, ok = true) => ({ ok, json: async () => body });
const GSI_HIT = [{ geometry: { coordinates: [139.585617, 35.660942], type: "Point" }, properties: { title: "東京都調布市仙川町一丁目４８番" } }];

test("q= の文字列を、住所と施設名に分ける。郵便番号は取る。住所がなければ、全体を名前にする", () => {
  assert.deepEqual(parseQuery(REAL_Q), { address: "東京都調布市仙川町１丁目４８−５", name: "クイーンズ伊勢丹 仙川店" });
  assert.deepEqual(parseQuery("https://www.google.com/maps?q=%E6%9D%B1%E4%BA%AC%E9%83%BD%E8%AA%BF%E5%B8%83%E5%B8%82%E4%BB%99%E5%B7%9D%E7%94%BA1-1"), { address: "東京都調布市仙川町1-1", name: "" });
  assert.deepEqual(parseQuery("https://www.google.com/maps?q=%E4%BB%99%E5%B7%9D%E9%A7%85"), { address: "", name: "仙川駅" });
  assert.equal(parseQuery("https://www.google.com/maps"), null);
});

test("座標が無い短縮URLは、q= の住所を、国土地理院で座標にする。転送は、住所が読めた時点で止める", async () => {
  const seen = [];
  const fetchFn = async (url) => {
    seen.push(url.split("?")[0]);
    if (url.startsWith("https://msearch.gsi.go.jp/")) return gsi(GSI_HIT);
    return redirect(REAL_Q);
  };
  const r = await resolveMapUrl("https://maps.app.goo.gl/hGNMHCKNMJxv9XBEA?g_st=ic", fetchFn);
  assert.deepEqual([r.lat, r.lng, r.name, r.address], [35.660942, 139.585617, "クイーンズ伊勢丹 仙川店", "東京都調布市仙川町１丁目４８−５"]);
  assert.deepEqual(seen, ["https://maps.app.goo.gl/hGNMHCKNMJxv9XBEA", "https://msearch.gsi.go.jp/address-search/AddressSearch"]);
});

test("住所検索: 見つからなければ座標なし、通信の失敗は取得の失敗、住所のないqは、住所検索をしない", async () => {
  const via = (geo) => async (url) => (url.startsWith("https://msearch.gsi.go.jp/") ? geo(url) : redirect(REAL_Q));
  await assert.rejects(resolveMapUrl("https://maps.app.goo.gl/x", via(async () => gsi([]))), { message: "NOCOORDS" });
  await assert.rejects(resolveMapUrl("https://maps.app.goo.gl/x", via(async () => gsi([], false))), { message: "FETCH" });
  await assert.rejects(resolveMapUrl("https://maps.app.goo.gl/x", via(async () => { throw new Error("net"); })), { message: "FETCH" });
  let geoCalls = 0;
  const nameOnly = async (url) => {
    if (url.startsWith("https://msearch.gsi.go.jp/")) {
      geoCalls++;
    }
    return url.startsWith("https://maps.app.goo.gl/") ? redirect("https://www.google.com/maps?q=%E4%BB%99%E5%B7%9D%E9%A7%85") : page();
  };
  await assert.rejects(resolveMapUrl("https://maps.app.goo.gl/x", nameOnly), { message: "NOCOORDS" });
  assert.equal(geoCalls, 0);
});

class HttpError extends Error { constructor(s, m) { super(m); this.statusCode = s; } }
const found = { lat: 35.66171, lng: 139.57672, name: "仙川駅", url: "https://maps.app.goo.gl/x" };
const URL1 = "https://maps.app.goo.gl/AbCd1234";

test("保存: 新しいURLなら、位置と名前を、地図の値で決める。画面から来た名前・座標は、使わない", async () => {
  const calls = [];
  const resolve = async (u) => { calls.push(u); return found; };
  const a = await applyMapUrl({ name: "", lat: null, lng: null, mapUrl: ` ${URL1} ` }, null, HttpError, resolve);
  assert.deepEqual([a.map, a.spot.lat, a.spot.lng, a.spot.name, a.spot.mapUrl], ["updated", 35.66171, 139.57672, "仙川駅", URL1]);
  const b = await applyMapUrl({ name: "勝手に変えた名前", lat: 1, lng: 2, mapUrl: URL1 }, null, HttpError, resolve);
  assert.deepEqual([b.spot.name, b.spot.lat], ["仙川駅", 35.66171]);
  assert.deepEqual(calls, [URL1, URL1]);
});

test("保存: 同じURLの再保存では、取りに行かず、保存ずみの値を使う。画面から来た値は、使わない。URLが変われば取り直す。座標が無ければ取り直す", async () => {
  let n = 0;
  const resolve = async () => { n++; return found; };
  const prev = { name: "駅", lat: 35.1, lng: 139.1, mapUrl: URL1 };
  const same = await applyMapUrl({ name: "書き換え", lat: 35.2, lng: 139.2, mapUrl: URL1 }, prev, HttpError, resolve);
  assert.deepEqual([same.map, same.spot.name, same.spot.lat, same.spot.lng, n], ["unchanged", "駅", 35.1, 139.1, 0]);
  assert.equal((await applyMapUrl({ mapUrl: "https://maps.app.goo.gl/Other" }, prev, HttpError, resolve)).map, "updated");
  assert.equal((await applyMapUrl({ mapUrl: URL1 }, { ...prev, lat: null }, HttpError, resolve)).map, "updated");
  assert.equal(n, 2);
});

test("保存: URLが無いスポットは、位置と名前があれば、そのまま保存する(従来のスポット)。なければ断る", async () => {
  const never = async () => { throw new Error("呼ばれないはず"); };
  const r = await applyMapUrl({ name: "駅", lat: 1, lng: 2 }, null, HttpError, never);
  assert.deepEqual([r.map, r.spot.lat], ["none", 1]);
  await assert.rejects(applyMapUrl({ name: "駅", lat: null, lng: null }, null, HttpError, never), (e) => e.statusCode === 400 && /GoogleマップのURL/.test(e.message));
  await assert.rejects(applyMapUrl({ name: "", lat: 1, lng: 2 }, null, HttpError, never), { statusCode: 400 });
});

test("保存: 取れなかったときは、保存を断る(座標が古いまま残さない)。施設名がなければ断る。前の名前があれば、それを使う", async () => {
  const fail = (code) => async () => { throw new Error(code); };
  const prev = { name: "駅", lat: 35.1, lng: 139.1, mapUrl: URL1 };
  const other = "https://maps.app.goo.gl/Other";
  await assert.rejects(applyMapUrl({ name: "駅", lat: 35.1, lng: 139.1, mapUrl: other }, prev, HttpError, fail("FETCH")), (e) => e.statusCode === 502 && /開けませんでした/.test(e.message));
  await assert.rejects(applyMapUrl({ mapUrl: URL1 }, null, HttpError, fail("NOCOORDS")), (e) => e.statusCode === 400 && /読み取れません/.test(e.message));
  const noName = async () => ({ ...found, name: "" });
  await assert.rejects(applyMapUrl({ mapUrl: URL1 }, null, HttpError, noName), (e) => e.statusCode === 400 && /施設名がありません/.test(e.message));
  const kept = await applyMapUrl({ mapUrl: other }, prev, HttpError, noName);
  assert.deepEqual([kept.map, kept.spot.name], ["updated", "駅"]);
});

test("ルート: POST /staff/spot は、地図を反映してから保存し、結果の種類を返す", async () => {
  const staff = (method, path, run) => ({ method, path, staff: true, run });
  const saved = [];
  const game = { getContent: async () => ({ spots: [{ name: "駅", lat: 1, lng: 2, mapUrl: URL1 }] }), upsertSpot: async (i, spot) => { saved.push([i, spot]); return { ok: true }; } };
  const [route] = mapsRoutes({ staff, ok: (d) => d, HttpError, game, resolve: async () => found });
  assert.equal(route.path, "/staff/spot");
  const r = await route.run({ body: { index: 0, spot: { name: "", lat: null, lng: null, mapUrl: "https://maps.app.goo.gl/New" } } });
  assert.deepEqual([r.ok, r.map, saved[0][0], saved[0][1].name, saved[0][1].lat], [true, "updated", 0, "仙川駅", 35.66171]);
  const add = await route.run({ body: { spot: { name: "既存の場所", lat: 3, lng: 4 } } });
  assert.deepEqual([add.map, saved[1][0]], ["none", null]); // 追加は、indexなし
});

test("保存: 住所は、地図から決めてスポットに残す。画面から来た住所は、使わない。同じURLの再保存では、前の住所を残す", async () => {
  const withAddr = async () => ({ ...found, address: "東京都調布市仙川町１丁目４８−５" });
  const a = await applyMapUrl({ address: "勝手な住所", mapUrl: URL1 }, null, HttpError, withAddr);
  assert.equal(a.spot.address, "東京都調布市仙川町１丁目４８−５");
  const prev = { name: "駅", lat: 35.1, lng: 139.1, mapUrl: URL1, address: "前の住所" };
  const same = await applyMapUrl({ address: "書き換え", mapUrl: URL1 }, prev, HttpError, withAddr);
  assert.deepEqual([same.map, same.spot.address], ["unchanged", "前の住所"]);
  const none = await applyMapUrl({ name: "駅", lat: 1, lng: 2, address: "書き換え" }, { address: "前の住所" }, HttpError, withAddr);
  assert.deepEqual([none.map, none.spot.address], ["none", "前の住所"]);
  const noAddr = await applyMapUrl({ mapUrl: "https://maps.app.goo.gl/Other" }, prev, HttpError, async () => found); // 取り直して、住所がなければ、古い住所を残さない
  assert.equal("address" in noAddr.spot, false);
});
