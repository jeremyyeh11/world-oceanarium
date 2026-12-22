import assert from 'node:assert/strict'
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PerspectiveCamera, Raycaster, Vector3 } from 'three'
import { FishBatches, fishBatchStats } from '../src/components/fishBatches.js'
import { createFishMaterialPass } from '../src/components/fishMaterialPass.js'
import { dressFish, fishMaterialStats, retainFishMaterials } from '../src/components/fishMaterials.js'
import { SUN_DIRECTION } from '../src/utils/sun.js'

// Reference is the pre-cache Fish.jsx traversal, including repeated writes and proxy exclusion.
function referencePass(root, opacity) {
  root.traverse(child => {
    if (!child.isMesh || child.userData?.interactionProxy) return
    const apply = material => {
      if (!material) return
      const alphaBlend = material.userData.alphaBlend === true
      material.transparent = alphaBlend || opacity < 0.999
      material.opacity = opacity
      if ('depthWrite' in material) material.depthWrite = !alphaBlend && opacity >= 0.999
    }
    if (Array.isArray(child.material)) child.material.forEach(apply)
    else apply(child.material)
  })
}

function fixture() {
  const root = new Group()
  const nested = new Group()
  const opaque = new Mesh(undefined, new MeshStandardMaterial())
  const blendMaterial = new MeshStandardMaterial({ transparent: true })
  blendMaterial.userData.alphaBlend = true
  const blend = new Mesh(undefined, blendMaterial)
  const array = new Mesh(undefined, [new MeshBasicMaterial(), null, opaque.material])
  const proxy = new Mesh(undefined, new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }))
  proxy.userData.interactionProxy = true
  proxy.visible = false
  opaque.visible = false // traverse updates hidden meshes, too.
  nested.add(opaque, blend, array)
  root.add(nested, proxy, new Object3D())
  return { root, nested, opaque, blend, array, proxy }
}

function materialsOf(root) {
  const result = []
  root.traverse(child => {
    if (!child.isMesh) return
    for (const material of [].concat(child.material ?? [])) {
      if (material) result.push([material.transparent, material.opacity, material.depthWrite])
    }
  })
  return result
}

const actual = fixture()
const expected = fixture()
function recordWrites(root) {
  const log = []
  const seen = new Set()
  root.traverse(mesh => {
    if (!mesh.isMesh) return
    for (const material of [].concat(mesh.material ?? [])) {
      if (!material || seen.has(material)) continue
      const id = seen.size
      seen.add(material)
      for (const key of ['transparent', 'opacity', 'depthWrite']) {
        if (!(key in material)) continue
        let value = material[key]
        Object.defineProperty(material, key, {
          configurable: true,
          get() { return value },
          set(next) { log.push([id, key, next]); value = next },
        })
      }
    }
  })
  return log
}
const actualWrites = recordWrites(actual.root)
const expectedWrites = recordWrites(expected.root)
const pass = createFishMaterialPass()
for (const opacity of [1, 0.999, 0.998999, 0.5, 0, 1]) {
  actualWrites.length = 0
  expectedWrites.length = 0
  referencePass(expected.root, opacity)
  pass.update(actual.root, opacity)
  assert.deepEqual(actualWrites, expectedWrites, 'write count/order matches, including repeated shared materials')
  assert.deepEqual(materialsOf(actual.root), materialsOf(expected.root))
}
assert.equal(actual.proxy.material.opacity, 0, 'interaction proxies stay untouched')

// Material replacement and in-place array edits do not dispatch scene-graph events.
actual.opaque.material = new MeshStandardMaterial()
expected.opaque.material = new MeshStandardMaterial()
actual.array.material.push(new MeshStandardMaterial())
expected.array.material.push(new MeshStandardMaterial())
actual.array.material[0] = new MeshBasicMaterial()
expected.array.material[0] = new MeshBasicMaterial()
actual.proxy.userData.interactionProxy = false
expected.proxy.userData.interactionProxy = false
referencePass(expected.root, 0.4)
pass.update(actual.root, 0.4)
assert.deepEqual(materialsOf(actual.root), materialsOf(expected.root), 'live material references and flags stay current')

// Same inputs still reapply after another pass changes a property; no dirty-value shortcut.
actual.opaque.material.opacity = 0.123
pass.update(actual.root, 0.4)
assert.equal(actual.opaque.material.opacity, 0.4)

let traversals = 0
const originalTraverse = actual.root.traverse
actual.root.traverse = function (callback) { traversals += 1; originalTraverse.call(this, callback) }
for (let i = 0; i < 100; i += 1) pass.update(actual.root, 1)
assert.equal(traversals, 0, 'steady frames must not traverse the fish hierarchy')

// Suspense/model/LOD/debug replacements can change any depth of the tree.
const branch = new Group()
const addedMesh = new Mesh(undefined, new MeshStandardMaterial())
branch.add(new Group().add(addedMesh))
actual.nested.add(branch)
pass.update(actual.root, 0.6)
assert.equal(traversals, 1, 'nested child addition refreshes the target cache once')
assert.equal(addedMesh.material.opacity, 0.6)
actual.nested.remove(branch)
addedMesh.material.opacity = 0.321
pass.update(actual.root, 1)
assert.equal(traversals, 2, 'nested child removal refreshes the target cache once')
assert.equal(addedMesh.material.opacity, 0.321, 'detached subtrees receive no writes')
assert.equal(branch.hasEventListener('childadded', pass.invalidate), false, 'detached listeners are removed')

const replacement = new Group().add(new Mesh(undefined, new MeshStandardMaterial()))
pass.update(replacement, 0.2)
assert.equal(replacement.children[0].material.opacity, 0.2, 'root replacement is supported')
assert.equal(actual.nested.hasEventListener('childadded', pass.invalidate), false, 'old root listeners are removed')
pass.dispose()
assert.equal(replacement.hasEventListener('childadded', pass.invalidate), false, 'unmount removes listeners')
pass.update(replacement, 0.7)
assert.equal(replacement.children[0].material.opacity, 0.7, 'effect cleanup/restart can reuse the cache')
pass.update(null, 1)
assert.equal(replacement.hasEventListener('childadded', pass.invalidate), false, 'null root releases references')
pass.dispose()

// Fish of one species share their materials and fade one by one.
const body = new BoxGeometry(2, 1, 1)
const fin = new BoxGeometry(0.1, 0.1, 0.1)
const skin = new MeshStandardMaterial({ roughness: 0.6 })
const model = { path: '/models/fish/test/test.glb', scale: 1 }
const swimmer = () => {
  const root = new Group().add(new Mesh(body, skin), new Mesh(fin, skin))
  return { root, body: root.children[0], fin: root.children[1], pass: createFishMaterialPass() }
}
const leaveTank = retainFishMaterials()
const school = Array.from({ length: 5 }, swimmer)
for (const fish of school) fish.dressed = dressFish(fish.root, model)
const [first, second] = school
const shared = first.body.material
assert.ok(shared.isNodeMaterial && shared !== skin, 'the model keeps its own material')
assert.ok(school.every(fish => fish.body.material === shared && fish.fin.material === shared), 'one material for the species')
assert.equal(fishMaterialStats().materials, 1)
assert.equal(first.body.castShadow, true)
assert.equal(first.fin.castShadow, false, 'a part smaller than the shadow map can show throws no shadow')

first.pass.update(first.root, 0.4)
second.pass.update(second.root, 1)
assert.notEqual(first.body.material, shared, 'a fading fish takes the see-through copy')
assert.equal(first.body.material.transparent, true)
assert.equal(first.body.castShadow, false)
assert.equal(first.dressed.look.opacity, 0.4)
assert.equal(second.body.material, shared, 'and the others do not fade with it')
assert.equal(second.dressed.look.opacity, 1)
first.pass.update(first.root, 1)
assert.equal(first.body.material, shared, 'back to the shared material once it is solid')

// A school is drawn in one go, except for whoever needs a shader of its own.
const schools = new FishBatches()
const camera = new PerspectiveCamera(60, 1, 0.1, 100)
camera.position.z = 20
const drawFrame = () => { schools.camera = camera; schools.stale = true; schools.updateMatrixWorld(true) }
school.forEach((fish, i) => { fish.root.position.x = i; fish.root.updateMatrixWorld(true) })
drawFrame()
assert.deepEqual(fishBatchStats(), { batches: 2, batched: 10 })
const bodies = schools.children.find(mesh => mesh.castShadow)
assert.equal(bodies.geometry.instanceCount, 5)
assert.equal(first.body.layers.mask, 0, 'its fish are not drawn a second time')
const tap = new Raycaster(new Vector3(-0.95, 0, 20), new Vector3(0, 0, -1))
assert.equal(tap.intersectObject(first.root, true)[0]?.object, first.body, 'and can still be tapped')
assert.deepEqual([...bodies.geometry.attributes.fishRowX.data.array.slice(0, 4)], [1, 0, 0, 1], 'an instance stands where its fish does')
school[4].root.position.x = 500
school[4].root.updateMatrixWorld(true)
drawFrame()
assert.equal(bodies.geometry.instanceCount, 4, 'a fish far out of view is left out')
// The sun's shadow map is drawn from the same instances. Up the sunbeam from what the camera looks
// at, a fish is out of the picture but its shadow is not; as far the other way, neither shows.
const fins = schools.children.find(mesh => !mesh.castShadow)
school[4].root.position.copy(SUN_DIRECTION).multiplyScalar(30)
school[4].root.updateMatrixWorld(true)
drawFrame()
assert.equal(bodies.geometry.instanceCount, 5, 'a fish whose shadow falls into the picture is kept')
assert.equal(fins.geometry.instanceCount, 4, 'its fins, which throw none, are not')
school[4].root.position.set(0, -40, 0)
school[4].root.updateMatrixWorld(true)
drawFrame()
assert.equal(bodies.geometry.instanceCount, 4, 'a fish whose shadow falls away from the picture is left out')
first.pass.update(first.root, 0.4)
assert.equal(first.body.layers.mask, 1, 'a fading fish draws itself')
drawFrame()
assert.equal(bodies.geometry.instanceCount, 3)
second.pass.update(second.root, 0.4)
drawFrame()
assert.ok(schools.children.includes(bodies), 'a batch that is up stays, with its shaders, however few are left')
assert.equal(bodies.geometry.instanceCount, 2)
assert.equal(school[3].body.layers.mask, 0)
first.pass.update(first.root, 1)
second.pass.update(second.root, 1)
drawFrame()
assert.ok(schools.children.includes(bodies), 'and takes the others back')
assert.equal(bodies.geometry.instanceCount, 4)
for (const fish of school) fish.pass.update(fish.root, 0.4)
drawFrame()
assert.ok(schools.children.includes(bodies) && !bodies.visible, 'an empty one is only hidden')
let dropped = 0
bodies.geometry.addEventListener('dispose', () => { dropped += 1 })
for (const fish of school.slice(0, 3)) fish.pass.update(fish.root, 1)
drawFrame()
assert.ok(schools.children.includes(bodies) && bodies.visible, 'for the next of its fish')
assert.equal(bodies.geometry.instanceCount, 3)
schools.dispose()
assert.equal(dropped, 1, 'it goes with its tank')
drawFrame()
assert.equal(schools.children.length, 0, 'and too few are not worth starting one')
assert.equal(first.body.layers.mask, 1)

// Leaving: the model's material comes back, and nothing outlives the tank.
let disposed = 0
let forgotten = 0
shared.addEventListener('dispose', () => { disposed += 1 })
for (const fish of school) fish.body.addEventListener('dispose', () => { forgotten += 1 })
for (const fish of school) fish.dressed.release()
assert.ok(school.every(fish => fish.body.material === skin && !fish.body.userData.fishEntries))
assert.equal(disposed, 0, 'kept while the tank is up, for a species that comes back')
const returning = swimmer()
returning.dressed = dressFish(returning.root, model)
assert.equal(returning.body.material, shared, 'a returning fish finds its material built')
returning.dressed.release()
leaveTank()
assert.equal(disposed, 1)
assert.ok(forgotten >= 5, 'the renderer is told that every fish is gone')
assert.deepEqual(fishMaterialStats(), { sources: 0, materials: 0, users: 0 })

console.log('fish material pass equivalence, shared materials, schools and cache lifecycle tests passed')
