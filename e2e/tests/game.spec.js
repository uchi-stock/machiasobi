const { test, expect } = require("@playwright/test");
const { captureScreenshot } = require("../screenshot");

// 現行の静的な画面(/)と、移行先のReactの画面(/next/)で、同じテストを通す
const APP = process.env.E2E_APP === "next" ? "/next/" : "/";
// 新旧の画面のスクリーンショットを、名前で区別する
const TAG = process.env.E2E_APP === "next" ? "next" : "static";
const LABEL = process.env.E2E_APP === "next" ? "新しい画面(React)" : "現行の画面";

// 位置の自動判定を待たず、テスト用ボタンで現地にいる扱いにする
async function teleport(p) {
  // 現行の画面だけが持つ、位置送信の間隔制限を外す(新しい画面は、押したときに必ず送る)
  // eslint-disable-next-line no-undef, sonarjs/no-implicit-global -- 現行の画面のスクリプト内の変数
  await p.evaluate(() => { if (typeof lastSent !== "undefined") lastSent = 0; });
  await p.click("#teleport");
}

async function start(p) {
  await p.goto(APP);
  await p.waitForSelector("#s-warn:not([hidden])");
  await p.click("#warn-ok");
  // 新しい画面は、先に、おとな・こどもを選ぶ(協力の出題は、こどもだけ)。現行の画面には、この選択が無い
  if (process.env.E2E_APP === "next") {
    await p.waitForSelector("#groups button");
    await p.click("#groups button:nth-child(2)");
  }
  await p.waitForSelector("#roles button");
  await p.click("#roles button:nth-child(2)");
  await p.waitForSelector("#s-test:not([hidden])");
}

async function answer(p, text) {
  await p.fill("#ans", text);
  await p.click("#submit");
  await p.waitForTimeout(400);
}

async function playToCoop(p) {
  await start(p);
  for (const a of ["さんぷる", "二"]) {
    await teleport(p);
    await p.waitForSelector("#riddle:not([hidden])");
    await answer(p, a);
  }
  await teleport(p);
  await p.waitForSelector("#act:not([hidden])");
  await p.click("#act-start");
  await p.waitForSelector("#act-tap:not([hidden])", { timeout: 8000 });
  for (let i = 0; i < 3; i++) { await p.click("#act-tap"); await p.waitForTimeout(300); }
  await expect(p.locator("#bottle")).toContainText("●●●", { timeout: 15000 });
  await teleport(p);
  await p.waitForSelector("#coop:not([hidden])");
}

test("遊び方: 初回は開き、閉じたあとの再訪では閉じたまま、開き直せる", async ({ page }, testInfo) => {
  await page.goto(APP);
  await page.waitForSelector("#s-warn:not([hidden])");
  await captureScreenshot(page, testInfo, `${TAG}-01-guide`, `${LABEL}: 初回の画面(遊び方と注意書き)`);
  expect(await page.evaluate(() => document.getElementById("guide").open)).toBe(true);
  await page.click("#guide summary");
  // toggleイベントは非同期で保存されるため、保存を待ってから再読み込みする
  await page.waitForFunction(() => localStorage.getItem("machiasobi-guide-seen") === "1");
  await page.reload();
  await page.waitForSelector("#s-warn:not([hidden]), #roles button");
  expect(await page.evaluate(() => document.getElementById("guide").open)).toBe(false);
  await page.click("#guide summary");
  expect(await page.evaluate(() => document.getElementById("guide").open)).toBe(true);
});

test("現地に着くまで出題は開かず、誤答は先へ進まず、正解で次へ進む", async ({ page }, testInfo) => {
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await start(page);
  await expect(page.locator("#riddle")).toBeHidden();
  await captureScreenshot(page, testInfo, `${TAG}-02-role`, `${LABEL}: 役を選んだあと(現地に着く前)`);
  await teleport(page);
  await page.waitForSelector("#riddle:not([hidden])");
  await captureScreenshot(page, testInfo, `${TAG}-03-riddle`, `${LABEL}: 現地に着いて、出題が出た画面`);
  await answer(page, "ちがう");
  await expect(page.locator("#msg")).not.toHaveText("");
  await answer(page, "サンプル");
  await expect(page.locator("#bottle")).not.toHaveText("");
  expect(errs).toEqual([]);
});

test("二人で最後まで: 同時でないと進まず、同時に振ると進み、完走して引換えの画面に着く", async ({ browser }, testInfo) => {
  test.setTimeout(120000);
  const opts = { viewport: { width: 390, height: 800 }, geolocation: { latitude: 35.5, longitude: 139.5 }, permissions: ["geolocation"], baseURL: "http://localhost:8788" };
  const A = await (await browser.newContext(opts)).newPage();
  const B = await (await browser.newContext(opts)).newPage();
  await Promise.all([playToCoop(A), playToCoop(B)]);

  await expect(A.locator("#act-start")).toBeHidden();
  await A.click("#coop-open");
  await A.waitForSelector("#coop-room:not([hidden])");
  const code = (await A.textContent("#coop-code-show")).replace(/\D/g, "");
  expect(code).toHaveLength(4);
  await B.fill("#coop-code", code);
  await B.click("#coop-join");
  await B.waitForSelector("#coop-room:not([hidden])");
  await A.waitForFunction(() => document.getElementById("coop-members").textContent.includes("2 / 2"), null, { timeout: 5000 });
  await captureScreenshot(A, testInfo, `${TAG}-04-coop`, `${LABEL}: 協力の部屋(二人がそろった)`);

  // 同時でない: Aだけが先に振る
  await A.click("#coop-go");
  await A.waitForTimeout(2600);
  await B.click("#coop-go");
  await B.waitForTimeout(1500);
  await expect(A.locator("#s-end")).toBeHidden();

  for (let i = 0; i < 3; i++) {
    await A.click("#coop-go");
    await B.click("#coop-go");
    await A.waitForTimeout(1300);
  }
  await A.waitForSelector("#s-end:not([hidden])", { timeout: 15000 });
  await B.waitForSelector("#s-end:not([hidden])", { timeout: 15000 });

  await A.fill("#final", "千の釜");
  await A.click("#final-submit");
  await A.waitForSelector("#s-done:not([hidden])");
  await captureScreenshot(A, testInfo, `${TAG}-05-done`, `${LABEL}: クリアして、引換コードが出た画面`);
  await expect(A.locator("#reward")).not.toHaveText("");
});
