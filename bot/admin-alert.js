"use strict";

// システムエラーを、管理者のLINEへpushで知らせる（Issue #308）。
// 通知先は、オーナーがbotで「エラー通知」と送って登録する（実行時のDBにだけ保存。リポジトリには置かない）。
// 通知の失敗や、通知先が未登録でも、本来の処理は止めない。本文には、種別・場所・時刻だけを載せる
// backend/src/admin-alert.js と同じ内容（パッケージが別のため複製している）
const GAP_SEC = 600; // 同じ種別・場所は、10分に1回まで

const jst = (ms) => new Date(ms + 9 * 3600 * 1000).toISOString().slice(5, 16).replace("T", " ");

const CHANNELS = new Set(["line", "email", "both"]);

// repo: { getAdminTarget() → LINEのユーザーID | null, claimAlert(key, nowSec, gapSec) → 送ってよいか,
//         getAlertSettings() → { channel, email } | null }。settingsが無い・不正なときは、従来どおりLINEだけ
// push: async (to, text)   mailer: { send(address, subject, text) }。経路ごとの失敗は、他の経路に影響しない
function createAdminNotifier({ repo, push, mailer, now = Date.now }) {
  const sendEach = async (jobs) => {
    let sent = false;
    for (const job of jobs) {
      try {
        await job();
        sent = true;
      } catch (e) {
        console.error("admin alert channel failed", e && e.message);
      }
    }
    return sent;
  };
  // 送り先(LINEのユーザーID・メールアドレス)を決める。設定が無い・不正なら、従来どおりLINEだけ
  const targetsOf = async () => {
    const st = (repo.getAlertSettings && (await repo.getAlertSettings())) || {};
    const channel = CHANNELS.has(st.channel) ? st.channel : "line";
    return {
      to: channel !== "email" && push ? await repo.getAdminTarget() : null,
      mail: channel !== "line" && mailer && st.email ? st.email : null,
    };
  };
  return async (kind, where) => {
    try {
      if (!repo) return false;
      const { to, mail } = await targetsOf();
      if (!to && !mail) return false;
      const nowMs = now();
      if (!(await repo.claimAlert(`${kind}|${where}`, Math.floor(nowMs / 1000), GAP_SEC))) return false;
      const body = `種別: ${kind}\n場所: ${where}\n時刻: ${jst(nowMs)}（日本時間）`;
      const jobs = [];
      if (to) jobs.push(() => push(to, `\u26A0\uFE0F システムエラー\n${body}`));
      if (mail) jobs.push(() => mailer.send(mail, "[machiasobi] システムエラー", `システムエラー\n${body}`));
      return await sendEach(jobs);
    } catch (e) {
      console.error("admin alert failed", e && e.message);
      return false;
    }
  };
}

module.exports = { createAdminNotifier, GAP_SEC, CHANNELS };
