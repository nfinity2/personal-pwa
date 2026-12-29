import { svelte } from '@sveltejs/vite-plugin-svelte'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

// GitHub Pages serves the app from /<repository name>/.
const base = '/personal-pwa/'

export default defineConfig({
  base,
  plugins: [
    svelte(),
    VitePWA({
      // Ask before updating, so a new version never reloads mid-workout.
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        id: base,
        name: 'Päevik',
        short_name: 'Päevik',
        description: 'Kool, trenn, toit ja pood ühes kohas',
        lang: 'et',
        start_url: base,
        scope: base,
        display: 'standalone',
        background_color: '#121518',
        theme_color: '#121518',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,png,svg,woff2}'] },
    }),
  ],
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
})
