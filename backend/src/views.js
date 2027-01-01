"use strict";

const { buildSourceStats } = require("./source");

// 画面に返す形への変換。game.jsから分けた、状態を持たない関数
// 画面の文言。運営が設定した値を優先し、未設定なら、これまでの文言を使う。
// 値は、contract/texts.json・frontend/src/texts.ts・site/staff.html と同じにする(テストで確かめる)。改行は、手順・段落の区切り(#600)
const DEFAULT_TEXTS = {
  title: "仙川 千の釜の謎",
  intro: "湧き水「千の釜」が弱まり、街の記憶が薄れていく。記憶の聴き手として、気配をたどって歩こう。",
  guideTitle: "気配の聞き方",
  guideSteps: "役を選び、記憶の聴き手になる。\n気配の濃いほうへ、歩く。地図は、ない。\n着いたら、立ち止まって、謎を解く。\n記憶が集まったら、「千の釜」へ。",
  groupTitle: "あなたは？",
  groupMessage: "こどもは、仲間と力を合わせる謎が出る。おとなは、ひとりで解く。年齢は、聞かない。",
  familyNote: "", // 「親子で1台なら、こども」の案内。空なら、出さない
  roleTitle: "1. 役を選ぶ",
  permTitle: "気配を感じ取る力を貸して",
  permMessage: "センの気配をたどるには、あなたの今いる場所が必要。",
  permNote: "位置は、その場で距離を測るだけに使う。保存しない。画面を開いている間だけ使う。\n端末の許可の確認が出たら、「許可」を選んで。",
  shareText: "仙川「千の釜の謎」へ、いっしょに行かない？",
  shareCardText: "街を歩いて、薄れていく記憶をたどる謎解き。いっしょに、気配をたどらない？",
  shareButton: "気配をたどる",
  finalTitle: "最後の合言葉",
  finalQuestion: "この街の名前は何から生まれた？",
  doneTitle: "千の釜に水が戻った",
  doneMessage: "仙川の記憶が、小瓶いっぱいに溜まった。窓口でこの画面を見せて、証を受け取ろう。",
};
function newProgress() {
  return { group: null, role: null, index: 0, unlocked: false, hintLevel: 0, attempts: 0, doneAt: null, rewardCode: null, actionStartedAt: null, startedAt: null, surveyed: false, coopCode: null, coopOpenedAt: null };
}

// 雨天コース(meta.rain)。屋内のスポット(indoor)だけを、並びのまま案内する。集計の番号は、元の番号のまま使う。屋内が無ければ、切り替えない
function rainy(raw) {
  if (!raw.meta.rain) return raw;
  const spots = raw.spots.map((s, i) => ({ ...s, statId: i + 1 })).filter((s) => s.indoor);
  return spots.length ? { ...raw, spots, all: raw.spots } : raw;
}
const sid = (c, p) => String((c.spots[p.index] && c.spots[p.index].statId) || p.index + 1).padStart(3, "0");

// 参加者の区分。おとな(adult)・こども(child)。未選択(null)は、共通の内容のまま
const GROUPS = ["adult", "child"];

// 区分ごとの差し替え。meta.variants.<区分>.texts / .finalAnswers が、共通の値を上書きする
function textsOf(meta, group = null) {
  const t = { ...((meta && meta.texts) || {}), ...((group && meta && meta.variants && meta.variants[group] && meta.variants[group].texts) || {}) };
  const out = {};
  for (const k of Object.keys(DEFAULT_TEXTS)) out[k] = typeof t[k] === "string" && t[k].trim() ? t[k] : DEFAULT_TEXTS[k];
  return out;
}


// 最後の合言葉の答え。区分ごとの差し替えがあれば、それを使う
function finalAnswersFor(meta, group = null) {
  const v = group && meta.variants && meta.variants[group];
  return (v && Array.isArray(v.finalAnswers) && v.finalAnswers.length > 0 ? v.finalAnswers : meta.finalAnswers) || [];
}

// スポットの、区分ごとの差し替え(spot.variants.<区分>)を重ねる。協力(複数人)は、こどもだけ。おとなは、同じ動作を一人で行う
const SPOT_OVERRIDES = ["intro", "question", "answers", "hints", "roleHints", "image", "imageAlt"];
function spotFor(spot, group = null) {
  if (!spot) return spot;
  const v = (group && spot.variants && spot.variants[group]) || {};
  const out = { ...spot };
  for (const k of SPOT_OVERRIDES) if (v[k] !== undefined) out[k] = v[k];
  if (group === "adult" && out.action && out.action.players >= 2) {
    const { players, ...solo } = out.action;
    out.action = solo;
  }
  return out;
}

function streetViewOf(spot, meta) {
  const sv = spot.streetView;
  // 鍵が空でも、視点は返す。画面は、鍵が空のとき、埋め込まずに、地図のリンクで見せる(#677)
  return sv ? { lat: sv.lat, lng: sv.lng, key: meta.mapsApiKey || "" } : null;
}

// 現地に着いたときに返す出題。答えや、必要な経過時間は、返さない
function atView(spot, p, meta = {}) {
  return {
    status: "at",
    spotName: spot.name,
    intro: spot.intro || "",
    question: spot.question,
    textAnswer: Array.isArray(spot.answers) && spot.answers.length > 0,
    image: spot.image || null,
    imageAlt: spot.imageAlt || "",
    // ストリートビュー(視点があるときだけ)。鍵は、参照元を絞った公開用のもの。空なら、画面は、リンクで見せる
    streetView: streetViewOf(spot, meta),
    // 動作で進むスポット。答えや、必要な経過時間は、返さない
    action: spot.action ? { type: spot.action.type, count: spot.action.count || null, seconds: spot.action.seconds || null, players: spot.action.players || null, prompt: spot.action.prompt || "" } : null,
    roleHint: (spot.roleHints && spot.roleHints[p.role]) || "",
    hintLevel: p.hintLevel,
    hints: (spot.hints || []).slice(0, p.hintLevel),
  };
}

// 効果測定の集計。個人を特定しない件数だけを使う
function buildStats(c, raw) {
  const n = (k) => raw[k] || 0;
  const spots = (c.all || c.spots).map((sp, i) => {
    const id = String(i + 1).padStart(3, "0");
    return { name: sp.name, reached: n(`reached#${id}`), solved: n(`solved#${id}`), hints: n(`hint#${id}`), rescued: n(`rescue#${id}`) };
  });
  const started = n("started");
  const done = n("done");
  const shops = (c.meta.shops || []).map((sh) => ({ id: sh.id, name: sh.name, visits: n(`shop#${sh.id}`) }));
  // 所要時間の中央値: 5分きざみの度数から、中央が入る区間の中心（分）を出す
  const durs = Object.keys(raw).filter((k) => k.startsWith("dur#")).map((k) => ({ from: Number(k.slice(4)), n: raw[k] })).sort((a, b) => a.from - b.from);
  const durTotal = durs.reduce((t, d) => t + d.n, 0);
  let durationMedianMin = null;
  if (durTotal) { let acc = 0; for (const d of durs) { acc += d.n; if (acc >= durTotal / 2) { durationMedianMin = d.from + 2.5; break; } } }
  const hours = Array.from({ length: 24 }, (_, h) => ({ hour: h, count: n(`hour#${String(h).padStart(2, "0")}`) })).filter((x) => x.count > 0);
  const redeemed = n("redeemed");
  const survey = { again: { yes: n("survey#again#yes"), no: n("survey#again#no") }, learned: { yes: n("survey#learned#yes"), no: n("survey#learned#no") } };
  const groups = { adult: n("group#adult"), child: n("group#child") };
  const profile = Object.fromEntries(Object.entries(PROFILE).map(([k, vs]) => [k, Object.fromEntries(vs.map((v) => [v, n(`profile#${k}#${v}`)]))]));
  const landing = { views: n("landing#view"), goes: n("landing#go") };
  const pre = { granted: n("pre#granted") };
  const shares = { x: n("share#x"), instagram: n("share#instagram") };
  return { landing, shares, pre, groups, profile, started, done, completionRate: started ? Math.round((done / started) * 100) : null, durationMedianMin, durationCount: durTotal, hours, redeemed, redemptionRate: done ? Math.round((redeemed / done) * 100) : null, survey, spots, shops, sources: buildSourceStats(raw) };
}

// 参加者の任意の3問(#410)。保存するのは、項目ごとの人数だけ。組み合わせは、保存しない
const PROFILE = {
  companion: ["alone", "family", "friends", "other"],
  area: ["near", "city", "outside"],
  purpose: ["festival", "puzzle", "shop", "other"],
};

// 回答から、数えるカウンタの名前を作る。決まった選択肢の値だけを数える(はい・いいえと、任意の3問)
function surveyKeys(b) {
  const keys = ["again", "learned"].filter((k) => typeof b[k] === "boolean").map((k) => `survey#${k}#${b[k] ? "yes" : "no"}`);
  for (const [k, values] of Object.entries(PROFILE)) if (values.includes(b[k])) keys.push(`profile#${k}#${b[k]}`);
  return keys;
}

// 画面に返す進捗。eventOf は、コース設定から、開催の情報を出す関数
function viewOf(p, c, eventOf) {
  const spot = c.spots[p.index];
  return {
    group: p.group || null,
    event: eventOf(c), eventMode: c.meta.eventMode === "pre" ? "pre" : "day", // eventMode… pre: プレ参加、day: 当日（運営画面で切り替える）
    rain: Boolean(c.meta.rain && c.all), radarSimpleUntil: c.meta.radarSimpleUntil || 0, // 解いた数がこれ未満のあいだ、レーダーは方向と強さだけ(0は、最初から現行)
    role: p.role,
    roles: c.meta.roles,
    texts: textsOf(c.meta, p.group),
    index: p.index,
    total: c.spots.length,
    unlocked: p.unlocked,
    finished: p.index >= c.spots.length,
    done: Boolean(p.doneAt),
    surveyed: Boolean(p.surveyed),
    rewardCode: p.rewardCode,
    spotName: p.unlocked && spot ? spot.name : null,
    // 動作確認用。コンテンツ側のmeta.testModeが真のときだけ、次のスポットの座標を返す（答えは返さない）
    testSpot: c.meta.testMode && spot ? { lat: spot.lat, lng: spot.lng } : null, testMode: Boolean(c.meta.testMode),
  };
}

module.exports = { DEFAULT_TEXTS, surveyKeys, viewOf, PROFILE, newProgress, rainy, sid, GROUPS, textsOf, finalAnswersFor, spotFor, atView, buildStats };
