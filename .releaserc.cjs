// semantic-releaseの設定(共通設定 release-config.cjs を、reusable-cd.ymlが取り込む)
const { buildReleaseConfig } = require("./release-config.cjs");

module.exports = buildReleaseConfig({
  repositoryUrl: "https://github.com/uchi-stock/machiasobi.git",
  gitAssets: ["CHANGELOG.md", "package.json", "package-lock.json"],
  // 画面のJSON化などは、使わない
  changelogPrepareCmd: "true",
});
