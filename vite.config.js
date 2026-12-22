import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Public files the app asks for through `assetUrl` (src/utils/assetUrl.js). Vite copies public/
// as it is, without hashed names, so their content hashes go into the bundle instead.
const VERSIONED_FOLDERS = ['models', 'atlas', 'hdr', 'reserves']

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

export default defineConfig(({ command }) => ({
  plugins: [react()],
  define: { __ASSET_VERSIONS__: JSON.stringify(command === 'build' ? assetVersions() : {}) },
  build: {
    // Small font subsets stay files: inlined, every visitor would download all of them.
    assetsInlineLimit: file => (file.endsWith('.woff2') ? false : undefined),
  },
  server: {
    port: process.env.PORT ? Number(process.env.PORT) : 5173,
  },
}))
