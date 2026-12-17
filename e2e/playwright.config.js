const { defineConfig } = require("@playwright/test");

module.exports = defineConfig({
  testDir: "./tests",
  timeout: 60000,
  workers: 1,
  // CIでは再試行し、再試行で通ったテストは不安定なテストとして扱う（issue #462）。
  // ローカルでは再試行せず、失敗をそのまま見る。onlyの付け忘れはCIで失敗させる
  retries: process.env.CI ? 2 : 0,
  forbidOnly: Boolean(process.env.CI),
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:8788",
    viewport: { width: 390, height: 800 },
    deviceScaleFactor: 2, // 実機(iPhone)に近い解像度で撮る(#217)
    geolocation: { latitude: 35.5, longitude: 139.5 },
    permissions: ["geolocation"],
    launchOptions: process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {},
  },
  webServer: { command: "node server.js", url: "http://localhost:8788/config.js", reuseExistingServer: false },
});
