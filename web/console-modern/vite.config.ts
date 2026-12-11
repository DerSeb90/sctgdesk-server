import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

// The API client is NOT copied: it is imported straight from upstream's generated
// client in ../console/src/api, so `git merge upstream/...` brings API changes along.
// Bare imports inside that folder (axios) must resolve from this project's node_modules.
export default defineConfig({
  // CONSOLE_BASE=/ui/ when the console replaces the one embedded in hbbs
  base: process.env.CONSOLE_BASE ?? '/',
  plugins: [vue(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
      '@api': path.resolve(__dirname, '../console/src/api'),
      axios: path.resolve(__dirname, 'node_modules/axios'),
    },
    dedupe: ['axios'],
  },
  server: {
    // npm run dev against a running server: SCTGDESK_URL=http://10.20.0.2:21114 npm run dev
    proxy: {
      '/api': { target: process.env.SCTGDESK_URL ?? 'http://127.0.0.1:21114', changeOrigin: true },
    },
  },
  build: {
    chunkSizeWarningLimit: 800,
  },
})
