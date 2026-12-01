// bot/・backend/・e2e/(Node.jsのJavaScript)のlint。frontend/は、frontend/eslint.config.jsで、別に行う
const js = require("@eslint/js");
const sonarjs = require("eslint-plugin-sonarjs");
const globals = require("globals");

module.exports = [
  { ignores: ["**/node_modules/**", "**/coverage/**", "frontend/**", "site/**", "dev-standards/**", "**/test-results/**", "backend/.serverless/**", "bot/.aws-sam/**"] },
  js.configs.recommended,
  sonarjs.configs.recommended,
  {
    files: ["**/*.js"],
    languageOptions: { ecmaVersion: 2023, sourceType: "commonjs", globals: { ...globals.node } },
    rules: {
      complexity: ["error", 15],
      "max-lines": ["error", { max: 300, skipBlankLines: true, skipComments: true }],
      // 分割代入で、使わない値を捨てる書き方(const { a, ...rest } = x)は許す
      "no-unused-vars": ["error", { caughtErrors: "none", ignoreRestSiblings: true }],
    },
  },
  // テストは、長く、分岐が多くなりやすい。複雑さの検査は、本体のコードにだけ課す
  {
    files: ["**/*.test.js", "e2e/**/*.js"],
    rules: {
      complexity: "off",
      "max-lines": "off",
      "sonarjs/cognitive-complexity": "off",
      "sonarjs/no-clear-text-protocols": "off", // 手元のサーバー(localhost)を使うため
    },
  },
  // ブラウザの中で動く関数(page.evaluate)を含む
  { files: ["e2e/tests/**/*.js"], languageOptions: { globals: { ...globals.browser } } },
  // 現状の行数を上限にして、段階的に下げる(#136)。game.jsは、協力の部分を別ファイルに分けてから、300行へ戻す(#150)
  { files: ["backend/src/game.js"], rules: { "max-lines": ["error", { max: 370, skipBlankLines: true, skipComments: true }] } },
];
