"use strict";

// 回答の上限(Issue #564)。当て推量で、最終問題の合言葉(引換コード)を当てさせない。
// 同じ人・同じ問題には、5分の区間ごとに10回まで答えられる(10分に20回と同じ速さ)。超えたら、次の区間まで断る(最長5分)。
// 数えるのは、答えを調べる前。正解でも、上限を超えたあとは通さない。区間ごとの数え上げは原子的で、同時に大量に送っても、すり抜けない
const WINDOW_MS = 5 * 60 * 1000;
const MAX_TRIES = 10;
const TTL_SEC = 3600; // 数え上げの記録は、1時間で消す(端末トークンのハッシュに結びつくため。docs/design/privacy.md)

// repo.takeDaily(name, cap): 上限に達していれば false(原子的)。無い場合(上限なしの保存先)は、通す
// scope: 問題を区別する印(「s3」=3番目のスポット、「final」=最終問題)。問題が変わると、数え直しになる
function createAnswerGuard({ repo, now, HttpError }) {
  return {
    async take(userId, scope) {
      if (!repo.takeDaily) return;
      const t = now();
      const bucket = Math.floor(t / WINDOW_MS);
      if (await repo.takeDaily(`try#${bucket}#${userId}#${scope}`, MAX_TRIES, TTL_SEC)) return;
      const minutes = Math.max(1, Math.ceil(((bucket + 1) * WINDOW_MS - t) / 60000));
      throw new HttpError(429, `答えが続いたので、少し休もう。あと約${minutes}分したら、また答えられる。ヒントを見たり、まわりを探したりしてみよう。`);
    },
  };
}

module.exports = { createAnswerGuard, WINDOW_MS, MAX_TRIES, TTL_SEC };
