import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { createFramePipeline } from '../lighting/framePipeline'
import { placeScene, releaseScene } from '../lighting/placedScene'
import { chooseQuality, createGovernor, redraws } from '../lighting/quality'
import { markShadows } from '../utils/markShadows'

const QUALITY = chooseQuality(typeof window === 'undefined' ? '' : window.location.search)

// Draws the tank (docs/lighting.md), in place of r3f's own render. The sun's shadow map and the
// surface's reflection are redrawn by SceneLighting.jsx and WaterCeiling.jsx, before this, as often as
// `redraws` allows. `look`: the reserve's entry in data/lightingLooks.js. `hidden`: nobody sees it.
export default function LightingPipeline({ look, hidden = false }) {
  const gl = useThree(state => state.gl)
  const scene = useThree(state => state.scene)
  const camera = useThree(state => state.camera)
  const { tier, forced, steps, luxury } = QUALITY
  const pipeline = useMemo(() => createFramePipeline(gl, scene, camera, steps[0]), [gl, scene, camera, steps])
  const governor = useMemo(() => createGovernor(forced ? 1 : steps.length, luxury), [forced, steps, luxury])
  const step = useRef(-1)
  const frame = useRef(0)

  useEffect(() => () => { step.current = -1; pipeline.dispose() }, [pipeline])

  useFrame(() => {
    // Animals and scenery that turned up since.
    if (frame.current % 30 === 0) markShadows(scene)
    frame.current += 1
    redraws.frame += 1
    // Behind the loading screen, frames wait on the files being decoded, not on the graphics card.
    const next = hidden ? Math.max(step.current, 0) : governor.frame(performance.now())
    if (next !== step.current) {
      step.current = next
      pipeline.setStep(steps[next])
      redraws.mirrorEvery = steps[next].mirrorEvery
      redraws.shadowEvery = steps[next].shadowEvery
      gl.domElement.dataset.quality = `${tier} ${next}`
    }
    pipeline.setLook(look)
    // Unless the reflection already has (utils/waterMirror.js).
    placeScene(gl, scene)
    try {
      pipeline.render()
    } finally {
      releaseScene()
    }
  }, 1)
  return null
}
