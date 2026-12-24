// Which meshes throw and take the sun's shadow. Scenery and animals are built all over the app and
// load at different times, so they are marked as they appear, and in one go before a reserve's
// shaders are prepared: taking a shadow is part of a mesh's shader, so marking one later rebuilds it.
// Glass-like and unlit things (light shafts, bubbles, the water, tap targets) stay out of it.
export function markShadows(world) {
  world.traverse(object => {
    if (!object.isMesh || object.userData.shadowsMarked) return
    const material = Array.isArray(object.material) ? object.material[0] : object.material
    if (!material) return
    object.userData.shadowsMarked = true
    if (!(material.isMeshStandardMaterial || material.isMeshStandardNodeMaterial) || object.userData.interactionProxy) return
    object.receiveShadow = true
    // The sand takes shadows but lies under everything, so it never throws one.
    object.castShadow = !object.userData.noSunShadow
  })
}
