"use strict";

// LLMの緩いJSON出力を救済してパースする（dev-standards docs/llm-dual-format-response-pattern.md のパターン2）。
// 文字列リテラルの中の生の改行・タブだけをエスケープする。構造上の区切りは、変更しない
const CONTROL = { "\n": "\\n", "\r": "\\r", "\t": "\\t" };
function escapeControlCharsInJsonStrings(raw) {
  let result = "";
  let inString = false;
  let escapedNext = false;
  for (const ch of raw) {
    if (!inString) {
      if (ch === '"') inString = true;
      result += ch;
      continue;
    }
    if (escapedNext) {
      escapedNext = false;
      result += ch;
      continue;
    }
    if (ch === "\\") escapedNext = true;
    else if (ch === '"') inString = false;
    result += CONTROL[ch] ?? ch;
  }
  return result;
}

// 前後に説明文が付くことがあるため、最初の{から最後の}までを取り出してからパースする。
// どうしてもパースできないときは、nullを返す（呼び出し側が、安全側に倒す）
function parseLlmJson(rawText) {
  try {
    const text = String(rawText);
    const first = text.indexOf("{");
    const last = text.lastIndexOf("}");
    return JSON.parse(escapeControlCharsInJsonStrings(last > first && first >= 0 ? text.slice(first, last + 1) : text));
  } catch (e) {
    console.error("llm json parse failed", e && e.name); // 本文は出さない。呼び出し側が、安全側に倒す
    return null;
  }
}

module.exports = { parseLlmJson, escapeControlCharsInJsonStrings };
