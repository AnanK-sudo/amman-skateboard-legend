import { defineConfig, type Plugin } from 'vite'
import { join, relative, resolve } from 'path'
import { createHash } from 'crypto'
import { existsSync, readdirSync, readFileSync } from 'fs'

/** For playing without internet: gives files in public/ a version by their contents, and lists what the bundle is made of */
function offline(): Plugin {
  const pub = resolve(__dirname, 'public'), id = '\0virtual:versions'
  let building = false
  const versions = (): Record<string, string> => Object.fromEntries(['assets', 'models'].filter((d) => existsSync(join(pub, d))).flatMap((d) =>
    readdirSync(join(pub, d), { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => {
      const file = join(f.parentPath, f.name)
      return [relative(pub, file).replaceAll('\\', '/'), createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 8)]
    })))
  return {
    name: 'offline',
    configResolved(c) { building = c.command === 'build' },
    resolveId: (name) => (name === 'virtual:versions' ? id : undefined),
    load: (name) => (name === id ? `export default ${JSON.stringify(building ? versions() : {})}` : undefined),
    generateBundle(_, bundle) {
      this.emitFile({ type: 'asset', fileName: 'offline.json', source: JSON.stringify(Object.keys(bundle).filter((f) => !/\.(html|map)$/.test(f))) })
    },
  }
}

export default defineConfig({
  base: process.env.GITHUB_PAGES ? '/amman-skateboard-legend/' : '/',
  // Characters PSX may not be re-uploaded, so Pages builds ship without people and never request them
  plugins: [offline()],
  define: { 'import.meta.env.VITE_PEOPLE': JSON.stringify(process.env.GITHUB_PAGES ? 'off' : 'on') },
  build: {
    rollupOptions: {
      output: {
        // The libraries change far less often than the game, so a deploy leaves them in the browser's cache
        // What only riding with a friend needs stays apart, and loads when somebody does
        manualChunks: (id: string) => (id.includes('node_modules') && !/[\\/](@?trystero[^\\/]*|@noble)[\\/]/.test(id) ? (/[\\/](three|postprocessing)[\\/]/.test(id) ? 'three' : 'vendor') : undefined),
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
