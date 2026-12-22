import * as THREE from 'three'

// What the swimming motions (src/utils/fishMotionNodes.js) read from a model: its axes and bounds,
// where its painted fins meet the body, and which of its meshes swim. Plain geometry work with no
// shader in it, read once per model and cached.

const MOLA_FRAME_AXES = {
  x: [1, 0, 0], '-x': [-1, 0, 0],
  y: [0, 1, 0], '-y': [0, -1, 0],
  z: [0, 0, 1], '-z': [0, 0, -1],
}

// mola-mask-vertex works in the Mola's raw frame: +X forward, +Y lateral, +Z down (its dorsal
// fin sits at -Z). Another asset names its own forward and up axes and is rotated into that
// frame and back; the Mola's defaults give the identity.
export function molaMaskFrame(config) {
  const forward = new THREE.Vector3(...(MOLA_FRAME_AXES[config?.forwardAxis] ?? MOLA_FRAME_AXES.x))
  const down = new THREE.Vector3(...(MOLA_FRAME_AXES[config?.upAxis] ?? MOLA_FRAME_AXES['-z'])).negate()
  const lateral = new THREE.Vector3().crossVectors(down, forward)
  const frame = new THREE.Matrix3().set(
    forward.x, forward.y, forward.z,
    lateral.x, lateral.y, lateral.z,
    down.x, down.y, down.z,
  )
  return { frame, inverse: frame.clone().transpose() }
}

const molaFinBaseCache = new WeakMap()
// Body-height bins along the forward axis for finding where a fin meets the body.
const MOLA_FIN_ROOT_BINS = 40

// Where each rippling fin is and where it meets the body, read once per model from its paint.
// - Span: the fin's front and back along the forward axis; the ripple's phase lag runs across it.
// - Root: a `molaFinRoot` attribute giving every fin vertex the height (in the Mola frame) of
//   the body surface under it, the top of the body for the dorsal and the bottom for the anal.
//   Each vertex turns about its own root, so a fin base that slopes or curves stays attached.
//   A single root line per fin sat above the lower rows where the base curved, and those rows
//   swung the wrong way, folding the fin over (triggerfish, 2026-10-14).
export function molaFinBases(geometry, frame) {
  const cached = molaFinBaseCache.get(geometry)
  if (cached) return cached
  const color = geometry.getAttribute('color_1')
  const position = geometry.getAttribute('position')
  const result = { dorsal: new THREE.Vector2(), anal: new THREE.Vector2() }
  if (color && position) {
    const count = position.count
    const points = new Float32Array(count * 3)
    const kind = new Int8Array(count)
    const point = new THREE.Vector3()
    let minX = Infinity
    let maxX = -Infinity
    for (let index = 0; index < count; index += 1) {
      point.fromBufferAttribute(position, index).applyMatrix3(frame)
      points.set([point.x, point.y, point.z], index * 3)
      minX = Math.min(minX, point.x)
      maxX = Math.max(maxX, point.x)
      const r = color.getX(index)
      const g = color.getY(index)
      const grey = Math.min(r, g, color.getZ(index))
      if (r - grey > 0.02 || g - grey > 0.02) kind[index] = r - grey > g - grey ? 1 : 2
    }
    // The body's top (lowest z, the frame points down) and bottom per bin, from unpainted vertices.
    const binSpan = Math.max(0.00001, maxX - minX)
    const binOf = x => Math.min(MOLA_FIN_ROOT_BINS - 1, Math.max(0, Math.floor((x - minX) / binSpan * MOLA_FIN_ROOT_BINS)))
    const top = new Array(MOLA_FIN_ROOT_BINS).fill(null)
    const bottom = new Array(MOLA_FIN_ROOT_BINS).fill(null)
    for (let index = 0; index < count; index += 1) {
      if (kind[index] !== 0) continue
      const bin = binOf(points[index * 3])
      const z = points[index * 3 + 2]
      top[bin] = top[bin] === null ? z : Math.min(top[bin], z)
      bottom[bin] = bottom[bin] === null ? z : Math.max(bottom[bin], z)
    }
    const fill = values => values.map((value, bin) => {
      if (value !== null) return value
      for (let step = 1; step < MOLA_FIN_ROOT_BINS; step += 1) {
        if (values[bin - step] != null) return values[bin - step]
        if (values[bin + step] != null) return values[bin + step]
      }
      return 0
    })
    const topFilled = fill(top)
    const bottomFilled = fill(bottom)
    const surfaceAt = (values, x) => {
      const f = (x - minX) / binSpan * MOLA_FIN_ROOT_BINS - 0.5
      const bin = THREE.MathUtils.clamp(Math.floor(f), 0, MOLA_FIN_ROOT_BINS - 1)
      const next = Math.min(MOLA_FIN_ROOT_BINS - 1, bin + 1)
      return THREE.MathUtils.lerp(values[bin], values[next], THREE.MathUtils.clamp(f - bin, 0, 1))
    }
    const roots = new Float32Array(count)
    const spans = { 1: [-Infinity, Infinity], 2: [-Infinity, Infinity] }
    for (let index = 0; index < count; index += 1) {
      const fin = kind[index]
      if (fin === 0) continue
      const x = points[index * 3]
      const z = points[index * 3 + 2]
      spans[fin][0] = Math.max(spans[fin][0], x)
      spans[fin][1] = Math.min(spans[fin][1], x)
      // Never above the vertex itself: a vertex at its root just stays put rather than swinging
      // the wrong way.
      roots[index] = fin === 1 ? Math.max(surfaceAt(topFilled, x), z) : Math.min(surfaceAt(bottomFilled, x), z)
    }
    geometry.setAttribute('molaFinRoot', new THREE.BufferAttribute(roots, 1))
    if (Number.isFinite(spans[1][0])) result.dorsal.set(spans[1][0], spans[1][1])
    if (Number.isFinite(spans[2][0])) result.anal.set(spans[2][0], spans[2][1])
  }
  molaFinBaseCache.set(geometry, result)
  return result
}

const discWaveSpanCache = new WeakMap()

// disc-wave-vertex's wing span, read once per model from its paint: from where the span weight
// (COLOR_1 R) starts rising off the body to the wingtip, in |x|. The shader's normals take the
// weight's slope across the span from it.
export function discWaveSpan(geometry) {
  const cached = discWaveSpanCache.get(geometry)
  if (cached) return cached
  const color = geometry.getAttribute('color_1')
  const position = geometry.getAttribute('position')
  let start = Infinity
  let end = 0
  if (color && position) {
    for (let index = 0; index < position.count; index += 1) {
      const x = Math.abs(position.getX(index))
      end = Math.max(end, x)
      if (color.getX(index) > 0.02) start = Math.min(start, x)
    }
  }
  const span = new THREE.Vector2(Number.isFinite(start) ? start : 0, Math.max(end, 0.0001))
  discWaveSpanCache.set(geometry, span)
  return span
}

const foilFlapRigCache = new WeakMap()

// foil-flap-vertex's pivots, read once per model from its paint (right side, x > 0; the shader
// mirrors the left): the shoulder is the middle of the fore-flipper's root ring, where its twist
// weight (G) has barely started, and the span axis runs from there to the middle of its tip,
// where G is nearly 1. The hip is the middle of the hind flipper's root ring (B). Config
// `foreRoot`, `foreSpanAxis` and `hindRoot` override.
export function foilFlapRig(geometry, config) {
  const cached = foilFlapRigCache.get(geometry)
  if (cached) return cached
  const color = geometry.getAttribute('color_1')
  const position = geometry.getAttribute('position')
  const sums = { root: [new THREE.Vector3(), 0], tip: [new THREE.Vector3(), 0], hip: [new THREE.Vector3(), 0] }
  const point = new THREE.Vector3()
  if (color && position) {
    for (let index = 0; index < position.count; index += 1) {
      point.fromBufferAttribute(position, index)
      if (point.x <= 0) continue
      const g = color.getY(index)
      const b = color.getZ(index)
      const add = key => { sums[key][0].add(point); sums[key][1] += 1 }
      if (g > 0 && g < 0.1) add('root')
      if (g > 0.9) add('tip')
      if (b > 0 && b < 0.15) add('hip')
    }
  }
  const mean = ([sum, count]) => (count > 0 ? sum.clone().divideScalar(count) : new THREE.Vector3())
  const foreRoot = config?.foreRoot ? new THREE.Vector3(...config.foreRoot) : mean(sums.root)
  const foreSpan = config?.foreSpanAxis
    ? new THREE.Vector3(...config.foreSpanAxis)
    : mean(sums.tip).sub(foreRoot)
  if (foreSpan.lengthSq() < 1e-8) foreSpan.set(1, 0, 0)
  const rig = {
    foreRoot,
    foreSpan: foreSpan.normalize(),
    hindRoot: config?.hindRoot ? new THREE.Vector3(...config.hindRoot) : mean(sums.hip),
  }
  foilFlapRigCache.set(geometry, rig)
  return rig
}

export function proceduralAxisIndex(axis, fallback) {
  if (axis === 'x') return 0
  if (axis === 'y') return 1
  if (axis === 'z') return 2
  return fallback
}

export function proceduralAxisMin(bounds, axisIndex) {
  if (axisIndex === 0) return bounds.min.x
  if (axisIndex === 1) return bounds.min.y
  return bounds.min.z
}

export function proceduralAxisMax(bounds, axisIndex) {
  if (axisIndex === 0) return bounds.max.x
  if (axisIndex === 1) return bounds.max.y
  return bounds.max.z
}

export function shouldProcedurallyDeformMesh(mesh, proceduralAnimation) {
  if (!['caudal-vertex', 'mola-mask-vertex', 'disc-wave-vertex', 'foil-flap-vertex'].includes(proceduralAnimation?.type)) return false
  const name = mesh.name?.toLowerCase() ?? ''
  if (isProceduralBodyFollower(mesh, proceduralAnimation)) return true
  if (proceduralAnimation.bodyMeshNames?.some(bodyName => name === bodyName.toLowerCase())) return true
  if (proceduralAnimation.bodyMeshPatterns?.some(pattern => name.includes(pattern.toLowerCase()))) return true
  if (/pectoral|pelvic|fin|flipper|eye|jaw|mouth/.test(name)) return false
  return true
}

// A part listed in `followBodyMeshNames` shares the body's frame (a material split such as the
// mako's teeth or a remora's suction disc) and deforms over the body's bounds, so it moves
// exactly with the body under it. Over its own bounds it would wave as if it were a whole fish.
function isProceduralBodyFollower(mesh, proceduralAnimation) {
  const name = mesh.name?.toLowerCase() ?? ''
  return Boolean(proceduralAnimation?.followBodyMeshNames?.some(followName => name === followName.toLowerCase()))
}

export function findProceduralBodyMesh(root, proceduralAnimation) {
  const bodyNames = (proceduralAnimation?.bodyMeshNames ?? []).map(name => name.toLowerCase())
  if (bodyNames.length === 0) return null
  let body = null
  root.traverse(child => {
    if (!body && child.isMesh && bodyNames.includes(child.name?.toLowerCase() ?? '')) body = child
  })
  return body
}

// The geometry whose bounds parameterise a mesh's wave: its own, or the body's for a follower.
export function proceduralBoundsGeometry(root, mesh, proceduralAnimation) {
  const source = isProceduralBodyFollower(mesh, proceduralAnimation)
    ? (findProceduralBodyMesh(root, proceduralAnimation) ?? mesh)
    : mesh
  source.geometry.computeBoundingBox()
  return source.geometry
}
