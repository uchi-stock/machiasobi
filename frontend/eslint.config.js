import js from "@eslint/js";
import globals from "globals";
import jsxA11y from "eslint-plugin-jsx-a11y";
import sonarjs from "eslint-plugin-sonarjs";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist/**", "coverage/**", "node_modules/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  sonarjs.configs.recommended,
  jsxA11y.flatConfigs.recommended,
  {
    files: ["**/*.{ts,tsx}"],
    languageOptions: { globals: { ...globals.browser } },
    rules: {
      complexity: ["error", 15],
      "max-lines": ["error", { max: 300, skipBlankLines: true, skipComments: true }],
      "@typescript-eslint/no-unused-vars": ["error", { varsIgnorePattern: "^[A-Z_]", caughtErrors: "none", ignoreRestSiblings: true }],
    },
  },
  // テストは、長く、分岐が多くなりやすい。複雑さの検査は、本体のコードにだけ課す
  {
    files: ["**/*.test.{ts,tsx}"],
    rules: {
      complexity: "off",
      "max-lines": "off",
      "sonarjs/cognitive-complexity": "off",
      "sonarjs/no-clear-text-protocols": "off",
      "@typescript-eslint/no-explicit-any": "off",
    },
  },
);
