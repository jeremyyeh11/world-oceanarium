// Shipped photo textures are WebP (or JPEG): a PNG photo inside a GLB weighed up to 2.6 MB and
// made the first reserve a 17 MB download on a phone (v0.50.2).
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'

const MAX_PNG_BYTES = 100_000
const root = new URL('../public/', import.meta.url)
const fix = 'run python scripts/convert-textures-webp.py on it'

let models = 0
for (const file of readdirSync(new URL('models/', root), { recursive: true })) {
  if (!file.endsWith('.glb')) continue
  models += 1
  const data = readFileSync(new URL(`models/${file.replaceAll('\\', '/')}`, root))
  const document = JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12)))
  for (const image of document.images ?? []) {
    if (image.mimeType !== 'image/png') continue
    const bytes = document.bufferViews[image.bufferView].byteLength
    assert.ok(bytes <= MAX_PNG_BYTES, `${file}: "${image.name}" is a ${Math.round(bytes / 1000)} KB PNG; ${fix}`)
  }
}
assert.ok(models > 30, 'the shipped models were checked')
for (const file of readdirSync(new URL('atlas/', root))) assert.ok(!file.endsWith('.png'), `atlas/${file}: ${fix}`)

console.log(`Textures: ${models} models and the Atlas tiles carry no heavy PNGs.`)
