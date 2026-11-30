"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { parseLlmJson } = require("./llm-json");

test("正しいJSONは、そのまま読める", () => {
  assert.deepEqual(parseLlmJson('{"memory":"やさしい町"}'), { memory: "やさしい町" });
});

test("文字列の中の生の改行・タブを救済する", () => {
  assert.deepEqual(parseLlmJson('{"memory":"一文目。\n二文目。\tおわり"}'), { memory: "一文目。\n二文目。\tおわり" });
});

test("前後の説明文やコードブロックを取り除く", () => {
  assert.deepEqual(parseLlmJson('はい、どうぞ。\n```json\n{"verdict":"ok","category":"x"}\n```\n以上です'), { verdict: "ok", category: "x" });
});

test("構造上の改行は変えず、壊れたものは、nullを返す", () => {
  assert.deepEqual(parseLlmJson('{\n  "a": 1,\n  "b": "x"\n}'), { a: 1, b: "x" });
  assert.equal(parseLlmJson("JSONではありません"), null);
  assert.equal(parseLlmJson('{"a": '), null);
});
