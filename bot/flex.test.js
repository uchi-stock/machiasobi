"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { card, cardFor } = require("./flex");

const URL = "https://example.com/app/";

test("カードは、タイトル・本文・ボタンと代替テキストを持つ", () => {
  const m = card({ title: "題", lines: ["a", "b"], buttonLabel: "押す", url: URL });
  assert.equal(m.type, "flex");
  assert.equal(m.altText, "題");
  assert.equal(m.contents.body.contents.length, 3);
  assert.equal(m.contents.footer.contents[0].action.uri, URL);
});

test("httpsでないURLは、カードにしない", () => {
  assert.throws(() => card({ title: "t", lines: [], buttonLabel: "b", url: "http://x" }));
});

test("友だち追加とスタートは、カードで返し、それ以外はnull", () => {
  assert.equal(cardFor({ type: "follow" }, "あなた", URL).type, "flex");
  const start = { type: "message", message: { type: "text", text: "スタート" } };
  assert.equal(cardFor(start, "太郎さん", URL).altText.includes("太郎さん"), true);
  assert.equal(cardFor({ type: "message", message: { type: "text", text: "ヒント" } }, "あなた", URL), null);
  assert.equal(cardFor({ type: "message", message: { type: "image" } }, "あなた", URL), null);
});

test("ボタンのラベルは20字までに収める", () => {
  const m = card({ title: "t", lines: [], buttonLabel: "あ".repeat(30), url: URL });
  assert.equal(m.contents.footer.contents[0].action.label.length, 20);
});

test("雑学のカード: 画像は切らずに収め、出典のリンクをボタンで添える", () => {
  const { triviaCard } = require("./flex");
  const m = triviaCard({ title: "入間公園の白樺", text: "本文", image: "https://example.com/a.jpg", source: "https://example.com/src" });
  assert.equal(m.type, "flex");
  assert.equal(m.contents.hero.aspectMode, "fit");
  assert.equal(m.contents.footer.contents[0].action.uri, "https://example.com/src");
  const n = triviaCard({ title: "t", text: "b", image: "", source: null });
  assert.equal(n.contents.hero, undefined);
  assert.equal(n.contents.footer, undefined);
});
