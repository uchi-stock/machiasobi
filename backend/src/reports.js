"use strict";
const crypto = require("crypto");

// 現地テストの不具合の把握のため、クライアントのエラーを受け取る(#110)。個人情報は、受け取らない・保存しない。
// 保存するのは、種類・短いメッセージ・画面の場所・端末の種類(ブラウザの系統だけ)。1日の件数に、上限を設ける
const DAILY_CAP = 100;
const KINDS = new Set(["exception", "api", "unsupported"]);

// User-Agentから、端末の系統だけを取り出す(バージョンの細部や、個人を特定しうる値は、保存しない)
const OS_RULES = [[/iPhone|iPad|iPod/, "iOS"], [/Android/, "Android"], [/Windows|Macintosh|Linux/, "PC"]];
const APP_RULES = [[/\bLine\//i, "LINE"], [/CriOS|Chrome/, "Chrome"], [/Safari/, "Safari"]];
const firstMatch = (rules, s, fallback) => (rules.find(([re]) => re.test(s)) || [null, fallback])[1];
function deviceOf(ua) {
  const s = String(ua || "");
  return `${firstMatch(OS_RULES, s, "不明")}/${firstMatch(APP_RULES, s, "その他")}`;
}

// 長い英数字の並び(トークン・ID)は、伏せる。上限の長さに切る
const scrub = (v, max) => String(v ?? "").replace(/[A-Za-z0-9_-]{24,}/g, "[…]").replace(/\s+/g, " ").trim().slice(0, max);

function createReports({ repo, now, HttpError }) {
  return {
    async reportClientError(body, userAgent) {
      const b = body || {};
      if (!KINDS.has(b.kind)) throw new HttpError(400, "種類が不正です");
      const message = scrub(b.message, 200);
      if (!message) throw new HttpError(400, "メッセージが必要です");
      const day = new Date(now() + 9 * 3600 * 1000).toISOString().slice(0, 10); // 日本時間の日付
      if (repo.takeDaily && !(await repo.takeDaily(`clienterr#${day}`, DAILY_CAP))) return { ok: true, dropped: true };
      await repo.putClientError({ id: crypto.randomBytes(3).toString("hex"), at: new Date(now()).toISOString(), kind: b.kind, message, where: scrub(b.where, 60), device: deviceOf(userAgent) });
      return { ok: true };
    },
    // 運営用: 直近の報告
    async listClientErrors() {
      return { errors: repo.listClientErrors ? await repo.listClientErrors(50) : [] };
    },
  };
}

module.exports = { createReports, deviceOf, scrub, DAILY_CAP };
