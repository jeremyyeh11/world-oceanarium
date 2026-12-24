import assert from 'node:assert/strict'
import { Box3, BoxGeometry, BufferAttribute, HemisphereLight, Mesh, PerspectiveCamera, Scene } from 'three'
import { LightsNode, MeshStandardNodeMaterial, WebGLBackend, WebGPUBackend } from 'three/webgpu'
import { context, normalViewGeometry, vec4 } from 'three/tsl'
import * as rig from '../src/components/fishMotionRig.js'
import { createFishMotion } from '../src/utils/fishMotionNodes.js'

// The vertex shader each backend would compile for a mesh, built without a GPU: three's node
// builder only asks its renderer for settings.
function vertexShader(Backend, mesh) {
  const backend = new Backend({ canvas: {} })
  const nothing = () => null
  const renderer = {
    backend,
    contextNode: context({}),
    currentSamples: 0,
    debug: { diagnostics: { keywords: false } },
    depth: true,
    getMRT: nothing,
    getOutputRenderTarget: nothing,
    getRenderTarget: nothing,
    hasCompatibility: () => true,
    hasFeature: () => false,
    library: { fromMaterial: material => material },
    lighting: {},
    shadowMap: {},
  }
  backend.renderer = renderer
  const builder = backend.createNodeBuilder(mesh, renderer)
  Object.assign(builder, {
    scene: new Scene(), material: mesh.material, camera: new PerspectiveCamera(),
    lightsNode: new LightsNode().setLights([new HemisphereLight()]),
    environmentNode: null, fogNode: null, clippingContext: null,
  })
  builder.context.material = mesh.material
  builder.build()
  return { source: builder.vertexShader, updates: builder.updateNodes }
}

function paintedBox() {
  const geometry = new BoxGeometry(2, 1, 3, 4, 2, 4)
  const { count } = geometry.attributes.position
  const paint = new Float32Array(count * 4)
  for (let index = 0; index < count; index += 1) paint.set([(index % 5) / 4, (index % 3) / 2, (index % 7) / 6, 1], index * 4)
  geometry.setAttribute('color_1', new BufferAttribute(paint, 4))
  return geometry
}

const CONFIGS = [
  [{ type: 'caudal-vertex' }, ['hug']],
  [{ type: 'caudal-vertex', sourceAxis: 'x', lateralAxis: 'z', tailAtMaxZ: true }, ['hug']],
  [{ type: 'mola-mask-vertex' }, []],
  [{ type: 'mola-mask-vertex', forwardAxis: '-z', upAxis: 'y', finWaveTravel: 6, caudalBurstAmplitude: 0.1 }, []],
  [{ type: 'disc-wave-vertex' }, []],
  [{ type: 'foil-flap-vertex' }, ['glide']],
]

const keys = new Set()
for (const [config, extras] of CONFIGS) {
  const geometry = paintedBox()
  const motion = createFishMotion(config, geometry, rig)
  assert.equal(createFishMotion(config, geometry, rig), motion, 'one motion per model, so its fish share a material')
  assert.ok(!keys.has(motion.key), 'a key stands for one set of nodes')
  keys.add(motion.key)

  const names = ['phase', 'speed', 'turn', 'burst', ...extras]
  const values = motion.createValues()
  assert.deepEqual(Object.keys(values), names)
  for (const [name, entry] of Object.entries(motion.uniforms)) assert.notEqual(entry.value, undefined, `${config.type} ${name}`)
  for (const name of names) assert.equal(motion.uniforms[name].value, 0)
  assert.notEqual(motion.createValues().phase, values.phase, 'each fish has its own values')

  const material = new MeshStandardNodeMaterial()
  material.positionNode = motion.positionNode
  material.fragmentNode = vec4(normalViewGeometry, 1)
  const fish = new Mesh(geometry, material)
  for (const Backend of [WebGPUBackend, WebGLBackend]) {
    const { source, updates } = vertexShader(Backend, fish)
    // r188 can drop the steps of a normal turned in the vertex position (see fishMotionNodes.js),
    // leaving every fish lit as if it never moved. A turned normal reads the beat (sin or cos).
    const code = source.slice(source.lastIndexOf('main('))
    const start = code.indexOf('normalLocal = normal;')
    const turned = code.indexOf('normalLocal = ', start + 1)
    assert.ok(start >= 0 && turned > start, `${config.type}: the normal is turned`)
    assert.match(code.slice(start, turned), config.type === 'disc-wave-vertex' ? /fract\(/ : /sin\(/, `${config.type}: the normal follows the beat`)
    assert.match(code.slice(turned), /positionLocal = /, `${config.type}: the position is moved`)

    // What every draw does before uploading: the values must be those of the fish being drawn.
    const other = new Mesh(geometry, material)
    fish.userData.fishMotion = values
    other.userData.fishMotion = motion.createValues()
    names.forEach((name, index) => {
      values[name].value = index + 1
      other.userData.fishMotion[name].value = -index - 1
    })
    const read = (object) => {
      const seen = []
      for (const node of updates) {
        if (node.updateType !== 'object' || !node.isUniformNode) continue
        // Only the fish's own nodes: three's read the camera and matrices.
        if (!node.value?.isVector4 && typeof node.value !== 'number') continue
        node.update({ object })
        if (node.value.isVector4) seen.unshift(...node.value.toArray())
        else seen.push(node.value)
      }
      return seen
    }
    assert.deepEqual(read(fish), names.map((_, index) => index + 1))
    assert.deepEqual(read(other), names.map((_, index) => -index - 1))
    assert.deepEqual(read(fish), names.map((_, index) => index + 1))
    // A lone specimen with no values of its own takes the motion's.
    motion.uniforms.phase.value = 7
    assert.equal(read(new Mesh(geometry, material))[0], 7)
    motion.uniforms.phase.value = 0
  }
}

// An unpainted part (an eye) builds and just stays still.
const unpainted = new Mesh(new BoxGeometry(), new MeshStandardNodeMaterial())
unpainted.material.positionNode = createFishMotion({ type: 'foil-flap-vertex' }, unpainted.geometry, rig).positionNode
assert.doesNotMatch(vertexShader(WebGPUBackend, unpainted).source, /color_1/)

// Species constants keep Fish.jsx's names and defaults, and read the model's bounds.
const geometry = paintedBox()
const caudal = createFishMotion({ type: 'caudal-vertex', amplitude: 0.3 }, geometry, rig).uniforms
const bounds = new Box3().setFromBufferAttribute(geometry.attributes.position)
assert.equal(caudal.amplitude.value, 0.3)
assert.equal(caudal.waveTravel.value, 5.2)
assert.equal(caudal.minSource.value, bounds.min.z)
assert.equal(caudal.maxSource.value, bounds.max.z)

assert.equal(createFishMotion(null, geometry, rig), null)
assert.equal(createFishMotion({ type: 'bell-pulse' }, geometry, rig), null)
assert.equal(createFishMotion({ type: 'caudal-vertex' }, null, rig), null)

console.log('fish motion nodes: ok')
