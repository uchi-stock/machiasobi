"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { createAdminNotifier } = require("./admin-alert");
const { createMemoryTweetsRepo } = require("./tweets-repo");

test("通知先が未登録なら、送らない", async () => {
  const sent = [];
  const notify = createAdminNotifier({ repo: createMemoryTweetsRepo(), push: async (...a) => sent.push(a) });
  assert.equal(await notify("API", "GET /x"), false);
  assert.equal(sent.length, 0);
});

test("通知先があれば、種別・場所・時刻だけを送り、同じものは10分に1回までにする", async () => {
  const repo = createMemoryTweetsRepo();
  repo.adminTarget = "U-admin";
  const sent = [];
  let t = Date.UTC(2026, 11, 8, 3, 0, 0);
  const notify = createAdminNotifier({ repo, push: async (to, text) => sent.push([to, text]), now: () => t });
  assert.equal(await notify("API", "GET /x"), true);
  assert.equal(sent[0][0], "U-admin");
  assert.match(sent[0][1], /種別: API/);
  assert.match(sent[0][1], /場所: GET \/x/);
  assert.match(sent[0][1], /12-08 12:00/);
  assert.equal(await notify("API", "GET /x"), false);
  assert.equal(await notify("API", "POST /y"), true);
  t += 601 * 1000;
  assert.equal(await notify("API", "GET /x"), true);
  assert.equal(sent.length, 3);
});

test("送信に失敗しても、例外を投げない", async () => {
  const repo = createMemoryTweetsRepo();
  repo.adminTarget = "U";
  const notify = createAdminNotifier({ repo, push: async () => { throw new Error("down"); } });
  assert.equal(await notify("API", "x"), false);
});
