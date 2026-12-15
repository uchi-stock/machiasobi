"use strict";
const { validateLanding } = require("./landing");
const { validateSources } = require("./source");

// コンテンツ（スポット・問題・答え）の検証と、DynamoDBのアイテムへの変換。
// APIの保存（POST /staff/content）と、シードのスクリプトで、共通に使う
// 条件を満たさないときは、メッセージつきで例外にする
function check(ok, message) {
  if (!ok) throw new Error(message);
}
const inRange = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const TEXT_KEYS = ["intro", "finalTitle", "finalQuestion", "doneTitle", "doneMessage"];
const IMAGE_RE = /^(https:\/\/[\w\-./%~+]+|img\/[\w\-./%~+]+|u\/[a-f0-9]{16})$/;

// 画面の文言(任意)。文字列で、200文字まで
function validateTexts(texts) {
  if (texts === undefined) return;
  check(texts && typeof texts === "object" && !Array.isArray(texts), "meta.textsはオブジェクトです");
  for (const k of TEXT_KEYS) {
    const v = texts[k];
    check(v === undefined || (typeof v === "string" && v.length <= 200), `texts.${k}は、200文字までの文字列です`);
  }
}

// 協力店。店先のQRから開く「店主の一言」。idは、QRのURLに入れる
function validateShops(shops) {
  if (shops === undefined) return;
  check(Array.isArray(shops), "meta.shopsは配列です");
  const ids = new Set();
  shops.forEach((sh, i) => {
    check(sh && /^[a-z0-9-]{1,30}$/.test(sh.id || ""), `shops[${i}]: idは、英小文字・数字・ハイフンの30文字までです`);
    check(!ids.has(sh.id), `shops[${i}]: idが重複しています`);
    ids.add(sh.id);
    check(sh.name && String(sh.name).length <= 30, `shops[${i}]: nameは30文字までです`);
    check(sh.line && String(sh.line).length <= 80, `shops[${i}]: lineは80文字までです`);
  });
}

// 動作(振る・じっとする)。協力(複数人で、同時に振る)のcountは、全員がそろって振る回数
function validateAction(a, where) {
  check(a && ["shake", "still"].includes(a.type), `${where}: action.typeは shake か still です`);
  check(a.type !== "shake" || inRange(a.count, 1, 100), `${where}: action.countは1〜100の整数です`);
  if (a.players !== undefined) {
    check(a.type === "shake", `${where}: action.playersは、振る動作でだけ使えます`);
    check(inRange(a.players, 2, 4), `${where}: action.playersは2〜4の整数です`);
    check(a.count <= 20, `${where}: 協力のaction.countは20回までです`);
  }
  check(a.type !== "still" || inRange(a.seconds, 1, 60), `${where}: action.secondsは1〜60の整数です`);
}

const GROUP_KEYS = ["adult", "child"];

// イベントの期間(任意)。ISOの日時(例: 2026-12-20T09:00:00+09:00)。終了は、開始より後
function validateSchedule(sc) {
  if (sc === undefined) return;
  check(sc && typeof sc === "object" && !Array.isArray(sc), "meta.scheduleはオブジェクトです");
  const t = (v) => (v === undefined || v === null || v === "" ? null : Date.parse(v));
  for (const k of ["opensAt", "closesAt"]) check(t(sc[k]) === null || Number.isFinite(t(sc[k])), `schedule.${k}は、日時(ISO形式)です`);
  check(t(sc.opensAt) === null || t(sc.closesAt) === null || t(sc.closesAt) > t(sc.opensAt), "schedule.closesAtは、opensAtより後です");
}

// 区分(おとな・こども)ごとの、スポットの差し替え。使えるのは、問題・答え・ヒントなどだけ(座標・動作は、共通)
function validateSpotVariants(variants, where) {
  if (variants === undefined) return;
  check(variants && typeof variants === "object" && !Array.isArray(variants), `${where}: variantsはオブジェクトです`);
  for (const g of Object.keys(variants)) {
    check(GROUP_KEYS.includes(g), `${where}: variantsは、adult・childだけです`);
    const v = variants[g];
    check(v && typeof v === "object", `${where}: variants.${g}はオブジェクトです`);
    check(v.answers === undefined || (Array.isArray(v.answers) && v.answers.length > 0), `${where}: variants.${g}.answersは、1つ以上の配列です`);
    check(v.hints === undefined || Array.isArray(v.hints), `${where}: variants.${g}.hintsは配列です`);
    check(v.question === undefined || (typeof v.question === "string" && v.question.length > 0), `${where}: variants.${g}.questionは文字列です`);
    check(v.image === undefined || IMAGE_RE.test(v.image), `${where}: variants.${g}.imageが不正です`);
  }
}

// 区分ごとの、最後の合言葉と文言の差し替え(meta.variants)
function validateMetaVariants(variants) {
  if (variants === undefined) return;
  check(variants && typeof variants === "object" && !Array.isArray(variants), "meta.variantsはオブジェクトです");
  for (const g of Object.keys(variants)) {
    check(GROUP_KEYS.includes(g), "meta.variantsは、adult・childだけです");
    const v = variants[g];
    check(v && typeof v === "object", `meta.variants.${g}はオブジェクトです`);
    check(v.finalAnswers === undefined || (Array.isArray(v.finalAnswers) && v.finalAnswers.length > 0), `meta.variants.${g}.finalAnswersは、1つ以上の配列です`);
    validateTexts(v.texts);
  }
}

// ストリートビューの視点(任意)。過去の画像を見て答える出題で使う
function validateStreetView(sv, where) {
  if (sv === undefined) return;
  check(sv && Number.isFinite(sv.lat) && Math.abs(sv.lat) <= 90 && Number.isFinite(sv.lng) && Math.abs(sv.lng) <= 180, `${where}: streetViewは、緯度・経度が必要です`);
}

function validateSpotFlags(s, where) {
  check(s.indoor === undefined || typeof s.indoor === "boolean", `${where}: indoorは、真偽値です`);
}

const { allowedUrl: allowedMapUrl } = require("./maps");

// 運営が確認に使う地図のURL(任意)。Googleマップのhttpsのみ
function validateMapUrl(url, where) {
  check(url === undefined || (typeof url === "string" && url.length <= 400 && allowedMapUrl(url)), `${where}: mapUrlは、GoogleマップのURL（https）にしてください`);
}

// 住所(任意)。地図のURLから、サーバーが入れる。運営画面に、表示するだけ
function validateAddress(address, where) {
  check(address === undefined || (typeof address === "string" && address.length <= 200), `${where}: addressは200文字までです`);
}

function validateSpot(s, i) {
  const where = `spots[${i}]`;
  check(s.name && s.question, `${where}: nameとquestionが必要です`);
  check(typeof s.lat === "number" && typeof s.lng === "number", `${where}: lat/lngが必要です`);
  // 答えは、文字の回答のとき必須。動作(振る・じっとする)で進むスポットは、なくてよい
  check(s.action || (Array.isArray(s.answers) && s.answers.length > 0), `${where}: answersが必要です`);
  check(s.answers === undefined || Array.isArray(s.answers), `${where}: answersは配列です`);
  check(s.image === undefined || IMAGE_RE.test(s.image), `${where}: imageは、登録した画像（u/…）か、img/配下か、httpsのURLにしてください`);
  check(s.radius === undefined || (Number.isFinite(s.radius) && s.radius >= 10 && s.radius <= 1000), `${where}: radiusは10〜1000メートルです`);
  check(Number.isFinite(s.lat) && Math.abs(s.lat) <= 90 && Number.isFinite(s.lng) && Math.abs(s.lng) <= 180, `${where}: 緯度・経度が正しくありません`);
  check(s.imageAlt === undefined || String(s.imageAlt).length <= 100, `${where}: imageAltは100文字までです`);
  validateMapUrl(s.mapUrl, where);
  validateAddress(s.address, where);
  validateSpotFlags(s, where);
  validateStreetView(s.streetView, where);
  if (s.action !== undefined) validateAction(s.action, where);
  validateSpotVariants(s.variants, where);
}

function validate(content) {
  const m = content && content.meta;
  check(m && Array.isArray(m.roles) && m.roles.length > 0, "meta.rolesが必要です");
  check(Array.isArray(m.finalAnswers) && m.finalAnswers.length > 0, "meta.finalAnswersが必要です");
  check(Array.isArray(content.spots) && content.spots.length > 0, "spotsが必要です");
  validateTexts(m.texts);
  validateShops(m.shops);
  validateSources(m.sources, check);
  validateLanding(m.landing, check);
  validateSchedule(m.schedule);
  check(m.radarSimpleUntil === undefined || inRange(m.radarSimpleUntil, 0, 20), "meta.radarSimpleUntilは0〜20の整数です");
  check(m.mapsApiKey === undefined || m.mapsApiKey === "" || /^[\w-]{20,80}$/.test(m.mapsApiKey), "meta.mapsApiKeyの形式が正しくありません");
  validateMetaVariants(m.variants);
  content.spots.forEach(validateSpot);
  check(m.rain === undefined || typeof m.rain === "boolean", "meta.rainは、真偽値です");
  check(m.eventMode === undefined || ["pre", "day"].includes(m.eventMode), "meta.eventModeは、pre（プレ参加）かday（当日）です");
  check(!m.rain || content.spots.some((s) => s.indoor), "雨天コースにするには、屋内(indoor)のスポットが1つ以上、必要です");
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
