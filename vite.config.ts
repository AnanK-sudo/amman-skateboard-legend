import { defineConfig } from 'vite'
import { resolve } from 'path'

export default defineConfig({
  base: process.env.GITHUB_PAGES ? '/amman-skateboard-legend/' : '/',
  // Characters PSX may not be re-uploaded, so Pages builds ship without people and never request them
  // and there is no server behind them to keep shared scores
  define: { 'import.meta.env.VITE_PEOPLE': JSON.stringify(process.env.GITHUB_PAGES ? 'off' : 'on'), 'import.meta.env.VITE_BOARDS': JSON.stringify(process.env.GITHUB_PAGES ? 'off' : 'on') },
  build: {
    rollupOptions: {
      output: {
        // The libraries change far less often than the game, so a deploy leaves them in the browser's cache
        manualChunks: (id: string) => (id.includes('node_modules') ? (/[\\/](three|postprocessing)[\\/]/.test(id) ? 'three' : 'vendor') : undefined),
      },
    },
    chunkSizeWarningLimit: 900,
  },
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  test: {
    // Not the copies in .claude/worktrees
    include: ['tests/**/*.test.ts'],
    environment: 'jsdom',
    // Some tests ride for minutes of game time: slow on a busy machine, not stuck
    testTimeout: 15_000,
    setupFiles: ['tests/setup.ts'],
  },
})
