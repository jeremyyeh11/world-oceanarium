import * as THREE from 'three'
import {
  Fn, Loop, abs, dot, float, floor, fract, materialOpacity, max, mix, normalView, output,
  positionGeometry, positionViewDirection, pow, uniform, vec3, vec4,
} from 'three/tsl'
import { CEL, cel } from '../lighting/cel.js'
import { createFishMotion } from '../utils/fishMotionNodes.js'
import { applyFishSkin, fishSilver, skinColour } from '../utils/fishSituationalLight.js'
import { wearing } from '../utils/flatPicture.js'
import { installLodDebug } from '../utils/lodDebug.js'
import { toNodeMaterial } from '../utils/nodeMaterial.js'
import { SARDINE_MATERIAL_ROUGHNESS } from '../utils/sardineMaterials.js'
import { batchAdjust, batchNoiseOffset, joinBatch, leaveBatch } from './fishBatches.js'
import * as rig from './fishMotionRig.js'

// The fish's materials. Building a node material's shader is slow, so every fish of a species shares
// one material per model part; a school of 218 rays has three. What differs between two fish (where
// its tail is in its beat, its markings, how faded it is) lives on its meshes and is handed to the
// shader for each one as it is drawn:
//   mesh.userData.fishMotion   its motion values (src/utils/fishMotionNodes.js)
//   mesh.userData.fishLook     { opacity, noiseOffset, adjust }
// Only a different shader gets its own material: a selection rim, the LOD debug colours, and the
// see-through copy a fading fish switches to. A school large enough is also drawn in one go, from
// the same values (fishBatches.js).

// A mesh whose reach is under this (WU) throws no shadow of its own: pelvic fins, eyes, small
// pectorals. Smaller than a few texels of the sun's shadow map, and most of a reef fish's meshes.
const MIN_SHADOW_RADIUS = 0.35
const OPAQUE = 0.999

const lookOf = object => object.userData.fishLook
const fishOpacity = uniform(1).onObjectUpdate(({ object }) => lookOf(object)?.opacity ?? 1)
const fishNoiseOffset = uniform(new THREE.Vector3()).onObjectUpdate(({ object }) => lookOf(object)?.noiseOffset)
// x brightness, y saturation, z warmth (+ warmer, - cooler).
const fishAdjust = uniform(new THREE.Vector3(1, 1, 0)).onObjectUpdate(({ object }) => lookOf(object)?.adjust)

// Every material there is, keyed by the model's own material and then by what is asked of it.
const library = new Map()
let holders = 0

const hash = Fn(([point]) => {
  const p = fract(point.mul(0.3183099).add(vec3(0.17, 0.31, 0.47))).mul(17).toVar()
  return fract(p.x.mul(p.y).mul(p.z).mul(p.x.add(p.y).add(p.z)))
})

const noise = Fn(([p]) => {
  const i = floor(p).toVar()
  const f = fract(p).toVar()
  const e = f.mul(f).mul(f.mul(-2).add(3)).toVar()
  const at = (x, y, z) => hash(i.add(vec3(x, y, z)))
  const layer = z => mix(mix(at(0, 0, z), at(1, 0, z), e.x), mix(at(0, 1, z), at(1, 1, z), e.x), e.y)
  return mix(layer(0), layer(1), e.z)
})

const fbm = Fn(([point]) => {
  const p = point.toVar()
  const value = float(0).toVar()
  const amplitude = float(0.5).toVar()
  Loop(3, () => {
    value.addAssign(noise(p).mul(amplitude))
    p.assign(p.mul(2.03).add(vec3(7.1, 3.7, 5.3)))
    amplitude.mulAssign(0.5)
  })
  return value
})

// Per-fish surface variation (`model.surfaceVariation`), so a tight school of one texture doesn't
// read as copies: a soft noise over the texture, fixed to the undeformed body so it bends with the
// skin and offset per fish, then that fish's own brightness, saturation and warm/cool tint.
function variedColor(skin, { noise: strength = 0.2, noiseScale = 3 }, noiseOffset, adjust) {
  return Fn(() => {
    const base = skin.toVar()
    // The three octaves' weights sum to 0.875: keep the multiplier centred on 1. Flat tones would break up
    // on it, so the stronger the cel look, the more a fish differs from its neighbour only as a whole.
    let mottle = fbm(positionGeometry.mul(noiseScale).add(noiseOffset)).mul(2 / 0.875).sub(1).mul(strength).add(1)
    if (CEL) mottle = mix(mottle, 1, cel.strength)
    const colour = base.rgb.mul(mottle).toVar()
    const luma = dot(colour, vec3(0.2126, 0.7152, 0.0722))
    colour.assign(max(vec3(0), mix(vec3(luma), colour, adjust.y)))
    const tint = vec3(adjust.z.add(1), 1, adjust.z.oneMinus())
    return vec4(colour.mul(adjust.x).mul(tint), base.a)
  })()
}

// `batchPosition`: the position node of a school drawn in one go, whose fish bring their values as
// instance attributes.
function buildMaterial(source, spec, { faded = false, batchPosition = null } = {}) {
  const material = toNodeMaterial(source)
  // Every fish renders opaque. A model can opt into keeping its alpha-blended materials (the
  // emperor angelfish's fins) see-through with `model.alphaBlend`, and into cutting them at
  // `model.alphaTest` (with blending, that only drops the fully clear texels).
  if (spec.alphaTest != null && source.transparent) material.alphaTest = spec.alphaTest
  material.transparent = spec.blends || faded
  material.depthWrite = !material.transparent
  material.opacity = 1
  material.roughness = source.roughness ?? 0.5
  if (source.name?.toLowerCase() === 'sardine') material.roughness = SARDINE_MATERIAL_ROUGHNESS
  if (batchPosition) material.positionNode = batchPosition
  else if (spec.motion) material.positionNode = spec.motion.positionNode
  const skin = skinColour(material, spec.path, spec.worn)
  if (spec.variation) {
    material.colorNode = batchPosition
      ? variedColor(skin, spec.variation, batchNoiseOffset, batchAdjust)
      : variedColor(skin, spec.variation, fishNoiseOffset, fishAdjust)
  } else if (CEL) material.colorNode = skin
  if (faded || spec.blends) material.opacityNode = materialOpacity.mul(fishOpacity)
  if (material.isMeshStandardMaterial) applyFishSkin(material, spec.silver)
  if (spec.rim) {
    const colour = new THREE.Color(spec.rim.color)
    const edge = pow(float(1).sub(abs(dot(normalView, positionViewDirection))), spec.rim.power)
    material.outputNode = vec4(output.rgb.add(vec3(colour.r, colour.g, colour.b).mul(edge).mul(spec.rim.intensity)), output.a)
  }
  if (spec.lodLevel != null) installLodDebug(material, spec.lodLevel)
  return material
}

function entryFor(source, spec) {
  let variants = library.get(source)
  if (!variants) library.set(source, variants = new Map())
  const { motion, blends, alphaTest, variation, silver, rim, lodLevel } = spec
  const key = JSON.stringify([motion?.key ?? null, blends, alphaTest, variation && [variation.noise, variation.noiseScale], silver, rim, lodLevel])
  let entry = variants.get(key)
  if (!entry) variants.set(key, entry = { source, key, spec, opaque: buildMaterial(source, spec), faded: null, batched: null, users: 0, parked: null })
  return entry
}

// The renderer keeps what it prepared for a mesh until the mesh, its geometry or its material says
// it is gone, and here the last two outlive any one fish.
const forgetMesh = mesh => mesh?.dispatchEvent({ type: 'dispose' })

function disposeEntry(entry) {
  forgetMesh(entry.parked)
  entry.opaque.dispose()
  entry.faded?.dispose()
  entry.batched?.forEach(material => material.dispose())
  const variants = library.get(entry.source)
  variants?.delete(entry.key)
  if (variants?.size === 0) library.delete(entry.source)
}

// A tank holds the library while it is mounted, so a species whose last fish leaves for a moment (a
// sardine changing level) keeps its material. Everything unused goes when no tank does.
export function retainFishMaterials() {
  holders += 1
  return () => {
    holders -= 1
    if (holders > 0) return
    for (const variants of [...library.values()]) {
      for (const entry of [...variants.values()]) if (entry.users === 0) disposeEntry(entry)
    }
  }
}

export function fishMaterialStats() {
  let materials = 0
  let users = 0
  for (const variants of library.values()) {
    for (const entry of variants.values()) {
      materials += entry.faded ? 2 : 1
      users += entry.users
    }
  }
  return { sources: library.size, materials, users }
}

// Blended parts are drawn back to front one by one, so they stay out of the batches.
function schoolUp(mesh) {
  const entry = mesh.userData.fishEntries
  if (Array.isArray(entry) || !entry || entry.spec.blends) return
  joinBatch(mesh, entry, batchPosition => buildMaterial(entry.source, entry.spec, { batchPosition }))
}

const each = (material, pick) => (Array.isArray(material) ? material.map(pick) : pick(material))

// Dresses one fish's cloned model in its species' shared materials. Returns its look, its motion
// values (null for a model with none) and `release()`, which puts the model's own materials back.
export function dressFish(root, model, { rim = null, lodLevel = null, noiseOffset = null, adjust = null } = {}) {
  const look = { opacity: 1, noiseOffset: noiseOffset ?? new THREE.Vector3(), adjust: adjust ?? new THREE.Vector3(1, 1, 0) }
  const config = model?.proceduralAnimation ?? null
  const silver = fishSilver(model?.path)
  const dressed = []
  let motionValues = null
  root.traverse(mesh => {
    if (!mesh.isMesh || !mesh.material) return
    const motion = rig.shouldProcedurallyDeformMesh(mesh, config)
      ? createFishMotion(config, rig.proceduralBoundsGeometry(root, mesh, config), rig)
      : null
    if (motion) mesh.userData.fishMotion = motionValues ??= motion.createValues()
    const own = mesh.material
    const entries = each(own, source => {
      if (!source) return null
      const entry = entryFor(source, {
        motion,
        blends: model?.alphaBlend === true && source.transparent,
        alphaTest: model?.alphaTest ?? null,
        variation: model?.surfaceVariation ?? null,
        silver,
        path: model?.path,
        worn: CEL ? wearing(root, source.map) : null,
        rim,
        lodLevel,
      })
      entry.users += 1
      if (entry.parked === mesh) entry.parked = null
      return entry
    })
    mesh.userData.fishLook = look
    mesh.userData.fishEntries = entries
    mesh.userData.fishFaded = false
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere()
    const throwsShadow = mesh.geometry.boundingSphere.radius * (model?.scale ?? 1) >= MIN_SHADOW_RADIUS
    // Settled here, so the pass that marks the scenery's shadows (LightingPipeline.jsx) leaves it be.
    mesh.userData.shadowsMarked = true
    mesh.userData.noSunShadow = !throwsShadow
    mesh.castShadow = throwsShadow
    mesh.receiveShadow = true
    mesh.material = each(entries, entry => entry?.opaque ?? null)
    schoolUp(mesh)
    dressed.push({ mesh, own })
  })

  // A part drawn by its school is on no layer, which hides it from taps too: its model answers for it.
  root.raycast = (raycaster, hits) => {
    for (const { mesh } of dressed) if (mesh.layers.mask === 0) mesh.raycast(raycaster, hits)
  }

  return {
    look,
    motion: motionValues,
    release() {
      delete root.raycast
      for (const { mesh, own } of dressed) {
        leaveBatch(mesh)
        let parked = false
        each(mesh.userData.fishEntries, entry => {
          if (!entry) return
          entry.users -= 1
          if (entry.users > 0) return
          if (holders === 0) return disposeEntry(entry)
          // The species' last fish keeps its place, so its shader is still built when one returns.
          if (entry.parked !== mesh) forgetMesh(entry.parked)
          entry.parked = mesh
          parked = true
        })
        if (!parked) forgetMesh(mesh)
        mesh.material = own
        delete mesh.userData.fishEntries
        delete mesh.userData.fishLook
        delete mesh.userData.fishMotion
      }
      dressed.length = 0
    },
  }
}

// Fades a dressed mesh. Below full opacity it takes its material's see-through copy, which every
// fading fish of the species shares; the copy is only made when one first fades.
export function setFishOpacity(mesh, opacity) {
  const { fishLook: look, fishEntries: entries } = mesh.userData
  look.opacity = opacity
  const faded = opacity < OPAQUE
  if (mesh.userData.fishFaded === faded) return
  mesh.userData.fishFaded = faded
  mesh.castShadow = !faded && !mesh.userData.noSunShadow
  if (faded) leaveBatch(mesh)
  else schoolUp(mesh)
  mesh.material = each(entries, entry => {
    if (!entry) return null
    if (!faded) return entry.opaque
    return entry.faded ??= buildMaterial(entry.source, entry.spec, { faded: true })
  })
}
