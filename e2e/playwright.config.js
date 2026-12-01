const { defineConfig } = require("@playwright/test");

module.exports = defineConfig({
  testDir: "./tests",
  timeout: 60000,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:8788",
    viewport: { width: 390, height: 800 },
    geolocation: { latitude: 35.5, longitude: 139.5 },
    permissions: ["geolocation"],
    launchOptions: process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {},
  },
  webServer: { command: "node server.js", url: "http://localhost:8788/config.js", reuseExistingServer: false },
});
