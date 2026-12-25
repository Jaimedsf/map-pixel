import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const version = (process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.GITHUB_SHA ?? 'local').slice(0, 7)

export default defineConfig(({ mode }) => ({
  define: {
    __VERSION__: JSON.stringify(version),
    __IOS__: JSON.stringify(mode === 'ios'),
    __SELFTEST__: JSON.stringify(mode === 'ios' && process.env.SELFTEST === '1'),
  },
  build: { target: 'es2022', outDir: mode === 'ios' ? 'dist-ios' : 'dist', chunkSizeWarningLimit: 1500 },
  worker: { format: 'es' },
  plugins: [mode !== 'ios' && VitePWA({
    registerType: 'autoUpdate',
    includeAssets: ['apple-touch-icon.png'],
    manifest: {
      name: 'Map Pixel', short_name: 'Map Pixel', description: 'Navegação de verdade com cara de videogame.',
      lang: 'pt-BR', display: 'standalone', start_url: '/', background_color: '#262a25', theme_color: '#262a25',
      icons: [
        { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    workbox: { globPatterns: ['**/*.{js,mjs,css,html,woff2}', 'radares.json'], maximumFileSizeToCacheInBytes: 5e6 },
  })],
}))
