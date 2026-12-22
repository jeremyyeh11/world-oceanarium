import * as THREE from 'three'

// The meshes of a loaded coral, clam or rock kit, read the same way by the tank (Landscape.jsx)
// and by the coral bake (solveCorals.js).

// A kit scene's geometries by mesh name.
export function meshesByName(scene) {
  const byName = {}
  scene.traverse(object => { if (object.isMesh) byName[object.name] = object.geometry })
  return byName
}

// A photo kit's models (`prefix` 0, 1, ...: fan0, leather0, clam0), each in model metres with its
// holdfast or rest point at the origin, as its parts (one per material: { geometry, material, name },
// `material` an index into `sources`, the GLB's own materials, and `name` that material's name).
export function kitModels(scene, prefix) {
  const sources = []
  const models = []
  scene.updateMatrixWorld(true)
  const toModel = new THREE.Matrix4()
  const named = new RegExp(`^${prefix}\\d+$`)
  scene.traverse(object => {
    if (!object.isMesh) return
    let root = object
    while (root && !named.test(root.name)) root = root.parent
    if (!root) return
    const index = Number(root.name.slice(prefix.length))
    let material = sources.indexOf(object.material)
    if (material < 0) material = sources.push(object.material) - 1
    const source = object.geometry
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', source.attributes.position.clone())
    if (source.attributes.normal) geometry.setAttribute('normal', source.attributes.normal.clone())
    else geometry.computeVertexNormals()
    // Every part needs the same attributes to merge; an untextured part gets zero UVs.
    geometry.setAttribute('uv', source.attributes.uv?.clone() ?? new THREE.BufferAttribute(new Float32Array(source.attributes.position.count * 2), 2))
    geometry.setIndex(source.index ? source.index.clone() : [...Array(source.attributes.position.count).keys()])
    geometry.applyMatrix4(toModel.copy(root.matrixWorld).invert().multiply(object.matrixWorld))
    if (!models[index]) models[index] = []
    models[index].push({ geometry, material, name: object.material.name })
  })
  return { models: models.filter(Boolean), sources }
}
