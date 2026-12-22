import * as THREE from 'three'
import { Fn, attribute, cross, dot, normalGeometry, normalLocal, normalize, positionGeometry, vec3, vec4 } from 'three/tsl'
import { SUN_DIRECTION } from '../utils/sun.js'
import { mirrorView } from '../utils/waterMirror.js'

// Draws a whole school in one go. Each draw call costs the processor time however small the fish,
// and a school of 218 rays is 654 of them, twice over with shadows. So once enough fish wear the
// same material on the same model part, one instanced mesh draws that part for all of them.
//
// The fish stay as they are: each keeps its own object, moves by its own frame loop and is tapped,
// followed and debugged as before. Its part is only hidden from the cameras (`layers`) while the
// batch copies its place, its motion values and its look once a frame. A fish that needs a shader
// of its own (fading out, selected, too few of its kind) is simply drawn by itself.

// Below this many, a batch saves less than it costs to start. One that is up stays as long as its
// tank, hidden while it is empty: dropping it throws its shaders away, to be built again in the
// middle of a dive.
const MIN_BATCH = 4
// Per instance: three rows of its world matrix, then phase/speed/turn/burst, then its noise offset
// and the motion's one extra value (hug or glide), then its brightness/saturation/warmth and how
// open its shape key is.
const ROW_NAMES = ['fishRowX', 'fishRowY', 'fishRowZ', 'fishState', 'fishExtra', 'fishTone']
const STRIDE = ROW_NAMES.length * 4
// How much wider than at rest a swimming part may reach, and how far (WU) its shadow may fall: the
// slanting way from the surface to the deepest sand of any reserve.
const MOTION_REACH = 1.35
const SHADOW_REACH = 50

const instanced = name => attribute(name, 'vec4')
export const batchNoiseOffset = instanced('fishExtra').xyz
export const batchAdjust = instanced('fishTone').xyz

// A motion reads its fish through uniforms set for each object drawn. Inside a batch the same
// graph is built with the instance's own values in their place: the packed state is the only
// vec4 among them and the extra value the only number.
class InstancedFishValues extends Map {
  get(node) {
    if (!node.isUniformNode || node.updateType !== 'object') return undefined
    return node.value?.isVector4 ? stateOf : extraOf
  }
}
const stateOf = () => instanced('fishState')
const extraOf = () => instanced('fishExtra').w
const instancedValues = new InstancedFishValues()

// The batch's positionNode: shape key, then swimming, then the fish's place. It hands back world
// positions, since the batch itself stands at the origin.
function batchedPositionNode(motion, folds) {
  return Fn(() => {
    let position = positionGeometry
    let normal = normalGeometry
    if (folds) {
      const amount = instanced('fishTone').w
      position = position.add(attribute('fishFold', 'vec3').mul(amount))
      normal = normal.add(attribute('fishFoldNormal', 'vec3').mul(amount))
    }
    if (motion) {
      const values = { overrideNodes: instancedValues }
      normal = motion.turnNormal(normal, positionGeometry).context(values).toVar()
      position = motion.displace(position).context(values).toVar()
    }
    const [x, y, z] = ROW_NAMES.slice(0, 3).map(name => instanced(name).toVar())
    // A fin may be squashed by its own scale, so its normal takes the inverse transpose.
    normalLocal.assign(normalize(vec3(
      dot(cross(y.xyz, z.xyz), normal),
      dot(cross(z.xyz, x.xyz), normal),
      dot(cross(x.xyz, y.xyz), normal),
    )))
    const from = vec4(position, 1).toVar()
    return vec3(dot(x, from), dot(y, from), dot(z, from))
  })()
}

const foldOf = geometry => geometry.morphAttributes.position?.[0] ?? null

// Whether a part can go in a batch: any static or swimming mesh with at most one shape key.
function canBatch(mesh) {
  if (mesh.isSkinnedMesh || mesh.isInstancedMesh || Array.isArray(mesh.material)) return false
  const { position, normal } = mesh.geometry.morphAttributes
  if ((position?.length ?? 0) > 1 || (position && (!mesh.geometry.morphTargetsRelative || !normal))) return false
  return Boolean(mesh.geometry.attributes.normal)
}

const groups = new Set()

// `makeMaterial(positionNode)` builds the batch's material when a batch is first needed.
export function joinBatch(mesh, owner, makeMaterial) {
  if (mesh.userData.fishBatch || !canBatch(mesh)) return
  owner.batches ??= new Map()
  let group = owner.batches.get(mesh.geometry)
  if (!group) owner.batches.set(mesh.geometry, group = { owner, geometry: mesh.geometry, makeMaterial, members: [], drawn: null })
  groups.add(group)
  group.members.push(mesh)
  mesh.userData.fishBatch = group
}

export function leaveBatch(mesh) {
  const group = mesh.userData.fishBatch
  if (!group) return
  delete mesh.userData.fishBatch
  mesh.layers.set(0)
  group.members.splice(group.members.indexOf(mesh), 1)
  if (group.members.length > 0) return
  if (group.drawn) group.drawn.visible = false
  else forgetGroup(group)
}

function forgetGroup(group) {
  groups.delete(group)
  group.owner.batches.delete(group.geometry)
}

function dropBatch(group) {
  if (!group.drawn) return
  group.drawn.removeFromParent()
  group.drawn.dispatchEvent({ type: 'dispose' })
  group.drawn.geometry.dispose()
  group.drawn = null
  for (const mesh of group.members) mesh.layers.set(0)
}

function buildGeometry(source, capacity) {
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.setIndex(source.index)
  // `color` is Blender's motion paint again, never drawn, and vertex buffers are few.
  for (const name in source.attributes) if (name !== 'color') geometry.setAttribute(name, source.attributes[name])
  const fold = foldOf(source)
  if (fold) {
    geometry.setAttribute('fishFold', fold)
    geometry.setAttribute('fishFoldNormal', source.morphAttributes.normal[0])
  }
  const values = new THREE.InstancedInterleavedBuffer(new Float32Array(capacity * STRIDE), STRIDE)
  values.setUsage(THREE.DynamicDrawUsage)
  ROW_NAMES.forEach((name, i) => geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(values, 4, i * 4)))
  geometry.instanceCount = 0
  return geometry
}

function drawnBatch(group, parent) {
  const needed = group.members.length
  if (group.drawn && group.drawn.userData.capacity >= needed) return group.drawn
  const capacity = Math.max(16, THREE.MathUtils.ceilPowerOfTwo(needed))
  const geometry = buildGeometry(group.geometry, capacity)
  if (group.drawn) {
    group.drawn.geometry.dispose()
    group.drawn.geometry = geometry
  } else {
    group.owner.batched ??= new Map()
    const key = `${foldOf(group.geometry) ? 'fold' : 'plain'}`
    let material = group.owner.batched.get(key)
    if (!material) group.owner.batched.set(key, material = group.makeMaterial(batchedPositionNode(group.owner.spec.motion, key === 'fold')))
    const mesh = group.drawn = new THREE.Mesh(geometry, material)
    mesh.name = `school:${group.members[0].name}`
    // Its fish are culled one by one as they are copied in, and taps land on the fish themselves.
    mesh.frustumCulled = false
    mesh.raycast = () => {}
    mesh.userData.shadowsMarked = true
    mesh.receiveShadow = true
    parent.add(mesh)
  }
  group.drawn.userData.capacity = capacity
  return group.drawn
}

const frustum = new THREE.Frustum()
const viewProjection = new THREE.Matrix4()
const sphere = new THREE.Sphere()

// The sun's shadow map is drawn from these same instances, so a fish out of the picture still counts
// if its shadow may fall into it: is any of the way from the fish down the sunbeam in view?
function shadowMayShow() {
  for (const plane of frustum.planes) {
    const from = plane.distanceToPoint(sphere.center)
    const to = from - SHADOW_REACH * plane.normal.dot(SUN_DIRECTION)
    if (Math.max(from, to) < -sphere.radius) return false
  }
  return true
}

function fillBatch(group, drawn) {
  const { geometry } = drawn
  const { data } = geometry.attributes.fishState
  const { array } = data
  let count = 0
  for (let i = 0; i < group.members.length; i += 1) {
    const mesh = group.members[i]
    const m = mesh.matrixWorld.elements
    sphere.copy(group.geometry.boundingSphere).applyMatrix4(mesh.matrixWorld)
    sphere.radius *= MOTION_REACH
    // Its reflection in the surface may be in view when it is not.
    if (!(drawn.castShadow ? shadowMayShow() : frustum.intersectsSphere(sphere))
      && !(mirrorView.active && mirrorView.frustum.intersectsSphere(sphere))) continue
    let at = count * STRIDE
    for (let row = 0; row < 3; row += 1) {
      array[at++] = m[row]
      array[at++] = m[row + 4]
      array[at++] = m[row + 8]
      array[at++] = m[row + 12]
    }
    const { fishMotion: motion, fishLook: look } = mesh.userData
    array[at++] = motion ? motion.phase.value : 0
    array[at++] = motion ? motion.speed.value : 0
    array[at++] = motion ? motion.turn.value : 0
    array[at++] = motion ? motion.burst.value : 0
    array[at++] = look.noiseOffset.x
    array[at++] = look.noiseOffset.y
    array[at++] = look.noiseOffset.z
    array[at++] = (motion?.glide ?? motion?.hug)?.value ?? 0
    array[at++] = look.adjust.x
    array[at++] = look.adjust.y
    array[at++] = look.adjust.z
    array[at] = mesh.morphTargetInfluences?.[0] ?? 0
    count += 1
  }
  geometry.instanceCount = count
  drawn.visible = count > 0
  if (count === 0) return
  data.clearUpdateRanges()
  data.addUpdateRange(0, count * STRIDE)
  data.needsUpdate = true
}

// The schools, as one object to stand after the fish in the scene. The renderer updates world
// matrices in scene order, so by the time it reaches this one every fish is where it will be drawn.
export class FishBatches extends THREE.Group {
  constructor() {
    super()
    this.name = 'schools'
    this.camera = null
    this.stale = false
  }

  updateMatrixWorld(force) {
    if (this.stale && this.camera) {
      this.stale = false
      this.refresh()
    }
    super.updateMatrixWorld(force)
  }

  refresh() {
    const { camera } = this
    camera.updateMatrixWorld()
    viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(viewProjection, camera.coordinateSystem, camera.reversedDepth)
    for (const group of groups) {
      if (group.members.length < (group.drawn ? 1 : MIN_BATCH)) continue
      const drawn = drawnBatch(group, this)
      for (let i = 0; i < group.members.length; i += 1) group.members[i].layers.mask = 0
      drawn.castShadow = !group.members[0].userData.noSunShadow
      fillBatch(group, drawn)
    }
  }

  dispose() {
    for (const group of groups) {
      dropBatch(group)
      if (group.members.length === 0) forgetGroup(group)
    }
  }
}

export function fishBatchStats() {
  let batches = 0
  let batched = 0
  for (const group of groups) if (group.drawn && group.members.length > 0) { batches += 1; batched += group.members.length }
  return { batches, batched }
}
