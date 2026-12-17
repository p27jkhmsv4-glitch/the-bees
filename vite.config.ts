import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'

// BASE: percorso pubblico dell'app.
//  - './'  (default) funziona ovunque: GitHub Pages (project page), domini custom, anteprima locale.
//  - La GitHub Action imposta VITE_BASE="/<nome-repo>/" per il deploy su https://utente.github.io/<nome-repo>/
// Il routing usa l'hash (#/finanze) quindi non servono rewrite lato server.
export default defineConfig({
  base: process.env.VITE_BASE || './',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: {
    chunkSizeWarningLimit: 900,
  },
})
