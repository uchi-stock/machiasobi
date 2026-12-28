"use strict";

// 流入経路(src)。どのリンク・QRから来たかを、経路別に数える(設計: docs/measurement/traffic-source-design.md、Issue #412・#413)
// 個人を特定する値は、扱わない。形が合わない値は捨て(direct)、未登録の値は other にまとめる(カウンタの暴発を防ぐ)
const SRC_RE = /^[a-z0-9-]{1,30}$/;
const BUILTIN = ["direct", "other", "line-invite", "line-bot", "line-richmenu", "x-share", "ig-share", "web-landing"];
const MAX_SOURCES = 60;

const registered = (meta) => new Set([...BUILTIN, ...((meta && meta.shops) || []).map((s) => `qr-${s.id}`), ...((meta && meta.sources) || []).map((s) => s.id)]);

function normalizeSrc(raw, meta) {
  if (raw === undefined || raw === null || raw === "") return "direct";
  const v = String(raw);
  if (!SRC_RE.test(v)) return "direct";
  return registered(meta).has(v) ? v : "other";
}

// meta.sources(運営が登録する経路)の検証。{ id, label } の配列
function validateSources(sources, check) {
  if (sources === undefined) return;
  check(Array.isArray(sources), "meta.sourcesは配列です");
  check(sources.length <= MAX_SOURCES, `meta.sourcesは${MAX_SOURCES}件までです`);
  const ids = new Set();
  sources.forEach((s, i) => {
    check(s && SRC_RE.test(s.id || ""), `sources[${i}]: idは、英小文字・数字・ハイフンの30文字までです`);
    check(!ids.has(s.id), `sources[${i}]: idが重複しています`);
    ids.add(s.id);
    check(s.label === undefined || String(s.label).length <= 30, `sources[${i}]: labelは30文字までです`);
  });
}

// 集計のキー(src#<id>#<kind>)を、経路ごとの行にまとめる
const KINDS = ["view", "started", "done", "redeemed", "share"];
function buildSourceStats(raw) {
  const rows = new Map();
  for (const key of Object.keys(raw)) {
    const m = /^src#([a-z0-9-]{1,30})#(view|started|done|redeemed|share)$/.exec(key);
    if (!m) continue;
    if (!rows.has(m[1])) rows.set(m[1], { id: m[1], view: 0, started: 0, done: 0, redeemed: 0, share: 0 });
    rows.get(m[1])[m[2]] = raw[key] || 0;
  }
  return [...rows.values()].sort((a, b) => b.started - a.started || b.view - a.view || a.id.localeCompare(b.id));
}

// 経路別のカウンタ。statは、個人を特定しない件数を数える関数(失敗しても、ゲームは止めない)
const VIA = { landing: { view: "view" }, share: { x: "share", instagram: "share" } }; // 公開の計測のうち、経路別にも数えるもの
function createSourceCounter({ stat, course }) {
  const count = (src, kind) => stat(`src#${src || "direct"}#${kind}`);
  return {
    count,
    async hit(group, kind, src) {
      const via = (VIA[group] || {})[kind];
      if (via) await count(normalizeSrc(src, (await course()).meta), via);
    },
  };
}

module.exports = { SRC_RE, BUILTIN, MAX_SOURCES, KINDS, normalizeSrc, validateSources, buildSourceStats, createSourceCounter };
