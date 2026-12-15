"use strict";

// GoogleマップのURLから、座標と施設名を取り出す(Issue #435)。運営画面の「地図から取得」が使う。
// 短縮URL(maps.app.goo.gl)は、転送先をたどる。Googleの APIキーは使わない。
// サーバーが任意のURLを取りに行くことになる(SSRF)ので、許可するのは Googleマップのホストだけ。転送先も毎回確かめる
const ALLOWED_HOSTS = new Set(["maps.app.goo.gl", "goo.gl", "www.google.com", "google.com", "maps.google.com", "www.google.co.jp", "google.co.jp"]);
const MAX_HOPS = 5;
const TIMEOUT_MS = 8000;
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
  for (let hop = 0; hop <= MAX_HOPS; hop++) {
    if (!allowedUrl(url)) throw new Error("HOST");
    if (parseCoords(url)) return url; // 座標が読める長いURLに着いたら、そこで止める(ページは読まない)
    const res = await fetchFn(url, { method: "GET", redirect: "manual", signal: AbortSignal.timeout(TIMEOUT_MS), headers: { "User-Agent": "Mozilla/5.0 (compatible; machiasobi)" } });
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

function mapsRoutes({ staff, ok, HttpError, fetch: fetchFn = fetch }) {
  return [
    staff("POST", "/staff/spot/resolve", async ({ body }) => {
      try {
        return ok(await resolveMapUrl(body && body.url, fetchFn));
      } catch (e) {
        const code = MESSAGES[e && e.message] ? e.message : "FETCH";
        throw new HttpError(code === "HOST" || code === "NOCOORDS" ? 400 : 502, MESSAGES[code]);
      }
    }),
  ];
}

module.exports = { allowedUrl, parseCoords, parseName, resolveMapUrl, mapsRoutes, ALLOWED_HOSTS };
