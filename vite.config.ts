import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
  // Dev: the app calls /api on its own origin, proxied to the local backend, so the refresh cookie just works.
  server: { proxy: { '/api': 'http://localhost:8787' } },
})
