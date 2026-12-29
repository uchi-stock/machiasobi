"use strict";

// 運営画面(静的)に、共通フォント(M PLUS Rounded 1c)を同梱する(#217・#667)。
// 画面(frontend)と同じ @fontsource の400・700だけを、/fonts/ と /fonts.css に置く。
// 本番の配信(hosting-deploy.yml)と、E2Eの開発サーバー(e2e/server.js)が、同じ関数を使う。
//
//   node scripts/build-staff-fonts.js <fontsource のディレクトリ> <出力先>

const fs = require("node:fs");
const path = require("node:path");

const WEIGHTS = [400, 700];

// @fontsource の src の書き方は、版で違う。どちらも、woff2 の1つだけに揃える。
//   v5: url(./files/X.woff2) format('woff2'), url(./files/X.woff) format('woff')
//   v6: url(./files/X.woff2) format(woff2)
// v6 は、日本語を番号つきのファイル(X-400-normal-1.woff2 など)に分割する(#667)。
const SRC = /url\(\.\/files\/([^)]*\.woff2)\) format\(['"]?woff2['"]?\)(?:, url\([^)]*\.woff\) format\(['"]?woff['"]?\))?/g;

function convertCss(css) {
  return css.replace(SRC, 'url(/fonts/$1) format("woff2")');
}

// 置き換えたCSSが指す woff2 を、重複なしで返す。コピーする対象は、ここから決める(glob にしない)
function referencedFiles(css) {
  return [...new Set([...css.matchAll(/url\(\/fonts\/([^)]*\.woff2)\)/g)].map((m) => m[1]))];
}

function buildStaffFonts({ fontDir, outDir }) {
  const css = convertCss(WEIGHTS.map((w) => fs.readFileSync(path.join(fontDir, `${w}.css`), "utf-8")).join(""));
  // 置き換えられない url が残るのは、@fontsource の書き方が変わった印。黙って配らず、ビルドで落とす
  if (/url\(\.\/files\//.test(css)) {
    throw new Error("置き換えられない url(./files/ が残っています。@fontsource の書き方が変わった可能性があります");
  }
  const files = referencedFiles(css);
  if (files.length === 0) throw new Error("置き換えが1件も当たりませんでした。fonts.css が空になります");
  const missing = files.filter((f) => !fs.existsSync(path.join(fontDir, "files", f)));
  if (missing.length > 0) throw new Error(`CSS が指すファイルがありません: ${missing.slice(0, 3).join(", ")}（${missing.length}件）`);

  fs.mkdirSync(path.join(outDir, "fonts"), { recursive: true });
  for (const f of files) fs.copyFileSync(path.join(fontDir, "files", f), path.join(outDir, "fonts", f));
  fs.writeFileSync(path.join(outDir, "fonts.css"), css);
  return files.length;
}

module.exports = { convertCss, referencedFiles, buildStaffFonts };

if (require.main === module) {
  const [fontDir, outDir] = process.argv.slice(2);
  if (!fontDir || !outDir) {
    console.error("使い方: node scripts/build-staff-fonts.js <fontsource のディレクトリ> <出力先>");
    process.exit(2);
  }
  console.log(`運営画面のフォント: ${buildStaffFonts({ fontDir, outDir })}件を、${outDir}/fonts に置きました`);
}
