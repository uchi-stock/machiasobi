"use strict";

const { parseLlmJson } = require("./llm-json");

const MAX_NICK = 6;
// 記号・URL・空白を含まない、文字・数字だけの短い語にする
const NICK_RE = /^[\p{L}\p{N}ー]{1,6}$/u;

// 表示名の1文字目(LLMが使えないときの、代わり)。例: 千尋 → 千
function fallbackNick(name) {
  const c = [...String(name || "").normalize("NFKC").trim()][0];
  return c && NICK_RE.test(c) ? c : null;
}

// LLMの出力を検証する。本名そのもの(2文字以上)・長すぎるもの・記号やURLを含むものは、使わない
function validNick(nick, name) {
  const n = String(nick || "").normalize("NFKC").trim();
  const full = String(name || "").normalize("NFKC").trim();
  if (!NICK_RE.test(n) || [...n].length > MAX_NICK) return null;
  if ([...full].length > 1 && n === full) return null;
  return n;
}

function buildPrompt(name) {
  return [
    "次の名前から、元の名前が推測されにくい、短い(1〜3文字)、ひねったあだ名を1つ作ってください。",
    "例: 千尋 → 千、ゆうこ → ゆ、たけし → 竹、Sakura → さく",
    "記号・URL・絵文字は使わず、人を傷つける言葉にしないでください。",
    '出力は、JSONだけ: {"nick":"あだ名"}',
    `名前: ${String(name).slice(0, 30)}`,
  ].join("\n");
}

// 表示名は、個人情報。LLMへ送る以外には、保存もログ出力もしない。失敗は、nullを返す
async function nickWithLlm(name, { fetch: fetchFn = fetch, apiKey, model = "gemini-2.5-flash" } = {}) {
  if (!apiKey) return null;
  try {
    const res = await fetchFn(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: buildPrompt(name) }] }],
        generationConfig: { temperature: 0.9, responseMimeType: "application/json" },
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const raw = data && data.candidates && data.candidates[0] && data.candidates[0].content.parts[0].text;
    const out = parseLlmJson(raw);
    return out ? validNick(out.nick, name) : null;
  } catch (e) {
    console.error("nickname llm failed", e && e.name); // 名前は出さない
    return null;
  }
}

// あだ名を返す(無ければ作って保存する)。getNameは、表示名を取る関数(取れなければnull)。
// takeBudgetは、LLMの1日の呼び出し数の上限。取れなければ、1文字目を使う
function createNicknamer({ store, llm, takeBudget }) {
  return {
    // 初めて作ったときだけ、onNew(name, nick)を呼ぶ(導入の台詞を出すため)
    async ensure(uid, getName, onNew = null) {
      const have = await store.getNick(uid);
      if (have) return have;
      const name = await getName();
      if (!name) return null;
      const viaLlm = (await takeBudget()) ? await llm(name) : null;
      const nick = viaLlm || fallbackNick(name);
      if (nick) {
        await store.setNick(uid, nick);
        if (onNew) onNew(name, nick);
      }
      return nick;
    },
  };
}

// 初めて呼ぶときの導入。本人にだけ見せる(保存・ログ出力はしない)
function introText(name, nick) {
  return `ようこそ、おたくの名前は${name}かい。\n贅沢な名だねぇ。\nこれからは${nick}と呼ぶことにするよ。`;
}

// 「リセット」→「本当にリセットしますか」→「はい」で、あだ名だけを消す(管理者登録は、消さない)。
// 確認待ちは、10分で切れる。「はい」以外の返事は、取り消し
function createResetFlow({ store }) {
  const norm = (t) => String(t).normalize("NFKC").replace(/\s+/g, "");
  return {
    async handle(uid, text) {
      const t = norm(text);
      if ((await store.getState(uid)) === "reset-confirm") {
        await store.clearState(uid);
        if (t === "はい") {
          await store.delNick(uid);
          return "あだ名を消したよ。ブロックして解除すると、はじめましての挨拶から試せる。";
        }
        if (t !== "リセット") return "リセットは、やめておくよ。";
      }
      if (t !== "リセット") return null;
      await store.setState(uid, "reset-confirm");
      return "本当にリセットしますか？あだ名が消える(管理者登録は、そのまま)。\n「はい」と送ると、リセットする。";
    },
  };
}

module.exports = { introText, createResetFlow, createNicknamer, nickWithLlm, fallbackNick, validNick, buildPrompt };
