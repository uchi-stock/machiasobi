"use strict";
// LINEのFlex Message(カード)の組み立て。代替テキスト(altText)は、通知とフォールバックに使う

const COLOR = { bg: "#1a2231", fg: "#e8ecf3", mute: "#8b96a8", acc: "#4fd1c5", btnText: "#06231f" };

// タイトル・本文・ボタン1つの、基本のカード
function card({ title, lines, buttonLabel, url, altText }) {
  if (!/^https:\/\//.test(url)) throw new Error("urlはhttpsのみ");
  return {
    type: "flex",
    altText: (altText || title).slice(0, 400),
    contents: {
      type: "bubble",
      styles: { body: { backgroundColor: COLOR.bg }, footer: { backgroundColor: COLOR.bg } },
      body: {
        type: "box",
        layout: "vertical",
        spacing: "md",
        contents: [
          { type: "text", text: title, weight: "bold", size: "lg", color: COLOR.acc, wrap: true },
          ...lines.map((t) => ({ type: "text", text: t, size: "sm", color: COLOR.fg, wrap: true })),
        ],
      },
      footer: {
        type: "box",
        layout: "vertical",
        contents: [
          {
            type: "button",
            style: "primary",
            color: COLOR.acc,
            action: { type: "uri", label: buttonLabel.slice(0, 20), uri: url },
          },
        ],
      },
    },
  };
}

// 友だち追加直後の案内
function welcomeCard(call, url) {
  return card({
    title: "仙川 千の釜の謎",
    lines: [
      `${call}、友だち追加ありがとう。`,
      "仙川の「千の釜」が弱まり、街の記憶が薄れている。記憶の聴き手として、力を貸してほしい。",
    ],
    buttonLabel: "気配をたどる",
    url,
    altText: `${call}、友だち追加ありがとう。「スタート」と送ると入口を案内する。`,
  });
}

// 「スタート」への返事
function startCard(call, url) {
  return card({
    title: "気配をたどる旅へ",
    lines: [`${call}、ここから始めよう。`, "歩きながらスマホを見ないこと。立ち止まって、安全な場所で。"],
    buttonLabel: "はじめる",
    url,
    altText: `${call}、気配をたどる旅へ。ここから始めよう。`,
  });
}

// イベントに対応するカード。無ければnull(テキストで返す)
function cardFor(event, call, url) {
  if (event.type === "follow") return welcomeCard(call, url);
  if (event.type !== "message" || !event.message || event.message.type !== "text") return null;
  const text = event.message.text.normalize("NFKC").replace(/\s+/g, "");
  if (/スタート|始め|はじめ/.test(text)) return startCard(call, url);
  return null;
}

// 雑学のカード。画像(あれば)は、全体が見えるように、切らずに収める。出典のリンクを、ボタンで添える
function triviaCard({ title, text, image, source }) {
  const bubble = {
    type: "bubble",
    styles: { body: { backgroundColor: COLOR.bg }, footer: { backgroundColor: COLOR.bg } },
    body: {
      type: "box",
      layout: "vertical",
      spacing: "md",
      contents: [
        { type: "text", text: title, weight: "bold", size: "lg", color: COLOR.acc, wrap: true },
        { type: "text", text, size: "sm", color: COLOR.fg, wrap: true },
      ],
    },
  };
  if (/^https:\/\//.test(image || "")) {
    // aspectMode "fit": 画像を切らずに、全体を収める
    bubble.hero = { type: "image", url: image, size: "full", aspectRatio: "1:1", aspectMode: "fit", backgroundColor: COLOR.bg };
  }
  if (/^https:\/\//.test(source || "")) {
    bubble.footer = {
      type: "box",
      layout: "vertical",
      contents: [{ type: "button", style: "primary", color: COLOR.acc, action: { type: "uri", label: "出典を見る", uri: source } }],
    };
  }
  return { type: "flex", altText: `${title}: ${text}`.slice(0, 400), contents: bubble };
}

module.exports = { card, welcomeCard, startCard, cardFor, triviaCard };
