"use strict";

// LLMの緩いJSON出力を救済してパースする（dev-standards docs/llm-dual-format-response-pattern.md のパターン2）。
// 文字列リテラルの中の生の改行・タブだけをエスケープする。構造上の区切りは、変更しない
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
      result += ch;
      escapedNext = false;
    } else if (ch === "\\") {
      result += ch;
      escapedNext = true;
    } else if (ch === '"') {
      inString = false;
      result += ch;
    } else if (ch === "\n" || ch === "\r" || ch === "\t") {
      result += ch === "\n" ? "\\n" : ch === "\r" ? "\\r" : "\\t";
    } else {
      result += ch;
    }
  }
  return result;
}

// 前後に説明文が付くことがあるため、最初の{から最後の}までを取り出してからパースする。
// どうしてもパースできないときは、nullを返す（呼び出し側が、安全側に倒す）
function parseLlmJson(rawText) {
  try {
    const m = String(rawText).match(/\{[\s\S]*\}/);
    return JSON.parse(escapeControlCharsInJsonStrings(m ? m[0] : String(rawText)));
  } catch (e) {
    return null;
  }
}

module.exports = { parseLlmJson, escapeControlCharsInJsonStrings };
