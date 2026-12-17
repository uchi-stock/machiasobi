"use strict";

const EARTH_RADIUS_M = 6371000;
const RAD = Math.PI / 180;

// 2点間の距離（メートル）
function distance(a, b) {
  const dLat = (b.lat - a.lat) * RAD;
  const dLng = (b.lng - a.lng) * RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

// aからbへの方位（ラジアン、北が0、時計回り）
function bearing(a, b) {
  const y = Math.sin((b.lng - a.lng) * RAD) * Math.cos(b.lat * RAD);
  const x =
    Math.cos(a.lat * RAD) * Math.sin(b.lat * RAD) -
    Math.sin(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.cos((b.lng - a.lng) * RAD);
  return Math.atan2(y, x);
}

// 回答の表記ゆれを吸収する: 全角/半角、大文字/小文字、空白、ひらがな/カタカナ
function normalize(text) {
  return String(text)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

function isCorrect(input, answers) {
  const n = normalize(input);
  return n !== "" && answers.some((a) => normalize(a) === n);
}

// 距離から、レーダーの強さの段階（1〜3）を決める。簡易表示では距離そのものを返さない（#379）
function strengthOf(d) {
  if (d > 400) return 1;
  if (d > 150) return 2;
  return 3;
}

module.exports = { distance, bearing, normalize, isCorrect, strengthOf };
