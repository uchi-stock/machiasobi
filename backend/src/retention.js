"use strict";

// 保持期間(個人情報の方針。docs/design/privacy.md「保持期間」)。
// コースの終了(meta.schedule.closesAt)から30日。終了日が無い・読めないときは、いまから60日。
// 返すのは、DynamoDBのTTL(expiresAt)に使う、秒の値
const DAY_S = 86400;

function retentionSec(meta, nowMs) {
  const closes = Date.parse(meta && meta.schedule && meta.schedule.closesAt);
  return Number.isFinite(closes) ? Math.floor(closes / 1000) + 30 * DAY_S : Math.floor(nowMs / 1000) + 60 * DAY_S;
}

module.exports = { retentionSec, DAY_S };
