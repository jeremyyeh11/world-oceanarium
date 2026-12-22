import * as THREE from 'three'
import { RenderTarget, WebGPUCoordinateSystem } from 'three/webgpu'
import { uniform } from 'three/tsl'
import { placeScene } from '../lighting/placedScene.js'
import { redraws } from '../lighting/quality.js'

// The reserve as the water surface mirrors it: the scene drawn a second time, small, from the
// camera's own reflection above the surface. WaterCeiling.jsx bends the picture with the ripples.
//
// It is drawn before the frame rather than by three's ReflectorNode, which draws in the middle of
// the scene pass: this way it never mixes with the pass's own targets, can skip frames, can see a
// little wider than the camera (ripples look past the picture's edge), and draws only what matters
// up there. Only things on MIRROR_LAYER are drawn, and `sortForMirror` puts them there.
const MIRROR_LAYER = 5
const RESOLUTION = 0.5
const WIDER = 1.2
// Frames between looks round the scene for things worth mirroring.
const SORT_INTERVAL = 45
// Smaller things than this (radius in WU, 25 cm each) are lost in the ripples: left out.
const SMALLEST = 1.3
// Below this the camera sees no surface near enough for the mirror to matter (sine of the angle).
const LEAST_ELEVATION = 0.07

// What the mirror's camera sees, for whoever leaves out animals beyond the main camera's view
// (components/fishBatches.js): their reflections may be in view when they are not.
export const mirrorView = { active: false, frustum: new THREE.Frustum() }

const lights = []
const scale = new THREE.Matrix4()
const corner = new THREE.Vector3()
const eye = new THREE.Vector3()
const target = new THREE.Vector3()
const plane = new THREE.Plane()
const clip = new THREE.Vector4()
const q = new THREE.Vector4()
const clearColor = new THREE.Color()
const up = new THREE.Vector3(0, 1, 0)

function sizeOf(object) {
  const { geometry } = object
  if (!geometry.boundingSphere) geometry.computeBoundingSphere()
  let size = geometry.boundingSphere.radius * object.matrixWorld.getMaxScaleOnAxis()
  if (object.isInstancedMesh && object.count > 0) {
    object.getMatrixAt(0, scale)
    size *= scale.getMaxScaleOnAxis()
  }
  return size
}

function sortForMirror(scene) {
  lights.length = 0
  scene.traverse(object => {
    if (object.isLight) {
      object.layers.enable(MIRROR_LAYER)
      if (object.castShadow && object.shadow) lights.push(object)
      return
    }
    // A fish on no layer at all is being drawn by its school (components/fishBatches.js).
    if (!object.isMesh || object.layers.mask === 0) return
    const material = Array.isArray(object.material) ? object.material[0] : object.material
    const lit = material && (material.isMeshStandardMaterial || material.isMeshStandardNodeMaterial)
    // Sheer things (light, glass) stay out; the sand is see-through only at its far rim. A whole
    // school is one mesh, and always worth its one draw.
    const show = lit && material.depthWrite && !object.userData.interactionProxy
      && (object.geometry.isInstancedBufferGeometry || sizeOf(object) >= SMALLEST)
    if (show) object.layers.enable(MIRROR_LAYER)
    else object.layers.disable(MIRROR_LAYER)
  })
}

// Sine of the highest angle above the horizon that the camera's picture reaches.
function highestElevation(camera) {
  const e = camera.projectionMatrix.elements
  let highest = -1
  for (const x of [-1, 0, 1]) {
    corner.set((x + e[8]) / e[0], (1 + e[9]) / e[5], -1).transformDirection(camera.matrixWorld)
    highest = Math.max(highest, corner.y)
  }
  return highest
}

export function createWaterMirror(height) {
  // With mipmaps: ripples squeeze a lot of picture into one pixel, which must average, not sparkle.
  const image = new RenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.MirroredRepeatWrapping })
  image.texture.name = 'water mirror'
  const viewProjection = uniform(new THREE.Matrix4())
  const amount = uniform(0)
  const reflected = new THREE.PerspectiveCamera()
  reflected.layers.set(MIRROR_LAYER)
  const size = new THREE.Vector2()
  const water = {}

  // The camera's reflection in the surface, with everything above the surface cut away.
  function placeCamera(renderer, camera) {
    eye.setFromMatrixPosition(camera.matrixWorld)
    target.set(0, 0, -1).transformDirection(camera.matrixWorld).add(eye)
    up.set(0, 1, 0).transformDirection(camera.matrixWorld)
    eye.y = 2 * height - eye.y
    target.y = 2 * height - target.y
    up.y = -up.y
    reflected.position.copy(eye)
    reflected.up.copy(up)
    reflected.lookAt(target)
    reflected.updateMatrixWorld(true)
    reflected.near = camera.near
    reflected.far = camera.far
    reflected.coordinateSystem = camera.coordinateSystem

    const e = reflected.projectionMatrix.copy(camera.projectionMatrix).elements
    // The reflection is the other way round, so an off-centre view is too.
    e[8] *= -1
    e[0] /= WIDER
    e[8] /= WIDER
    e[5] /= WIDER
    e[9] /= WIDER
    // Near plane laid on the water surface (Lengyel's oblique frustum, as in ReflectorNode).
    plane.normal.set(0, -1, 0)
    plane.constant = height
    plane.applyMatrix4(reflected.matrixWorldInverse)
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
    q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14])
    clip.multiplyScalar(1 / clip.dot(q))
    e[2] = clip.x
    e[6] = clip.y
    e[10] = renderer.coordinateSystem === WebGPUCoordinateSystem ? clip.z : clip.z + 1
    e[14] = clip.w
    reflected.projectionMatrixInverse.copy(reflected.projectionMatrix).invert()
    viewProjection.value.multiplyMatrices(reflected.projectionMatrix, reflected.matrixWorldInverse)
    mirrorView.frustum.setFromProjectionMatrix(viewProjection.value, camera.coordinateSystem)
  }

  function draw(renderer, scene) {
    const { background, backgroundNode } = scene
    const realWater = scene.userData.water
    const previousTarget = renderer.getRenderTarget()
    const previousMRT = renderer.getMRT()
    const previousAlpha = renderer.getClearAlpha()
    renderer.getClearColor(clearColor)
    // The sun's shadow map stays as it is: this camera sees fewer things, and would redraw it
    // without the small animals.
    const shadows = lights.map(light => [light.shadow, light.shadow.autoUpdate, light.shadow.needsUpdate])
    for (const [shadow] of shadows) { shadow.autoUpdate = false; shadow.needsUpdate = false }
    // Empty water is left clear, and the ceiling fills it with the water's own colour.
    scene.background = null
    scene.backgroundNode = null
    // This camera stands above the surface, as far as the real one is below it, but the haze it
    // sees is still the water below: its heights move up by as much.
    if (realWater) {
      const lift = 2 * (reflected.position.y - height)
      Object.assign(water, realWater, { yLow: realWater.yLow + lift, yHigh: realWater.yHigh + lift })
      scene.userData.water = water
    }
    renderer.setClearColor(0x000000, 0)
    renderer.setMRT(null)
    renderer.setRenderTarget(image)
    try {
      renderer.render(scene, reflected)
    } finally {
      renderer.setRenderTarget(previousTarget)
      renderer.setMRT(previousMRT)
      renderer.setClearColor(clearColor, previousAlpha)
      scene.background = background
      scene.backgroundNode = backgroundNode
      if (realWater) scene.userData.water = realWater
      for (const [shadow, autoUpdate, needsUpdate] of shadows) { shadow.autoUpdate = autoUpdate; shadow.needsUpdate = needsUpdate }
    }
  }

  return {
    texture: image.texture,
    viewProjection,
    amount,
    update(renderer, scene, camera) {
      const { frame, mirrorEvery } = redraws
      // The renderer does this itself when it first draws with the camera, which is after this.
      if (camera.coordinateSystem !== renderer.coordinateSystem) {
        camera.coordinateSystem = renderer.coordinateSystem
        camera.updateProjectionMatrix()
      }
      camera.updateMatrixWorld()
      // Empty, the surface mirrors only the water's own colour, with no shader to rebuild.
      if (!mirrorEvery || highestElevation(camera) < LEAST_ELEVATION || camera.matrixWorld.elements[13] > height) {
        amount.value = 0
        mirrorView.active = false
        return
      }
      // Redrawn every second frame, it takes the frames between the sun's shadow map.
      if (amount.value > 0 && frame % mirrorEvery !== mirrorEvery - 1) return
      renderer.getDrawingBufferSize(size)
      image.setSize(Math.max(1, Math.round(size.x * RESOLUTION)), Math.max(1, Math.round(size.y * RESOLUTION)))
      placeCamera(renderer, camera)
      // Placing the scene fills the schools' batches, with the fish this camera sees too.
      mirrorView.active = true
      placeScene(renderer, scene)
      if (frame % SORT_INTERVAL < mirrorEvery || amount.value === 0) sortForMirror(scene)
      draw(renderer, scene)
      amount.value = 1
    },
    dispose() {
      mirrorView.active = false
      image.dispose()
    },
  }
}
