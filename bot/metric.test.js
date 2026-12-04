"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { emit } = require("./metric");

test("EMF形式で、1件を数えるログを出す", () => {
  const lines = [];
  emit("FlowFailed", (l) => lines.push(l));
  const o = JSON.parse(lines[0]);
  assert.equal(o.FlowFailed, 1);
  const m = o._aws.CloudWatchMetrics[0];
  assert.equal(m.Namespace, "machiasobi/bot");
  assert.equal(m.Metrics[0].Name, "FlowFailed");
  assert.ok(Number.isFinite(o._aws.Timestamp));
});
