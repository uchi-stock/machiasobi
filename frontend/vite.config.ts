import { defineConfig } from 'vite'
import { configDefaults } from 'vitest/config'
import react from '@vitejs/plugin-react'
import createViteConfig from '../dev-standards/shared/ui/createViteConfig.js'
// @ts-expect-error -- 共有ヘルパー(JavaScript)に型定義が無い
import getAppVersionDefine from '../dev-standards/shared/ui/getAppVersionDefine.js'

// 移行中は、既存の静的サイト(site/)の下の /next/ へ置く。全画面を移したら、ルートへ切り替える
export default defineConfig(
  createViteConfig({
    base: process.env.VITE_BASE ?? '/machiasobi/next/',
    plugins: [react()],
    vitestExclude: configDefaults.exclude,
    // srcの全ソースを集計する(テストの無いファイルも0%として載る)
    // バージョン・ビルド時刻・コミットは、ビルド時に埋め込み、画面の下に出す(AppVersionInfo)
    overrides: {
      define: { ...getAppVersionDefine(new URL('./package.json', import.meta.url)), ...(process.env.APP_VERSION ? { __APP_VERSION__: JSON.stringify(process.env.APP_VERSION) } : {}), __APP_COMMIT__: JSON.stringify((process.env.GITHUB_SHA ?? '').slice(0, 7)) },
      // CIでだけ、失敗したテストを最大2回までやり直す(ローカルは0回。不安定さに気づけるように)。やり直しで通ったテストは、結果に出る
      test: { retry: process.env.CI ? 2 : 0, ...(process.env.CI ? { reporters: ['default', './flakyReporter.js'] } : {}), coverage: { include: ['src/**/*.{ts,tsx}'], exclude: ['src/**/*.test.{ts,tsx}', 'src/setupTests.ts', 'src/vite-env.d.ts'] } },
    },
  }),
)
