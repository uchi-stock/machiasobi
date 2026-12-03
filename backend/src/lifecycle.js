"use strict";

// 保持期間とイベント期間。game.jsから分けた
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function createLifecycle({ baseRepo, now, getCache }) {
  // 保持期間(個人情報の方針): コースの終了(meta.schedule.closesAt)から30日。終了日が無いときは、最後の操作から60日。
  // 期限(秒)を、進捗・引換コード・エラー報告に付け、DynamoDBのTTLが消す
  const DAY_S = 86400;
  function retentionSec() {
    const closes = getCache() && getCache().value && getCache().value.meta.schedule && Date.parse(getCache().value.meta.schedule.closesAt);
    return Number.isFinite(closes) ? Math.floor(closes / 1000) + 30 * DAY_S : Math.floor(now() / 1000) + 60 * DAY_S;
  }
  const repo = {
    ...baseRepo,
    putProgress: (userId, p) => baseRepo.putProgress(userId, p, retentionSec()),
    putReward: (code, data) => baseRepo.putReward(code, { ...data, expiresAt: retentionSec() }),
    putClientError: (item) => baseRepo.putClientError({ ...item, expiresAt: Math.floor(now() / 1000) + 14 * DAY_S }),
  };

  // イベントの期間(meta.schedule.opensAt / closesAt)。テストモードの間は、期間を見ない
  function eventOf(c) {
    const sc = c.meta.schedule || {};
    const t = now();
    let status = "open";
    if (!c.meta.testMode) {
      if (sc.opensAt && t < Date.parse(sc.opensAt)) status = "before";
      else if (sc.closesAt && t >= Date.parse(sc.closesAt)) status = "closed";
    }
    return { status, opensAt: sc.opensAt || null, closesAt: sc.closesAt || null };
  }
  function requireOpen(c) {
    const e = eventOf(c);
    if (e.status === "before") throw new HttpError(409, "イベントは、まだ始まっていません");
    if (e.status === "closed") throw new HttpError(409, "イベントは、終了しました");
  }

  return { repo, eventOf, requireOpen };
}

module.exports = { createLifecycle, HttpError };
