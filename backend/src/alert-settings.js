"use strict";

// 運営画面から、エラー通知の経路(LINE／メール／併用)と、メールの送り先を設定する(Issue #352)。
// メールは、SESで確認ずみのアドレスにしか送れない。保存すると、確認メールを送る(届いたメールのリンクを押す)
const { CHANNELS } = require("./admin-alert");
const { isEmail } = require("./mail");

// tweets: { getAlertSettings, setAlertSettings }   mailer: { verify, verified } | null   staff, ok, HttpError: ルートの部品
function alertRoutes({ tweets, mailer, staff, ok, HttpError }) {
  if (!tweets || !tweets.getAlertSettings) return [];
  const view = async () => {
    const s = (await tweets.getAlertSettings()) || {};
    const verified = mailer && s.email ? await mailer.verified(s.email).catch(() => false) : false;
    return { channel: CHANNELS.has(s.channel) ? s.channel : "line", email: s.email || "", mailAvailable: Boolean(mailer), verified };
  };
  return [
    staff("GET", "/staff/alert", async () => ok(await view())),
    staff("POST", "/staff/alert", async ({ body }) => {
      const channel = body && body.channel;
      const email = String((body && body.email) || "").trim();
      if (!CHANNELS.has(channel)) throw new HttpError(400, "経路は、line・email・bothのどれかです");
      if (email && !isEmail(email)) throw new HttpError(400, "メールアドレスの形式が正しくありません");
      if (channel !== "line" && !email) throw new HttpError(400, "メールで通知するには、アドレスが必要です");
      if (channel !== "line" && !mailer) throw new HttpError(400, "メールの送信は、まだ使えません(SESの設定が必要です)");
      await tweets.setAlertSettings({ channel, email });
      // 確認メールを送る。すでに確認ずみなら、何もしない
      const requested = email && mailer ? (await mailer.verify(email)).requested : false;
      return ok({ ...(await view()), confirmationSent: requested });
    }),
  ];
}

module.exports = { alertRoutes };
