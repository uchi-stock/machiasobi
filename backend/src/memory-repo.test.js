"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { createMemoryRepo } = require("./memory-repo");

// memory-repoはrepo.js（DynamoDB）と同じインターフェースのテスト用実装。
// 条件付き書き込みの契約（部屋の版・報酬の1回限り・日次上限）が
// 本番実装と食い違うと、テストだけが通る状態になるため、契約を固定する（#462）。
test("部屋: 期限内の同コードは作れず、版が合わない更新は失敗する", async () => {
  const repo = createMemoryRepo(null);
  const room = { code: "1234", v: 0, expiresAtMs: 10000, members: [] };
  assert.strictEqual(await repo.createRoom(room, 1000), true);
  assert.strictEqual(await repo.createRoom(room, 1000), false);
  assert.strictEqual(await repo.updateRoom({ ...room, members: ["u1"] }, 1), false);
  assert.strictEqual(await repo.updateRoom({ ...room, members: ["u1"] }, 0), true);
  const stored = await repo.getRoom("1234");
  assert.strictEqual(stored.v, 1);
  assert.deepStrictEqual(stored.members, ["u1"]);
  // 期限切れの部屋は、同じコードで作り直せる
  assert.strictEqual(await repo.createRoom({ ...room, v: 0 }, 20000), true);
});

test("部屋と進捗は、取得したオブジェクトを書き換えても保存内容に影響しない", async () => {
  const repo = createMemoryRepo(null);
  await repo.createRoom({ code: "1234", v: 0, expiresAtMs: 10000, members: [] }, 1000);
  const room = await repo.getRoom("1234");
  room.members.push("u1");
  assert.deepStrictEqual((await repo.getRoom("1234")).members, []);
  await repo.putProgress("u1", { index: 1, answers: [] });
  const progress = await repo.getProgress("u1");
  progress.answers.push("a");
  assert.deepStrictEqual((await repo.getProgress("u1")).answers, []);
});

test("報酬は1回だけ使用済みにできる", async () => {
  const repo = createMemoryRepo(null);
  await repo.putReward("code-1", { kind: "radar" });
  assert.strictEqual(await repo.markRewardUsed("code-1", 1000), true);
  assert.strictEqual(await repo.markRewardUsed("code-1", 2000), false);
  assert.strictEqual(await repo.markRewardUsed("missing", 1000), false);
  assert.strictEqual((await repo.getReward("code-1")).usedAt, 1000);
});

test("日次上限: 上限に達したらtakeDailyはfalseを返す", async () => {
  const repo = createMemoryRepo(null);
  assert.strictEqual(await repo.takeDaily("share", 2), true);
  assert.strictEqual(await repo.takeDaily("share", 2), true);
  assert.strictEqual(await repo.takeDaily("share", 2), false);
  assert.strictEqual((await repo.getStats()).share, 2);
});

test("コース差し替え: METAとSPOTを分け、スポットはSK順に並べる", async () => {
  const repo = createMemoryRepo(null);
  await repo.replaceCourse([
    { PK: "COURSE", SK: "SPOT#002", name: "2番目" },
    { PK: "COURSE", SK: "META", title: "コース" },
    { PK: "COURSE", SK: "SPOT#001", name: "1番目" },
  ]);
  const course = await repo.getCourse();
  assert.deepStrictEqual(course.meta, { title: "コース" });
  assert.deepStrictEqual(course.spots.map((s) => s.name), ["1番目", "2番目"]);
});

test("クライアントエラーは新しい順に、上限件数まで返す", async () => {
  const repo = createMemoryRepo(null);
  await repo.putClientError({ message: "old" });
  await repo.putClientError({ message: "new" });
  assert.deepStrictEqual(
    (await repo.listClientErrors(1)).map((e) => e.message),
    ["new"]
  );
});
