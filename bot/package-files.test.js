"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");

// bot-deploy.ymlのzipのファイル一覧に、requireされるファイルが全部入っているか(入れ忘れると、本番で全メッセージがエラーになる)
test("配信のzipは、botが読み込むファイルを、すべて含む", () => {
  const yml = fs.readFileSync(path.join(__dirname, "../.github/workflows/bot-deploy.yml"), "utf8");
  const line = yml.split("\n").find((l) => l.includes("zip -q ../bot.zip"));
  assert.ok(line, "zipの行が見つからない");
  const zipped = new Set(line.split("bot.zip")[1].replace(/\).*/, "").trim().split(/\s+/));
  const seen = new Set();
  const walk = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    assert.ok(zipped.has(file), `${file} が、zipの一覧に無い`);
    if (!file.endsWith(".js")) return;
    const src = fs.readFileSync(path.join(__dirname, file), "utf8");
    for (const m of src.matchAll(/require\("\.\/([^"]+)"\)/g)) walk(m[1].endsWith(".json") || m[1].endsWith(".js") ? m[1] : `${m[1]}.js`);
  };
  for (const h of ["index.js", "summarize.js"]) walk(h);
});
