// E2Eのスクリーンショットを、CIが読む場所(e2e/e2e-screenshots/)へ書き出す。
// CI(reusable-ci.yml)が、専用ブランチへ公開し、PRコメントとJob Summaryへ画像を埋め込む。
// dev-standardsの共有ヘルパー(shared/e2e/screenshot.js)と同じ形式のファイルを書く(そちらはESMのため、このCommonJSのe2eでは、同じ形式を、ここに書いている)
const fs = require("node:fs");
const path = require("node:path");

const SCREENSHOT_DIR = path.resolve(process.cwd(), "e2e-screenshots");

// nameはファイル名(URLの一部になる。ASCIIの識別子)。captionは、PRコメントの見出し
async function captureScreenshot(page, testInfo, name, caption) {
  const body = await page.screenshot({ fullPage: true });
  await testInfo.attach(name, { body, contentType: "image/png" });
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  fs.writeFileSync(path.join(SCREENSHOT_DIR, `${name}.png`), body);
  if (caption) fs.writeFileSync(path.join(SCREENSHOT_DIR, `${name}.caption.txt`), caption, "utf-8");
  fs.writeFileSync(path.join(SCREENSHOT_DIR, `${name}.spec.txt`), path.basename(testInfo.file), "utf-8");
  fs.writeFileSync(path.join(SCREENSHOT_DIR, `${name}.title.txt`), testInfo.title, "utf-8");
}

module.exports = { captureScreenshot, SCREENSHOT_DIR };
