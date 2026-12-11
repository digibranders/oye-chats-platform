import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { sentryVitePlugin } from '@sentry/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import { oyechatsPwaPlugin } from './plugins/vite-plugin-oyechats-pwa.js'
import { oyechatsAnalyticsPlugin } from './plugins/vite-plugin-oyechats-analytics.js'

/**
 * Identifies this build to the client.
 *
 * CI sets GITHUB_SHA; a local build falls back to the clock. Its only job is to
 * change on every deploy, which is what makes it usable as a cache key.
 */
const BUILD_ID = (process.env.GITHUB_SHA ?? '').slice(0, 12) || String(Date.now());

/**
 * Source maps go to Status Board so production stack traces show real source. Only a build that has the upload
 * token produces them, and they are deleted after the upload: a map left in the output would publish the source.
 * A failed upload warns and does not fail the build.
 */
const uploadToken = process.env.SENTRY_AUTH_TOKEN
const uploadSourceMaps =
  uploadToken &&
  sentryVitePlugin({
    url: process.env.SENTRY_URL || 'https://statusboard.fynix.digital',
    org: 'status-board',
    project: 'oyechats-dashboard',
    authToken: uploadToken,
    telemetry: false,
    release: { create: false, finalize: false, inject: false },
    sourcemaps: { filesToDeleteAfterUpload: ['dist/**/*.map'] },
    errorHandler: (error) => console.warn('Source map upload failed:', error.message),
  })

// https://vite.dev/config/
export default defineConfig({
  define: {
    __BUILD_ID__: JSON.stringify(BUILD_ID),
  },
  plugins: [
    react(),
    tailwindcss(),
    oyechatsPwaPlugin(),
    oyechatsAnalyticsPlugin(),
    // Last, so it sees the final chunks
    uploadSourceMaps,
  ],
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
  },
  build: {
    // "hidden": the files carry no comment pointing at a map
    sourcemap: uploadToken ? 'hidden' : false,
    rolldownOptions: {
      output: {
        minify: {
          compress: {
            dropConsole: true,
            dropDebugger: true,
          },
        },
      },
    },
  },
  server: {
    port: 5174,
    strictPort: true,
  },
})
