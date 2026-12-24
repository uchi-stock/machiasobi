const { test, expect } = require("@playwright/test");
const { captureScreenshot } = require("../screenshot");
const { enterStaff, openMenu, expectNoBreakage } = require("../staff");

// 診断(#552)で足した、主要な画面のスクリーンショット。検証端末(iPhone 13 相当)の幅で、崩れを見る。
// 遊ぶ画面の初回・役の選択・出題・協力・クリアは、game.spec.js が撮る。ここでは、足りなかった画面を撮る

async function startAndArrive(p) {
  await p.goto("/next/");
  await p.waitForSelector("#s-warn:not([hidden])");
  await p.click("#warn-ok");
  await p.waitForSelector("#groups button");
  await p.click("#groups button:nth-child(2)");
  await p.waitForSelector("#roles button");
  await p.click("#roles button:nth-child(2)");
  await p.waitForSelector("#s-test:not([hidden])");
  await p.click("#teleport");
  await p.waitForSelector("#riddle:not([hidden])");
}

test("ランディング(トップ): 概要・遊び方・参加の入口が、崩れず出る", async ({ page }, testInfo) => {
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  const loaded = page.waitForResponse((r) => r.url().endsWith("/api/landing"));
  await page.goto("/");
  await expect(page.locator("#landing")).toBeVisible();
  // 主催・協力が空のとき(初期値)は、応答を反映したあとも、行ごと出ない(#590)
  expect((await (await loaded).json()).hosts).toBe("");
  await page.waitForLoadState("networkidle"); // 応答が、画面に反映されるのを待つ
  await expect(page.getByText("主催・協力")).toBeHidden();
  await captureScreenshot(page, testInfo, "landing-01-top", "ランディング: トップ(概要・遊び方・参加の入口)");
  // 横にはみ出していない(スマホで、横スクロールが出ない)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  expect(errs).toEqual([]);
});

test("ヒント: 出題でヒントを見ると、ヒントが出て、画面が崩れない", async ({ page }, testInfo) => {
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await startAndArrive(page);
  const before = (await page.locator("body").innerText()).length;
  await page.getByRole("button", { name: "ヒントを見る" }).click();
  // ヒントの文が、足される(本文が長くなる)のを待つ
  await expect.poll(async () => (await page.locator("body").innerText()).length).toBeGreaterThan(before);
  await captureScreenshot(page, testInfo, "app-06-hint", "画面: ヒントを見たあと(出題の下に、ヒントが出る)");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  expect(errs).toEqual([]);
});

test("運営画面(窓口): 合言葉で入ると、参加状況が出て、存在しない引換コードは、見つからないと出る", async ({ page }, testInfo) => {
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await enterStaff(page);
  await openMenu(page, "参加状況（集計と進捗）");
  await expect(page.locator("#stats")).not.toBeEmpty({ timeout: 10000 });
  await captureScreenshot(page, testInfo, "staff-01-stats", "運営画面: 参加状況(集計と進捗)");
  await openMenu(page, "引換コードの確認");
  await page.fill("#code", "ZZZZZZZZ");
  await page.click("#check");
  await expect(page.locator("#result")).not.toHaveText("", { timeout: 10000 });
  await captureScreenshot(page, testInfo, "staff-02-redeem", "運営画面: 引換コードの確認(存在しないコード)");
  await expectNoBreakage(page);
  expect(errs).toEqual([]);
});

// 運営画面の編集系。開いて、崩れていないことと、入力欄が出ていることを見る(診断 #552 の残り: #569)
const EDIT_MENUS = [
  ["staff-03-quiz", "問題の登録（1問ずつ）", "運営画面: 問題の登録", "#elist"],
  ["staff-04-settings", "全体の設定", "運営画面: 全体の設定", "#m-roles"],
  ["staff-05-sources", "流入経路（どのリンクから来たか）", "運営画面: 流入経路(経路つきのURLとQR)", null],
  ["staff-06-shop", "店先のQR（店主の一言）", "運営画面: 店先のQR(店主の一言)", null],
];
test("運営画面(編集): 問題の登録・全体の設定・流入経路・店先のQRが、崩れず開く", async ({ page }, testInfo) => {
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await enterStaff(page);
  for (const [name, title, caption, field] of EDIT_MENUS) {
    await openMenu(page, title);
    if (field) await expect(page.locator(field)).toBeVisible();
    await captureScreenshot(page, testInfo, name, caption);
    await expectNoBreakage(page);
  }
  expect(errs).toEqual([]);
});

// プレ参加(eventMode: pre)の画面。別のポートの、プレ参加のサーバーへ行く。投稿の検証は代役(URLに「ok」があれば成功)で、
// 画面の動き(文面・アイコン・URLの提出・結果の表示・レーダーの状態)を見る(診断 #552 の残り: #569)
const PRE = "http://localhost:8789";
test("プレ参加: お題と文面が出て、見つからないURLは断られ、確認できたURLでレーダーが距離つきになる", async ({ page }, testInfo) => {
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await page.goto(`${PRE}/next/`);
  await page.waitForSelector("#premode");
  await expect(page.locator("#radar-status")).toContainText("方向だけ");
  await expect(page.locator("#prompt-pre-1")).toContainText("好きな場所");
  await expect(page.locator("#text-pre-1")).toHaveValue(/仙川であそぶ #おらほ祭り/);
  await captureScreenshot(page, testInfo, "pre-01-top", "プレ参加: お題・投稿の文面・シェアのアイコン(レーダーは、方向だけ)");

  await page.fill("#url-pre-1", "https://x.com/someone/status/1");
  await page.locator("#share-pre-1").getByRole("button", { name: "URLを出す" }).click();
  await expect(page.getByRole("status")).toContainText("見つかりませんでした");
  await expect(page.locator("#radar-status")).toContainText("方向だけ");
  await captureScreenshot(page, testInfo, "pre-02-ng", "プレ参加: 見つからない投稿のURLは、断られる(レーダーは、方向だけのまま)");

  await page.fill("#url-pre-1", "https://x.com/someone/status/ok1");
  await page.locator("#share-pre-1").getByRole("button", { name: "URLを出す" }).click();
  await expect(page.getByRole("status")).toContainText("シェアを確認しました");
  await expect(page.locator("#radar-status")).toContainText("距離つき");
  await captureScreenshot(page, testInfo, "pre-03-ok", "プレ参加: 投稿を確認できて、レーダーが、距離つきになる");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  expect(errs).toEqual([]);
});

// 運営画面の「プレ参加のお題」: 一覧・直す・追加・期間の誤りを断る・停止(診断 #552 の残り: #569)。プレ参加のサーバーへ入る
test("運営画面(お題): 一覧が出て、直せて、追加でき、期間の誤りは断られ、停止にできる", async ({ page }, testInfo) => {
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await enterStaff(page, PRE);
  await openMenu(page, "プレ参加のお題（キャンペーン）");
  await expect(page.locator("#camp-list")).toContainText("プレ参加のお題（pre-1）");
  await captureScreenshot(page, testInfo, "staff-09-campaigns", "運営画面: プレ参加のお題(一覧と、追加のフォーム)");
  await expectNoBreakage(page);

  // 直す: 名前を変えて保存すると、一覧に出る
  await page.locator("#camp-list").getByRole("button", { name: "直す" }).first().click();
  await expect(page.locator("#camp-title")).toContainText("お題を直す（pre-1）");
  await page.fill("#cp-name", "プレ参加のお題(直した)");
  await page.click("#cp-save");
  await expect(page.locator("#camp-list")).toContainText("プレ参加のお題(直した)（pre-1）");

  // 期間の誤り: 「おわり」が「はじめ」より前だと、保存されず、理由が出る
  await page.fill("#cp-id", "pre-2");
  await page.fill("#cp-name", "二つ目のお題");
  await page.fill("#cp-start", "2026-12-20T10:00");
  await page.fill("#cp-end", "2026-12-19T10:00");
  await page.click("#cp-save");
  await expect(page.locator("#cp-msg")).toContainText("「おわり」は、「はじめ」より後");
  await expect(page.locator("#camp-list")).not.toContainText("pre-2");

  // 追加して、停止にする(利用者の画面に出さない。ほかのテストへ影響させない)
  await page.fill("#cp-end", "");
  await page.fill("#cp-start", "");
  await page.locator("#cp-active").uncheck();
  await page.click("#cp-save");
  await expect(page.locator("#camp-list")).toContainText("【停止】二つ目のお題（pre-2）");
  await captureScreenshot(page, testInfo, "staff-10-campaigns-added", "運営画面: プレ参加のお題(直した・追加して停止にした)");
  await expectNoBreakage(page);
  expect(errs).toEqual([]);
});

// 「全体の設定」で、画面の文言の欄を書き換えて保存する。values: 欄のid → 入れる値
async function saveTexts(page, values, shot) {
  await enterStaff(page);
  await openMenu(page, "全体の設定");
  await expect(page.locator("#mform")).toBeVisible();
  await page.locator("#textsFold > summary").click();
  await page.locator("#groupTextsFold > summary").click();
  for (const [id, v] of Object.entries(values)) await page.fill(id, v);
  if (shot) await shot();
  const saved = page.waitForResponse((r) => r.url().endsWith("/api/staff/meta") && r.request().method() === "POST");
  await page.click("#m-save");
  expect((await saved).status()).toBe(200);
}

test("画面の文言: 運営画面で保存すると、参加者の画面に、共通とこども向けの文言が出て、空に戻すと標準に戻る(#600)", async ({ page, browser }, testInfo) => {
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await saveTexts(page, {
    "#tx-all-title": "テスト用の題", "#tx-all-familyNote": "親子で1台なら、「こども」を選んでね。",
    "#tx-child-title": "こども用の題", "#tx-child-guideSteps": "ひとつめ\nふたつめ", "#tx-child-roleTitle": "なかまをえらぼう",
  }, async () => {
    await captureScreenshot(page, testInfo, "staff-11-texts", "運営画面: 画面の文言(共通と、おとな・こども向け)");
    await expectNoBreakage(page);
  });

  // 参加者は、別の端末(保存の無いブラウザ)として開く
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errs.push(e.message));
  await p.goto("/next/");
  await expect(p.locator("h1")).toHaveText("テスト用の題");
  await p.click("#warn-ok");
  await expect(p.locator("#family-note")).toHaveText("親子で1台なら、「こども」を選んでね。");
  await captureScreenshot(p, testInfo, "app-07-family-note", "画面: おとな・こどもの選択(親子で1台のときの案内)");
  await p.click("#groups button:nth-child(2)");
  await expect(p.locator("#s-role h2")).toHaveText("なかまをえらぼう");
  await expect(p.locator("h1")).toHaveText("こども用の題");
  await expect(p.locator("#guide li")).toHaveText(["ひとつめ", "ふたつめ"]);

  // 空に戻す(ほかのテストへ影響させない)。標準の文言に戻る
  await saveTexts(page, { "#tx-all-title": "", "#tx-all-familyNote": "", "#tx-child-title": "", "#tx-child-guideSteps": "", "#tx-child-roleTitle": "" });
  await p.reload();
  await expect(p.locator("h1")).toHaveText("仙川 千の釜の謎");
  await expect(p.locator("#s-role h2")).toHaveText("1. 役を選ぶ");
  await expect(p.locator("#guide li")).toHaveCount(4);
  await ctx.close();
  expect(errs).toEqual([]);
});

// 「全体の設定」を開いて、主催・協力の欄に、いまの値が読み込まれているのを確かめてから、書き換えて保存する
async function saveHosts(page, current, next) {
  await enterStaff(page);
  await openMenu(page, "全体の設定");
  await expect(page.locator("#mform")).toBeVisible();
  await expect(page.locator("#m-lp-hosts")).toHaveValue(current);
  await page.fill("#m-lp-hosts", next);
  const saved = page.waitForResponse((r) => r.url().endsWith("/api/staff/meta") && r.request().method() === "POST");
  await page.click("#m-save");
  expect((await saved).status()).toBe(200);
}

test("主催・協力: 運営画面で保存するとランディングに行が出て、空に戻すと行ごと消える(#590)", async ({ page }, testInfo) => {
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await saveHosts(page, "", "テスト用の団体");
  await page.goto("/");
  await expect(page.locator("#lp-hosts-row")).toBeVisible();
  await expect(page.locator("#lp-hosts-row")).toHaveText("主催・協力テスト用の団体");
  await captureScreenshot(page, testInfo, "landing-02-hosts", "ランディング: 主催・協力の行(運営画面で入れたとき)");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  // 空に戻す(ほかのテストへ影響させない)
  await saveHosts(page, "テスト用の団体", "");
  const loaded = page.waitForResponse((r) => r.url().endsWith("/api/landing"));
  await page.goto("/");
  expect((await (await loaded).json()).hosts).toBe("");
  await page.waitForLoadState("networkidle"); // 応答が、画面に反映されるのを待つ
  await expect(page.locator("#lp-hosts-row")).toBeHidden();
  expect(errs).toEqual([]);
});
