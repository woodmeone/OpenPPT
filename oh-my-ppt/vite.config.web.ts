import { resolve } from 'path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  root: 'src/renderer',
  base: '/',
  resolve: {
    alias: {
      '@renderer': resolve('src/renderer/src'),
      '@shared': resolve('src/shared'),
      '@renderer/lib/ipc': resolve('src/renderer/src/lib/ipc-web.ts'),
    },
  },
  plugins: [react()],
  define: {
    'import.meta.env.VITE_WEB_MODE': JSON.stringify(true),
  },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:3000',
    },
  },
  build: {
    outDir: '../../out/web-renderer',
    emptyOutDir: true,
  },
})
