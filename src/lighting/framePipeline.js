import { BlendMode, HalfFloatType, MaterialBlending, RenderPipeline } from 'three/webgpu'
import {
  Fn, cameraPosition, luminance, min, mix, mrt, output, pass, positionWorld, smoothstep, uniform, uv, vec3, vec4,
} from 'three/tsl'
import { bloom } from 'three/examples/jsm/tsl/display/BloomNode.js'
import { surfaceShare, waterTransmittance } from '../utils/heightFog.js'
import { AmbientSplitLighting, ambientLight } from './ambientSplit.js'
import { finish } from './finish.js'
import { occlusion } from './occlusion.js'

// How the scene becomes a frame (docs/lighting.md): drawn once, multisampled, as light; then contact
// shade, glow and the screen's colours, all in one full-screen draw at the end.
//
// The step (quality.js) decides what is in that last draw. A look's settings are uniforms, so
// changing reserves rebuilds no shaders.

// Without the split there is only the whole colour to darken, sun included, so shade is held back.
const UNSPLIT_SHARE = 0.6

// Glow takes in no more light than this from one pixel, or a single glint would flicker over a
// patch of the screen.
const GLINT_LIMIT = 2

export function createFramePipeline(renderer, scene, camera, { samples, split }) {
  const scenePass = pass(scene, camera, { samples, type: HalfFloatType })
  if (split) {
    scenePass.lighting = new AmbientSplitLighting()
    // Dimmed just as the colour is (scene.fogNode), or shade would take more than the soft light left.
    const share = surfaceShare(waterTransmittance(positionWorld.distance(cameraPosition)))
    const outputs = mrt({ output, ambient: vec4(ambientLight.mul(share), output.a) })
    // See-through things cover the soft light behind them as they cover its colour.
    outputs.setBlendMode('ambient', new BlendMode(MaterialBlending))
    scenePass.setMRT(outputs)
  }
  const light = scenePass.getTextureNode('output')
  const depth = scenePass.getTextureNode('depth')

  const uniforms = {
    occlusionRadius: uniform(4),
    occlusionStrength: uniform(1),
    bloomStrength: uniform(0),
    bloomSurface: uniform(1),
    bloomSolid: uniform(3),
    contrast: uniform(1),
    saturation: uniform(1),
  }

  // What glows: the water's surface above one brightness, solid things above a higher one, so sunlit
  // sand stays sand. (The surface leaves no depth behind.)
  const glowing = Fn(() => {
    const color = min(light.sample(uv()).rgb, vec3(GLINT_LIMIT)).toVar()
    const from = depth.sample(uv()).r.greaterThan(0.99999).select(uniforms.bloomSurface, uniforms.bloomSolid)
    return vec4(color.mul(smoothstep(from, from.mul(2), luminance(color))), 1)
  })

  const pipeline = new RenderPipeline(renderer)
  pipeline.outputColorTransform = false
  let effects = []

  function setStep(step) {
    for (const effect of effects) effect.dispose()
    effects = []
    scenePass.setResolutionScale(step.resolution)
    let color = light.rgb
    if (step.occlusion) {
      const { scale, slices, steps } = step.occlusion
      const shade = occlusion(depth, camera, { scale: scale * step.resolution, slices, steps, radius: uniforms.occlusionRadius })
      effects.push(shade)
      const distance = scenePass.getViewZNode().negate().toVar()
      const open = shade.sample(distance).pow(uniforms.occlusionStrength)
      color = split
        ? color.sub(scenePass.getTextureNode('ambient').rgb.mul(open.oneMinus())).max(0)
        // Shade fades with distance as the water hides everything else.
        : color.mul(mix(1, open, waterTransmittance(distance).g.mul(UNSPLIT_SHARE)))
    }
    if (step.bloom) {
      const glow = bloom(glowing(), 1, 0.5, 0)
      glow.setResolutionScale(0.5)
      effects.push(glow)
      color = color.add(glow.rgb.mul(uniforms.bloomStrength))
    }
    pipeline.outputNode = finish(color, uniforms)
    pipeline.needsUpdate = true
  }

  // `occlusion` and `post` of a look (data/lightingLooks.js).
  function setLook({ occlusion: shade = {}, post = {} } = {}) {
    uniforms.occlusionRadius.value = shade.radius ?? 4
    uniforms.occlusionStrength.value = shade.strength ?? 1
    uniforms.bloomStrength.value = post.bloom?.strength ?? 0
    uniforms.bloomSurface.value = post.bloom?.surface ?? 1
    uniforms.bloomSolid.value = post.bloom?.solid ?? 3
    uniforms.contrast.value = post.contrast ?? 1
    uniforms.saturation.value = post.saturation ?? 1
  }

  return {
    setStep,
    setLook,
    render: () => pipeline.render(),
    dispose() {
      for (const effect of effects) effect.dispose()
      scenePass.dispose()
      pipeline.dispose()
    },
  }
}
