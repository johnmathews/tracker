import { fileURLToPath } from 'node:url'
import { mergeConfig, defineConfig, configDefaults } from 'vitest/config'
import viteConfig from './vite.config.ts'

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'jsdom',
      // Vitest's default is a worker for nearly every core. On a Mac that is also running other
      // suites that took twice as long as five, and tests hit the 5s limit (journal
      // 261222-faster-tests). CI's runner has four cores and nothing else to do.
      maxWorkers: process.env.CI ? undefined : 5,
      exclude: [...configDefaults.exclude, 'e2e/**'],
      root: fileURLToPath(new URL('./', import.meta.url)),
      coverage: {
        provider: 'v8',
        include: ['src/**/*.{ts,vue}'],
        // The style guide is development-only; W13's browser suite covers it.
        exclude: ['src/main.ts', 'src/**/__tests__/**', 'src/styleguide/**'],
        reporter: ['text', 'html'],
        // CI fails if coverage drops below these. 90% since 2026-12-11: at 100% a test file that a
        // loaded machine fails to start sinks the whole run (journal 261211-one-activity-page).
        thresholds: { lines: 90, functions: 90, statements: 90, branches: 90 },
      },
    },
  }),
)
