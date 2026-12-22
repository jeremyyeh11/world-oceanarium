import { setFishOpacity } from './fishMaterials.js'

// Fades a fish each frame. Caches its meshes, not their materials: a model arrives after its fish
// mounts, and debug views and fading swap materials on the same mesh.
// Models wear shared materials and take their opacity per mesh (fishMaterials.js); the simple
// stand-in shapes own their materials, which are written directly.
export function createFishMaterialPass() {
  let root = null
  let dirty = true
  const nodes = []
  const meshes = []

  const invalidate = () => { dirty = true }
  const dispose = () => {
    for (let i = 0; i < nodes.length; i += 1) {
      nodes[i].removeEventListener('childadded', invalidate)
      nodes[i].removeEventListener('childremoved', invalidate)
    }
    nodes.length = 0
    meshes.length = 0
    root = null
    dirty = true
  }
  const collect = node => {
    nodes.push(node)
    node.addEventListener('childadded', invalidate)
    node.addEventListener('childremoved', invalidate)
    if (node.isMesh) meshes.push(node)
  }
  const apply = (material, opacity) => {
    if (!material) return
    const alphaBlend = material.userData.alphaBlend === true
    material.transparent = alphaBlend || opacity < 0.999
    material.opacity = opacity
    if ('depthWrite' in material) material.depthWrite = !alphaBlend && opacity >= 0.999
  }

  return {
    invalidate,
    dispose,
    update(nextRoot, opacity) {
      if (root !== nextRoot || dirty) {
        dispose()
        root = nextRoot
        // childadded/childremoved do not bubble: watch every node so asynchronous
        // GLBs, nested fin/debug meshes and sardine LOD swaps invalidate the cache.
        root?.traverse(collect)
        dirty = false
      }
      for (let i = 0; i < meshes.length; i += 1) {
        const mesh = meshes[i]
        if (mesh.userData?.interactionProxy) continue
        if (mesh.userData?.fishEntries) {
          setFishOpacity(mesh, opacity)
          continue
        }
        const material = mesh.material
        if (Array.isArray(material)) {
          for (let j = 0; j < material.length; j += 1) apply(material[j], opacity)
        } else {
          apply(material, opacity)
        }
      }
    },
  }
}
