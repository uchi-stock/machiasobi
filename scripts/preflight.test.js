"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { STEPS, runSteps } = require("./preflight.js");

test("lint・bot・backend・frontendの検査を順に含む（e2eは含めない）", () => {
  const labels = STEPS.map(([label]) => label).join("\n");
  for (const word of ["ルートのlint", "botのテスト", "backendのテスト", "frontendのlint", "frontendのテスト", "frontendのbuild"]) {
    assert.match(labels, new RegExp(word));
  }
  assert.ok(STEPS.every(([, , , cwd]) => cwd !== "e2e"));
});

test("失敗した検査で止まり、後続を実行しない", () => {
  const ran = [];
  const run = (command, args) => {
    ran.push(args.join(" "));
    if (ran.length === 2) throw new Error("boom");
  };
  assert.throws(() => runSteps(STEPS, run), /boom/);
  assert.equal(ran.length, 2);
});
