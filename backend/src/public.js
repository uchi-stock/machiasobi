"use strict";

const { landingView, HITS } = require("./landing");

// 公開(認証なし)のAPI: ランディングの内容・計測・店先のQR。個人は特定しない
function createPublic({ course, stat, sources, eventOf, HttpError }) {
  return {
    // ランディング用の内容(#365)
    async landing() {
      const c = await course();
      return landingView(c, eventOf(c));
    },
    // ランディング・共有アイコンの計測。経路(src)があれば、経路別にも数える(#413)
    async hit(group, kind, src) {
      if (!(HITS[group] && HITS[group].has(kind))) return { ok: true };
      await stat(`${group}#${kind}`);
      await sources.hit(group, kind, src);
      return { ok: true };
    },
    // 店先のQRから開く、店主の一言。見に来た回数を、店ごとに数える
    async shop(shopId) {
      const c = await course();
      const sh = (c.meta.shops || []).find((x) => x.id === shopId);
      if (!sh) throw new HttpError(404, "お店が見つかりません");
      await stat(`shop#${sh.id}`);
      return { name: sh.name, line: sh.line };
    },
  };
}

module.exports = { createPublic };
