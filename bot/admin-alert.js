"use strict";

// システムエラーを、管理者のLINEへpushで知らせる（Issue #308）。
// 通知先は、オーナーがbotで「エラー通知」と送って登録する（実行時のDBにだけ保存。リポジトリには置かない）。
// 通知の失敗や、通知先が未登録でも、本来の処理は止めない。本文には、種別・場所・時刻だけを載せる
// backend/src/admin-alert.js と同じ内容（パッケージが別のため複製している）
const GAP_SEC = 600; // 同じ種別・場所は、10分に1回まで

const jst = (ms) => new Date(ms + 9 * 3600 * 1000).toISOString().slice(5, 16).replace("T", " ");

// repo: { getAdminTarget() → LINEのユーザーID | null, claimAlert(key, nowSec, gapSec) → 送ってよいか }
// push: async (to, text)
function createAdminNotifier({ repo, push, now = Date.now }) {
  return async (kind, where) => {
    try {
      if (!repo || !push) return false;
      const to = await repo.getAdminTarget();
      if (!to) return false;
      const nowMs = now();
      if (!(await repo.claimAlert(`${kind}|${where}`, Math.floor(nowMs / 1000), GAP_SEC))) return false;
      await push(to, `⚠️ システムエラー\n種別: ${kind}\n場所: ${where}\n時刻: ${jst(nowMs)}（日本時間）`);
      return true;
    } catch (e) {
      console.error("admin alert failed", e && e.message);
      return false;
    }
  };
}

module.exports = { createAdminNotifier, GAP_SEC };
