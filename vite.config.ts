import { defineConfig } from 'vite'
import { resolve } from 'path'

export default defineConfig({
  base: process.env.GITHUB_PAGES ? '/amman-skateboard-legend/' : '/',
  // Characters PSX may not be re-uploaded, so Pages builds ship without people and never request them
  define: { 'import.meta.env.VITE_PEOPLE': JSON.stringify(process.env.GITHUB_PAGES ? 'off' : 'on') },
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['tests/setup.ts'],
  },
})
