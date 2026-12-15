"use strict";

// GoogleマップのURLから、座標と施設名を取り出す(Issue #435)。運営画面の「地図から取得」が使う。
// 短縮URL(maps.app.goo.gl)は、転送先をたどる。Googleの APIキーは使わない。
// サーバーが任意のURLを取りに行くことになる(SSRF)ので、許可するのは Googleマップのホストだけ。転送先も毎回確かめる
const ALLOWED_HOSTS = new Set(["maps.app.goo.gl", "goo.gl", "www.google.com", "google.com", "maps.google.com", "www.google.co.jp", "google.co.jp"]);
const MAX_HOPS = 5;
const TIMEOUT_MS = 4000; // 1回の取得の上限
const TOTAL_MS = 6000; // 全体の上限(Lambdaの待ち時間は10秒)
const MAX_URL_LENGTH = 400;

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
async function follow(start, fetchFn) {
  let url = start;
  const deadline = Date.now() + TOTAL_MS;
  for (let hop = 0; hop <= MAX_HOPS; hop++) {
    const left = deadline - Date.now();
    if (left <= 0) throw new Error("TIMEOUT");
    if (!allowedUrl(url)) throw new Error("HOST");
    if (parseCoords(url)) return url; // 座標が読める長いURLに着いたら、そこで止める(ページは読まない)
    const res = await fetchFn(url, { method: "GET", redirect: "manual", signal: AbortSignal.timeout(Math.min(TIMEOUT_MS, left)), headers: { "User-Agent": "Mozilla/5.0 (compatible; machiasobi)" } });
    const location = res.status >= 300 && res.status < 400 && res.headers.get("location");
    if (!location) return url;
    url = unwrapConsent(new URL(location, url).href);
  }
  throw new Error("HOPS");
}

// URL → { lat, lng, name, url }。失敗は Error(code)。code は HOST(許可しないURL)・FETCH(取得できない)・NOCOORDS(座標が読めない)
async function resolveMapUrl(input, fetchFn = fetch) {
  const raw = String(input || "").trim();
  if (!raw || raw.length > MAX_URL_LENGTH || !allowedUrl(raw)) throw new Error("HOST");
  let finalUrl;
  try {
    finalUrl = await follow(raw, fetchFn);
  } catch (e) {
    throw new Error(e && e.message === "HOST" ? "HOST" : "FETCH", { cause: e });
  }
  const coords = parseCoords(finalUrl);
  if (!coords) throw new Error("NOCOORDS");
  return { ...coords, name: parseName(finalUrl), url: raw };
}

const MESSAGES = {
  HOST: "GoogleマップのURL（https://maps.app.goo.gl/…）を入れてください",
  FETCH: "地図のURLを開けませんでした。時間をおいて、もう一度試してください",
  NOCOORDS: "このURLから、場所を読み取れませんでした。地図アプリの「共有」から、場所のURLをコピーし直してください",
};
const messageOf = (e) => MESSAGES[e && e.message] || MESSAGES.FETCH;
const statusOf = (e) => (e && (e.message === "HOST" || e.message === "NOCOORDS") ? 400 : 502);

// スポットを保存するとき、地図のURLから、座標と名前を更新する(Issue #435)。画面に、取得のボタンは置かない
//  - URLが新しい・変わった・座標がまだ無いときだけ、取りに行く。同じURLの再保存では、手で直した座標を、そのまま残す
//  - 座標は、地図の値で置き換える。名前は、空のときだけ、地図の施設名を入れる
//  - 取れなかったとき、座標と名前がすでにあれば、保存は通し、理由を返す。なければ、保存を断る
// 戻り値: { spot, map: "none" | "unchanged" | "updated" | "failed", message? }
async function applyMapUrl(spot, previous, HttpError, resolve = resolveMapUrl) {
  const url = spot && typeof spot.mapUrl === "string" ? spot.mapUrl.trim() : "";
  if (!url) return { spot, map: "none" };
  const name = String(spot.name || "").trim();
  const ready = Number.isFinite(spot.lat) && Number.isFinite(spot.lng) && name !== ""; // 座標と名前が、すでにそろっている
  if (ready && previous && previous.mapUrl === url) return { spot: { ...spot, mapUrl: url, name }, map: "unchanged" };
  try {
    return { spot: { ...spot, ...(await lookup(url, name, resolve, HttpError)) }, map: "updated" };
  } catch (e) {
    if (e instanceof HttpError) throw e;
    if (ready) return { spot: { ...spot, mapUrl: url, name }, map: "failed", message: messageOf(e) };
    throw new HttpError(statusOf(e), messageOf(e));
  }
}

// 地図から座標と名前を取る。名前は、すでにあればそれを使う。どちらも無ければ、断る
async function lookup(url, name, resolve, HttpError) {
  const r = await resolve(url);
  const finalName = name || r.name;
  if (!finalName) throw new HttpError(400, "スポットの名前を入れてください（地図から、施設名を取れませんでした）");
  return { mapUrl: url, lat: r.lat, lng: r.lng, name: finalName };
}

// POST /staff/spot: 保存の前に、地図のURLを反映する。game は、getContent と upsertSpot を持つ
function mapsRoutes({ staff, ok, HttpError, game, resolve = resolveMapUrl }) {
  return [
    staff("POST", "/staff/spot", async ({ body }) => {
      const index = body.index === undefined ? null : body.index;
      const cur = await game.getContent();
      const previous = Number.isInteger(index) ? cur.spots[index] : null;
      const r = await applyMapUrl(body.spot, previous, HttpError, resolve);
      const content = await game.upsertSpot(index, r.spot);
      return ok({ ...content, map: r.map, ...(r.message ? { mapMessage: r.message } : {}) });
    }),
  ];
}

module.exports = { allowedUrl, parseCoords, parseName, resolveMapUrl, applyMapUrl, mapsRoutes, ALLOWED_HOSTS };
