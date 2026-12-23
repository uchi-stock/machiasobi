"use strict";

// 保存層(repo.js)を、DynamoDB Localに対して通す（#498）。
// 偽のクライアントでは確かめられない、条件付き書き込みの原子性・版の競合・TTLの属性を見る
const test = require("node:test");
const assert = require("node:assert/strict");
const { createDynamoRepo } = require("../src/repo");
const { withTable } = require("./table");

test("repo.js: DynamoDB Localでの動作", async (t) => {
  const tb = await withTable();
  t.after(() => tb.drop());
  const repo = createDynamoRepo({ tableName: tb.name, courseId: "it", client: tb.doc });

  await t.test("takeDaily: 上限までtrue。同時に10回呼んでも、上限を超えない", async () => {
    const results = await Promise.all(Array.from({ length: 10 }, () => repo.takeDaily("llm-day", 3)));
    assert.equal(results.filter(Boolean).length, 3);
    assert.equal(await repo.takeDaily("llm-day", 3), false);
  });

  await t.test("takeDaily: 期限(ttlSec)を渡すと、expiresAt(秒)を持つ。渡さないときは、持たない(従来どおり)", async () => {
    await repo.takeDaily("ttl-a", 5, 3600);
    const raw = await tb.raw("STATS#it", "ttl-a");
    assert.equal(typeof raw.expiresAt, "number");
    assert.ok(Math.abs(raw.expiresAt - (Math.floor(Date.now() / 1000) + 3600)) <= 5);
    assert.equal(raw.n, 1);
    await repo.takeDaily("ttl-b", 5);
    assert.equal("expiresAt" in (await tb.raw("STATS#it", "ttl-b")), false);
    const same = await Promise.all(Array.from({ length: 20 }, () => repo.takeDaily("ttl-c", 10, 3600)));
    assert.equal(same.filter(Boolean).length, 10);
  });

  await t.test("markRewardUsed: 1回だけtrue。同時に5回呼んでも、1回だけ。無い引換コードはfalse", async () => {
    await repo.putReward("CODE1", { createdAt: 1 });
    const results = await Promise.all(Array.from({ length: 5 }, () => repo.markRewardUsed("CODE1", 123)));
    assert.equal(results.filter(Boolean).length, 1);
    assert.equal((await repo.getReward("CODE1")).usedAt, 123);
    assert.equal(await repo.markRewardUsed("NOPE", 1), false);
  });

  await t.test("createRoom: 使用中の部屋は、重ねて作れない。期限が切れていれば、作り直せる", async () => {
    const now = Date.now();
    const live = { code: "AAAA", v: 0, expiresAtMs: now + 60_000 };
    assert.equal(await repo.createRoom(live, now), true);
    assert.equal(await repo.createRoom({ ...live }, now), false);
    const old = { code: "BBBB", v: 0, expiresAtMs: now - 1000 };
    assert.equal(await repo.createRoom(old, now - 5000), true);
    assert.equal(await repo.createRoom({ code: "BBBB", v: 0, expiresAtMs: now + 60_000 }, now), true);
  });

  await t.test("updateRoom: 読んだ版のときだけ書ける。版がずれていれば、false", async () => {
    const now = Date.now();
    const room = { code: "CCCC", v: 0, expiresAtMs: now + 60_000, members: [] };
    await repo.createRoom(room, now);
    assert.equal(await repo.updateRoom({ ...room, members: ["a"] }, 0), true);
    assert.equal((await repo.getRoom("CCCC")).v, 1);
    assert.equal(await repo.updateRoom({ ...room, members: ["b"] }, 0), false);
    assert.deepEqual((await repo.getRoom("CCCC")).members, ["a"]);
  });

  await t.test("TTL: 部屋と進捗は、expiresAtを数値(秒)で持つ。getRoomは、返す値から外す", async () => {
    const now = Date.now();
    const room = { code: "DDDD", v: 0, expiresAtMs: now + 120_000 };
    await repo.createRoom(room, now);
    const raw = await tb.raw("ROOM#DDDD", "R");
    assert.equal(typeof raw.expiresAt, "number");
    assert.equal(raw.expiresAt, Math.floor(room.expiresAtMs / 1000) + 3600);
    assert.equal("expiresAt" in (await repo.getRoom("DDDD")), false);

    const exp = Math.floor(now / 1000) + 86400;
    await repo.putProgress("u1", { solved: [1] }, exp);
    assert.equal((await tb.raw("USER#u1", "PROGRESS")).expiresAt, exp);
    assert.deepEqual(await repo.getProgress("u1"), { solved: [1] });
  });
});
