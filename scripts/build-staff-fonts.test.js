"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { convertCss, referencedFiles, buildStaffFonts } = require("./build-staff-fonts");

// @fontsource v5 の書き方: woff2 と woff の2つ組。形式名は、引用符つき
const V5 = "src: url(./files/m-plus-rounded-1c-latin-400-normal.woff2) format('woff2'), url(./files/m-plus-rounded-1c-latin-400-normal.woff) format('woff');";
// @fontsource v6 の書き方: woff2 の1つだけ。形式名に引用符が無い。日本語は、番号つきに分割される(#667)
const V6 = "src: url(./files/m-plus-rounded-1c-japanese-400-normal-1.woff2) format(woff2);";

const font = (weight, src) => `@font-face {\n  font-weight: ${weight};\n  ${src}\n}\n`;

// 偽の @fontsource パッケージを、一時のディレクトリに作る
function makePackage(files, cssByWeight) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "staff-fonts-"));
  fs.mkdirSync(path.join(dir, "pkg", "files"), { recursive: true });
  for (const f of files) fs.writeFileSync(path.join(dir, "pkg", "files", f), `woff2:${f}`);
  for (const [w, css] of Object.entries(cssByWeight)) fs.writeFileSync(path.join(dir, "pkg", `${w}.css`), css);
  return { fontDir: path.join(dir, "pkg"), outDir: path.join(dir, "out") };
}

test("convertCss: v6 の書き方(woff2 だけ・引用符なし)を、/fonts/ へ置き換える", () => {
  assert.equal(
    convertCss(V6),
    'src: url(/fonts/m-plus-rounded-1c-japanese-400-normal-1.woff2) format("woff2");',
  );
});

test("convertCss: v5 の書き方(woff2 と woff の2つ組)も、同じ形に置き換える", () => {
  assert.equal(
    convertCss(V5),
    'src: url(/fonts/m-plus-rounded-1c-latin-400-normal.woff2) format("woff2");',
  );
});

test("convertCss: 置き換えたあとに、url(./files/ が残らない", () => {
  assert.doesNotMatch(convertCss(`${V5}\n${V6}`), /url\(\.\/files\//);
});

test("referencedFiles: CSS が指す woff2 を、重複なしで返す", () => {
  const css = convertCss(`${V6}\n${V6}\n${V5}`);
  assert.deepEqual(referencedFiles(css).sort(), [
    "m-plus-rounded-1c-japanese-400-normal-1.woff2",
    "m-plus-rounded-1c-latin-400-normal.woff2",
  ]);
});

test("buildStaffFonts: 番号つきのファイルも含めて、CSS が指す woff2 を out/fonts へ置き、fonts.css を書く", () => {
  const names = ["m-plus-rounded-1c-japanese-400-normal-1.woff2", "m-plus-rounded-1c-latin-700-normal.woff2"];
  const { fontDir, outDir } = makePackage([...names, "m-plus-rounded-1c-latin-400-normal.woff"], {
    400: font(400, V6),
    700: font(700, V5.replace(/400/g, "700")),
  });
  const count = buildStaffFonts({ fontDir, outDir });
  assert.equal(count, 2);
  for (const n of names) assert.ok(fs.existsSync(path.join(outDir, "fonts", n)), `${n} が無い`);
  assert.ok(!fs.existsSync(path.join(outDir, "fonts", "m-plus-rounded-1c-latin-400-normal.woff")), "woff は置かない");
  const css = fs.readFileSync(path.join(outDir, "fonts.css"), "utf-8");
  assert.doesNotMatch(css, /url\(\.\/files\//);
  assert.match(css, /url\(\/fonts\/m-plus-rounded-1c-japanese-400-normal-1\.woff2\)/);
});

test("buildStaffFonts: 置き換えられない url が残るときは、失敗する(形式が変わったことに、ビルドで気づく)", () => {
  const { fontDir, outDir } = makePackage([], {
    400: font(400, "src: url(./files/a-400-normal.woff2) format(woff2-variations);"),
    700: font(700, V6),
  });
  assert.throws(() => buildStaffFonts({ fontDir, outDir }), /url\(\.\/files\//);
});

test("buildStaffFonts: CSS が指すファイルが無いときは、失敗する", () => {
  const { fontDir, outDir } = makePackage([], { 400: font(400, V6), 700: font(700, V6) });
  assert.throws(() => buildStaffFonts({ fontDir, outDir }), /m-plus-rounded-1c-japanese-400-normal-1\.woff2/);
});

test("buildStaffFonts: 置き換えが1件も当たらないときは、失敗する(空の fonts.css を配らない)", () => {
  const { fontDir, outDir } = makePackage([], { 400: "/* 空 */\n", 700: "/* 空 */\n" });
  assert.throws(() => buildStaffFonts({ fontDir, outDir }), /1件も/);
});
