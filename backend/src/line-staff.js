"use strict";

const crypto = require("crypto");

// bot/store.js と同じ方式（HMAC-SHA256。ソルトはMessaging APIチャネルのシークレット）。
// 名簿には、LINEのIDそのものでなく、このハッシュを保存する
const hashUser = (userId, salt) => crypto.createHmac("sha256", salt).update(userId).digest("hex").slice(0, 32);

// 運営画面（LIFF）が送るLINEのアクセストークンを検証し、スタッフ名簿にいるかを返す。
//   1. トークンが、このアプリのLINE Loginチャネルのものか、期限内かを、LINEに問い合わせて確かめる
//   2. トークンから、LINEのユーザーIDを取得する
//   3. IDのハッシュが、スタッフ名簿にあるかを確かめる
// 失敗・不明は、すべて「スタッフではない」（false）にする
function createLineStaffVerifier({ fetch: f = fetch, loginChannelId, salt, getStaff }) {
  return async (event) => {
    const token = String((event.headers && event.headers["x-line-access-token"]) || "");
    if (!token || !loginChannelId || !salt) return false;
    try {
      const v = await f(`https://api.line.me/oauth2/v2.1/verify?access_token=${encodeURIComponent(token)}`);
      if (!v.ok) return false;
      const info = await v.json();
      // チャネルidは、カンマ区切りで複数指定できる(LIFFアプリと、LINEミニアプリで、チャネルが別のため)
      const allowed = String(loginChannelId).split(",").map((x) => x.trim()).filter(Boolean);
      if (!allowed.includes(String(info.client_id)) || !Number.isFinite(info.expires_in) || info.expires_in <= 0) return false;
      const p = await f("https://api.line.me/v2/profile", { headers: { Authorization: `Bearer ${token}` } });
      if (!p.ok) return false;
      const { userId } = await p.json();
      if (!userId) return false;
      return Boolean(await getStaff(hashUser(userId, salt)));
    } catch (e) {
      console.error("staff verify failed", e && e.message); // 失敗は、スタッフではない扱い
      return false;
    }
  };
}

module.exports = { createLineStaffVerifier, hashUser };
