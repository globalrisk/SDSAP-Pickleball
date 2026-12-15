import { configDefaults, defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: { rollupOptions: { input: ['index.html', 'option-a.html'] } },
  test: {
    exclude: [...configDefaults.exclude, 'artifacts.local/**'],
  },
  server: {
    host: true,
    port: 5173,
    proxy: { '/api/duel-solve': 'http://127.0.0.1:8001' },
  },
  preview: {
    host: true,
    port: 5173,
  },
})
