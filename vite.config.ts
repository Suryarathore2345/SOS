import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages serves the repo at /<repo-name>/ (repo: SOS). Override with VITE_BASE if the repo name differs.
const base = process.env.VITE_BASE ?? '/SOS/';

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.png', 'apple-touch-icon.png', 'logo-mark.png', 'logo-badge.png'],
      manifest: {
        name: 'SOS — Surya’s Own Splitwise',
        short_name: 'SOS',
        description: 'Every trip. Every rupee. Sorted.',
        theme_color: '#17324D',
        background_color: '#F8FBFF',
        display: 'standalone',
        orientation: 'portrait',
        lang: 'en-IN',
        start_url: base,
        scope: base,
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,png,svg,woff2}'] },
    }),
  ],
  test: { include: ['src/**/*.test.ts'] },
});
