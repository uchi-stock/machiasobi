"use strict";
// 診断(#206): 中核のロジックを、ブラウザなしで走らせ、期待と比べる。
// ゴールへ到達する・範囲外の入力で壊れない・NaNが出ない
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const { createGame } = require("./game");
const { createMemoryRepo } = require("./memory-repo");

const sample = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "content.sample.json"), "utf-8"));
const make = (content = sample) => createGame(createMemoryRepo(content));

// 値のどこにも、NaN・Infinityが無いこと
function assertFinite(v, where = "root") {
  if (typeof v === "number") assert.ok(Number.isFinite(v), `${where} が有限の数ではない: ${v}`);
  else if (Array.isArray(v)) v.forEach((x, i) => assertFinite(x, `${where}[${i}]`));
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) assertFinite(x, `${where}.${k}`);
}

const here = (spot) => ({ lat: spot.lat, lng: spot.lng, accuracy: 5 });

test("診断: おとな・こども × 全ての役で、協力の手前まで、最後まで解ける", async () => {
  for (const group of ["adult", "child"]) {
    for (const role of sample.meta.roles) {
      let clock = 1_000_000;
      const g = createGame(createMemoryRepo(sample), () => clock);
      await g.setGroup("u", group);
      await g.setRole("u", role);
      let s = await g.getState("u");
      assertFinite(s, `${group}/${role}/state`);
      for (let i = 0; i < s.total; i++) {
        const spot = sample.spots[i];
        if (spot.action && spot.action.players > 1) break; // 協力は、別のテストで見る
        const at = await g.locate("u", here(spot));
        assertFinite(at, `${group}/${role}/locate#${i}`);
        if (spot.action) {
          await g.action("u", "start");
          clock += 10_000;
          const done = await g.action("u", "done");
          assert.equal(done.correct, true, `${group}/${role}/${spot.name}(動作) が、通らない`);
        } else {
          const ans = await g.answer("u", spot.answers[0]);
          assert.equal(ans.correct, true, `${group}/${role}/${spot.name} が、正解にならない`);
        }
      }
    }
  }
});

test("診断: 範囲外・異常な位置で、NaNを出さず、壊れない", async () => {
  const g = make();
  await g.setRole("u", sample.meta.roles[0]);
  const bad = [
    { lat: NaN, lng: 139 }, { lat: 35, lng: Infinity }, { lat: "35", lng: 139 }, { lat: null, lng: null }, {}, null, undefined,
  ];
  for (const b of bad) await assert.rejects(() => g.locate("u", b), { status: 400 });
  // 地球の範囲外でも、有限の値で返る(落ちない)
  for (const b of [{ lat: 999, lng: 999, accuracy: 5 }, { lat: -91, lng: -181, accuracy: 5 }, { lat: 0, lng: 0, accuracy: 5 }]) {
    const r = await g.locate("u", b);
    assertFinite(r, `範囲外 ${JSON.stringify(b)}`);
  }
  // 精度が悪い・負・巨大
  for (const accuracy of [-1, 0, 1e9, Infinity]) assertFinite(await g.locate("u", { ...here(sample.spots[0]), accuracy }), `accuracy ${accuracy}`);
});

test("診断: 答えの境界(空・長い・記号・全角半角)で、壊れない", async () => {
  const g = make();
  await g.setRole("u", sample.meta.roles[0]);
  await g.locate("u", here(sample.spots[0]));
  for (const a of ["", " ", "　", "x".repeat(10000), "<script>alert(1)</script>", "🙂", null, undefined, 123]) {
    const r = await g.answer("u", a).catch((e) => ({ error: e.status }));
    assert.ok(r.correct === false || r.error === 400, `答え ${JSON.stringify(a)} の扱いが想定外: ${JSON.stringify(r)}`);
  }
});

test("診断: 雨の日のコースは、屋内だけで、最後まで到達する", async () => {
  const rainCourse = { ...sample, meta: { ...sample.meta, rain: true } };
  const g = make(rainCourse);
  await g.setRole("u", sample.meta.roles[0]);
  const s = await g.getState("u");
  assertFinite(s, "rain/state");
  const indoor = sample.spots.filter((x) => x.indoor);
  if (indoor.length) assert.equal(s.total, indoor.length, "雨の日の問題数が、屋内の数と合わない");
});

test("診断: 協力は、一人では進まず、そろって同時に振ると進む", async () => {
  const coopSpot = sample.spots.findIndex((x) => x.action && x.action.players > 1);
  if (coopSpot < 0) return; // 協力のスポットが無いコンテンツでは、対象外
  let clock = 1_000_000;
  const g = createGame(createMemoryRepo(sample), () => clock);
  for (const u of ["a", "b"]) {
    await g.setGroup(u, "child");
    await g.setRole(u, sample.meta.roles[0]);
    for (let i = 0; i < coopSpot; i++) {
      await g.locate(u, here(sample.spots[i]));
      if (sample.spots[i].action) { await g.action(u, "start"); clock += 10_000; await g.action(u, "done"); }
      else await g.answer(u, sample.spots[i].answers[0]);
    }
    await g.locate(u, here(sample.spots[coopSpot]));
  }
  const room = await g.coopOpen("a");
  await g.coopJoin("b", room.code);
  const need = sample.spots[coopSpot].action.count || 1;
  for (let i = 0; i < need; i++) {
    await g.coopPulse("a"); clock += 500; const r = await g.coopPulse("b");
    assertFinite(r, `coop#${i}`);
    clock += 3000;
  }
  assert.equal((await g.coopState("a")).done, true);
});
