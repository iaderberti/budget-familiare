import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// In produzione (GitHub Pages) VITE_BASE vale "/nome-repository/"
export default defineConfig({ base: process.env.VITE_BASE ?? '/', plugins: [react()] })
