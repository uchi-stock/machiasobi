"use strict";
const crypto = require("crypto");

// 協力（複数人で、同時に振る）。game.jsから分けた。合言葉（4けた）でペアになり、全員が2秒以内に振ると、1回成功する
function createCoop({ repo, now, course, load, stat, spotOf, view, requireRole, requireOpen, HttpError }) {
  const ROOM_TTL_MS = 10 * 60 * 1000;
  const PULSE_WINDOW_MS = 2000;
  const SOLO_WAIT_MS = 60 * 1000;

  // 協力のスポットで、そのスポットに着いている人だけが、協力の操作をできる
  async function coopContext(userId, needRoom) {
    const c = await course();
    requireOpen(c);
    const p = await load(userId);
    requireRole(p);
    if (!p.unlocked) throw new HttpError(409, "まだ、その場所に着いていません");
    const spot = spotOf(c, p);
    if (!spot || !spot.action || (spot.action.players || 0) < 2) throw new HttpError(409, "このスポットは、協力の出題ではありません");
    if (needRoom && !p.coopCode) throw new HttpError(409, "まだ、部屋に入っていません");
    return { c, p, spot };
  }

  // 部屋の読み取り→変更→版つきの書き込み。同時の書き込みで負けたら、読み直して、数回までやり直す
  async function mutateRoom(code, mutate, after) {
    for (let i = 0; i < 4; i++) {
      const room = await repo.getRoom(code);
      if (!room || room.expiresAtMs < now()) throw new HttpError(410, "合言葉が見つからないか、期限が切れています");
      const v = room.v;
      mutate(room);
      if (await repo.updateRoom(room, v)) return after({ ...room, v: v + 1 });
    }
    throw new HttpError(503, "混み合っています。もう一度、試してください");
  }

  // 参加者の情報（ID）は、返さない。人数と回数だけ
  function coopView(room, spot) {
    return { code: room.code, members: room.members.length, need: room.need, rounds: room.rounds, count: spot.action.count || 1, done: room.done };
  }


  // ---- 自動の協力(部屋・合言葉なし)。同じスポットにいる人が、2秒以内に、必要な人数そろって振ると、その人たち全員が1回ずつ数える ----
  // 掲示板(スポットごとに1つ)へ、振った時刻と、人ごとの回数だけを持つ。テストモードは、一人でも数える
  async function autoContext(userId) {
    const { c, p, spot } = await coopContext(userId);
    const need = c.meta.testMode ? 1 : spot.action.players;
    const code = "A" + String(p.index).padStart(3, "0");
    if (!p.coopOpenedAt) { p.coopOpenedAt = now(); await repo.putProgress(userId, p); } // 仲間を待ち始めた時刻(仲間がいないときの救済に使う)
    let room = await repo.getRoom(code);
    if (!room || room.expiresAtMs < now()) {
      await repo.createRoom({ code, auto: true, spotIndex: p.index, need, pulses: {}, userRounds: {}, rounds: 0, done: false, v: 0, openedAtMs: now(), expiresAtMs: now() + ROOM_TTL_MS }, now());
      room = await repo.getRoom(code);
    }
    return { c, p, spot, need, code, room };
  }
  function autoView(room, spot, userId) {
    const t = now();
    const members = Object.values(room.pulses).filter((at) => t - at <= PULSE_WINDOW_MS).length;
    const rounds = room.userRounds[userId] || 0;
    const count = spot.action.count || 1;
    return { code: "", members, need: room.need, rounds, count, done: rounds >= count };
  }

  return {
    async autoPulse(userId) {
      const { spot, need, code } = await autoContext(userId);
      return mutateRoom(code, (room) => {
        const t = now();
        room.need = need;
        room.expiresAtMs = t + ROOM_TTL_MS;
        for (const u of Object.keys(room.pulses)) if (t - room.pulses[u] > PULSE_WINDOW_MS) delete room.pulses[u];
        room.pulses[userId] = t;
        if (room.solos && room.solos[userId]) { // 仲間がいないとき(救済): 一人で数える
          room.userRounds[userId] = (room.userRounds[userId] || 0) + 1;
          delete room.pulses[userId];
          return;
        }
        const fresh = Object.keys(room.pulses);
        if (fresh.length >= need) {
          for (const u of fresh) room.userRounds[u] = (room.userRounds[u] || 0) + 1;
          room.pulses = {};
        }
      }, async (room) => autoView(room, spot, userId));
    },
    // 仲間がいないとき: ヒントを使い切り、待ち始めて1分たてば、自分だけ、一人でも数えられる
    async autoSolo(userId) {
      const { p, spot, code } = await autoContext(userId);
      if (p.hintLevel < (spot.hints || []).length) throw new HttpError(409, "まず、ヒントを使い切ってください");
      if (now() - p.coopOpenedAt < SOLO_WAIT_MS) throw new HttpError(409, "もう少し、仲間を待ってみましょう");
      return mutateRoom(code, (room) => { room.solos = { ...room.solos, [userId]: true }; }, async (room) => { await stat(`rescue#${String(p.index + 1).padStart(3, "0")}`); return autoView(room, spot, userId); });
    },
    async autoState(userId) {
      const { spot, room } = await autoContext(userId);
      return autoView(room, spot, userId);
    },
    // 自分の回数が、そろったら、自分の進捗を進める
    async autoFinish(userId) {
      const { c, p, spot, code, room } = await autoContext(userId);
      if (!autoView(room, spot, userId).done) return { correct: false, wait: true };
      await mutateRoom(code, (r) => { delete r.userRounds[userId]; }, async () => null);
      await stat(`solved#${String(p.index + 1).padStart(3, "0")}`, userId);
      p.index += 1; p.unlocked = false; p.hintLevel = 0; p.actionStartedAt = null; p.coopCode = null; p.coopOpenedAt = null;
      await repo.putProgress(userId, p);
      return { correct: true, ...view(p, c) };
    },
    // ---- 協力（複数人で、同時に振る）----
    // 合言葉（4けた）でペアになる。全員が、そのスポットに着いている必要がある。
    // 全員が、2秒以内に振ると、1回成功。action.count回そろえると、全員が先へ進める。
    async coopOpen(userId) {
      const { p, spot } = await coopContext(userId);
      for (let i = 0; i < 8; i++) {
        const code = String(crypto.randomInt(0, 10000)).padStart(4, "0");
        const room = { code, spotIndex: p.index, need: spot.action.players, members: [userId], pulses: {}, rounds: 0, done: false, v: 0, openedAtMs: now(), expiresAtMs: now() + ROOM_TTL_MS };
        if (await repo.createRoom(room, now())) {
          p.coopCode = code; p.coopOpenedAt = now();
          await repo.putProgress(userId, p);
          await stat(`coop#${String(p.index + 1).padStart(3, "0")}`);
          return coopView(room, spot);
        }
      }
      throw new HttpError(503, "合言葉を作れませんでした。もう一度試してください");
    },
    async coopJoin(userId, code) {
      const { p, spot } = await coopContext(userId);
      return mutateRoom(String(code || ""), (room) => {
        if (room.spotIndex !== p.index) throw new HttpError(409, "この合言葉は、別のスポットのものです");
        if (!room.members.includes(userId)) {
          if (room.members.length >= room.need) throw new HttpError(409, "この部屋は、もう人数がそろっています");
          room.members.push(userId);
        }
      }, async (room) => {
        p.coopCode = room.code; p.coopOpenedAt = p.coopOpenedAt || now();
        await repo.putProgress(userId, p);
        return coopView(room, spot);
      });
    },
    // 振ったことを、知らせる。全員の最後の合図が2秒以内にそろえば、1回成功（合図は、いったん空にする）
    async coopPulse(userId) {
      const { p, spot } = await coopContext(userId, true);
      return mutateRoom(p.coopCode, (room) => {
        if (!room.members.includes(userId)) throw new HttpError(409, "この部屋の仲間ではありません");
        if (room.done) return;
        const t = now();
        room.pulses[userId] = t;
        const fresh = room.members.filter((m) => room.pulses[m] !== undefined && t - room.pulses[m] <= PULSE_WINDOW_MS);
        if (fresh.length >= room.need) {
          room.rounds += 1; room.pulses = {};
          if (room.rounds >= (spot.action.count || 1)) room.done = true;
        }
      }, async (room) => coopView(room, spot));
    },
    async coopState(userId) {
      const { p, spot } = await coopContext(userId, true);
      const room = await repo.getRoom(p.coopCode);
      if (!room || room.expiresAtMs < now()) throw new HttpError(410, "合言葉の期限が切れました。もう一度つくってください");
      return coopView(room, spot);
    },
    // 仲間がいないとき: ヒントを使い切り、部屋を作って1分たてば、一人でも進める（人数を1人にする）
    async coopSolo(userId) {
      const { p, spot } = await coopContext(userId, true);
      const hints = spot.hints || [];
      if (p.hintLevel < hints.length) throw new HttpError(409, "まず、ヒントを使い切ってください");
      if (!p.coopOpenedAt || now() - p.coopOpenedAt < SOLO_WAIT_MS) throw new HttpError(409, "もう少し、仲間を待ってみましょう");
      return mutateRoom(p.coopCode, (room) => { room.need = 1; }, async (room) => { await stat(`rescue#${String(p.index + 1).padStart(3, "0")}`); return coopView(room, spot); });
    },
    // 部屋が成功したら、自分の進捗を進める（全員が、それぞれ呼ぶ）
    async coopFinish(userId) {
      const { c, p } = await coopContext(userId, true);
      const room = await repo.getRoom(p.coopCode);
      if (!room || !room.done || !room.members.includes(userId)) return { correct: false, wait: true };
      await stat(`solved#${String(p.index + 1).padStart(3, "0")}`, userId);
      p.index += 1; p.unlocked = false; p.hintLevel = 0; p.actionStartedAt = null; p.coopCode = null; p.coopOpenedAt = null;
      await repo.putProgress(userId, p);
      return { correct: true, ...view(p, c) };
    },
  };
}

module.exports = { createCoop };
