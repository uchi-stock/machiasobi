"use strict";

// スタッフの登録。LINEのbotで、次の流れにする。
//   オーナー: 登録の受付が開いている間に「スタッフ登録」と送った最初の1人
//   招待:   オーナーが「スタッフ招待」→ 10分有効の数字のコード → 追加したい人が「スタッフ 数字」
//   オーナーの追加: オーナーが「オーナー招待」→ コード → 追加したい人が「オーナー 数字」
//   エラー通知: オーナーが「エラー通知」→ システムエラーを、そのLINEへ知らせる（「エラー通知解除」でやめる）
//   解除:   自分が「スタッフ解除」（オーナーは、解除できない）
const MAX_ATTEMPTS = 5; // コードの総当たりを防ぐ（10分あたり）

function createStaffFlow({ store, randomCode }) {
  return {
    async issueInvite(uid, role) {
      if ((await store.getStaffRole(uid)) !== "owner") return null;
      const code = randomCode();
      await store.createInvite(code, role);
      const word = role === "owner" ? "オーナー" : "スタッフ";
      return `招待コードは ${code} だよ（10分だけ有効）。追加したい人に、「${word} ${code}」と、このbotへ送ってもらってね。`;
    },
    async redeemInvite(uid, code) {
      if ((await store.bumpAttempts(uid)) > MAX_ATTEMPTS) return "試す回数が多すぎるよ。しばらく待ってね。";
      const role = await store.consumeInvite(code);
      if (!role) return "コードが違うか、期限が切れているよ。";
      // 自分がすでにオーナーなら、役を下げない
      if (role === "staff" && (await store.getStaffRole(uid)) === "owner") return "あなたは、すでにオーナーだよ。";
      await store.addStaff(uid, role);
      return `${role === "owner" ? "オーナー" : "スタッフ"}として登録したよ。運営画面は、LINEログインで開けるよ。`;
    },
    // 返信する文を返す。スタッフ機能と関係ない（または、答えてはいけない）ときは、nullを返す
    async handle(uid, rawText) {
      const text = String(rawText || "").normalize("NFKC").trim();

      if (text === "スタッフ登録") {
        if (!(await store.isSetupOpen())) return null; // 受付が閉じているときは、存在を明かさない
        if (!(await store.setOwner(uid))) return null;
        await store.closeSetup();
        return "オーナーとして登録したよ。ほかの人を追加するときは、「スタッフ招待」と送ってね。運営画面は、LINEログインで開けるよ。";
      }

      // 招待は、オーナーだけ。コードには、登録される役を持たせる
      const invite = { スタッフ招待: "staff", オーナー招待: "owner" }[text];
      if (invite) return this.issueInvite(uid, invite);

      const m = text.match(/^(?:スタッフ|オーナー)\s*(\d{8})$/);
      if (m) return this.redeemInvite(uid, m[1]);

      // 管理者のエラー通知。オーナーだけ。送った人のLINEへ、システムエラーを知らせる
      if (text === "エラー通知" || text === "エラー通知解除") {
        if ((await store.getStaffRole(uid)) !== "owner") return null;
        if (text === "エラー通知") {
          await store.setAdminTarget(uid);
          return "システムエラーを、このLINEへ知らせるようにしたよ。やめるときは、「エラー通知解除」と送ってね。";
        }
        await store.clearAdminTarget();
        return "システムエラーの通知を、やめたよ。";
      }

      if (text === "スタッフ解除" && (await store.getStaffRole(uid)) === "staff") {
        await store.removeStaff(uid);
        return "スタッフを解除したよ。";
      }
      return null;
    },
  };
}

module.exports = { createStaffFlow, MAX_ATTEMPTS };
