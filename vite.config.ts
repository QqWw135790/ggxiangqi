import { build } from 'esbuild'
import { defineConfig, type Plugin } from 'vite'

// WebViews shipped with Android 8 can predate modules, optional chaining and
// module Workers. Build independent, same-origin scripts from the real app.
function classicScripts(): Plugin {
  const entries: Record<string, string> = {
    'classic.js': 'src/lite.ts',
    'room-classic.js': 'src/main.ts',
    'astra-classic.js': 'src/bots/native.worker.ts',
  }
  async function compile(entry: string) {
    const result = await build({
      bundle: true,
      entryPoints: [entry],
      format: 'iife',
      target: 'chrome57',
      write: false,
      minify: true,
      define: {
        'import.meta.env.CLASSIC': 'true',
        'import.meta.url': 'location.href',
        globalThis: 'self',
      },
    })
    return result.outputFiles[0].contents
  }
  return {
    name: 'classic-webview',
    // Give the classic loader the two hashed entry URLs. A static module tag
    // would still get parsed by WebViews that only support early ES modules.
    transformIndexHtml(html, context) {
      if (!context.bundle) return html
      for (const name of ['room', 'lite']) {
        const entry = Object.values(context.bundle).find(
          (item) => item.type === 'chunk' && item.isEntry && item.name === name,
        )
        if (!entry) throw Error('Missing entry for ' + name)
        html = html.replace(
          'data-' + name + '="./src/' + (name === 'room' ? 'main' : 'lite') + '.ts"',
          'data-' + name + '="./' + entry.fileName + '"',
        )
      }
      return html
    },
    async generateBundle() {
      for (const [fileName, entry] of Object.entries(entries)) {
        this.emitFile({ type: 'asset', fileName, source: await compile(entry) })
      }
    },
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const file = (req.url || '').slice(1)
        if (!Object.prototype.hasOwnProperty.call(entries, file)) return next()
        try {
          res.setHeader('Content-Type', 'text/javascript; charset=utf-8')
          res.end(await compile(entries[file]))
        } catch (error) {
          next(error)
        }
      })
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [classicScripts()],
  worker: { format: 'es' },
  build: {
    cssTarget: 'chrome57',
    rollupOptions: {
      input: { index: 'index.html', room: 'src/main.ts', lite: 'src/lite.ts' },
      output: {
        manualChunks: {
          three: ['three'],
        },
      },
    },
  },
})
