// Places every coral and giant clam of the landscapes that have them, and writes the result for the
// tank to load (landscapes.js `placedCorals`). Placement takes seconds and never varies, so visitors
// get the answer instead of working it out on their own device.
//
//   npm run bake:corals
//
// Run it after changing anything placement depends on: a landscape's rocks, view or coral settings
// (src/data/landscapes.js), a rock, coral or clam kit GLB, or a *Placement.js file. `npm test`
// (tests/bakedCorals.test.mjs) solves the reef again and fails when the shipped file is out of date.
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createServer } from 'vite'

const publicFile = path => new URL(`../public${path}`, import.meta.url)

// Geometry and material settings only: Node cannot decode the images, and placement never reads them.
async function loadScene(path) {
  const loader = new GLTFLoader()
  loader.register(parser => {
    parser.loadTextureImage = async () => new THREE.Texture()
    return { name: 'no-images' }
  })
  const file = readFileSync(publicFile(path))
  const { scene } = await loader.parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '')
  return scene
}

// For each landscape with corals, solved from scratch: { id, path, placed (the solver's own records),
// data (what the file holds), decode (reads the file's data back) }.
export async function bakeCorals() {
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true }, logLevel: 'error' })
  try {
    const { LANDSCAPES, brainCoralsOf } = await server.ssrLoadModule('/src/data/landscapes.js')
    const { solveCorals } = await server.ssrLoadModule('/src/components/solveCorals.js')
    const { encodeCorals, decodeCorals } = await server.ssrLoadModule('/src/components/bakedCorals.js')
    const results = []
    for (const [id, landscape] of Object.entries(LANDSCAPES)) {
      if (!landscape.corals) continue
      if (!landscape.placedCorals) throw new Error(`${id} has corals but no placedCorals path (src/data/landscapes.js)`)
      const kits = [landscape, landscape.corals, landscape.seaFans, brainCoralsOf(landscape), landscape.cauliflowerCorals,
        landscape.leatherCorals, landscape.giantClams, landscape.staghorn].filter(Boolean).map(config => config.kit.path)
      const scenes = new Map(await Promise.all(kits.map(async path => [path, await loadScene(path)])))
      const placed = solveCorals(landscape, path => scenes.get(path))
      results.push({ id, path: landscape.placedCorals, placed, data: encodeCorals(placed), decode: decodeCorals })
    }
    return results
  } finally {
    await server.close()
  }
}

export function shippedCorals(path) {
  return JSON.parse(readFileSync(publicFile(path), 'utf8'))
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const { id, path, data } of await bakeCorals()) {
    const text = `${JSON.stringify(data).replaceAll('],[', '],\n[')}\n`
    writeFileSync(publicFile(path), text)
    console.log(`${id}: ${Object.entries(data).map(([form, rows]) => `${rows.length} ${form}`).join(', ')} -> public${path} (${Math.round(text.length / 1000)} KB)`)
  }
}
