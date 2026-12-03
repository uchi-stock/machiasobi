"use strict";

// 進行のLINE通知の連携。「通知」と送ると、6桁のコード(10分有効)を返す。
// 参加者がゲーム画面にコードを入れると、他の参加者の進行が、このLINEへ届く
function createNotifyFlow({ store, randomCode }) {
  return {
    // 返信する文を返す。通知と関係ないときは、nullを返す
    async handle(uid, rawText) {
      const text = String(rawText || "").normalize("NFKC").replace(/\s+/g, "");
      if (text !== "通知" && text !== "通知連携") return null;
      const code = randomCode();
      await store.createLink(code, uid);
      return `連携コードは ${code} だよ（10分だけ有効）。ゲーム画面の「LINEで知らせる」にこの数字を入れてね。他の人の進み具合を、ここへ知らせるよ（だれかは、わからないよ）。やめるときは、ゲーム画面の「通知をやめる」を押してね。`;
    },
  };
}

module.exports = { createNotifyFlow };
