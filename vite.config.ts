/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// BASE_PATH: '/' cho Netlify/Vercel/Cloudflare Pages, '/ten-repo/' cho GitHub Pages
const base = process.env.BASE_PATH || '/';
// npm run build:android — file web nằm sẵn trong APK nên không cần service worker,
// và để Capacitor tự chừa chỗ cho thanh trạng thái / thanh điều hướng
const android = process.env.npm_lifecycle_event === 'build:android';

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    android && {
      name: 'android-viewport',
      transformIndexHtml: (html: string) => html.replace(', viewport-fit=cover', ''),
    },
    VitePWA({
      disable: android,
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Học Trắc Nghiệm',
        short_name: 'Trắc Nghiệm',
        description: 'Học thuộc câu hỏi trắc nghiệm với lặp lại ngắt quãng (FSRS)',
        lang: 'vi',
        theme_color: '#fbf7ec',
        background_color: '#fbf7ec',
        display: 'standalone',
        start_url: '.',
        scope: '.',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff,woff2}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },
    }),
  ],
  build: {
    chunkSizeWarningLimit: 700,
  },
  test: {
    environment: 'node',
  },
});
