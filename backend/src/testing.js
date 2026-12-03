"use strict";

// テスト用の操作。game.jsから分けた。テストモード(meta.testMode)のときだけ使える(#222)
function createTesting({ repo, course, load, view, newProgress, HttpError }) {
  return {
    // 最後まで終わったあとに、進捗を初期状態へ戻す。発行済みの引換コードは、そのまま残る
    async restart(userId) {
      const c = await course();
      const p = await load(userId);
      if (!c.meta.testMode) throw new HttpError(403, "この操作は、テスト用です");
      if (!p.doneAt) throw new HttpError(409, "まだ、最後まで終わっていません");
      const fresh = newProgress();
      await repo.putProgress(userId, fresh);
      return view(fresh, c);
    },
  };
}

module.exports = { createTesting };
