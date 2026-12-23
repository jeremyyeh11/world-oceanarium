import { Lighting } from 'three/webgpu'
import { property } from 'three/tsl'
import { CelLightsNode } from './celLight.js'

// Ambient occlusion should take away the soft light from all round, never the sun's own beam. This
// catches that soft share of each lit pixel while the material is being shaded, so the scene can be
// drawn once, with the share in a second buffer, and occluded afterwards. (three's own way,
// builtinAOContext, needs the occlusion before shading, so it draws every fish and rock twice.)

// The soft light leaving the surface, before the water. Zero on anything unlit.
export const ambientLight = property('vec3', 'AmbientLight')

class AmbientSplitLightsNode extends CelLightsNode {
  static get type() {
    return 'AmbientSplitLightsNode'
  }

  // Called with the lighting model in use, the cel one included.
  finished({ context: { reflectedLight }, renderer }) {
    if (!renderer.getMRT()?.has('ambient')) return
    ambientLight.assign(reflectedLight.indirectDiffuse.add(reflectedLight.indirectSpecular))
  }
}

// For a PassNode's `lighting`.
export class AmbientSplitLighting extends Lighting {
  createNode(lights = []) {
    return new AmbientSplitLightsNode().setLights(lights)
  }
}
