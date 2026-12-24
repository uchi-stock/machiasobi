"use strict";

// 画面の固定の文言の差し替え(#600)。標準の値(contract/texts.json)・区分ごとの差し替え・保存の検証を確かめる
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createGame } = require("./game");
const { createMemoryRepo } = require("./memory-repo");
const { textsOf } = require("./views");

const ROOT = path.join(__dirname, "..", "..");
const { defaults } = JSON.parse(fs.readFileSync(path.join(ROOT, "contract", "texts.json"), "utf8"));
const course = {
  meta: { roles: ["A役"], finalAnswers: ["合言葉"], radius: 50 },
  spots: [{ name: "地点1", lat: 35, lng: 139, question: "Q1", answers: ["いち"], hints: [] }],
};
const make = () => createGame(createMemoryRepo(course));

test("文言: 未設定なら、区分によらず、すべて標準の文言になる", async () => {
  assert.deepEqual(textsOf({}), defaults);
  const g = make();
  assert.deepEqual((await g.getState("none")).texts, defaults);
  await g.setGroup("kid", "child");
  assert.deepEqual((await g.getState("kid")).texts, defaults);
});

test("文言: 保存すると、共通と、区分ごとの差し替えが、参加者の画面に反映される", async () => {
  const changed = Object.fromEntries(Object.keys(defaults).map((k) => [k, `共通${k}`.slice(0, 20)]));
  const kidTexts = Object.fromEntries(Object.keys(defaults).map((k) => [k, `こども${k}`.slice(0, 20)]));
  const g = make();
  await g.updateMeta({ texts: changed, variants: { child: { texts: kidTexts } } });
  await g.setGroup("kid", "child");
  await g.setGroup("adult", "adult");
  assert.deepEqual((await g.getState("none")).texts, changed);
  assert.deepEqual((await g.getState("adult")).texts, changed);
  assert.deepEqual((await g.getState("kid")).texts, kidTexts);
});

test("文言: 長さの上限を、保存の前に検証する。区分ごとの差し替えも、同じ", async () => {
  const g = make();
  const over = { title: 201, guideSteps: 201, familyNote: 201, shareText: 101, shareButton: 21 };
  for (const [k, n] of Object.entries(over)) {
    await assert.rejects(() => g.updateMeta({ texts: { [k]: "あ".repeat(n) } }), { status: 400 });
    await assert.rejects(() => g.updateMeta({ variants: { child: { texts: { [k]: "あ".repeat(n) } } } }), { status: 400 });
    await g.updateMeta({ texts: { [k]: "あ".repeat(n - 1) } });
  }
  await assert.rejects(() => g.updateMeta({ texts: { title: 1 } }), { status: 400 });
});

test("文言: 標準の文言は、保存できる長さに収まる", async () => {
  const g = make();
  await g.updateMeta({ texts: defaults });
  assert.deepEqual((await g.getState("none")).texts, defaults);
});

// 運営画面は、1枚の静的なHTMLで、モジュールを読めない。埋め込んだJSONを読んで、標準の値と、入力欄の漏れを確かめる
test("文言: 運営画面の標準の値と入力欄が、約束と一致する", () => {
  const html = fs.readFileSync(path.join(ROOT, "site", "staff.html"), "utf8");
  const open = '<script type="application/json" id="texts-json">';
  const from = html.indexOf(open) + open.length;
  const staff = JSON.parse(html.slice(from, html.indexOf("</script>", from)));
  assert.deepEqual(staff.defaults, defaults);
  const inHtml = ["intro", "finalTitle", "finalQuestion", "doneTitle", "doneMessage"]; // HTMLに直接書いた入力欄
  const byName = (a, b) => a.localeCompare(b);
  assert.deepEqual([...staff.fields.map((x) => x.key), ...inHtml].sort(byName), Object.keys(defaults).sort(byName));
});
