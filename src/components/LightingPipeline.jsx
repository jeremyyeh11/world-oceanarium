import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { createFramePipeline } from '../lighting/framePipeline'
import { chooseQuality, createGovernor } from '../lighting/quality'
import { markShadows } from '../utils/markShadows'

const QUALITY = chooseQuality(typeof window === 'undefined' ? '' : window.location.search)

// Draws the tank (docs/lighting.md), in place of r3f's own render. The sun's shadow map is redrawn
// at its own pace by SceneLighting.jsx. `look`: the reserve's entry in data/lightingLooks.js.
export default function LightingPipeline({ look }) {
  const gl = useThree(state => state.gl)
  const scene = useThree(state => state.scene)
  const camera = useThree(state => state.camera)
  const { tier, forced, steps } = QUALITY
  const pipeline = useMemo(() => createFramePipeline(gl, scene, camera, steps[0]), [gl, scene, camera, steps])
  const governor = useMemo(() => createGovernor(forced ? 1 : steps.length), [forced, steps])
  const step = useRef(-1)
  const frame = useRef(0)

  useEffect(() => () => { step.current = -1; pipeline.dispose() }, [pipeline])

  useFrame(() => {
    // Animals and scenery that turned up since.
    if (frame.current % 30 === 0) markShadows(scene)
    frame.current += 1
    const next = governor.frame(performance.now())
    if (next !== step.current) {
      step.current = next
      pipeline.setStep(steps[next])
      gl.domElement.dataset.quality = `${tier} ${next}`
    }
    pipeline.setLook(look)
    pipeline.render()
  }, 1)
  return null
}
