// E2Eのスクリーンショットを、CIが読む場所(e2e/e2e-screenshots/)へ書き出す。
// CI(reusable-ci.yml)が、専用ブランチへ公開し、PRコメントとJob Summaryへ画像を埋め込む。
// dev-standardsの共有ヘルパー(shared/e2e/screenshot.js)と同じ形式のファイルを書く(そちらはESMのため、このCommonJSのe2eでは、同じ形式を、ここに書いている)
/* global document, requestAnimationFrame -- page.evaluate の中は、ブラウザで動く */
const fs = require("node:fs");
const path = require("node:path");

const SCREENSHOT_DIR = path.resolve(process.cwd(), "e2e-screenshots");

// Webフォントの読み込み完了を待つ。共通版(dev-standardsのshared/e2e/screenshot.js、#1508)と同じ。
// 日本語フォントはunicode-rangeで分割され、描画されて初めて読み込みが始まる。2フレーム進めて、読み込み完了を待つ。
// 共通版が、ESMのため、CommonJSのこのe2eは、同じ処理をここに持つ(dev-standards#1697)
async function waitForWebFonts(page) {
  await page.evaluate(async () => {
    const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));
    for (let i = 0; i < 2; i++) {
      await nextFrame();
      await document.fonts.ready;
    }
  });
}

// nameはファイル名(URLの一部になる。ASCIIの識別子)。captionは、PRコメントの見出し
async function captureScreenshot(page, testInfo, name, caption) {
  await waitForWebFonts(page);
  const body = await page.screenshot({ fullPage: true });
  await testInfo.attach(name, { body, contentType: "image/png" });
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  fs.writeFileSync(path.join(SCREENSHOT_DIR, `${name}.png`), body);
  if (caption) fs.writeFileSync(path.join(SCREENSHOT_DIR, `${name}.caption.txt`), caption, "utf-8");
  fs.writeFileSync(path.join(SCREENSHOT_DIR, `${name}.spec.txt`), path.basename(testInfo.file), "utf-8");
  fs.writeFileSync(path.join(SCREENSHOT_DIR, `${name}.title.txt`), testInfo.title, "utf-8");
}

module.exports = { captureScreenshot, SCREENSHOT_DIR };
