"use strict";

// SNSシェアの投稿URLを検証する（Issue #358）。投稿の直接検知はせず、提出されたURLだけを対象にする。
// SSRF対策: サーバーが接続するのは、固定のoEmbedのエンドポイントだけ。投稿IDは、数字だけを許して埋め込む。
// 結果: SUCCESS（付与してよい）／REJECTED（不正・条件の不一致）／PENDING（一時的な失敗。ユーザーを不正扱いしない）
const TIMEOUT_MS = 4000;
const X_OEMBED = "https://publish.x.com/oembed";
const X_HOSTS = new Set(["x.com", "www.x.com", "twitter.com", "www.twitter.com", "mobile.twitter.com", "mobile.x.com"]);
const IG_HOSTS = new Set(["instagram.com", "www.instagram.com"]);

function parseX(parts) {
  const ok = parts.length === 3 && parts[1] === "status" && /^\w{1,15}$/.test(parts[0]) && /^\d{1,19}$/.test(parts[2]);
  return ok ? { sns: "X", postId: parts[2], user: parts[0], url: `https://x.com/${parts[0]}/status/${parts[2]}` } : null;
}

function parseInstagram(parts) {
  const ok = parts.length === 2 && ["p", "reel", "tv"].includes(parts[0]) && /^[\w-]{5,40}$/.test(parts[1]);
  return ok ? { sns: "INSTAGRAM", postId: parts[1], user: null, url: `https://www.instagram.com/${parts[0]}/${parts[1]}/` } : null;
}

// 投稿URLを、SNSの種類・投稿ID・正規のURLに直す。許可しない形は、nullにする
function parsePostUrl(input) {
  let u;
  try {
    u = new URL(String(input || "").trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.username || u.password || u.port) return null;
  const host = u.hostname.toLowerCase();
  const parts = u.pathname.split("/").filter(Boolean);
  if (X_HOSTS.has(host)) return parseX(parts);
  return IG_HOSTS.has(host) ? parseInstagram(parts) : null;
}

const ENTITIES = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&nbsp;": " ", "&mdash;": "—" };
function htmlToText(html) {
  return String(html || "")
    .replace(/<br\s*\/?>/gi, "\n")
    .split("<").map((seg, i) => (i === 0 ? seg : seg.slice(seg.indexOf(">") + 1))).join("")
    .replace(/&(?:amp|lt|gt|quot|#39|nbsp|mdash);/g, (e) => ENTITIES[e])
    .trim();
}

// oEmbedのHTMLの末尾の<a>は、投稿日の文字列（例: March 21, 2006）。日単位でしか取れない
function postedAtOf(html) {
  const h = String(html || "");
  const end = h.toLowerCase().lastIndexOf("</a>");
  const text = end < 0 ? "" : h.slice(h.lastIndexOf(">", end - 1) + 1, end).trim();
  const t = text ? Date.parse(`${text} 12:00:00 UTC`) : NaN;
  return Number.isNaN(t) ? null : new Date(t).toISOString().slice(0, 10);
}

const norm = (s) => String(s || "").normalize("NFKC").toLowerCase();

// 本文が、キャンペーンの条件を満たすか。満たさない理由を返す（満たすなら null）
function contentMismatch(text, campaign) {
  const t = norm(text);
  if (campaign.requiredText && !t.includes(norm(campaign.requiredText))) return "TEXT_MISSING";
  for (const tag of campaign.requiredHashtags || []) {
    const h = norm(String(tag).replace(/^[#＃]/, ""));
    if (!new RegExp(`[#＃]${h.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}_])`, "u").test(t)) return "HASHTAG_MISSING";
  }
  // X は、URLを t.co に短縮する。表示される文字列（スキームなし）に、必須のURLが含まれるかを見る
  const want = norm(campaign.requiredUrl).replace(/^https?:\/\//, "").replace(/\/$/, "");
  if (want && !t.includes(want)) return "URL_MISSING";
  return null;
}

function periodMismatch(postedAt, campaign) {
  if (!postedAt) return "DATE_UNKNOWN";
  const day = (ms) => new Date(ms + 9 * 3600 * 1000).toISOString().slice(0, 10); // 日本時間の日付
  if (campaign.startsAt && postedAt < day(campaign.startsAt)) return "BEFORE_PERIOD";
  if (campaign.endsAt && postedAt > day(campaign.endsAt)) return "AFTER_PERIOD";
  return null;
}

async function fetchJson(url, fetchImpl) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), TIMEOUT_MS);
  try {
    const res = await fetchImpl(url, { signal: ac.signal, redirect: "error", headers: { Accept: "application/json" } });
    const body = res.ok ? await res.json() : null;
    return { status: res.status, body };
  } finally {
    clearTimeout(timer);
  }
}

// X: 公式のoEmbed（認証なし）。投稿の存在・本文・投稿者・投稿日（日単位）を確かめる
async function verifyX(post, campaign, { fetchImpl = fetch } = {}) {
  let r;
  try {
    r = await fetchJson(`${X_OEMBED}?omit_script=1&url=${encodeURIComponent(post.url)}`, fetchImpl);
  } catch {
    return { status: "PENDING", reason: "FETCH_FAILED", method: "API" };
  }
  if (r.status === 404) return { status: "REJECTED", reason: "NOT_FOUND", method: "API" };
  if (r.status !== 200 || !r.body) return { status: "PENDING", reason: r.status === 429 ? "RATE_LIMITED" : "FETCH_FAILED", method: "API" };
  const content = htmlToText(r.body.html);
  const postedAt = postedAtOf(r.body.html);
  const base = { method: "API", postId: post.postId, content, postedAt, account: accountOf(r.body.author_url) };
  const bad = contentMismatch(content, campaign) || periodMismatch(postedAt, campaign);
  if (bad === "DATE_UNKNOWN") return { ...base, status: "PENDING", reason: bad };
  return bad ? { ...base, status: "REJECTED", reason: bad } : { ...base, status: "SUCCESS" };
}

// 投稿者のアカウント名(Xのoembedのauthor_urlの末尾)。ハッシュ化せず、そのまま保存する(#358)。取れなければnull
function accountOf(authorUrl) {
  const m = /^https?:\/\/(?:www\.)?(?:x|twitter)\.com\/(\w{1,15})\/?$/.exec(String(authorUrl || ""));
  return m ? m[1] : null;
}

// 共通の入口。SNS別のアダプターを差し替えられる
async function verifyShare({ postUrl, campaign, fetchImpl }) {
  const post = parsePostUrl(postUrl);
  if (!post) return { status: "REJECTED", reason: "INVALID_URL" };
  const target = String(campaign.targetSns || "").toUpperCase();
  if (target && target !== "ANY" && target !== post.sns) return { status: "REJECTED", reason: "SNS_NOT_TARGET" };
  if (post.sns === "X") return { sns: "X", ...(await verifyX(post, campaign, { fetchImpl })), postKey: `X#${post.postId}` };
  // Instagramの投稿URLは、ここでは検証しない。スクリーンショットの提出で判断する（#363）。不正扱いにはしない
  return { sns: post.sns, status: "PENDING", reason: "SNS_NOT_SUPPORTED_YET", postKey: `${post.sns}#${post.postId}` };
}

module.exports = { parsePostUrl, htmlToText, postedAtOf, contentMismatch, periodMismatch, accountOf, verifyShare, verifyX };
