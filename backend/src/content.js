"use strict";

// コンテンツ（スポット・問題・答え）の検証と、DynamoDBのアイテムへの変換。
// APIの保存（POST /staff/content）と、シードのスクリプトで、共通に使う
function validate(content) {
  const m = content && content.meta;
  if (!m || !Array.isArray(m.roles) || m.roles.length === 0) throw new Error("meta.rolesが必要です");
  if (!Array.isArray(m.finalAnswers) || m.finalAnswers.length === 0) throw new Error("meta.finalAnswersが必要です");
  if (!Array.isArray(content.spots) || content.spots.length === 0) throw new Error("spotsが必要です");
  // 画面の文言(任意)。文字列で、200文字まで
  if (m.texts !== undefined) {
    if (!m.texts || typeof m.texts !== "object" || Array.isArray(m.texts)) throw new Error("meta.textsはオブジェクトです");
    for (const k of ["intro", "finalTitle", "finalQuestion", "doneTitle", "doneMessage"]) {
      const v = m.texts[k];
      if (v !== undefined && (typeof v !== "string" || v.length > 200)) throw new Error(`texts.${k}は、200文字までの文字列です`);
    }
  }
  // 協力店。店先のQRから開く「店主の一言」。idは、QRのURLに入れる
  if (m.shops !== undefined) {
    if (!Array.isArray(m.shops)) throw new Error("meta.shopsは配列です");
    const ids = new Set();
    m.shops.forEach((sh, i) => {
      if (!sh || !/^[a-z0-9-]{1,30}$/.test(sh.id || "")) throw new Error(`shops[${i}]: idは、英小文字・数字・ハイフンの30文字までです`);
      if (ids.has(sh.id)) throw new Error(`shops[${i}]: idが重複しています`);
      ids.add(sh.id);
      if (!sh.name || String(sh.name).length > 30) throw new Error(`shops[${i}]: nameは30文字までです`);
      if (!sh.line || String(sh.line).length > 80) throw new Error(`shops[${i}]: lineは80文字までです`);
    });
  }
  content.spots.forEach((s, i) => {
    const where = `spots[${i}]`;
    if (!s.name || !s.question) throw new Error(`${where}: nameとquestionが必要です`);
    if (typeof s.lat !== "number" || typeof s.lng !== "number") throw new Error(`${where}: lat/lngが必要です`);
    // 答えは、文字の回答のとき必須。動作（振る・じっとする）で進むスポットは、なくてよい
    if (!s.action && (!Array.isArray(s.answers) || s.answers.length === 0)) throw new Error(`${where}: answersが必要です`);
    if (s.answers !== undefined && !Array.isArray(s.answers)) throw new Error(`${where}: answersは配列です`);
    if (s.image !== undefined && !/^(https:\/\/[\w\-./%~+]+|img\/[\w\-./%~+]+|u\/[a-f0-9]{16})$/.test(s.image)) throw new Error(`${where}: imageは、登録した画像（u/…）か、img/配下か、httpsのURLにしてください`);
    if (s.radius !== undefined && !(Number.isFinite(s.radius) && s.radius >= 10 && s.radius <= 1000)) throw new Error(`${where}: radiusは10〜1000メートルです`);
    if (!(Number.isFinite(s.lat) && Math.abs(s.lat) <= 90 && Number.isFinite(s.lng) && Math.abs(s.lng) <= 180)) throw new Error(`${where}: 緯度・経度が正しくありません`);
    if (s.imageAlt !== undefined && String(s.imageAlt).length > 100) throw new Error(`${where}: imageAltは100文字までです`);
    if (s.action !== undefined) {
      const a = s.action;
      if (!a || !["shake", "still"].includes(a.type)) throw new Error(`${where}: action.typeは shake か still です`);
      if (a.type === "shake" && !(Number.isInteger(a.count) && a.count >= 1 && a.count <= 100)) throw new Error(`${where}: action.countは1〜100の整数です`);
      // 協力（複数人で、同時に振る）。countは、全員がそろって振る回数
      if (a.players !== undefined) {
        if (a.type !== "shake") throw new Error(`${where}: action.playersは、振る動作でだけ使えます`);
        if (!(Number.isInteger(a.players) && a.players >= 2 && a.players <= 4)) throw new Error(`${where}: action.playersは2〜4の整数です`);
        if (a.count > 20) throw new Error(`${where}: 協力のaction.countは20回までです`);
      }
      if (a.type === "still" && !(Number.isInteger(a.seconds) && a.seconds >= 1 && a.seconds <= 60)) throw new Error(`${where}: action.secondsは1〜60の整数です`);
    }
  });
}

function buildItems(content, courseId = "main") {
  validate(content);
  const PK = `COURSE#${courseId}`;
  return [
    { PK, SK: "META", ...content.meta },
    ...content.spots.map((s, i) => ({ PK, SK: `SPOT#${String(i + 1).padStart(3, "0")}`, ...s })),
  ];
}

module.exports = { validate, buildItems };
