import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'

const resolvePath = (path: string): string => new URL(path, import.meta.url).pathname

/**
 * bundle 应用在沙箱里只加载一个 app.js，不会拉 style.css。
 * 构建时把 CSS 内联到 IIFE 入口的最前面。
 */
function inlineCssPlugin(): Plugin {
  return {
    name: 'servercraft-inline-css',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const cssAssets = Object.values(bundle).filter(
        (item): item is Extract<(typeof bundle)[string], { type: 'asset' }> =>
          item.type === 'asset' && item.fileName.endsWith('.css')
      )
      if (cssAssets.length === 0) return

      const css = cssAssets
        .map((asset) =>
          typeof asset.source === 'string'
            ? asset.source
            : new TextDecoder().decode(asset.source)
        )
        .join('\n')
      for (const asset of cssAssets) delete bundle[asset.fileName]

      const entry = Object.values(bundle).find(
        (item) => item.type === 'chunk' && item.isEntry
      )
      if (!entry || entry.type !== 'chunk' || !css.trim()) return
      const escaped = JSON.stringify(css).replace(/<\/style/gi, '<\\/style')
      const injector =
        '(function(){try{var s=document.createElement("style");' +
        's.setAttribute("data-servercraft-app","workstation");' +
        `s.textContent=${escaped};` +
        'document.head.appendChild(s)}catch(e){console.error("inject css failed",e)}})();\n'
      entry.code = injector + entry.code
    }
  }
}

export default defineConfig({
  plugins: [vue(), inlineCssPlugin()],
  define: {
    'process.env.NODE_ENV': JSON.stringify('production')
  },
  resolve: {
    alias: [{ find: '@', replacement: resolvePath('./src') }]
  },
  build: {
    lib: {
      entry: resolvePath('./src/main.ts'),
      name: 'ServerCraftWorkstationApp',
      formats: ['iife'],
      fileName: () => 'app.js'
    },
    cssCodeSplit: false,
    emptyOutDir: true,
    minify: 'esbuild',
    target: 'es2020',
    reportCompressedSize: true
  },
  server: {
    port: 5201,
    strictPort: false
  }
})
