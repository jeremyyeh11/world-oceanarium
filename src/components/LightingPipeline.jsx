import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { RenderPipeline } from 'three/webgpu'
import { pass } from 'three/tsl'
import { LITE_GPU } from '../utils/lightingMode'

// Frames per shadow redraw. Most of it is the reef, which never moves.
const SHADOW_INTERVAL = LITE_GPU ? 4 : 2

// Which meshes throw and take the sun's shadow. Scenery and animals are built all over the app
// and load at different times, so they are marked here as they appear. Glass-like and unlit
// things (light shafts, bubbles, the water, tap targets) stay out of it.
function markShadows(world) {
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

export default function LightingPipeline() {
  const gl = useThree(state => state.gl)
  const scene = useThree(state => state.scene)
  const camera = useThree(state => state.camera)
  const frame = useRef(0)
  const pipeline = useMemo(() => new RenderPipeline(gl, pass(scene, camera, { samples: 4 })), [gl, scene, camera])
  useEffect(() => () => pipeline.dispose(), [pipeline])

  useFrame(() => {
    if (frame.current % 30 === 0) markShadows(scene)
    if (frame.current % SHADOW_INTERVAL === 0) gl.shadowMap.needsUpdate = true
    frame.current += 1
    pipeline.render()
  }, 1)
  return null
}
