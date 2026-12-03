"use strict";

// 他の参加者の進行を、遊んでいる人へ知らせる(匿名)。種類は、started(始めた)・solved(謎を解いた)・done(完走)だけ。
// 送らない人: 最後まで終わった人、始めてから6時間以上たった人。自分の進行は、自分には知らせない
const SIX_HOURS_MS = 6 * 3600 * 1000;
const KINDS = new Set(["started", "solved", "done"]);

function createFeed({ repo, now, load }) {
  const tag = (userId) => String(userId).slice(0, 8);
  const self = {
    // 進行の記録。失敗しても、ゲームは止めない
    async record(kind, userId) {
      if (!KINDS.has(kind) || !repo.putEvent) return;
      try {
        await repo.putEvent({ at: now(), kind, by: tag(userId) });
      } catch (e) {
        console.error("feed record failed", kind);
      }
    },
    // 計測。個人を特定しない件数だけを数える(失敗しても、ゲームは止めない)。userIdがあれば、進行も知らせる
    async stat(name, userId) {
      if (userId) void self.record(name.split("#")[0], userId);
      try {
        if (repo.incrStat) await repo.incrStat(name);
      } catch (e) {
        console.error("stat failed", name);
      }
    },
    // sinceより新しい、他の参加者の進行。sinceが無いとき(最初の確認)は、いまの時刻だけを返す
    async feed(userId, since) {
      const t = now();
      const p = await load(userId);
      if (p.doneAt || (p.startedAt && t - p.startedAt >= SIX_HOURS_MS)) return { events: [], now: t };
      const from = Number(since);
      if (!Number.isFinite(from) || from <= 0 || !repo.listEvents) return { events: [], now: t };
      const list = await repo.listEvents(Math.max(from, t - SIX_HOURS_MS));
      const events = list.filter((e) => e.by !== tag(userId)).map(({ at, kind }) => ({ at, kind })).slice(-20);
      return { events, now: t };
    },
  };
  return self;
}

module.exports = { createFeed, SIX_HOURS_MS };
