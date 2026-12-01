"use strict";

// 画面に返す形への変換。game.jsから分けた、状態を持たない関数
// 画面の文言。運営が設定した値を優先し、未設定なら、これまでの文言を使う
const DEFAULT_TEXTS = {
  intro: "湧き水「千の釜」が弱まり、街の記憶が薄れていく。記憶の聴き手として、気配をたどって歩こう。",
  finalTitle: "最後の合言葉",
  finalQuestion: "この街の名前は何から生まれた？",
  doneTitle: "千の釜に水が戻った",
  doneMessage: "仙川の記憶が、小瓶いっぱいに溜まった。窓口でこの画面を見せて、証を受け取ろう。",
};
function textsOf(meta) {
  const t = (meta && meta.texts) || {};
  const out = {};
  for (const k of Object.keys(DEFAULT_TEXTS)) out[k] = typeof t[k] === "string" && t[k].trim() ? t[k] : DEFAULT_TEXTS[k];
  return out;
}


// 現地に着いたときに返す出題。答えや、必要な経過時間は、返さない
function atView(spot, p) {
  return {
    status: "at",
    spotName: spot.name,
    intro: spot.intro || "",
    question: spot.question,
    textAnswer: Array.isArray(spot.answers) && spot.answers.length > 0,
    image: spot.image || null,
    imageAlt: spot.imageAlt || "",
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
  const spots = c.spots.map((sp, i) => {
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
  return { started, done, completionRate: started ? Math.round((done / started) * 100) : null, durationMedianMin, durationCount: durTotal, hours, redeemed, redemptionRate: done ? Math.round((redeemed / done) * 100) : null, survey, spots, shops };
}

module.exports = { textsOf, atView, buildStats };
