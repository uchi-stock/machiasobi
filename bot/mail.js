"use strict";

// 管理者へのエラー通知メール(AWS SES。Issue #352)。backend/src/mail.js と同じ内容（パッケージが別のため複製している）。
// 送り元と送り先は、同じ1つのアドレス(SESで確認ずみのもの)
// アドレスは、リポジトリには置かない。運営画面から、実行時のDBにだけ保存する
const ADDR_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
const isEmail = (s) => typeof s === "string" && s.length <= 254 && ADDR_RE.test(s);

// call: async (コマンド名, 入力) → SESの応答。本番では、SDKのコマンドに対応づける(テストでは、置き換える)
function createMailer({ call }) {
  return {
    // 確認メールを送る(SESの、アドレスの確認)。すでにあれば、確認の状態だけを返す
    async verify(address) {
      try {
        await call("CreateEmailIdentity", { EmailIdentity: address });
        return { requested: true };
      } catch (e) {
        if (e && e.name === "AlreadyExistsException") return { requested: false };
        throw e;
      }
    },
    // 確認ずみ(送れる状態)か
    async verified(address) {
      try {
        const r = await call("GetEmailIdentity", { EmailIdentity: address });
        return Boolean(r && r.VerifiedForSendingStatus);
      } catch (e) {
        if (e && e.name === "NotFoundException") return false;
        throw e;
      }
    },
    async send(address, subject, text) {
      await call("SendEmail", {
        FromEmailAddress: address,
        Destination: { ToAddresses: [address] },
        Content: { Simple: { Subject: { Data: subject, Charset: "UTF-8" }, Body: { Text: { Data: text, Charset: "UTF-8" } } } },
      });
    },
  };
}

module.exports = { createMailer, isEmail };
