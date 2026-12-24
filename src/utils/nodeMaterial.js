import { MeshPhysicalNodeMaterial, MeshStandardNodeMaterial } from 'three/webgpu'

const ACCESSORS = ['alphaTest', 'anisotropy', 'clearcoat', 'diffuseRoughness', 'dispersion', 'iridescence', 'retroreflectivity', 'sheen', 'transmission']

// The WebGPU renderer turns an ordinary MeshStandardMaterial into its node version by itself, but
// only a node material takes our own TSL (positionNode, colorNode, outputNode...). This makes one
// from a loaded material, keeping its textures and settings.
export function toNodeMaterial(material) {
  if (!material || material.isNodeMaterial) return material
  const node = material.isMeshPhysicalMaterial ? new MeshPhysicalNodeMaterial() : new MeshStandardNodeMaterial()
  for (const key in material) {
    if (key === 'uuid' || key === 'type' || key === 'version' || typeof material[key] === 'function') continue
    if (key.startsWith('is') || key.startsWith('_')) continue
    const value = material[key]
    node[key] = value?.isColor || value?.isVector2 || value?.isEuler ? value.clone() : value
  }
  // These are accessors on the material's prototype, which `for in` and the copy above pass over.
  // Without them a cut-out turns solid and a glassy skin loses its gloss.
  for (const key of ACCESSORS) if (material[key] !== undefined && key in node) node[key] = material[key]
  node.userData = { ...material.userData }
  // Code that asks "is this a lit surface?" keeps working; the WebGPU renderer never reads the flag.
  node.isMeshStandardMaterial = true
  return node
}
