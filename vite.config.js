import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Public files the app asks for through `assetUrl` (src/utils/assetUrl.js). Vite copies public/
// as it is, without hashed names, so their content hashes go into the bundle instead.
const VERSIONED_FOLDERS = ['models', 'atlas', 'reserves']

function assetVersions() {
  const root = fileURLToPath(new URL('./public', import.meta.url))
  const versions = {}
  for (const folder of VERSIONED_FOLDERS) {
    for (const entry of readdirSync(join(root, folder), { recursive: true, withFileTypes: true })) {
      if (!entry.isFile() || entry.name.endsWith('.md')) continue
      const file = join(entry.parentPath, entry.name)
      const path = `/${relative(root, file).replaceAll('\\', '/')}`
      versions[path] = createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 8)
    }
  }
  return versions
}

// The app draws with three/webgpu alone, but r3f and drei import plain `three`, which would ship the
// old WebGLRenderer and its shaders too. In a build both names mean three/webgpu. It lacks only
// these seven; r3f and drei mention them in code that never runs here.
const WEBGL_ONLY = ['ShaderChunk', 'ShaderLib', 'UniformsLib', 'UniformsUtils', 'WebGLCubeRenderTarget', 'WebGLRenderer', 'WebGLUtils']

function onlyWebGPURenderer() {
  const id = '\0three-without-webgl'
  return {
    name: 'only-webgpu-renderer',
    apply: 'build',
    enforce: 'pre',
    resolveId: source => (source === 'three' ? id : null),
    load: source => (source === id
      ? `export * from 'three/webgpu'\nclass Absent {}\nexport { ${WEBGL_ONLY.map(name => `Absent as ${name}`).join(', ')} }`
      : null),
  }
}

export default defineConfig(({ command }) => ({
  plugins: [onlyWebGPURenderer(), react()],
  define: { __ASSET_VERSIONS__: JSON.stringify(command === 'build' ? assetVersions() : {}) },
  build: {
    // No `modulepreload` links: Safari remembers one that failed, through a reload too (WebKit bug 270357), so after
    // one dropped connection no reserve opened in that tab again. Without them the first one opens about 0.1 s later.
    modulePreload: false,
    // The 404 page is built with the app, not copied from public/, so both use the same hashed fonts.
    rollupOptions: { input: ['index.html', '404.html'].map(page => fileURLToPath(new URL(page, import.meta.url))) },
    // Small font subsets stay files: inlined, every visitor would download all of them.
    assetsInlineLimit: file => (file.endsWith('.woff2') ? false : undefined),
  },
  server: {
    port: process.env.PORT ? Number(process.env.PORT) : 5173,
  },
}))
