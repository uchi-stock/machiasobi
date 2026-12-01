import { defineConfig } from 'vite'
import { configDefaults } from 'vitest/config'
import react from '@vitejs/plugin-react'
import createViteConfig from '../dev-standards/shared/ui/createViteConfig.js'

// 移行中は、既存の静的サイト(site/)の下の /next/ へ置く。全画面を移したら、ルートへ切り替える
export default defineConfig(
  createViteConfig({
    base: process.env.VITE_BASE ?? '/machiasobi/next/',
    plugins: [react()],
    vitestExclude: configDefaults.exclude,
    // srcの全ソースを集計する(テストの無いファイルも0%として載る)
    overrides: { test: { coverage: { include: ['src/**/*.{ts,tsx}'], exclude: ['src/**/*.test.{ts,tsx}', 'src/setupTests.ts', 'src/vite-env.d.ts'] } } },
  }),
)
