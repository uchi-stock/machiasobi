"use strict";

// ユーザーの入力と返答を、履歴に残す(#285)。ユーザー名は、あだ名(本名は、保存しない)。保持期間は、無期限
const MAX_LEN = 500;

// 個人情報になりやすいものを、保存の前に伏せる(メール・4桁以上の数字の並び。連携コードや電話番号を含む)
function maskPii(text) {
  const masked = String(text || "")
    .normalize("NFKC")
    .split(/(\s+)/)
    .map((tok) => (tok.includes("@") ? "[メール]" : tok)) // @を含む語は、メールとして伏せる
    .join("");
  return masked
    .replace(/(\d)[\s-](?=\d)/g, "$1") // 数字の間の空白・ハイフンを詰めてから、4桁以上を伏せる
    .replace(/\d{4,}/g, "[数字]")
    .slice(0, MAX_LEN);
}

// store: { getNick(uid), putHistory(entry) }。失敗しても、返信は止めない(呼び出し側で握りつぶす)
function createHistory({ store, now = () => Date.now() }) {
  return {
    async record(uid, input, reply) {
      const nick = (await store.getNick(uid)) || "だれか";
      await store.putHistory({ at: now(), nick, input: maskPii(input), reply: maskPii(reply) });
    },
  };
}

module.exports = { createHistory, maskPii };
