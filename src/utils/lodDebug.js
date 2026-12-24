import { BufferAttribute, Color } from 'three'
import { attribute, mrt, output, select, vec3, vec4 } from 'three/tsl'

// Shared legend. Single-level GLBs are not mislabeled as an adaptive LOD0.
export const LOD_DEBUG_COLORS = ['#ff4fd8', '#80ff72', '#5ab8ff', '#b58cff', '#454545']

export function tagLodGeometry(geometry, level) {
  const values = new Uint8Array(geometry.attributes.position.count).fill(level)
  geometry.setAttribute('debugLodLevel', new BufferAttribute(values, 1))
  return geometry
}

const tint = index => {
  const { r, g, b } = new Color(LOD_DEBUG_COLORS[index])
  return vec3(r, g, b)
}

// Colours a node material by its LOD level, or by the geometry's `debugLodLevel` when none is
// given. Only the final colour is replaced: the material keeps its shape, motion and cut-out edges.
// It also reports no soft light (lighting/ambientSplit.js), or contact shade would take the real
// skin's colours off the tint. No material or texture copies, disposal, rig changes or new LOD
// decisions; cleanup puts back exactly what was there. The tints still pass the scene's tone
// mapping, so they read a little paler than the legend.
export function installLodDebug(material, level = null) {
  const before = material.outputNode
  const beforeOutputs = material.mrtNode
  let colour = tint(Math.min(level ?? 4, 4))
  if (level == null) {
    const index = attribute('debugLodLevel', 'float')
    for (const step of [3, 2, 1, 0]) colour = select(index.lessThan(step + 0.5), tint(step), colour)
  }
  const debug = vec4(colour, (before ?? output).a)
  material.outputNode = debug
  // With its alpha, so a see-through thing still covers the soft light behind it.
  material.mrtNode = mrt({ ambient: vec4(0, 0, 0, output.a) })
  material.userData.debugLodLevel = level ?? 'attribute'
  material.needsUpdate = true
  return () => {
    if (material.outputNode !== debug) return
    material.outputNode = before
    material.mrtNode = beforeOutputs
    delete material.userData.debugLodLevel
    material.needsUpdate = true
  }
}
