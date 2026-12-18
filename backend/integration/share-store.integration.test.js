"use strict";

// シェアの保存層(share-store.js)を、DynamoDB Localに対して通す（#498）。
// 付与のトランザクションは、取り消された理由の並びで、原因を決める。偽物では、見えない
const test = require("node:test");
const assert = require("node:assert/strict");
const { createDynamoShareStore } = require("../src/share-store");
const { withTable } = require("./table");

const submission = (id, at = 1000) => ({ id, submittedAt: at, snsType: "X", postId: id });

test("share-store.js: DynamoDB Localでの動作", async (t) => {
  const tb = await withTable();
  t.after(() => tb.drop());
  const store = createDynamoShareStore({ tableName: tb.name, client: tb.doc });
  const campaign = { id: "c1", maxPerUser: 1 };

  await t.test("award: 付与できる。レーダー解放の権利と履歴が、同時に書かれる", async () => {
    const r = await store.award({ userId: "u1", campaign, postKey: "X#100", submission: submission("s1") });
    assert.deepEqual(r, { ok: true });
    assert.equal(await store.hasRadar("u1"), true);
    assert.equal((await tb.raw("SHAREPOST#X#100", "P")).userId, "u1");
  });

  await t.test("award: 同じ投稿は、別のユーザーでも付与されない(DUPLICATE_POST)。何も書かれない", async () => {
    const r = await store.award({ userId: "u2", campaign, postKey: "X#100", submission: submission("s2") });
    assert.deepEqual(r, { ok: false, reason: "DUPLICATE_POST" });
    assert.equal(await store.hasRadar("u2"), false);
    assert.equal(await tb.raw("SHARECNT#c1#u2", "N"), null);
  });

  await t.test("award: 上限(maxPerUser)に達したユーザーは、別の投稿でも付与されない(LIMIT_REACHED)。投稿も、書かれない", async () => {
    const r = await store.award({ userId: "u1", campaign, postKey: "X#200", submission: submission("s3") });
    assert.deepEqual(r, { ok: false, reason: "LIMIT_REACHED" });
    assert.equal(await tb.raw("SHAREPOST#X#200", "P"), null);
    // 取り消されて、投稿が残っていないので、別のユーザーは、この投稿で付与される
    const other = await store.award({ userId: "u3", campaign, postKey: "X#200", submission: submission("s4") });
    assert.deepEqual(other, { ok: true });
  });

  await t.test("award: 同じ投稿を同時に申請しても、付与されるのは1人だけ", async () => {
    const results = await Promise.all(
      ["a", "b", "c", "d"].map((u) => store.award({ userId: `r-${u}`, campaign, postKey: "X#300", submission: submission(`p-${u}`) })),
    );
    assert.equal(results.filter((r) => r.ok).length, 1);
  });

  await t.test("takeAttempt: 1日の申請の上限。同時に5回呼んでも、上限を超えない。TTLを持つ", async () => {
    const results = await Promise.all(Array.from({ length: 5 }, () => store.takeAttempt("u9", "2026-12-18", 2)));
    assert.equal(results.filter(Boolean).length, 2);
    const raw = await tb.raw("SHAREATT#u9", "2026-12-18");
    assert.equal(raw.n, 2);
    assert.equal(typeof raw.expiresAt, "number");
    assert.ok(raw.expiresAt > Math.floor(Date.now() / 1000));
  });
});
