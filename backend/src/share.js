"use strict";

// SNSシェアで、当日のレーダー解放の権利を付与する（Issue #358, #379）。投稿の直接検知はせず、提出された投稿URLを検証する。
// 検証（share-verify）と、付与（share-store）は分離する。
const crypto = require("crypto");
const { HttpError } = require("./game");

const DAILY_ATTEMPTS = 20; // 1人が、1日に申請できる回数（レート制限）
const MESSAGES = {
  NOT_FOUND: "投稿が見つかりませんでした。公開の投稿のURLか、確認してください。",
  INVALID_URL: "XまたはInstagramの投稿のURLを入力してください。",
  SNS_NOT_TARGET: "このキャンペーンは、別のSNSが対象です。",
  TEXT_MISSING: "指定された文言が確認できませんでした。",
  HASHTAG_MISSING: "指定されたハッシュタグが確認できませんでした。",
  URL_MISSING: "指定されたURLが確認できませんでした。",
  BEFORE_PERIOD: "キャンペーンの期間より前の投稿です。",
  AFTER_PERIOD: "キャンペーンの期間より後の投稿です。",
  DUPLICATE_POST: "この投稿は、すでに使われています。",
  LIMIT_REACHED: "このキャンペーンで、もらえる回数の上限に達しています。",
  CAMPAIGN_ENDED: "このキャンペーンは、終了しました。",
  CAMPAIGN_NOT_STARTED: "このキャンペーンは、まだ始まっていません。",
  CAMPAIGN_NOT_FOUND: "キャンペーンが見つかりません。",
  SCREENSHOT_INVALID: "画像を読めませんでした。スクリーンショットを、もう一度選んでください。",
  SCREENSHOT_MISMATCH: "投稿の画面と、指定のハッシュタグ・文言が、確認できませんでした。投稿の画面全体が写るように撮り直してください。",
  SCREENSHOT_REJECTED: "確認の結果、条件を満たしていませんでした。",
};
const GRANTED_MESSAGE = "シェアを確認しました。当日、レーダーで、距離もわかるようになります！";
const ALREADY_MESSAGE = "すでに、当日のレーダー（距離つき）が、使えるようになっています。";
const PENDING_MESSAGE = "投稿を確認できませんでした。時間をおいて、もう一度試してください。";
const MANUAL_MESSAGE = "スクリーンショットを受け付けました。確認ができたら、当日のレーダーが使えるようになります。";
const IMAGE_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_IMAGE_BYTES = 250 * 1024; // 保存先(DynamoDBの1項目400KB)に収まる大きさ。画面で、縮小してから送る
const REVIEW_TTL_SEC = 3 * 86400; // 手動確認に回した画像は、確認が終わるか、3日で消す
const jstDay = (ms) => new Date(ms + 9 * 3600 * 1000).toISOString().slice(0, 10);

// 利用者に見せるキャンペーンの項目（運営の設定のうち、公開してよいもの）
const publicCampaign = (c) => ({
  id: c.id, name: c.name, prompt: c.prompt || "", targetSns: c.targetSns, requiredText: c.requiredText, requiredHashtags: c.requiredHashtags || [],
  requiredUrl: c.requiredUrl, points: c.points, startsAt: c.startsAt, endsAt: c.endsAt, maxPerUser: c.maxPerUser || 1,
});

function campaignClosed(c, nowMs) {
  if (!c) return "CAMPAIGN_NOT_FOUND";
  if (c.isActive === false) return "CAMPAIGN_ENDED";
  if (c.startsAt && nowMs < c.startsAt) return "CAMPAIGN_NOT_STARTED";
  if (c.endsAt && nowMs > c.endsAt) return "CAMPAIGN_ENDED";
  return null;
}

const rejected = (reason) => ({ status: "REJECTED", reason, message: MESSAGES[reason] || "条件を確認できませんでした。" });

// キャンペーンの入力を、保存する形に整える（長さ・個数を制限する）
function buildCampaign(input, id, points, target) {
  const str = (v, n) => String(v || "").slice(0, n);
  return {
    id, name: str(input.name || id, 80), prompt: str(input.prompt, 300), targetSns: target, requiredText: str(input.requiredText, 200),
    requiredHashtags: (Array.isArray(input.requiredHashtags) ? input.requiredHashtags : []).map((t) => str(t, 60)).slice(0, 10),
    requiredUrl: str(input.requiredUrl, 300), points, startsAt: Number(input.startsAt) || 0, endsAt: Number(input.endsAt) || 0,
    maxPerUser: Math.min(100, Math.max(1, Number(input.maxPerUser) || 1)), isActive: input.isActive !== false,
  };
}

// 画像の確認。形式・大きさ・ファイルの先頭の印(マジックナンバー)を見る。条件を満たさなければ、null
const MAGIC = { "image/jpeg": [0xff, 0xd8, 0xff], "image/png": [0x89, 0x50, 0x4e, 0x47] };
function decodeImage(image, mime) {
  if (!IMAGE_MIMES.has(mime) || typeof image !== "string" || image.length > Math.ceil((MAX_IMAGE_BYTES * 4) / 3) + 8) return null;
  const bytes = Buffer.from(image, "base64");
  if (!bytes.length || bytes.length > MAX_IMAGE_BYTES) return null;
  const magic = MAGIC[mime];
  const head = magic ? magic.every((b, i) => bytes[i] === b) : bytes.subarray(0, 4).toString() === "RIFF" && bytes.subarray(8, 12).toString() === "WEBP";
  return head ? bytes : null;
}

function createShare({ store, verify, radar = null, onGranted = null, judge = null, llmCap = 100, now = Date.now, newId = () => crypto.randomBytes(6).toString("hex") }) {
  const hasRadar = (userId) => (radar ? radar.entitled(userId) : store.hasRadar(userId));
  // 付与のあとの処理。どちらも、失敗しても、付与は成功のまま
  // 解放した人数の計測(個人は特定しない)と、LINE側への書き込み(判定は、参加者idでもできる)
  const afterGrant = async (userId) => {
    if (onGranted) await Promise.resolve(onGranted()).catch(() => undefined);
    if (radar) await radar.onGranted(userId).catch(() => undefined);
  };
  async function submit(userId, { campaignId, postUrl }) {
    const nowMs = now();
    const campaign = await store.getCampaign(String(campaignId || ""));
    const closed = campaignClosed(campaign, nowMs);
    if (closed) return rejected(closed);
    if (await hasRadar(userId)) return { status: "SUCCESS", radar: true, message: ALREADY_MESSAGE };
    if (!(await store.takeAttempt(userId, jstDay(nowMs), DAILY_ATTEMPTS))) throw new HttpError(429, "きょうは、申請の上限に達しました。あした、また試してください");
    const result = await verify({ postUrl, campaign });
    const submission = { id: newId(), campaignId: campaign.id, sns: result.sns || null, postId: result.postId || null, postedAt: result.postedAt || null, account: result.account || null, content: result.content || "", method: result.method || null, reason: result.reason || null, submittedAt: new Date(nowMs).toISOString() };
    if (result.status === "PENDING") {
      await store.logSubmission(userId, { ...submission, status: "PENDING" });
      return { status: "PENDING", message: PENDING_MESSAGE };
    }
    if (result.status !== "SUCCESS") {
      await store.logSubmission(userId, { ...submission, status: "REJECTED" });
      return rejected(result.reason);
    }
    return grant(userId, campaign, result.postKey, submission);
  }

  // 検証に通ったあとの付与(投稿URL・スクリーンショットの、どちらも同じ)。重複・上限は、ストアが原子的に確かめる
  async function grant(userId, campaign, postKey, submission) {
    const r = await store.award({ userId, campaign, postKey, submission });
    if (!r.ok) {
      await store.logSubmission(userId, { ...submission, status: "REJECTED", reason: r.reason });
      return rejected(r.reason);
    }
    await afterGrant(userId);
    return { status: "SUCCESS", radar: true, message: GRANTED_MESSAGE };
  }

  // Instagram: スクリーンショットの提出(#363)。LLMで判定し、確信できないものは、運営の手動確認に回す
  async function submitScreenshot(userId, { campaignId, image, mime }) {
    const nowMs = now();
    const campaign = await store.getCampaign(String(campaignId || ""));
    const closed = campaignClosed(campaign, nowMs);
    if (closed) return rejected(closed);
    if (await hasRadar(userId)) return { status: "SUCCESS", radar: true, message: ALREADY_MESSAGE };
    const bytes = decodeImage(image, mime);
    if (!bytes) return rejected("SCREENSHOT_INVALID");
    if (!(await store.takeAttempt(userId, jstDay(nowMs), DAILY_ATTEMPTS))) throw new HttpError(429, "きょうは、申請の上限に達しました。あした、また試してください。");
    const postKey = "IGSHOT#" + crypto.createHash("sha256").update(bytes).digest("hex").slice(0, 32); // 同じ画像の使い回しを防ぐ
    const submission = { id: newId(), campaignId: campaign.id, sns: "INSTAGRAM", postId: postKey, content: "", method: "SCREENSHOT", submittedAt: nowMs };
    const verdict = judge && (await store.takeAttempt("LLM", jstDay(nowMs), llmCap)) ? (await judge({ bytes, mime, campaign })).verdict : "unsure";
    if (verdict === "no") {
      await store.logSubmission(userId, { ...submission, status: "REJECTED", reason: "SCREENSHOT_MISMATCH" });
      return rejected("SCREENSHOT_MISMATCH");
    }
    if (verdict === "yes") return grant(userId, campaign, postKey, submission);
    await store.putReview({ id: submission.id, userId, campaignId: campaign.id, mime, image, postKey, createdAt: nowMs, expiresAt: Math.floor(nowMs / 1000) + REVIEW_TTL_SEC });
    await store.logSubmission(userId, { ...submission, status: "MANUAL_REVIEW" });
    return { status: "MANUAL_REVIEW", message: MANUAL_MESSAGE };
  }

  // 運営の手動確認。画像は、一覧に含めない(1件ずつ取る)。判断のあと、画像は消す
  const listReviews = () => store.listReviews();
  async function reviewImage(id) {
    const r = await store.getReview(String(id || ""));
    if (!r) throw new HttpError(404, "見つかりません(確認ずみか、期限切れです)");
    return { id: r.id, mime: r.mime, image: r.image };
  }
  async function decideReview(id, decision) {
    const r = await store.getReview(String(id || ""));
    if (!r) throw new HttpError(404, "見つかりません(確認ずみか、期限切れです)");
    if (decision !== "approve" && decision !== "reject") throw new HttpError(400, "操作が不正です");
    let result = { status: "REJECTED" };
    if (decision === "approve") {
      const campaign = await store.getCampaign(r.campaignId);
      const submission = { id: r.id, campaignId: r.campaignId, sns: "INSTAGRAM", postId: r.postKey, content: "", method: "MANUAL", submittedAt: now() };
      result = campaign ? await grant(r.userId, campaign, r.postKey, submission) : { status: "REJECTED" };
    }
    await store.deleteReview(r.id);
    return { status: result.status };
  }

  async function campaignsFor(userId) {
    const nowMs = now();
    const open = (await store.listCampaigns()).filter((c) => !campaignClosed(c, nowMs));
    return { campaigns: open.map(publicCampaign), radar: await hasRadar(userId) };
  }

  async function saveCampaign(input) {
    const id = String(input.id || "").trim();
    if (!/^[\w-]{1,40}$/.test(id)) throw new HttpError(400, "キャンペーンIDは、英数字・-・_の40字までです");
    const points = Math.min(10000, Math.max(0, Math.trunc(Number(input.points)) || 0)); // 報酬は、レーダー解放。ポイントは、使わない(互換のため残す)
    const target = String(input.targetSns || "ANY").toUpperCase();
    if (!["ANY", "X", "INSTAGRAM"].includes(target)) throw new HttpError(400, "対象のSNSが不正です");
    const campaign = buildCampaign(input, id, points, target);
    await store.putCampaign(campaign);
    return campaign;
  }

  return { submit, submitScreenshot, listReviews, reviewImage, decideReview, campaignsFor, saveCampaign, listAll: () => store.listCampaigns() };
}

// ルートの表（handler.jsへ足す）。player: 参加者のトークンが要る、staff: 運営の認証が要る
function shareRoutes(share, json) {
  const ok = (d) => json(200, d);
  return [
    { method: "GET", path: "/share/campaigns", player: true, run: async ({ userId }) => ok(await share.campaignsFor(userId)) },
    { method: "POST", path: "/share/submit", player: true, run: async ({ userId, body }) => ok(await share.submit(userId, body)) },
    { method: "POST", path: "/share/screenshot", player: true, run: async ({ userId, body }) => ok(await share.submitScreenshot(userId, body || {})) },
    { method: "GET", path: "/staff/share/reviews", staff: true, run: async () => ok({ reviews: await share.listReviews() }) },
    { method: "POST", path: "/staff/share/review/image", staff: true, run: async ({ body }) => ok(await share.reviewImage(body && body.id)) },
    { method: "POST", path: "/staff/share/review", staff: true, run: async ({ body }) => ok(await share.decideReview(body && body.id, body && body.decision)) },
    { method: "GET", path: "/staff/share/campaigns", staff: true, run: async () => ok({ campaigns: await share.listAll() }) },
    { method: "POST", path: "/staff/share/campaign", staff: true, run: async ({ body }) => ok({ campaign: await share.saveCampaign(body) }) },
  ];
}

module.exports = { createShare, shareRoutes, publicCampaign, MESSAGES, DAILY_ATTEMPTS };
