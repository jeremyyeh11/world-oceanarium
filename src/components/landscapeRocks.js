import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { landscapePieces, rubblePieces, seededRandom } from '../data/landscapes'
import { coralRockOf } from './coralPlacement'
import { tagLodGeometry } from '../utils/lodDebug'

// A landscape's rocks as geometry, kitbashed from its kit of modelled rocks: drawn by
// Landscape.jsx, and built the same way by the coral bake (solveCorals.js).

const scratchA = new THREE.Vector3()
const scratchB = new THREE.Vector3()
const scratchC = new THREE.Vector3()

// Base orientations a rock can be laid in before its spin: upright, on either side, or upside
// down. Tall kinds stay upright so cliffs and bommies keep their silhouette.
const LAYS = [[0, 0, 0], [Math.PI / 2, 0, 0], [-Math.PI / 2, 0, 0], [0, 0, Math.PI / 2], [0, 0, -Math.PI / 2], [Math.PI, 0, 0]]
const UPRIGHT_KINDS = new Set(['cliff', 'bommie'])
const FIT_CANDIDATES = 8
const UP = new THREE.Vector3(0, 1, 0)

// Size of a rock's bounds once rotated.
function rotatedSize(geometry, quaternion) {
  const position = geometry.attributes.position
  const min = new THREE.Vector3(Infinity, Infinity, Infinity)
  const max = new THREE.Vector3(-Infinity, -Infinity, -Infinity)
  for (let i = 0; i < position.count; i++) {
    scratchA.fromBufferAttribute(position, i).applyQuaternion(quaternion)
    min.min(scratchA)
    max.max(scratchA)
  }
  return max.sub(min)
}

// How unevenly a rock of this size has to stretch to fill a piece's box (1 = uniform).
function stretchOf(size, piece) {
  const scales = [piece.width / size.x, piece.height / size.y, piece.depth / size.z]
  return Math.max(...scales) / Math.min(...scales)
}

// Seeded per-piece choices: which kit rock, how it is laid, spun and tilted before it is
// fitted to its box, and where its texture starts. Several rock-and-orientation candidates
// are tried and the one needing the least uneven stretch wins, so a tall slot gets a tall
// rock and a low mound gets a rock laid on its side rather than a squashed spire.
function pieceLook(kit, piece, rocks) {
  const rand = seededRandom((piece.seed * 2654435761) >>> 0)
  const variants = kit.variants[piece.kind] ?? kit.variants.boulder
  const uvOffset = [rand(), rand()]
  if (piece.kind === 'rubble') {
    const rotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(rand() * Math.PI * 2, rand() * Math.PI * 2, rand() * Math.PI * 2))
    return { rock: variants[Math.floor(rand() * variants.length)], rotation, uvOffset }
  }
  const tilt = kit.tilt[piece.kind] ?? 0.2
  let best = null
  for (let c = 0; c < FIT_CANDIDATES; c++) {
    const rock = variants[Math.floor(rand() * variants.length)]
    const lay = UPRIGHT_KINDS.has(piece.kind) ? LAYS[0] : LAYS[Math.floor(rand() * LAYS.length)]
    const rotation = new THREE.Quaternion().setFromAxisAngle(UP, rand() * Math.PI * 2)
      .multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler((rand() * 2 - 1) * tilt, 0, (rand() * 2 - 1) * tilt)))
      .multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...lay)))
    const stretch = stretchOf(rotatedSize(rocks[`rock${rock}_lo`], rotation), piece)
    if (!best || stretch < best.stretch) best = { rock, rotation, stretch }
  }
  return { ...best, uvOffset }
}

// Fits a kit rock to a piece: rotate it, squeeze its bounds into the piece's box with the base
// at 0, then yaw and place it. No axis stretches more than maxStretch times another: the
// longer axes are shrunk instead, so a piece only ever gets smaller than its box and its
// clearance from the swim volume holds.
function placeRock(source, piece, rotation, maxStretch) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', source.attributes.position.clone())
  geometry.setAttribute('normal', source.attributes.normal.clone())
  geometry.setIndex(source.index.clone())
  geometry.applyQuaternion(rotation)
  geometry.computeBoundingBox()
  const box = geometry.boundingBox
  const size = box.getSize(new THREE.Vector3())
  const center = box.getCenter(new THREE.Vector3())
  const scales = [piece.width / size.x, piece.height / size.y, piece.depth / size.z]
  const cap = Math.min(...scales) * maxStretch
  geometry.translate(-center.x, -box.min.y, -center.z)
  geometry.scale(...scales.map(scale => Math.min(scale, cap)))
  geometry.rotateY(piece.yaw)
  geometry.translate(piece.x, piece.y, piece.z)
  return geometry
}

// Cube-projects UVs in world space, after the rock has been stretched, so the texture keeps
// one size on every rock (Blender's Cube Projection). Each triangle maps along the axis its
// face points most along; a vertex shared by triangles on different axes is split, so each
// projection keeps its own UV. Signs follow the face direction so the normal map's bumps
// stay the right way round on opposite faces.
function projectUVs(geometry, tile, [offsetU, offsetV]) {
  const position = geometry.attributes.position
  const normal = geometry.attributes.normal
  const index = geometry.index.array
  const remap = new Map()
  const positions = []
  const normals = []
  const uvs = []
  const indices = new Uint32Array(index.length)
  for (let t = 0; t < index.length; t += 3) {
    scratchA.fromBufferAttribute(position, index[t])
    scratchB.fromBufferAttribute(position, index[t + 1]).sub(scratchA)
    scratchC.fromBufferAttribute(position, index[t + 2]).sub(scratchA)
    scratchB.cross(scratchC)
    const ax = Math.abs(scratchB.x)
    const ay = Math.abs(scratchB.y)
    const az = Math.abs(scratchB.z)
    const axis = ax >= ay && ax >= az ? 0 : ay >= az ? 1 : 2
    const sign = Math.sign(axis === 0 ? scratchB.x : axis === 1 ? scratchB.y : scratchB.z) || 1
    for (let k = 0; k < 3; k++) {
      const vertex = index[t + k]
      const key = vertex * 6 + axis * 2 + (sign > 0 ? 1 : 0)
      let mapped = remap.get(key)
      if (mapped === undefined) {
        mapped = positions.length / 3
        remap.set(key, mapped)
        const x = position.getX(vertex)
        const y = position.getY(vertex)
        const z = position.getZ(vertex)
        positions.push(x, y, z)
        normals.push(normal.getX(vertex), normal.getY(vertex), normal.getZ(vertex))
        const [u, v] = axis === 0 ? [-sign * z, y] : axis === 1 ? [x, -sign * z] : [sign * x, y]
        uvs.push(u / tile + offsetU, v / tile + offsetV)
      }
      indices[t + k] = mapped
    }
  }
  const projected = new THREE.BufferGeometry()
  projected.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  projected.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  projected.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  projected.setIndex(new THREE.BufferAttribute(indices, 1))
  return projected
}

// Whether a piece's box reaches into the landscape's reef reach (see reefSites.js).
function inReefReach(reach, piece) {
  if (!reach || piece.kind === 'rubble') return false
  const r = Math.max(piece.width, piece.depth) / 2
  return piece.x + r > reach.xMin && piece.x - r < reach.xMax
    && piece.z + r > reach.zMin && piece.z - r < reach.zMax
    && piece.y + piece.height > reach.yMin && piece.y < reach.yMax
}

// `coralHosts` also keeps the rocks corals can grow on, whole and grouped by rock (the coral bake).
export function makeLandscapeChunks(landscape, rocks, options) {
  const steps = landscapeChunkSteps(landscape, rocks, options)
  let step = steps.next()
  while (!step.done) step = steps.next()
  return step.value
}

// The same a few milliseconds at a time: yields after each rock and each merge.
export function* landscapeChunkSteps(landscape, rocks, { coralHosts = false } = {}) {
  const { kit } = landscape
  const camera = new THREE.Vector3(landscape.view?.x ?? 0, landscape.view?.y ?? -3.35, landscape.view?.z ?? 10)
  const pieces = [...landscapePieces(landscape), ...(landscape.rubble ? rubblePieces(landscape) : [])]
  const chunks = new Map()
  // The placed rocks reef fish can reach, kept whole (not merged) for their raycasts.
  const reefSurfaces = []
  // The placed rocks table corals can grow on, grouped by rock (coralRockOf) and kept whole too.
  const bySeed = coralHosts ? new Map(pieces.map(piece => [piece.seed, piece])) : null
  const coralRocks = new Map()
  // How far each placed rock's real top sits below its box top (rocks shrink to fit their
  // box), so a stacked tier can be dropped onto the rock it rests on.
  const topShortfall = new Map()
  // Where each rock stands, for the haze over it (sceneryMaterials.js makeDrawnRock): a little above
  // its middle, or a tall pillar would be as dark as the sea bed. A stack's tiers stand over the lowest one's.
  const stands = new Map()
  for (const piece of pieces) {
    const look = pieceLook(kit, piece, rocks)
    const near = camera.distanceTo(scratchA.set(piece.x, piece.y + piece.height / 2, piece.z)) < kit.hiDetailDistance
    const lod = piece.kind === 'rubble' ? 'rubble' : near ? 'hi' : 'lo'
    const source = rocks[`rock${look.rock}_${lod}`] ?? rocks[`rock${look.rock}_lo`]
    const placed = placeRock(source, piece, look.rotation, piece.kind === 'rubble' ? Infinity : kit.maxStretch[piece.kind] ?? 2)
    const drop = topShortfall.get(piece.restsOn) ?? 0
    if (drop > 0) placed.translate(0, -drop, 0)
    placed.computeBoundingBox()
    topShortfall.set(piece.seed, piece.top - placed.boundingBox.max.y)
    const projected = tagLodGeometry(projectUVs(placed, kit.textureTileWU, look.uvOffset), source === rocks[`rock${look.rock}_hi`] ? 0 : source === rocks[`rock${look.rock}_rubble`] ? 2 : 1)
    const at = placed.boundingBox.getCenter(new THREE.Vector3())
    at.y += (placed.boundingBox.max.y - at.y) / 4
    const below = stands.get(piece.restsOn)
    if (below) at.set(below.x, at.y, below.z)
    stands.set(piece.seed, at)
    const { count } = projected.attributes.position
    projected.setAttribute('standsAt', new THREE.BufferAttribute(new Float32Array(count * 3).map((_, i) => at.getComponent(i % 3)), 3))
    const reachable = inReefReach(landscape.reefReach, piece)
    if (reachable) reefSurfaces.push(placed)
    const rock = bySeed && piece.kind !== 'rubble' ? coralRockOf(piece, bySeed) : null
    if (rock !== null) {
      if (!coralRocks.has(rock)) coralRocks.set(rock, [])
      coralRocks.get(rock).push(placed)
    }
    if (!reachable && rock === null) placed.dispose()
    const key = `${Math.floor(piece.x / kit.chunkWU)}:${Math.floor(piece.z / kit.chunkWU)}`
    if (!chunks.has(key)) chunks.set(key, [])
    chunks.get(key).push(projected)
    yield
  }
  const merged = []
  for (const [key, parts] of chunks) {
    const geometry = mergeGeometries(parts)
    parts.forEach(part => part.dispose())
    geometry.computeBoundingSphere()
    merged.push({ key, geometry })
    yield
  }
  return { chunks: merged, reefSurfaces, coralRocks }
}
