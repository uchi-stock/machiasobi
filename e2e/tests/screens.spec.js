const { test, expect } = require("@playwright/test");
const { captureScreenshot } = require("../screenshot");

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

// メニューは、ひとつ開くと、ほかが閉じ、0.26秒のスライドで開く。動きが終わってから、中を操作する(動きの途中で入力欄に触れると、枠の中身がずれる)
async function openMenu(p, title) {
  await p.getByText(title).first().click();
  // 動きは、開いたあとの toggle イベントで始まる(クリックの直後ではない)。2フレーム待って始まらせ、全部の動きが終わるのを待つ
  await p.evaluate(async () => {
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    await Promise.all(document.getAnimations().map((a) => a.finished));
  });
}

test("ランディング(トップ): 概要・遊び方・参加の入口が、崩れず出る", async ({ page }, testInfo) => {
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await page.goto("/");
  await expect(page.locator("#landing")).toBeVisible();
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
  // LINEのSDKは止める。読めたときの動き(ログインへ移る)に左右されず、いつも同じ画面になる。
  // 読めないと、ログインの枠が自動で開くため、そこを待ってから、順に操作する(メニューは、ひとつ開くと、ほかが閉じる)
  await page.route("https://static.line-scdn.net/**", (r) => r.abort());
  await page.goto("/staff.html");
  await page.waitForFunction(() => document.getElementById("loginCard").open);
  await page.getByText("予備: 合言葉で入る").click();
  await page.fill("#key", "testkey");
  await openMenu(page, "参加状況（集計と進捗）");
  await expect(page.locator("#stats")).not.toBeEmpty({ timeout: 10000 });
  await captureScreenshot(page, testInfo, "staff-01-stats", "運営画面: 参加状況(集計と進捗)");
  await openMenu(page, "引換コードの確認");
  await page.fill("#code", "ZZZZZZZZ");
  await page.click("#check");
  await expect(page.locator("#result")).not.toHaveText("", { timeout: 10000 });
  await captureScreenshot(page, testInfo, "staff-02-redeem", "運営画面: 引換コードの確認(存在しないコード)");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  // 開いた枠の中身が、上へずれて、見出しが欠けていない
  expect(await page.evaluate(() => document.querySelector("details.menu[open]").scrollTop)).toBe(0);
  expect(errs).toEqual([]);
});
