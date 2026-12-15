"use strict";

// GoogleマップのURLから、座標と施設名を取り出す(Issue #435)。運営画面の「地図から取得」が使う。
// 短縮URL(maps.app.goo.gl)は、転送先をたどる。Googleの APIキーは使わない。
// サーバーが任意のURLを取りに行くことになる(SSRF)ので、許可するのは Googleマップのホストだけ。転送先も毎回確かめる
const ALLOWED_HOSTS = new Set(["maps.app.goo.gl", "goo.gl", "www.google.com", "google.com", "maps.google.com", "www.google.co.jp", "google.co.jp"]);
const MAX_HOPS = 5;
const TIMEOUT_MS = 4000; // 1回の取得の上限
const TOTAL_MS = 6000; // 全体の上限(Lambdaの待ち時間は10秒)
const MAX_URL_LENGTH = 400;
// 国土地理院の住所検索API(キー不要)。短縮URLの転送先に座標が無いとき、住所から座標を引く
const GSI_URL = "https://msearch.gsi.go.jp/address-search/AddressSearch";

// 許可するURLか(https・許可ホスト。goo.gl は /maps だけ)
function allowedUrl(raw) {
  try {
    const u = new URL(String(raw));
    if (u.protocol !== "https:" || u.username || u.password || u.port) return false;
    if (!ALLOWED_HOSTS.has(u.hostname)) return false;
    return u.hostname !== "goo.gl" || u.pathname.startsWith("/maps");
  } catch {
    return false;
  }
}

const num = (s) => Number.parseFloat(s);
const inRange = (lat, lng) => Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

// 長いURLから座標を読む。ピンの位置(!3d…!4d…)を優先し、なければ、地図の中心(@緯度,経度)、q=・ll= の順
function parseCoords(url) {
  const patterns = [/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/, /@(-?\d+\.\d+),(-?\d+\.\d+)/, /[?&](?:q|ll|query)=(-?\d+\.\d+)(?:,|%2C)(-?\d+\.\d+)/];
  for (const re of patterns) {
    const m = re.exec(url);
    if (m && inRange(num(m[1]), num(m[2]))) return { lat: num(m[1]), lng: num(m[2]) };
  }
  return null;
}

// /maps/place/<施設名>/ から施設名を読む。座標だけの文字(35.6,139.5)は、名前にしない
function parseName(url) {
  const m = /\/maps\/place\/([^/@?]+)/.exec(url);
  if (!m) return "";
  try {
    const name = decodeURIComponent(m[1].replace(/\+/g, " ")).trim();
    return /^-?\d+\.\d+\s*,\s*-?\d+\.\d+$/.test(name) ? "" : name.slice(0, 100);
  } catch {
    return "";
  }
}

// 座標が無いURLは、q=〒182-0002 東京都…１丁目４８−５ 施設名 の形。郵便番号を取り、先頭の住所と、残りの施設名に分ける
function parseQuery(url) {
  let q;
  try {
    q = new URL(url).searchParams.get("q");
  } catch {
    return null;
  }
  const text = String(q || "").replace(/^〒?\s*\d{3}-?\d{4}[\s\u3000]*/, "").trim();
  const tokens = text.split(/[\s\u3000]+/).filter(Boolean);
  if (!tokens.length) return null;
  const isAddress = /[都道府県]/.test(tokens[0]) && /[0-9０-９一二三四五六七八九十]/.test(tokens[0]);
  return isAddress ? { address: tokens[0], name: tokens.slice(1).join(" ").slice(0, 100) } : { address: "", name: text.slice(0, 100) };
}

// 住所 → 座標(国土地理院)。見つからなければ null。通信の失敗は Error("FETCH")
async function geocode(address, fetchFn, budgetMs) {
  let res;
  try {
    res = await fetchFn(`${GSI_URL}?q=${encodeURIComponent(address)}`, { signal: AbortSignal.timeout(Math.max(500, Math.min(3000, budgetMs))) });
    if (!res.ok) throw new Error("http");
    const [first] = await res.json();
    const [lng, lat] = (first && first.geometry && first.geometry.coordinates) || [];
    return inRange(lat, lng) ? { lat, lng } : null;
  } catch (e) {
    throw new Error("FETCH", { cause: e });
  }
}

// 同意画面(consent.google.com)に飛ばされたときは、continue= に元のURLが入っている
function unwrapConsent(location) {
  try {
    const u = new URL(location);
    return u.hostname === "consent.google.com" ? u.searchParams.get("continue") || location : location;
  } catch {
    return location;
  }
}

// 短縮URLを、転送先まで1段ずつたどる。fetchFn は、テストで置き換える
async function follow(start, fetchFn, deadline) {
  let url = start;
  for (let hop = 0; hop <= MAX_HOPS; hop++) {
    const left = deadline - Date.now();
    if (left <= 0) throw new Error("TIMEOUT");
    if (!allowedUrl(url)) throw new Error("HOST");
    if (parseCoords(url) || (parseQuery(url) || {}).address) return url; // 座標か住所が読める長いURLに着いたら、そこで止める(ページは読まない)
    const res = await fetchFn(url, { method: "GET", redirect: "manual", signal: AbortSignal.timeout(Math.min(TIMEOUT_MS, left)), headers: { "User-Agent": "Mozilla/5.0 (compatible; machiasobi)" } });
    if (res.body && res.body.cancel) res.body.cancel().catch(() => {}); // 本文は使わない
    const location = res.status >= 300 && res.status < 400 && res.headers.get("location");
    if (!location) return url;
    url = unwrapConsent(new URL(location, url).href);
  }
  throw new Error("HOPS");
}

// URL → { lat, lng, name, address, url }(address は、読めたときだけ)。失敗は Error(code)。code は HOST(許可しないURL)・FETCH(取得できない)・NOCOORDS(座標が読めない)
// 座標が URL にあれば、それを使う。無ければ(短縮URLの多く)、q= の住所を、国土地理院で座標にする(番地のまとまりの位置)
async function resolveMapUrl(input, fetchFn = fetch) {
  const raw = String(input || "").trim();
  if (!raw || raw.length > MAX_URL_LENGTH || !allowedUrl(raw)) throw new Error("HOST");
  const deadline = Date.now() + TOTAL_MS;
  let finalUrl;
  try {
    finalUrl = await follow(raw, fetchFn, deadline);
  } catch (e) {
    throw new Error(e && e.message === "HOST" ? "HOST" : "FETCH", { cause: e });
  }
  const coords = parseCoords(finalUrl);
  const q = parseQuery(finalUrl);
  const address = (q && q.address) || "";
  if (coords) return { ...coords, name: parseName(finalUrl), address, url: raw };
  const found = address ? await geocode(address, fetchFn, deadline - Date.now()) : null;
  if (!found) throw new Error("NOCOORDS");
  return { ...found, name: q.name, address, url: raw };
}

const MESSAGES = {
  HOST: "GoogleマップのURL（https://maps.app.goo.gl/…）を入れてください",
  FETCH: "地図のURLを開けませんでした。時間をおいて、もう一度試してください",
  NOCOORDS: "このURLから、場所を読み取れませんでした。地図アプリで、住所のある場所（お店や施設）を選び、「共有」からURLをコピーし直してください",
};
const messageOf = (e) => MESSAGES[e && e.message] || MESSAGES.FETCH;
const statusOf = (e) => (e && (e.message === "HOST" || e.message === "NOCOORDS") ? 400 : 502);

// スポットを保存するとき、地図のURLから、位置と名前を決める(Issue #435)。画面に、取得のボタンも、緯度・経度の欄も、名前の編集もない
//  - 位置と名前は、地図の値で固定する。画面から来た値は、使わない
//  - 取りに行くのは、URLが新しい・変わった・座標がまだ無いときだけ。同じURLの再保存では、保存ずみの値を使う
//  - 取れなかったときは、保存を断る(URLだけが変わって、座標が古いまま残るのを防ぐ)
//  - URLが無いスポットは、位置と名前がすでにあれば、そのまま保存する(従来のスポット)。なければ、断る
// 戻り値: { spot, map: "none" | "unchanged" | "updated" }
async function applyMapUrl(spot, previous, HttpError, resolve = resolveMapUrl) {
  const url = spot && typeof spot.mapUrl === "string" ? spot.mapUrl.trim() : "";
  if (!url) {
    if (complete(spot)) return { spot: withAddress(spot, previous && previous.address), map: "none" };
    throw new HttpError(400, "場所を決めるため、GoogleマップのURLを入れてください");
  }
  if (previous && previous.mapUrl === url && complete(previous)) {
    return { spot: withAddress({ ...spot, mapUrl: url, lat: previous.lat, lng: previous.lng, name: previous.name }, previous.address), map: "unchanged" };
  }
  let r;
  try {
    r = await resolve(url);
  } catch (e) {
    throw new HttpError(statusOf(e), messageOf(e));
  }
  const name = r.name || (previous && previous.name) || "";
  if (!name) throw new HttpError(400, "この地図のURLには、施設名がありません。お店や施設を選んで、共有したURLを入れてください");
  return { spot: withAddress({ ...spot, mapUrl: url, lat: r.lat, lng: r.lng, name }, r.address), map: "updated" };
}

// 住所は、画面から受け取らず、サーバーが決めた値だけを持つ(無ければ、項目ごと外す)
function withAddress(spot, address) {
  const rest = { ...spot };
  delete rest.address;
  return address ? { ...rest, address: String(address).slice(0, 200) } : rest;
}

// 位置(緯度・経度)と名前が、そろっているか
const complete = (s) => Number.isFinite(s.lat) && Number.isFinite(s.lng) && String(s.name || "").trim() !== "";

// POST /staff/spot: 保存の前に、地図のURLを反映する。game は、getContent と upsertSpot を持つ
function mapsRoutes({ staff, ok, HttpError, game, resolve = resolveMapUrl }) {
  return [
    staff("POST", "/staff/spot", async ({ body }) => {
      const index = body.index === undefined ? null : body.index;
      const cur = await game.getContent();
      const previous = Number.isInteger(index) ? cur.spots[index] : null;
      const r = await applyMapUrl(body.spot, previous, HttpError, resolve);
      const content = await game.upsertSpot(index, r.spot);
      return ok({ ...content, map: r.map });
    }),
  ];
}

module.exports = { allowedUrl, parseCoords, parseName, parseQuery, resolveMapUrl, applyMapUrl, mapsRoutes, ALLOWED_HOSTS };
