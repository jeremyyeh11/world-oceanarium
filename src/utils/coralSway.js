import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import {
  attribute, cameraViewMatrix, faceDirection, materialNormal, positionLocal, renderGroup, select, uniform, uv, vec2, vec3, vec4,
} from 'three/tsl'
import { toNodeMaterial } from './nodeMaterial.js'
import { SUN_DIRECTION } from './sun.js'

// Soft corals swaying in the surge (docs/procedural/coral-sway.md): a sea fan rocks back and forth
// across the current, its holdfast still and its rim swinging furthest, with a smaller, faster
// flutter that grows toward the rim. All of it is a vertex offset in the material (TSL), from
// two attributes baked into the geometry when it is placed (addSwayAttributes), so merged meshes
// sway too and the CPU does nothing per frame but advance one shared clock.
//
//   aSwayFlex  0 at the holdfast to 1 at the farthest point of the colony from it
//   aSway      xyz: the way the colony swings (the current's direction) times its rim's swing,
//              in the geometry's units; w: its phase, so neighbours do not move in step
//
// The offset is aSway.xyz × flex² × (sin(t) + flutter × flex × sin(2.7 t + 4 flex)): flex²
// keeps the stem near the holdfast nearly still, the way a fan's trunk is stiff and its outer
// branches bend.

// One uniform in every swaying material, so one write moves them all.
export const SWAY_TIME = uniform(0).setGroup(renderGroup)

// Advances the sway clock in a canvas's frame loop. Seconds of wall time, so the tank and the
// Atlas, each with its own canvas, agree.
export function useSwayClock() {
  useFrame(() => {
    SWAY_TIME.value = performance.now() / 1000
  })
}

// Bakes the sway attributes into a geometry (any space; origin and direction in the same one).
// origin: the holdfast (Vector3); direction: the unit swing direction (Vector3); amplitude: the
// rim's swing in the geometry's units; reach: the distance from the holdfast that counts as the
// rim (flex 1); phase: radians. By default flex is the straight-line distance from the holdfast
// over reach (a fan). With `up` (the colony's unit up) flex is height along it instead, 0 up to
// `flexFrom` of reach and rising to 1 at the top (a toadstool: its stalk still, its cap swaying).
// With `swell`, each vertex swings along the surface's own outward normal instead of `direction`,
// so the part breathes in and out rather than leaning (a giant clam's mantle): the normals of the
// faces meeting at a point are averaged, so a flat-shaded mesh's split vertices move together and
// its facets never open.
export function addSwayAttributes(geometry, { origin, direction, amplitude, reach, phase, up = null, flexFrom = 0, swell = false }) {
  const position = geometry.attributes.position
  const flex = new Float32Array(position.count)
  const sway = new Float32Array(position.count * 4)
  const outward = swell ? pointNormals(geometry) : null
  for (let i = 0; i < position.count; i++) {
    const dx = position.getX(i) - origin.x
    const dy = position.getY(i) - origin.y
    const dz = position.getZ(i) - origin.z
    flex[i] = up
      ? Math.min(Math.max(((dx * up.x + dy * up.y + dz * up.z) / reach - flexFrom) / (1 - flexFrom), 0), 1)
      : Math.min(Math.hypot(dx, dy, dz) / reach, 1)
    const way = outward ? outward[i] : direction
    sway[i * 4] = way.x * amplitude
    sway[i * 4 + 1] = way.y * amplitude
    sway[i * 4 + 2] = way.z * amplitude
    sway[i * 4 + 3] = phase
  }
  geometry.setAttribute('aSwayFlex', new THREE.BufferAttribute(flex, 1))
  geometry.setAttribute('aSway', new THREE.BufferAttribute(sway, 4))
  return geometry
}

// One unit normal per vertex, the same for every vertex at the same point: the sum of the normals
// of the faces round that point (vertices within 0.1 mm count as one), normalised.
function pointNormals(geometry) {
  const position = geometry.attributes.position
  const index = geometry.index
  // One whole number per point, which a Map looks up several times faster than text. Exact while the
  // geometry is under 20 units across.
  geometry.computeBoundingBox()
  const { min, max } = geometry.boundingBox
  const across = axis => Math.round((max[axis] - min[axis]) * 1e4) + 2
  const [ny, nz] = [across('y'), across('z')]
  const keyOf = i => (Math.round((position.getX(i) - min.x) * 1e4) * ny + Math.round((position.getY(i) - min.y) * 1e4)) * nz + Math.round((position.getZ(i) - min.z) * 1e4)
  const sums = new Map()
  const keys = new Array(position.count)
  for (let i = 0; i < position.count; i++) keys[i] = keyOf(i)
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  const face = new THREE.Vector3()
  const count = index ? index.count : position.count
  for (let k = 0; k < count; k += 3) {
    const [i, j, l] = index ? [index.getX(k), index.getX(k + 1), index.getX(k + 2)] : [k, k + 1, k + 2]
    a.fromBufferAttribute(position, i)
    b.fromBufferAttribute(position, j).sub(a)
    c.fromBufferAttribute(position, l).sub(a)
    // Area-weighted: the cross product's length is twice the face's area.
    face.crossVectors(b, c)
    for (const v of [i, j, l]) {
      const sum = sums.get(keys[v])
      if (sum) sum.add(face)
      else sums.set(keys[v], face.clone())
    }
  }
  for (const sum of sums.values()) sum.normalize()
  return keys.map(key => sums.get(key) ?? new THREE.Vector3(0, 1, 0))
}

// How far a vertex has swung at this moment, in the geometry's space.
function swayOffset({ period, flutter, orbit = 0 }) {
  const flex = attribute('aSwayFlex', 'float')
  const sway = attribute('aSway', 'vec4')
  const time = SWAY_TIME.mul((Math.PI * 2) / period).add(sway.w).toVar()
  const wave = time.sin().add(flex.mul(flutter).mul(time.mul(2.7).add(flex.mul(4)).sin()))
  let offset = sway.xyz.mul(wave)
  // Across the current, level: the swing's direction turned a quarter about up.
  if (orbit > 0) offset = offset.add(vec3(sway.z.negate(), 0, sway.x).mul(time.cos().mul(orbit)))
  return offset.mul(flex.mul(flex))
}

// A lattice cut out by its texture's alpha thins to nothing far off, because the smaller copies of
// the texture average each branch with the gaps round it. Raising the alpha a little for each
// smaller copy in use keeps about the same share of the lattice solid at any distance.
function latticeOpacity(map) {
  const { width, height } = map.image
  const texel = uv().mul(vec2(width, height))
  const level = texel.dFdx().dot(texel.dFdx()).max(texel.dFdy().dot(texel.dFdy())).log2().mul(0.5)
  return level.clamp(0, 6).mul(0.12).add(1)
}

/**
 * Makes a coral's material sway. Returns the material to draw with: the one given when it is
 * already a node material, else a node copy of it. settings (landscapes.js `seaFans.sway`,
 * `leatherCorals.sway`):
 *   period   seconds for one swing back and forth (the surge)
 *   flutter  the faster ripple's share of the swing at the rim
 *   orbit    optional: the swing across the current, as a share of the swing along it, a quarter
 *            period behind, so the top traces an ellipse in the level plane instead of a line
 *            (a toadstool's cap circling on its stalk; a fan, which bends one way only, has none)
 */
export function applyCoralSway(material, settings) {
  const node = toNodeMaterial(material)
  node.positionNode = positionLocal.add(swayOffset(settings))
  // Both faces lit alike: a double-sided material turns a back face's normal round, so the side of
  // a fan facing away from the sun shaded dark and read as missing (Jeremy, 2026-10-26: "render the
  // fan plane on both sides"). A solid part keeps its front's normal on both faces. A lattice is
  // one thin sheet the sun shines through, so its normal always leans to the sun's side; and its
  // branches are round, so some of each faces the sun even where the sheet stands edge-on to it.
  if (node.side === THREE.DoubleSide) {
    if (node.alphaTest > 0) {
      const sun = cameraViewMatrix.mul(vec4(SUN_DIRECTION, 0)).xyz
      const normal = materialNormal.toVar()
      node.normalNode = select(normal.dot(sun).lessThan(0), normal.negate(), normal).add(sun.mul(0.6)).normalize()
    } else {
      node.normalNode = materialNormal.mul(faceDirection)
    }
  }
  if (node.alphaTest > 0 && node.map) node.opacityNode = latticeOpacity(node.map)
  node.needsUpdate = true
  return node
}
