"use strict";

// シェアで得る、当日のレーダー解放の権利(#379)。権利は、LINE連携に結びつける(端末が変わっても、引き継ぐ)
//  - 付与: 参加者のidと、LINE連携していれば、LINEのユーザーidの両方に、権利を書く
//  - 判定: 参加者idに権利がある、または、連携したLINEのユーザーidに権利がある
//  - 連携したとき: 連携の前にシェアしていた権利を、LINEのユーザーidへ写す
// store: hasRadar/putRadar(参加者id)、hasRadarLine/putRadarLine(LINEのユーザーid)。getLink: 参加者id → { lineUserId } または null
function createRadar({ store, getLink }) {
  const lineOf = async (userId) => {
    try {
      const l = getLink ? await getLink(userId) : null;
      return l && l.lineUserId ? l.lineUserId : null;
    } catch {
      return null; // 連携の読み取りに失敗しても、判定は、参加者idだけで続ける
    }
  };
  return {
    async entitled(userId) {
      if (await store.hasRadar(userId)) return true;
      const line = await lineOf(userId);
      return line ? store.hasRadarLine(line) : false;
    },
    // 付与の直後に呼ぶ。LINE連携済みなら、LINE側にも書く
    async onGranted(userId) {
      const line = await lineOf(userId);
      if (line) await store.putRadarLine(line);
    },
    // 連携が済んだ直後に呼ぶ。先にシェアしていた権利を、LINE側へ写す
    async onLinked(userId) {
      if (await store.hasRadar(userId)) await this.onGranted(userId);
    },
  };
}

module.exports = { createRadar };
