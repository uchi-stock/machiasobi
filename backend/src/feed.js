"use strict";

// 他の参加者の進行を、遊んでいる人へ知らせる(匿名)。種類は、started(始めた)・solved(謎を解いた)・done(完走)だけ。
// 送らない人: 最後まで終わった人、始めてから6時間以上たった人。自分の進行は、自分には知らせない
const SIX_HOURS_MS = 6 * 3600 * 1000;
const KINDS = new Set(["started", "solved", "done"]);

const VERB = { started: "旅を始めたよ。", solved: "謎を解いたよ。", done: "最後までたどりついたよ。" };
// あだ名があれば「<あだ名>が、…」。無ければ「だれかが、…」(本名は使わない)。解いた問題の番号があれば、「3問目の謎を…」
const textOf = (kind, nick, spot = null) => (nick ? nick + "さん" : "だれか") + "が、" + (kind === "solved" && spot ? `${spot}問目の` : "") + VERB[kind];
// 表示名の1文字目をあだ名にする。使えない文字なら「旅人」。表示名そのものは、保存もログ出力もしない
const NICK_RE = /^[\p{L}\p{N}ー]$/u;
const nickFromName = (name) => {
  const c = [...String(name || "").normalize("NFKC").trim()][0];
  return c && NICK_RE.test(c) ? c : "旅人";
};
const PUSH_GAP_MS = 3 * 60 * 1000; // 1人へのLINE通知は、3分に1回まで(月の通数を守る)
const MAX_ATTEMPTS = 5;
const MAX_PUSH_PER_DAY = 30; // 1人へのLINE通知は、1日30通まで(通数の上限を守る。#351)
const dayOf = (t) => new Date(t + 9 * 3600 * 1000).toISOString().slice(0, 10); // 日本時間の日付

// line: { consume(code) → LINEのユーザーID または null, push(userId, text), nick(lineUserId) → あだ名 または null }。無いときは、LINE通知をしない
function createFeed({ repo, now, load, line }) {
  const tag = (userId) => String(userId).slice(0, 8);
  const self = {
    // 進行の記録。失敗しても、ゲームは止めない
    async record(kind, userId, spot = null) {
      if (!KINDS.has(kind) || !repo.putEvent) return;
      const nick = await self.nickOf(userId);
      try {
        await repo.putEvent({ at: now(), kind, by: tag(userId), ...(nick ? { nick } : {}), ...(spot ? { spot } : {}) });
      } catch (e) {
        console.error("feed record failed", kind);
      }
      await self.notify(kind, userId, nick, spot);
    },
    // LINEで知らせてよい相手か。自分・3分以内・完走済み・6時間超・1日の上限(30通)の人は、送らない
    async canPush(l, userId, t) {
      if (l.player === userId || t - (l.pushedAt || 0) < PUSH_GAP_MS) return false;
      const p = await load(l.player);
      if (p.doneAt || (p.startedAt && t - p.startedAt >= SIX_HOURS_MS)) return false;
      return !repo.takeDaily || (await repo.takeDaily(`push#${dayOf(t)}#${tag(l.player)}`, MAX_PUSH_PER_DAY));
    },
    // この参加者のあだ名(LINEと連携していて、botが付けた場合だけ)。取れなければ、null
    async nickOf(userId) {
      try {
        if (!line || !line.nick || !repo.getLink) return null;
        const l = await repo.getLink(userId);
        return l ? await line.nick(l.lineUserId) : null;
      } catch (e) {
        console.error("nick lookup failed", e && e.message);
        return null;
      }
    },
    // 連携した参加者へ、LINEで個別に知らせる(匿名)。送らない人は、画面内の通知と同じ(完走済み・6時間超)
    async notify(kind, userId, nick = null, spot = null) {
      if (!line || !line.push || !repo.listLinks) return;
      try {
        const t = now();
        for (const l of await repo.listLinks()) {
          if (!(await self.canPush(l, userId, t))) continue;
          await repo.putLink(l.player, { lineUserId: l.lineUserId, pushedAt: t });
          await line.push(l.lineUserId, textOf(kind, nick, spot));
        }
      } catch (e) {
        console.error("line notify failed", e && e.message);
      }
    },
    // 画面で入力した連携コード(botに「通知」と送ると出る)で、この参加者とLINEを結びつける
    async link(userId, code) {
      if (!line || !line.consume || !repo.putLink) return { linked: false, reason: "unavailable" };
      const c = String(code || "").normalize("NFKC").replace(/\D/g, "");
      if (!/^\d{6}$/.test(c)) return { linked: false, reason: "invalid" };
      if (repo.takeDaily && !(await repo.takeDaily(`linktry#${dayOf(now())}#${tag(userId)}`, MAX_ATTEMPTS))) return { linked: false, reason: "limited" };
      const lineUserId = await line.consume(c);
      if (!lineUserId) return { linked: false, reason: "invalid" };
      await repo.putLink(userId, { lineUserId, pushedAt: 0 });
      return { linked: true };
    },
    // LINEの中(ミニアプリ)で遊ぶ人は、検証済みのLINEのユーザーIDで、コード無しで連携する
    async linkAuto(userId, lineUserId, displayName = "") {
      if (!line || !repo.putLink || !lineUserId) return { linked: false, reason: "unavailable" };
      await repo.putLink(userId, { lineUserId, pushedAt: 0 });
      // botと話していない人も、誰か分かるように、あだ名が無ければ作る(失敗しても、連携は止めない)
      try {
        if (line.ensureNick && displayName) await line.ensureNick(lineUserId, nickFromName(displayName));
      } catch (e) {
        console.error("ensure nick failed", e && e.message);
      }
      return { linked: true };
    },
    async unlink(userId) {
      if (repo.delLink) await repo.delLink(userId);
      return { linked: false };
    },
    // 計測。個人を特定しない件数だけを数える(失敗しても、ゲームは止めない)。userIdがあれば、進行も知らせる
    async stat(name, userId) {
      if (userId) {
        const [kind, no] = name.split("#");
        void self.record(kind, userId, kind === "solved" && Number(no) > 0 ? Number(no) : null);
      }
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
      const events = list.filter((e) => e.by !== tag(userId)).map(({ at, kind, nick, spot }) => ({ at, kind, ...(nick ? { nick } : {}), ...(spot ? { spot } : {}) })).slice(-20);
      return { events, now: t };
    },
  };
  return self;
}

module.exports = { createFeed, SIX_HOURS_MS, PUSH_GAP_MS };
