import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: { port: 5173 },
  // Pustaka HEIC (±3 MB) hanya diunduh saat pengguna mengunggah foto HEIC
  build: { chunkSizeWarningLimit: 4000 },
})
