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
};
const GRANTED_MESSAGE = "シェアを確認しました。当日、レーダーで、距離もわかるようになります！";
const ALREADY_MESSAGE = "すでに、当日のレーダー（距離つき）が、使えるようになっています。";
const PENDING_MESSAGE = "投稿を確認できませんでした。時間をおいて、もう一度試してください。";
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

function createShare({ store, verify, radar = null, onGranted = null, now = Date.now, newId = () => crypto.randomBytes(6).toString("hex") }) {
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
    const submission = { id: newId(), campaignId: campaign.id, sns: result.sns || null, postId: result.postId || null, postedAt: result.postedAt || null, content: result.content || "", method: result.method || null, reason: result.reason || null, submittedAt: new Date(nowMs).toISOString() };
    if (result.status === "PENDING") {
      await store.logSubmission(userId, { ...submission, status: "PENDING" });
      return { status: "PENDING", message: PENDING_MESSAGE };
    }
    if (result.status !== "SUCCESS") {
      await store.logSubmission(userId, { ...submission, status: "REJECTED" });
      return rejected(result.reason);
    }
    const r = await store.award({ userId, campaign, postKey: result.postKey, submission });
    if (!r.ok) {
      await store.logSubmission(userId, { ...submission, status: "REJECTED", reason: r.reason });
      return rejected(r.reason);
    }
    await afterGrant(userId);
    return { status: "SUCCESS", radar: true, message: GRANTED_MESSAGE };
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

  return { submit, campaignsFor, saveCampaign, listAll: () => store.listCampaigns() };
}

// ルートの表（handler.jsへ足す）。player: 参加者のトークンが要る、staff: 運営の認証が要る
function shareRoutes(share, json) {
  const ok = (d) => json(200, d);
  return [
    { method: "GET", path: "/share/campaigns", player: true, run: async ({ userId }) => ok(await share.campaignsFor(userId)) },
    { method: "POST", path: "/share/submit", player: true, run: async ({ userId, body }) => ok(await share.submit(userId, body)) },
    { method: "GET", path: "/staff/share/campaigns", staff: true, run: async () => ok({ campaigns: await share.listAll() }) },
    { method: "POST", path: "/staff/share/campaign", staff: true, run: async ({ body }) => ok({ campaign: await share.saveCampaign(body) }) },
  ];
}

module.exports = { createShare, shareRoutes, publicCampaign, MESSAGES, DAILY_ATTEMPTS };
