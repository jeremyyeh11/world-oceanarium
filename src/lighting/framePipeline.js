import { BlendMode, HalfFloatType, MaterialBlending, RenderPipeline } from 'three/webgpu'
import {
  Fn, If, cameraPosition, luminance, min, mix, mrt, output, pass, positionWorld, smoothstep, uniform, uv, vec3, vec4,
} from 'three/tsl'
import BloomNode from 'three/examples/jsm/tsl/display/BloomNode.js'
import { surfaceShare, waterTransmittance } from '../utils/heightFog.js'
import { AmbientSplitLighting, ambientLight } from './ambientSplit.js'
import { CEL, cel } from './cel.js'
import { finish } from './finish.js'
import { contactBand, occlusion } from './occlusion.js'
import { createOutline, outlineSource } from './outline.js'

// How the scene becomes a frame (docs/lighting.md): drawn once, multisampled, as light; then contact
// shade, glow and the screen's colours, all in one full-screen draw at the end.
// The cel look (cel.js) has neither shade nor glow, and contour lines (outline.js) if asked for.
//
// Everything the first step (quality.js) asks for is built once, and a lower step only switches parts
// of it off or down. A look's settings are uniforms too. So neither another step nor another reserve
// builds shaders: a step changes in the middle of a dive, where building them froze the picture.

// Without the split there is only the whole colour to darken, sun included, so shade is held back.
const UNSPLIT_SHARE = 0.6

// Glow takes in no more light than this from one pixel, or a single glint would flicker over a
// patch of the screen.
const GLINT_LIMIT = 2

// Glow whose dozen small draws can be left out.
class Glow extends BloomNode {
  active = true

  updateBefore(frame) {
    if (this.active) super.updateBefore(frame)
  }
}

// `most`: the first, dearest step of the list in use.
export function createFramePipeline(renderer, scene, camera, most) {
  const { samples } = most
  // The cel look has no soft light to keep apart: its second buffer, if any, is for the contour lines.
  const split = most.split && !CEL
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
  const lines = CEL && cel.outline.value > 0
  if (lines) {
    const outputs = mrt({ output, outline: outlineSource() })
    outputs.setBlendMode('outline', new BlendMode(MaterialBlending))
    scenePass.setMRT(outputs)
  }
  const light = scenePass.getTextureNode('output')
  const depth = scenePass.getTextureNode('depth')

  const uniforms = {
    occlusionRadius: uniform(4),
    occlusionStrength: uniform(1),
    occlusionOn: uniform(1),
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
  const outline = lines ? createOutline(scenePass.getTextureNode('outline'), light) : null
  let shade = null
  let glow = null
  let built = false

  function build() {
    built = true
    let color = light.rgb
    if (most.occlusion && (!CEL || cel.contact.value > 0)) {
      shade = occlusion(depth, camera, { radius: uniforms.occlusionRadius })
      color = Fn(() => {
        const lit = light.rgb.toVar()
        If(uniforms.occlusionOn.greaterThan(0), () => {
          const distance = scenePass.getViewZNode().negate().toVar()
          const open = shade.sample(distance).pow(uniforms.occlusionStrength)
          if (CEL) lit.mulAssign(contactBand(open, waterTransmittance(distance).g))
          else lit.assign(split
            ? lit.sub(scenePass.getTextureNode('ambient').rgb.mul(open.oneMinus())).max(0)
            // Shade fades with distance as the water hides everything else.
            : lit.mul(mix(1, open, waterTransmittance(distance).g.mul(UNSPLIT_SHARE))))
        })
        return lit
      })()
    }
    if (most.bloom && !CEL) {
      glow = new Glow(glowing(), 1, 0.5, 0)
      glow.setResolutionScale(0.5)
      color = color.add(glow.rgb.mul(uniforms.bloomStrength))
    }
    if (outline) color = outline.draw(color)
    pipeline.outputNode = finish(color, CEL
      ? { contrast: uniforms.contrast.add(cel.gradeContrast), saturation: uniforms.saturation.mul(cel.gradeColour) }
      : uniforms)
    pipeline.needsUpdate = true
  }

  function setStep(step) {
    if (!built) build()
    scenePass.setResolutionScale(step.resolution)
    if (shade) {
      shade.active = Boolean(step.occlusion)
      uniforms.occlusionOn.value = shade.active ? 1 : 0
      if (shade.active) shade.setDetail({ ...step.occlusion, scale: step.occlusion.scale * step.resolution })
    }
    if (glow) glow.active = step.bloom
  }

  // `occlusion` and `post` of a look (data/lightingLooks.js).
  function setLook({ occlusion: contact = {}, post = {} } = {}) {
    outline?.update(renderer, scene.userData.water)
    uniforms.occlusionRadius.value = contact.radius ?? 4
    uniforms.occlusionStrength.value = contact.strength ?? 1
    // Left out, the glow's last picture is still there, and must count for nothing.
    uniforms.bloomStrength.value = glow?.active ? post.bloom?.strength ?? 0 : 0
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
      built = false
      shade?.dispose()
      glow?.dispose()
      scenePass.dispose()
      pipeline.dispose()
    },
  }
}
