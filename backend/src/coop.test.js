"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { createCoop } = require("./coop");

// #462: 協力（合言葉の部屋）の通常経路はgame.test.jsで確認済みのため、
// ここでは直接の境界だけを固定する。別スポットの合言葉、部屋の仲間でない
// 人の合図、版つき書き込みの競合（読み直して再試行／4回負けたら503）。
class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function setup({ failUpdates = 0 } = {}) {
  const spot = { name: "s", action: { players: 2, count: 1 }, hints: [] };
  const course = { meta: {}, spots: [spot, { ...spot, name: "other" }] };
  const progress = new Map();
  const rooms = new Map();
  let updateCalls = 0;
  const repo = {
    async getRoom(code) { const r = rooms.get(code); return r ? structuredClone(r) : null; },
    async createRoom(room) {
      if (rooms.has(room.code)) return false;
      rooms.set(room.code, structuredClone(room));
      return true;
    },
    async updateRoom(room, v) {
      updateCalls += 1;
      if (updateCalls <= failUpdates) return false;
      const current = rooms.get(room.code);
      if (!current || current.v !== v) return false;
      rooms.set(room.code, { ...structuredClone(room), v: v + 1 });
      return true;
    },
    async putProgress(userId, p) { progress.set(userId, structuredClone(p)); },
  };
  const coop = createCoop({
    repo,
    now: () => 1_000_000,
    course: async () => course,
    load: async (userId) => structuredClone(progress.get(userId)),
    stat: async () => {},
    spotOf: (c, p) => c.spots[p.index],
    view: () => ({}),
    requireRole: () => {},
    requireOpen: () => {},
    HttpError,
  });
  const join = (userId, index = 0, coopCode = null) =>
    progress.set(userId, { index, unlocked: true, hintLevel: 0, coopCode, coopOpenedAt: 1_000_000 });
  const room = (code, overrides = {}) => rooms.set(code, {
    code, spotIndex: 0, need: 2, members: ["a"], pulses: {}, rounds: 0,
    done: false, v: 0, openedAtMs: 1_000_000, expiresAtMs: 2_000_000, ...overrides,
  });
  return { coop, join, room, rooms, updateCalls: () => updateCalls };
}

test("別スポットの合言葉では部屋に入れない（409）", async () => {
  const { coop, join, room } = setup();
  join("b"); room("1234", { spotIndex: 1 });
  await assert.rejects(() => coop.coopJoin("b", "1234"), { status: 409 });
});

test("部屋の仲間でない人の合図は数えない（409）", async () => {
  const { coop, join, room } = setup();
  join("c", 0, "1234"); room("1234");
  await assert.rejects(() => coop.coopPulse("c"), { status: 409 });
});

test("版つき書き込みで競合したら読み直して再試行し、成功する", async () => {
  const { coop, join, room, updateCalls } = setup({ failUpdates: 2 });
  join("b"); room("1234");
  const view = await coop.coopJoin("b", "1234");
  assert.equal(view.members, 2);
  assert.equal(updateCalls(), 3);
});

test("競合が続いたら4回で諦めて503を返す", async () => {
  const { coop, join, room, updateCalls } = setup({ failUpdates: 99 });
  join("b"); room("1234");
  await assert.rejects(() => coop.coopJoin("b", "1234"), { status: 503 });
  assert.equal(updateCalls(), 4);
});
