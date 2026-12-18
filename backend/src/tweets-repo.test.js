"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { createDynamoTweetsRepo, encodeId, decodeId } = require("./tweets-repo");

// 本番DynamoDB実装は、fakeクライアントで送るコマンドと例外の変換を確かめる
// （#462の品質強化）。
function fakeClient(handler) {
  const sent = [];
  return {
    sent,
    async send(command) {
      sent.push(command);
      return handler(command, sent.length);
    },
  };
}
const conditionalError = () => Object.assign(new Error("conditional"), { name: "ConditionalCheckFailedException" });

test("encodeId/decodeId: つぶやきと記憶だけを受け付け、それ以外は拒否する", () => {
  assert.deepEqual(decodeId(encodeId("USER#u1", "TWEET#t1")), { pk: "USER#u1", sk: "TWEET#t1" });
  assert.deepEqual(decodeId(encodeId("MEMORY#main", "M#1")), { pk: "MEMORY#main", sk: "M#1" });
  assert.throws(() => decodeId(encodeId("STAFF#x", "ROLE")), /bad id/);
  assert.throws(() => decodeId("not-an-id"), /bad id/);
  assert.throws(() => decodeId(""), /bad id/);
});

test("setStatus: 却下のときだけ原文（text）も消す", async () => {
  const client = fakeClient(() => ({}));
  const repo = createDynamoTweetsRepo({ tableName: "T", client });
  const id = encodeId("USER#u1", "TWEET#t1");
  await repo.setStatus(id, "approved");
  assert.ok(!client.sent[0].input.UpdateExpression.includes("REMOVE"));
  assert.equal(client.sent[0].input.ExpressionAttributeValues[":g"], "STATUS#approved");
  await repo.setStatus(id, "rejected");
  assert.ok(client.sent[1].input.UpdateExpression.includes("REMOVE #tx"));
  assert.equal(client.sent[1].input.ExpressionAttributeNames["#tx"], "text");
  await assert.rejects(() => repo.setStatus("bad", "approved"), /bad id/);
});

test("counts: ページングして状態ごとに数える", async () => {
  const client = fakeClient((command) => {
    const pk = command.input.ExpressionAttributeValues[":s"];
    if (pk === "STATUS#approved" && !command.input.ExclusiveStartKey) {
      return { Count: 2, LastEvaluatedKey: { PK: "k" } };
    }
    return { Count: pk === "STATUS#approved" ? 1 : 0 };
  });
  const repo = createDynamoTweetsRepo({ tableName: "T", client });
  const counts = await repo.counts();
  assert.equal(counts.approved, 3);
  assert.equal(counts.review, 0);
  assert.equal(counts.memoriesApproved, 0);
});

test("consumeLink: 使えたらLINEユーザーID、期限切れ・使用済みはnull", async () => {
  const ok = createDynamoTweetsRepo({
    tableName: "T",
    client: fakeClient(() => ({ Attributes: { uid: "line-1" } })),
  });
  assert.equal(await ok.consumeLink("code1"), "line-1");
  const used = createDynamoTweetsRepo({ tableName: "T", client: fakeClient(() => { throw conditionalError(); }) });
  assert.equal(await used.consumeLink("code1"), null);
  const broken = createDynamoTweetsRepo({ tableName: "T", client: fakeClient(() => { throw new Error("boom"); }) });
  await assert.rejects(() => broken.consumeLink("code1"), /boom/);
});

test("claimAlert: 間隔内の再通知はfalse、送ってよければtrue", async () => {
  const okClient = fakeClient(() => ({}));
  const ok = createDynamoTweetsRepo({ tableName: "T", client: okClient });
  assert.equal(await ok.claimAlert("err-key", 1000, 3600), true);
  assert.equal(okClient.sent[0].input.Item.expiresAt, 4600);
  assert.match(okClient.sent[0].input.Item.PK, /^ALERT#[0-9a-f]{24}$/);
  const limited = createDynamoTweetsRepo({ tableName: "T", client: fakeClient(() => { throw conditionalError(); }) });
  assert.equal(await limited.claimAlert("err-key", 1000, 3600), false);
});

test("listByStatus: idを符号化し、reasonsの既定は空配列", async () => {
  const repo = createDynamoTweetsRepo({
    tableName: "T",
    client: fakeClient(() => ({
      Items: [{ PK: "USER#u1", SK: "TWEET#t1", text: "hi", createdAt: 1, status: "review" }],
    })),
  });
  const rows = await repo.listByStatus("review");
  assert.equal(rows.length, 1);
  assert.deepEqual(decodeId(rows[0].id), { pk: "USER#u1", sk: "TWEET#t1" });
  assert.deepEqual(rows[0].reasons, []);
});

test("getNick: 期限切れのあだ名は返さない", async () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const fresh = createDynamoTweetsRepo({
    tableName: "T",
    client: fakeClient(() => ({ Item: { nick: "たろう", expiresAt: nowSec + 100 } })),
  });
  assert.equal(await fresh.getNick("h1"), "たろう");
  const stale = createDynamoTweetsRepo({
    tableName: "T",
    client: fakeClient(() => ({ Item: { nick: "たろう", expiresAt: nowSec - 100 } })),
  });
  assert.equal(await stale.getNick("h1"), null);
});
