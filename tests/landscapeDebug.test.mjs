import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'
import { BoxGeometry, DoubleSide, Matrix4, MeshPhysicalMaterial, MeshStandardMaterial, Vector3 } from 'three'
import { positionLocal } from 'three/tsl'
import { toNodeMaterial } from '../src/utils/nodeMaterial.js'
const source = await readFile('src/components/Landscape.jsx', 'utf8')
const result = await build({
  stdin: { contents: source + '\nexport {mergeKitModels,staghornLods,applyCoralSway,installLodDebug};\nexport {SWAY_TIME} from "../utils/coralSway";', resolveDir: fileURLToPath(new URL('../src/components/', import.meta.url)), loader: 'jsx' },
  bundle: true, write: false, platform: 'node', format: 'esm', define: { 'import.meta.hot': 'false' },
  plugins: [{ name: 'landscape-context', setup(b) {
    b.onResolve({ filter: /^react$|^three-mesh-bvh$|^three(\/.*)?$/ }, args => ({ path: import.meta.resolve(args.path), external: true }))
    b.onResolve({ filter: /@react-three\/fiber|hooks\/useEnvironmentLoading|loading\/environmentRuntime/ }, args => ({ path: args.path, namespace: 'stub' }))
    b.onLoad({ filter: /.*/, namespace: 'stub' }, args => ({ contents: args.path.includes('environmentRuntime') ? 'export const environmentLoader={onRetire:()=>()=>{}}' : args.path.includes('useEnvironmentLoading') ? 'export const useEnvironmentGLTF=()=>{},useEnvironmentTextures=()=>{},useEnvironmentJSON=()=>{}' : 'export const useFrame=()=>{}' }))
  } }],
})
const { mergeKitModels, staghornLods, applyCoralSway, installLodDebug, SWAY_TIME } = await import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`).catch(error => { throw new Error(error.message) })
const meshes = Object.fromEntries(['hi','lo','far','min'].map(tier => [`coral_${tier}`, new BoxGeometry()]))
const kit = { models: [{ name: 'coral' }], hiDetailDistance: 5, loDetailDistance: 20, farDetailDistance: 30, chunkWU: 100 }
const items = [0, 10, 40].map(x => ({ model: 0, matrix: new Matrix4().makeTranslation(x, 0, 0), position: new Vector3(x, 0, 0) }))
const chunks = mergeKitModels(items, kit, meshes, { x: 0, y: 0, z: 0 }, item => item.position)
assert.equal(chunks.length, 1, 'mixed tiers remain one draw chunk')
assert.deepEqual([...new Set(chunks[0].geometry.attributes.debugLodLevel.array)], [0, 1, 2])
const material = new MeshStandardMaterial()
const finish = steps => { let step = steps.next(); while (!step.done) step = steps.next(); return step.value }
const [bommie] = finish(staghornLods([{ model: 0, site: 'one', base: new Vector3(), matrix: new Matrix4() }], kit, meshes, [material]))
assert.equal(bommie.lod.levels.length, 4)
assert.equal(bommie.near.children[0].geometry, bommie.lo[0])
assert.equal(bommie.near.children[0].geometry.attributes.debugLodLevel.getX(0), 1, 'near starts on real low, not fake LOD0')
assert.equal(bommie.lod.levels[2].object.children[0].geometry.attributes.debugLodLevel.getX(0), 2)
assert.equal(bommie.lod.levels[3].object.children[0].geometry.attributes.debugLodLevel.getX(0), 3)
const [model, group] = bommie.models[0]
const high = bommie.merge('hi', model, group)
assert.equal(high.attributes.debugLodLevel.getX(0), 0, 'sliced high build tags real high')
bommie.near.children[0].geometry = high
bommie.near.children[0].geometry = bommie.lo[0]
assert.equal(bommie.near.children[0].geometry.attributes.debugLodLevel.getX(0), 1, 'retiring high returns to actual low colour')
for (const geometry of [...Object.values(meshes), ...chunks.map(c => c.geometry), ...bommie.geometries, high]) geometry.dispose()
material.dispose()
// The merged release's single-level sea fan keeps its authored sway and cut-out edges while the
// debug view supplies its diagnostic colour; exiting debug restores the original output exactly.
const loadedFan = new MeshStandardMaterial({ alphaTest: 0.4, side: DoubleSide })
const fanMaterial = applyCoralSway(loadedFan, { period: 7, bend: 0.06, flutter: 0.25 })
assert.ok(fanMaterial.isNodeMaterial, 'a loaded coral material becomes a node material')
assert.equal(fanMaterial.alphaTest, 0.4, 'the lattice keeps its alpha cut-out')
assert.equal(applyCoralSway(fanMaterial, { period: 7, bend: 0.06, flutter: 0.25 }), fanMaterial, 'a node material is changed in place')
const { positionNode, normalNode } = fanMaterial
const attributes = new Set()
const swayNodes = new Set()
positionNode.traverse(node => { swayNodes.add(node); if (node.isNode && node.getAttributeName) attributes.add(node.getAttributeName()) })
assert.ok(attributes.has('aSway') && attributes.has('aSwayFlex'), 'the sway reads its baked attributes')
assert.ok(swayNodes.has(SWAY_TIME), 'and runs on the shared clock')
assert.ok(positionNode.op === '+' && positionNode.aNode === positionLocal, 'it is added to where the coral stands')
assert.ok(normalNode?.isNode, 'both faces of a fan are lit alike')
const restoreFan = installLodDebug(fanMaterial, 4)
assert.ok(fanMaterial.outputNode?.isNode)
assert.equal(fanMaterial.positionNode, positionNode, 'debug colouring retains the sway')
restoreFan()
assert.equal(fanMaterial.outputNode, null)
assert.equal(fanMaterial.positionNode, positionNode)
fanMaterial.dispose()
loadedFan.dispose()
// Settings that three keeps behind accessors survive the change to a node material.
const glassy = toNodeMaterial(new MeshPhysicalMaterial({ alphaTest: 0.3, clearcoat: 0.6, transmission: 0.2, sheen: 0.4 }))
assert.ok(glassy.isMeshPhysicalNodeMaterial)
assert.deepEqual([glassy.alphaTest, glassy.clearcoat, glassy.transmission, glassy.sheen], [0.3, 0.6, 0.2, 0.4])
console.log('actual Landscape chunk/table/staghorn LOD tags: mixed draw merging, near low/high/low, far/min passed')
