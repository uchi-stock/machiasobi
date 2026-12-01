"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { createDynamoRepo } = require("./repo");

// DynamoDBのドキュメントクライアントの代わり。このリポジトリが使う命令と条件だけを、メモリ上で再現する
function fakeClient() {
  const items = new Map();
  const k = (PK, SK) => `${PK}\u0000${SK}`;
  const condFail = () => Object.assign(new Error("cond"), { name: "ConditionalCheckFailedException" });
  return {
    items,
    async send(cmd) {
      const n = cmd.constructor.name;
      const i = cmd.input;
      if (n === "PutCommand") {
        const cur = items.get(k(i.Item.PK, i.Item.SK));
        if (i.ConditionExpression) {
          if (i.ConditionExpression.startsWith("attribute_not_exists(PK)") && cur && !(cur.expiresAtMs < i.ExpressionAttributeValues[":now"])) throw condFail();
          if (i.ConditionExpression === "v = :ev" && (!cur || cur.v !== i.ExpressionAttributeValues[":ev"])) throw condFail();
        }
        items.set(k(i.Item.PK, i.Item.SK), { ...i.Item });
        return {};
      }
      if (n === "GetCommand") return { Item: items.get(k(i.Key.PK, i.Key.SK)) };
      if (n === "QueryCommand") return { Items: [...items.values()].filter((x) => x.PK === i.ExpressionAttributeValues[":pk"]) };
      if (n === "DeleteCommand") { items.delete(k(i.Key.PK, i.Key.SK)); return {}; }
      if (n === "ScanCommand") {
        const all = [...items.values()].filter((x) => x.SK === i.ExpressionAttributeValues[":s"]);
        const start = i.ExclusiveStartKey || 0;
        const page = all.slice(start, start + 2);
        return { Items: page, LastEvaluatedKey: start + 2 < all.length ? start + 2 : undefined };
      }
      if (n === "UpdateCommand") {
        const key = k(i.Key.PK, i.Key.SK);
        const cur = items.get(key);
        if (i.UpdateExpression === "ADD n :one") { items.set(key, { ...i.Key, ...(cur || {}), n: ((cur && cur.n) || 0) + 1 }); return {}; }
        if (i.UpdateExpression === "SET usedAt = :t") {
          if (!cur || cur.usedAt) throw condFail();
          cur.usedAt = i.ExpressionAttributeValues[":t"];
          return {};
        }
      }
      throw new Error("未対応の命令: " + n);
    },
  };
}

const make = () => { const c = fakeClient(); return { c, repo: createDynamoRepo({ tableName: "t", client: c }) }; };

test("コースを置き換えると、読めて、消えたスポットは残らない", async () => {
  const { repo } = make();
  await assert.rejects(() => repo.getCourse(), /登録されていません/);
  const meta = { PK: "COURSE#main", SK: "META", roles: ["A"] };
  const s1 = { PK: "COURSE#main", SK: "SPOT#001", name: "一" };
  const s2 = { PK: "COURSE#main", SK: "SPOT#002", name: "二" };
  await repo.replaceCourse([meta, s2, s1]);
  let c = await repo.getCourse();
  assert.deepEqual(c.spots.map((s) => s.name), ["一", "二"]); // 連番の順
  await repo.replaceCourse([meta, s1]);
  c = await repo.getCourse();
  assert.equal(c.spots.length, 1);
});

test("進捗を保存して読め、一覧にも出る(ページをまたいでも)", async () => {
  const { repo } = make();
  assert.equal(await repo.getProgress("u1"), null);
  for (const u of ["u1", "u2", "u3"]) await repo.putProgress(u, { index: 1 });
  assert.deepEqual(await repo.getProgress("u1"), { index: 1 });
  const list = await repo.listProgress();
  assert.equal(list.length, 3);
  assert.deepEqual(list.map((x) => x.userId).sort(), ["u1", "u2", "u3"]);
  assert.equal((await repo.listProgress(2)).length, 2); // 上限
});

test("協力の部屋: 同じ合言葉は、期限が切れるまで作れず、版が違う更新は失敗する", async () => {
  const { repo } = make();
  const room = { code: "1234", v: 0, expiresAtMs: 1000 };
  assert.equal(await repo.createRoom(room, 0), true);
  assert.equal(await repo.createRoom(room, 500), false); // 期限内
  assert.equal(await repo.createRoom({ ...room, expiresAtMs: 99999 }, 2000), true); // 期限切れは、作り直せる
  const got = await repo.getRoom("1234");
  assert.equal(got.code, "1234");
  assert.equal(got.PK, undefined);
  assert.equal(await repo.getRoom("0000"), null);
  assert.equal(await repo.updateRoom({ ...got, rounds: 1 }, got.v), true);
  assert.equal(await repo.updateRoom({ ...got, rounds: 2 }, got.v), false); // 古い版
});

test("画像を保存して、バイト列で読める", async () => {
  const { repo } = make();
  assert.equal(await repo.getImage("x"), null);
  await repo.putImage("x", "image/png", Buffer.from([1, 2, 3]));
  const img = await repo.getImage("x");
  assert.equal(img.contentType, "image/png");
  assert.deepEqual([...img.data], [1, 2, 3]);
});

test("計測の件数を数え、まとめて読める", async () => {
  const { repo } = make();
  await repo.incrStat("started");
  await repo.incrStat("started");
  await repo.incrStat("done");
  assert.deepEqual(await repo.getStats(), { started: 2, done: 1 });
});

test("引換コード: 一度だけ使用済みにできる", async () => {
  const { repo } = make();
  assert.equal(await repo.getReward("AB12"), null);
  await repo.putReward("AB12", { issuedAt: "t0" });
  assert.equal((await repo.getReward("AB12")).issuedAt, "t0");
  assert.equal(await repo.markRewardUsed("AB12", "t1"), true);
  assert.equal(await repo.markRewardUsed("AB12", "t2"), false); // 二重の引換
  assert.equal(await repo.markRewardUsed("NONE", "t"), false);
  assert.equal((await repo.getReward("AB12")).usedAt, "t1");
});

test("条件の失敗以外のエラーは、そのまま投げる", async () => {
  const repo = createDynamoRepo({ tableName: "t", client: { send: async () => { throw new Error("net"); } } });
  await assert.rejects(() => repo.createRoom({ code: "1", expiresAtMs: 1 }), /net/);
  await assert.rejects(() => repo.updateRoom({ code: "1", expiresAtMs: 1 }, 0), /net/);
  await assert.rejects(() => repo.markRewardUsed("X", "t"), /net/);
});
