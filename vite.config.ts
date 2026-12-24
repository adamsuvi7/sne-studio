import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: { port: 5173 },
  // Hanya dua nilai publik ini yang boleh masuk ke kode browser; CANVA_CLIENT_SECRET tetap di server
  envPrefix: ['VITE_', 'CANVA_CLIENT_ID', 'CANVA_REDIRECT_URI'],
  // Pustaka HEIC (±3 MB) hanya diunduh saat pengguna mengunggah foto HEIC
  build: { chunkSizeWarningLimit: 4000, rollupOptions: { input: ['index.html', 'video.html', 'motion.html'] } },
})
