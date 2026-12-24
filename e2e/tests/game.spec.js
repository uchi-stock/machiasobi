const { test, expect } = require("@playwright/test");
const { captureScreenshot } = require("../screenshot");
const { enterStaff, openMenu, expectNoBreakage } = require("../staff");

// 遊ぶ画面の入口は、/next/。ルート(/)は、ランディングページ(#365)
const APP = "/next/";
const TAG = "app";
const LABEL = "画面";

// 位置の自動判定を待たず、テスト用ボタンで現地にいる扱いにする
async function teleport(p) {
  await p.click("#teleport");
}

async function start(p) {
  await p.goto(APP);
  await p.waitForSelector("#s-warn:not([hidden])");
  await p.click("#warn-ok");
  // 先に、おとな・こどもを選ぶ(協力の出題は、こどもだけ)
  await p.waitForSelector("#groups button");
  await p.click("#groups button:nth-child(2)");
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
  // 振る出題は、開始ボタンなしで、自動で始まる(センサーが無い環境では、タップの代替が出る)
  await p.waitForSelector("#act-tap:not([hidden])", { timeout: 8000 });
  for (let i = 0; i < 3; i++) { await p.click("#act-tap"); await p.waitForTimeout(300); }
  await expect(p.locator("#bottle")).toContainText("●●●", { timeout: 15000 });
  await teleport(p);
  await p.waitForSelector("#coop:not([hidden])");
}

test("ルート(/)は、ランディングページ。遊ぶ入口へ進める(#365)", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#landing")).toBeVisible();
  await expect(page.locator("h1")).toContainText("千の釜の謎");
  await expect(page.locator("#lp-cta")).toHaveAttribute("href", "next/");
  await expect(page).toHaveURL(/\/$/);
});

test("ルート: 経路(?src=)だけのURLは、ランディングを出し、「遊ぶ」へ経路を引き継ぐ(#413)", async ({ page }) => {
  await page.goto("/?src=flyer-orahoo&utm_source=poster");
  await expect(page.locator("#landing")).toBeVisible();
  await expect(page).toHaveURL(/\/\?src=flyer-orahoo/);
  await expect(page.locator("#lp-cta")).toHaveAttribute("href", "next/?src=flyer-orahoo");
  expect(await page.evaluate(() => localStorage.getItem("machiasobi-src"))).toBe("flyer-orahoo");
});

test("ルート: 形が合わない経路は、使わない。経路のほかのクエリがあれば、従来どおり移る(#413)", async ({ page }) => {
  await page.goto("/?src=%3Cscript%3E");
  await expect(page.locator("#landing")).toBeVisible();
  await expect(page.locator("#lp-cta")).toHaveAttribute("href", "next/");
  await page.goto("/?src=flyer-orahoo&shop=sample");
  await page.waitForURL(/\/next\/\?src=flyer-orahoo&shop=sample/);
});

test("ルートのクエリつきのURLは、新しい画面へ移り、店先のQR(?shop=)のクエリを引き継ぐ", async ({ page }) => {
  await page.goto("/?shop=sample");
  await page.waitForURL(/\/next\/\?shop=sample/);
  await expect(page.locator("#s-shop")).toBeVisible({ timeout: 10000 });
});

test("ルート: ミニアプリの行き先(liff.state)は、その行き先へ移る(運営画面へ入れる)", async ({ page }) => {
  await page.goto("/?liff.state=%2Fstaff.html");
  await page.waitForURL(/\/staff\.html$/);
  await expect(page).toHaveURL(/\/staff\.html$/);
});

test("ルート: 行き先が不正(外部へ飛ばす形)のときは、新しい画面へ移る", async ({ page }) => {
  await page.goto("/?liff.state=%2F%2Fexample.com");
  await page.waitForURL(/\/next\//);
  await expect(page).toHaveURL(/\/next\//);
});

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

test("着いたあとに位置がずれても、問題と入力中の文字が残り、次の問題へ進むと消える(#601)", async ({ page, context }) => {
  // 位置を動かし、サーバーがその位置へ返した判定を受け取る。送信は3秒に1回までなので、画面の時計を進めてから動かす
  const moveTo = async (pos) => {
    await page.clock.fastForward(3100);
    const located = page.waitForResponse((r) => r.url().endsWith("/locate") && r.request().postDataJSON()?.lat === pos.latitude);
    await context.setGeolocation(pos);
    return (await located).json();
  };
  const spotA = { latitude: 35.6606, longitude: 139.5877, accuracy: 10 }; // content.sample.jsonの1問目
  await page.clock.install();
  await start(page);
  await moveTo(spotA);
  await expect(page.locator("#q")).toContainText("サンプル問題1");
  await page.fill("#ans", "さんぷ");

  await moveTo({ latitude: 35.6706, longitude: 139.5877, accuracy: 10 }); // 約1.1km先
  await expect(page.locator("#q")).toContainText("サンプル問題1");
  await expect(page.locator("#ans")).toHaveValue("さんぷ");

  await moveTo({ latitude: 35.6607, longitude: 139.5877, accuracy: 200 }); // 精度が低い
  await expect(page.locator("#q")).toContainText("サンプル問題1");
  await expect(page.locator("#ans")).toHaveValue("さんぷ");

  await answer(page, "さんぷる");
  await expect(page.locator("#riddle")).toBeHidden();
  expect((await moveTo(spotA)).status).toBe("far"); // 2問目には、まだ着いていない
  await expect(page.locator("#riddle")).toBeHidden();
});

test("二人で最後まで: 同時でないと進まず、同時に振ると進み、完走して引換えの画面に着く", async ({ browser }, testInfo) => {
  test.setTimeout(120000);
  const opts = { viewport: { width: 390, height: 800 }, geolocation: { latitude: 35.5, longitude: 139.5 }, permissions: ["geolocation"], baseURL: "http://localhost:8788" };
  const A = await (await browser.newContext(opts)).newPage();
  const B = await (await browser.newContext(opts)).newPage();
  await Promise.all([playToCoop(A), playToCoop(B)]);

  await expect(A.locator("#act-start")).toBeHidden();
  await expect(A.locator("#coop-go")).toBeVisible();
  await captureScreenshot(A, testInfo, `${TAG}-04-coop`, `${LABEL}: 協力の画面(合言葉なし。同じ場所で同時に振る)`);

  // 同時でない: Aだけが先に振る
  await A.click("#coop-go");
  await A.waitForTimeout(2600);
  await B.click("#coop-go");
  await B.waitForTimeout(1500);
  await expect(A.locator("#s-end")).toBeHidden();

  // 回数がそろうと、協力の画面は閉じる。画面が残っている間だけ、二人で振る
  for (let i = 0; i < 6; i++) {
    for (const page of [A, B]) {
      if (await page.locator("#coop-go").isVisible()) await page.click("#coop-go");
    }
    await A.waitForTimeout(1300);
  }
  // 失敗したときは、二人の画面の状態をログへ出し、そのまま失敗にする(原因の特定用)
  for (const [who, page] of [["A", A], ["B", B]]) {
    try {
      await page.waitForSelector("#s-end:not([hidden])", { timeout: 15000 });
    } catch (e) {
      const text = await page.locator("#coop").innerText().catch(() => "(取得できず)");
      const info = await page.evaluate(() => ({ end: !document.getElementById("s-end").hidden, url: location.href })).catch(() => ({}));
      console.log(`::error::協力の完走で、${who}が終わりの画面に着かなかった: ${JSON.stringify(info)}\n${text}`);
      throw e;
    }
  }

  await A.fill("#final", "千の釜");
  await A.click("#final-submit");
  await A.waitForSelector("#s-done:not([hidden])");
  await captureScreenshot(A, testInfo, `${TAG}-05-done`, `${LABEL}: クリアして、引換コードが出た画面`);
  await expect(A.locator("#reward")).not.toHaveText("");

  // 窓口の画面: 完走した人の引換コードが「有効」と出て、引き換えると「使用済み」になる(診断 #552・#569)
  const code = ((await A.locator("#reward").innerText()).match(/[0-9A-F]{8}/) || [])[0];
  expect(code).toBeTruthy();
  const S = await (await browser.newContext({ viewport: { width: 390, height: 800 }, baseURL: "http://localhost:8788" })).newPage();
  await enterStaff(S);
  await openMenu(S, "引換コードの確認");
  await S.fill("#code", code);
  await S.click("#check");
  await expect(S.locator("#redeem")).toBeVisible({ timeout: 10000 });
  await captureScreenshot(S, testInfo, "staff-07-redeem-valid", "運営画面: 引換コードの確認(有効なコード。引き換え済みにするボタンが出る)");
  await expectNoBreakage(S);
  await S.click("#redeem");
  await expect(S.locator("#redeem")).toBeHidden({ timeout: 10000 });
  await S.click("#check"); // 2回目の確認は、使用済みになる
  await expect(S.locator("#result")).toContainText("使用済み", { timeout: 10000 });
  await captureScreenshot(S, testInfo, "staff-08-redeem-used", "運営画面: 引換コードの確認(引き換え済み。二重には、引き換えられない)");
  await expectNoBreakage(S);

  // テスト用: 最初からやり直せる(#222)。役の選択へ戻る
  await A.click("#restart");
  await A.waitForSelector("#groups button");
});
