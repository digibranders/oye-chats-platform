import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { sentryVitePlugin } from '@sentry/vite-plugin'
import { visualizer } from 'rollup-plugin-visualizer'

// App build: ESM bundle with code-splitting. Loaded dynamically by the loader IIFE.
// Emits a manifest.json so the loader can find the hashed entry chunk at runtime.

const widgetBase = process.env.VITE_WIDGET_BASE || './'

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
    project: 'oyechats-widget',
    authToken: uploadToken,
    telemetry: false,
    release: { create: false, finalize: false, inject: false },
    sourcemaps: { filesToDeleteAfterUpload: ['dist/app/**/*.map'] },
    errorHandler: (error) => console.warn('Source map upload failed:', error.message),
  })

export default defineConfig({
  plugins: [
    react(),
    visualizer({
      filename: 'dist/app/stats.html',
      gzipSize: true,
      brotliSize: true,
      template: 'treemap',
    }),
    // Last, so it sees the final chunks
    uploadSourceMaps,
  ],
  esbuild: {
    drop: ['console', 'debugger'],
  },
  base: widgetBase,
  build: {
    modulePreload: { polyfill: false },
    outDir: 'dist/app',
    emptyOutDir: true,
    // "hidden": the files carry no comment pointing at a map
    sourcemap: uploadToken ? 'hidden' : !!process.env.VITE_SOURCEMAP,
    target: 'es2020',
    cssCodeSplit: false,
    manifest: 'manifest.json',
    rollupOptions: {
      input: 'src/app-entry.jsx',
      // Force Rollup to keep the entry's named exports (init/default) intact —
      // the loader dynamically imports the entry chunk via fetch+import(), which
      // Rollup can't trace, so without this it tree-shakes the public exports.
      preserveEntrySignatures: 'strict',
      output: {
        format: 'es',
        entryFileNames: 'oyechats-app.[hash].js',
        chunkFileNames: 'oyechats-[name].[hash].js',
        assetFileNames: (assetInfo) => {
          const name = assetInfo.name || ''
          if (name.endsWith('.css')) return 'oyechats-app.[hash].css'
          return 'oyechats-app.[hash].[ext]'
        },
        manualChunks(id) {
          // Vendor — React, ReactDOM, scheduler, axios. Shared across all UI chunks.
          if (
            id.includes('node_modules/react/') ||
            id.includes('node_modules/react-dom/') ||
            id.includes('node_modules/scheduler/') ||
            id.includes('node_modules/axios/')
          ) {
            return 'vendor'
          }
          // lucide-react is deliberately NOT pinned to vendor. Rollup
          // tree-shakes and splits the icons per importing chunk, so the eager
          // FAB carries only the four icons Launcher uses. Forcing the package
          // into vendor merged every lazy component's icons into the payload
          // that loads on page view.
          // Core services — used by both the FAB (eager) and chat (lazy).
          // Co-locating with vendor keeps the chat chunk truly chat-only,
          // so it only loads on first widget open.
          if (id.includes('/widget-controller') || id.includes('/services/api') || id.includes('/services/sanitize') || id.includes('/services/sentinelStripper')) {
            return 'vendor'
          }
          // Translation dictionaries other than English are loaded on demand by
          // i18n.js. Keep them in their own chunks so a visitor on a
          // single-language bot never downloads a language they cannot select.
          if (id.includes('/i18n/locales/')) {
            return null
          }
          // Sentry is heavy and only loaded on first error.
          if (id.includes('node_modules/@sentry/')) {
            return 'sentry'
          }
          // Markdown rendering — only used in chat bubbles, lazy with chat chunk.
          if (
            id.includes('node_modules/react-markdown/') ||
            id.includes('node_modules/micromark') ||
            id.includes('node_modules/mdast') ||
            id.includes('node_modules/unist') ||
            id.includes('node_modules/hast') ||
            id.includes('node_modules/remark') ||
            id.includes('node_modules/rehype') ||
            id.includes('node_modules/decode-named-character-reference') ||
            id.includes('node_modules/character-entities') ||
            id.includes('node_modules/property-information') ||
            id.includes('node_modules/space-separated-tokens') ||
            id.includes('node_modules/comma-separated-tokens') ||
            id.includes('node_modules/devlop')
          ) {
            return 'markdown'
          }
          // Chat / live chat / forms are NOT manually-chunked — Vite/Rollup
          // auto-splits them based on the React.lazy(() => import(...)) call sites.
          // This avoids cross-chunk helper sharing that would otherwise pull
          // chat into the eager-load graph.
        },
      },
    },
  },
  define: {
    __WIDGET_VERSION__: JSON.stringify(process.env.npm_package_version || '0.0.0'),
    __WIDGET_BUILD__: JSON.stringify(process.env.VITE_BUILD_TIMESTAMP || new Date().toISOString()),
    __WIDGET_BASE__: JSON.stringify(widgetBase),
  },
})
