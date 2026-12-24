"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createPublic } = require("./public");
const { HttpError } = require("./lifecycle");

// 公開(認証なし)のAPI。決めた種類だけを数え、店先のQRは、ある店だけを返す(#365・#413)
const setup = () => {
  const counted = [];
  const course = async () => ({ meta: { eventMode: "pre", landing: { when: "8月初旬" }, shops: [{ id: "shop-a", name: "店", line: "一言" }] } });
  const pub = createPublic({
    course,
    stat: async (key) => counted.push(key),
    sources: { hit: async (group, kind, src) => counted.push(`src:${group}:${kind}:${src}`) },
    eventOf: () => ({ status: "before" }),
    HttpError,
  });
  return { pub, counted };
};

test("ランディングは、モード・開催状態・運営の文面だけを返す", async () => {
  const { pub } = setup();
  assert.deepEqual(await pub.landing(), { eventMode: "pre", status: "before", when: "8月初旬", where: "", prize: "", note: "", hosts: "" });
});

test("計測は、決めた種類だけを数え、経路別にも数える", async () => {
  const { pub, counted } = setup();
  await pub.hit("landing", "view", "flyer-a");
  await pub.hit("share", "x", "x-share");
  await pub.hit("landing", "hack", "flyer-a"); // 想定外の種類は、数えない
  await pub.hit("other", "view", "flyer-a");
  assert.deepEqual(counted, ["landing#view", "src:landing:view:flyer-a", "share#x", "src:share:x:x-share"]);
});

test("店先のQRは、店主の一言を返して数える。無い店は404", async () => {
  const { pub, counted } = setup();
  assert.deepEqual(await pub.shop("shop-a"), { name: "店", line: "一言" });
  assert.deepEqual(counted, ["shop#shop-a"]);
  await assert.rejects(() => pub.shop("no-such"), { status: 404 });
});
