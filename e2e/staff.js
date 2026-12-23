// 運営画面(site/staff.html)を、E2Eで操作するための共通の部品
/* global document, requestAnimationFrame -- page.evaluate の中は、ブラウザで動く */
const { expect } = require("@playwright/test");

// 合言葉で入る。base: 別のポートのサーバー(プレ参加用)へ入るときの、URLの頭(例: http://localhost:8789)。LINEのSDKは止める。読めたときの動き(ログインへ移る)に左右されず、いつも同じ画面になる。
// 読めないと、ログインの枠が自動で開くため、そこを待ってから、順に操作する(メニューは、ひとつ開くと、ほかが閉じる)
async function enterStaff(page, base = "") {
  await page.route("https://static.line-scdn.net/**", (r) => r.abort());
  await page.goto(`${base}/staff.html`);
  await page.waitForFunction(() => document.getElementById("loginCard").open);
  await page.getByText("予備: 合言葉で入る").click();
  await page.fill("#key", "testkey");
}

// メニューは、ひとつ開くと、ほかが閉じ、0.26秒のスライドで開く。動きが終わってから、中を操作する(動きの途中で入力欄に触れると、枠の中身がずれる)
async function openMenu(p, title) {
  // 見出し(summary)で探す。同じ言葉が、ほかのメニューの説明文にも出るため
  await p.locator("details.menu > summary", { hasText: title }).first().click();
  // 動きは、開いたあとの toggle イベントで始まる(クリックの直後ではない)。2フレーム待って始まらせ、全部の動きが終わるのを待つ
  await p.evaluate(async () => {
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    // 終わりのある動きだけを待つ(画像などの、繰り返し続ける動きは、終わらない)
    await Promise.all(document.getAnimations().filter((a) => Number.isFinite(a.effect.getComputedTiming().iterations)).map((a) => a.finished));
  });
}

// 横にはみ出さない(スマホで、横スクロールが出ない)ことと、開いた枠の中身が、上へずれていないこと
async function expectNoBreakage(page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  expect(await page.evaluate(() => document.querySelector("details.menu[open]").scrollTop)).toBe(0);
}

module.exports = { enterStaff, openMenu, expectNoBreakage };
