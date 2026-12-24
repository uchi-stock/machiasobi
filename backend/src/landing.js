"use strict";

// ランディングページ(トップ)用の、公開の内容(#365)。個人情報・秘密は、含めない
// 日時・場所などの文面は、公開リポジトリに置かず、運営画面から保存する(meta.landing)
const FIELDS = ["when", "where", "prize", "note", "hosts"];
const MAX = 200;

function validateLanding(l, check) {
  if (l === undefined) return;
  check(l && typeof l === "object" && !Array.isArray(l), "meta.landingは、オブジェクトです");
  for (const k of Object.keys(l)) {
    check(FIELDS.includes(k), `meta.landing.${k}は、使えません`);
    check(typeof l[k] === "string" && l[k].length <= MAX, `meta.landing.${k}は、${MAX}文字までの文字列です`);
  }
}

function landingView(c, event) {
  const l = c.meta.landing || {};
  const out = {};
  for (const k of FIELDS) out[k] = typeof l[k] === "string" ? l[k] : "";
  return { eventMode: c.meta.eventMode === "pre" ? "pre" : "day", status: event.status, ...out };
}

// 計測(個人を特定しない件数)。view=表示、go=「遊ぶ」を押した。これ以外の値は、数えない
// 共有アイコンを押した数(share)も同じ形で数える。投稿そのものは、アプリの外で、数えられない
const HITS = { landing: new Set(["view", "go"]), share: new Set(["x", "instagram"]) };

module.exports = { validateLanding, landingView, FIELDS, HITS };
