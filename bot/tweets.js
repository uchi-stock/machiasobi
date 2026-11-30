"use strict";

// つぶやきの受付。「つぶやく」→ 説明と同意 → 次の1通を受け取る、という流れ。
// 状態（受け付け待ち）は、ストアに短時間だけ持つ。LINEのユーザーIDは、保存しない（ハッシュだけ）
const DAILY_LIMIT = 3;
const MIN_INTERVAL_MS = 30 * 1000; // 連投の制限
const crypto = require("crypto");
// 重複の判定用。却下した原文は保存しないため、正規化した本文のハッシュだけを残す
const textHash = (t) => crypto.createHash("sha256").update(String(t).normalize("NFKC").toLowerCase().replace(/\s+/g, "")).digest("hex").slice(0, 16);

const INTRO =
  "町の人の、つぶやきを集めているよ。\n" +
  "・次に送る1通が、つぶやきになる（140文字まで）\n" +
  "・要約されて、名前なしで、掲示される。原文は、載らない\n" +
  "・要約には、AI（LLM）を使う。送った言葉は、AIの事業者にも渡る\n" +
  "・名前・連絡先・住所・URL・人や店の悪口は、載せられない\n" +
  "・「削除」と送ると、あなたのつぶやきを取り下げる\n" +
  "このまま送ると、同意したことになる。やめるときは「やめる」と送ってね。";

const REPLY = {
  accepted: "ありがとう。受け取ったよ。確認のあと、要約して掲示するね。",
  review: "ありがとう。受け取ったよ。確認に、少し時間がかかるよ。",
  rejected: "ごめんね、今回は受け取れなかった。名前や連絡先、きつい言葉は、載せられないんだ。別の言葉で、もう一度どうぞ。",
  limit: `つぶやきは、1日${DAILY_LIMIT}通まで。また明日、聞かせてね。`,
  duplicate: "同じ内容は、もう受け取ったよ。別の言葉で、聞かせてね。",
  tooFast: "少し待ってから、もう一度送ってね。",
  cancelled: "やめたよ。また、つぶやきたくなったら「つぶやく」と送ってね。",
};

function createTweetFlow({ store, moderate, now = () => Date.now() }) {
  const today = () => new Date(now()).toISOString().slice(0, 10);

  async function receive(uid, text) {
    await store.clearState(uid);
    const recent = await store.recentTweets(uid, today());
    if (recent.length >= DAILY_LIMIT) return REPLY.limit;
    const hash = textHash(text);
    if (recent.some((r) => r.hash === hash)) return REPLY.duplicate;
    if (recent.some((r) => now() - Date.parse(r.createdAt) < MIN_INTERVAL_MS)) return REPLY.tooFast;
    const m = await moderate(text);
    const status = m.decision === "pass" ? "approved" : m.decision === "review" ? "review" : "rejected";
    // 却下した原文は、保存しない（個人情報を含みうる）。理由のコードだけを残す
    await store.putTweet(uid, {
      text: status === "rejected" ? null : String(text).slice(0, 140),
      status,
      hash,
      reasons: m.reasons,
      day: today(),
      createdAt: new Date(now()).toISOString(),
    });
    return status === "approved" ? REPLY.accepted : status === "review" ? REPLY.review : REPLY.rejected;
  }

  return {
    // 返信する文を返す。つぶやきと関係ないメッセージは、nullを返す
    async handle(uid, rawText) {
      const text = String(rawText || "").normalize("NFKC").trim();
      if (/^(つぶやく|つぶやき|つぶやきたい)$/.test(text)) {
        if ((await store.countToday(uid, today())) >= DAILY_LIMIT) return REPLY.limit;
        await store.setState(uid, "awaiting");
        return INTRO;
      }
      if (text === "削除") {
        const n = await store.deleteUserTweets(uid);
        await store.clearState(uid);
        return n > 0 ? `あなたのつぶやき${n}件を、取り下げたよ。` : "取り下げるつぶやきは、なかったよ。";
      }
      if ((await store.getState(uid)) === "awaiting") {
        if (text === "やめる") {
          await store.clearState(uid);
          return REPLY.cancelled;
        }
        return receive(uid, text);
      }
      return null;
    },
  };
}

module.exports = { createTweetFlow, DAILY_LIMIT, MIN_INTERVAL_MS, INTRO, REPLY, textHash };
