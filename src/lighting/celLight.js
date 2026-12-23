import * as THREE from 'three'
import { LightsNode, Lighting, MeshStandardNodeMaterial, PhysicalLightingModel } from 'three/webgpu'
import {
  Fn, cameraViewMatrix, diffuseColor, dot, faceDirection, float, floor, fract, fwidth, max, min, mix, normalView, normalViewGeometry,
  positionView, renderGroup, smoothstep, uniform, vec3, vec4,
} from 'three/tsl'
import { CEL, cel, gentle } from './cel.js'

// How a surface takes the light in the cel look (docs/lighting.md): the sun in three bands and the light
// from all round in three tones, mixed with three's own light, relief and shine by `cel.strength`. It takes
// the place of three's lighting model wherever a standard material is lit (CelLightsNode below), so no
// material asks for it.
//
// A shadow thrown on something and a side turned from the sun are the same band, so they join into
// one shape. A flat facet has one angle to the sun, so it is one flat tone.

const LUMA = vec3(0.2126, 0.7152, 0.0722)

// 0 below `edge`, 1 above it, with a line one pixel wide between, or `soft` wide if that is more.
// `value` must be continuous: its slope on the screen gives the pixel's width.
export const crisp = (value, edge, soft = 0.0001) => value.sub(edge).div(max(fwidth(value), soft)).add(0.5).clamp()

// The light from all round in its three tones, written per scene by SceneLighting.jsx
// (`scene.userData.softLight`), so another reserve or the Atlas needs no new shaders.
const tone = key => uniform(new THREE.Color(0x0d3f92)).setGroup(renderGroup)
  .onRenderUpdate(({ scene }, self) => scene?.userData.softLight?.[key] ?? self.value)
const softUp = tone('up')
const softSide = tone('side')
const softDown = tone('down')

// A value from 0 to 1 pulled to `steps` + 1 even levels. The edges between are one pixel wide at full
// strength, and wider below it until nothing is pulled. Where a picture is busier than the pixels can
// show, the levels give way to the picture's own average, or they would sparkle.
export const levels = /*@__PURE__*/ Fn(([value, steps]) => {
  const level = value.clamp().mul(steps).toVar()
  const wide = fwidth(level).toVar()
  const stepped = floor(level).add(fract(level).sub(0.5).div(max(wide, gentle, 0.0001)).add(0.5).clamp())
  return mix(level, stepped, wide.mul(2.5).oneMinus().clamp()).div(steps)
})

// A colour with its brightness pulled to a few even steps. Hue stays.
export const fewTones = /*@__PURE__*/ Fn(([colour, steps]) => {
  const brightest = max(colour.r, max(colour.g, colour.b)).max(1e-4).toVar()
  const flat = colour.mul(levels(brightest.pow(1 / 2.2), steps).pow(2.2).div(brightest)).toVar()
  return mix(vec3(dot(flat, LUMA)), flat, cel.pictureColour).max(0)
})

// How wide the bands' edges would be in the smooth look, in the sine of an angle; `cel.strength` draws them
// in from there. Those within the light are gentler.
const WIDE = 0.36
const LIT_WIDE = 0.6
// How many times gentler an animal's facet changes band within the light than at the edge of the shade.
const LIT_SOFT = 4

// An edge with soft shoulders: `narrow` wide at full strength, `wide` at none.
const edge = (value, at, narrow, wide = WIDE) => smoothstep(0, 1, crisp(value, at, mix(wide, narrow, cel.strength)))

// Three's own light and the bands are both worked out, and `cel.strength` mixes them.
class CelLightingModel extends PhysicalLightingModel {
  // `like`: the model this one stands in for. `drawn`: the material paints itself in calm tones, and its
  // shape is smooth.
  constructor({ like = null, drawn = false } = {}) {
    super()
    if (like) Object.assign(this, like)
    this.drawn = drawn
  }

  start(builder) {
    const { material } = builder
    this.coral = material.userData.isCoral
    // A fine relief would break the bands into crumbs, so there only the shape itself counts, or the
    // normal a material works out in nodes.
    let normal = normalView
    if (material.normalMap && (!material.normalNode || this.coral)) {
      normal = normalViewGeometry
      if (material.side === THREE.DoubleSide) normal = normal.mul(faceDirection)
      else if (material.side === THREE.BackSide) normal = normal.negate()
    }
    this.normal = normal.toVar()
    this.height = dot(this.normal, cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz).toVar()
    // Fans and seagrass let much of the light through to themselves and their neighbours: only part of a
    // thrown shadow falls on them, and their shade keeps more of their own colour. A fan, a sheet of round
    // branches, is lit the same whichever way it stands.
    this.fan = this.coral && material.alphaToCoverage
    this.thin = this.fan || material.userData.isGrass
    // Animals and corals come in tones too (utils/fishSituationalLight.js, utils/coralPaint.js).
    this.animal = material.userData.isAnimal
    const flat = this.drawn || this.coral || this.animal
    this.colour = (flat ? diffuseColor.rgb : fewTones(diffuseColor.rgb, cel.tones)).toVar()
    this.soft = this.drawn ? float(0.0001) : cel.facetSoft
    // Grass takes its shadow gently, or a passing animal would make it flash.
    this.shadowSoft = material.receivedShadowPositionNode ? 0.7 : 0.0001
    this.banded = vec3(0).toVar()
    super.start(builder)
  }

  direct(light, builder) {
    const { lightDirection, lightColor, lightNode } = light
    // The reserve's sun keeps its colour and its caustics apart (SceneLighting.jsx), which leaves
    // the bare shadow here. Any other light throws none.
    const own = lightNode.light?.userData.cel
    super.direct(own ? { ...light, lightColor: lightColor.mul(own.colour).mul(own.net) } : light, builder)
    const facing = dot(this.normal, lightDirection).toVar()
    let open = own ? edge(lightColor.g, cel.shadowEdge, this.shadowSoft, 1) : float(1)
    if (this.thin) open = open.mul(0.4).add(0.6)
    // Corals are too knobbly for two bands of sun: they have one, in between.
    const lit = (this.fan ? open : min(edge(facing, cel.sunEdge, this.soft), open)).toVar()
    // Within the light an animal's facets part gently, or a broad flank would be a chequerboard.
    let full = min(edge(facing, cel.sunFullEdge, this.soft.mul(LIT_SOFT), LIT_WIDE), open).toVar()
    // On an animal far off, the brightest band is a line finer than a pixel along its back, which would
    // sparkle as it swims.
    if (this.animal) full = full.mul(smoothstep(25, 70, positionView.length()).oneMinus())
    const strength = (own ? own.colour : lightColor).div(Math.PI).toVar()
    let share = this.coral ? lit.mul(cel.sunMid.add(cel.sunFull).mul(0.5)) : mix(lit.mul(cel.sunMid), cel.sunFull, full)
    if (own?.caustics && !this.coral) share = share.add(own.caustics.mul(full).mul(cel.causticLight))
    this.banded.addAssign(this.colour.mul(strength).mul(share))
  }

  // Comes after every light.
  indirect(builder) {
    super.indirect(builder)
    const { reflectedLight, ambientOcclusion } = builder.context
    const up = edge(this.height, cel.softUpEdge, this.soft)
    const down = edge(this.height.negate(), cel.softDownEdge, this.soft)
    const own = this.fan ? softUp : mix(mix(softSide, softUp, up), softDown, down)
    const light = mix(softSide, own, cel.softSpread).mul(cel.softLight).toVar()
    // Even a dark thing in shadow takes some of the water's colour, so no shadow is black.
    const washed = mix(this.colour, vec3(dot(this.colour, LUMA).max(cel.washFloor)), cel.wash.mul(this.thin ? 0.4 : 1).mul(cel.strength))
    const { directDiffuse, directSpecular, indirectDiffuse, indirectSpecular } = reflectedLight
    directDiffuse.assign(mix(directDiffuse, this.banded, cel.strength))
    indirectDiffuse.assign(mix(indirectDiffuse, washed.mul(light).mul(ambientOcclusion), cel.strength))
    // The bands have no shine.
    for (const shine of [directSpecular, indirectSpecular]) shine.mulAssign(gentle)
  }
}

// For scenery that paints itself in flat tones (components/sceneryMaterials.js).
export class DrawnNodeMaterial extends MeshStandardNodeMaterial {
  static get type() {
    return 'DrawnNodeMaterial'
  }

  setupLightingModel() {
    return new CelLightingModel({ drawn: true })
  }
}

// The scene's lights, handing every standard material the cel model.
export class CelLightsNode extends LightsNode {
  static get type() {
    return 'CelLightsNode'
  }

  setup(builder) {
    const { context } = builder
    const like = context.lightingModel
    if (CEL && like instanceof PhysicalLightingModel && !(like instanceof CelLightingModel)) context.lightingModel = new CelLightingModel({ like })
    const { lightingModel } = context
    if (!lightingModel) return super.setup(builder)
    const { finish } = lightingModel
    lightingModel.finish = current => {
      finish.call(lightingModel, current)
      this.finished(current)
    }
    const outgoing = super.setup(builder)
    lightingModel.finish = finish
    return outgoing
  }

  // For a kind of lights that wants something from each lit pixel (ambientSplit.js).
  finished() {}
}

export class CelLighting extends Lighting {
  createNode(lights = []) {
    return new CelLightsNode().setLights(lights)
  }
}

// Lights everything the renderer draws by itself: the reflection, the Atlas, phones. The frame's own
// pass brings its lights along (lighting/ambientSplit.js).
export function useCelLights(renderer) {
  if (CEL && !(renderer.lighting instanceof CelLighting)) renderer.lighting = new CelLighting()
}

// The light a face looking straight up, level or straight down gets from all round, from
// `skyAt(up, color)`, the painted environment's colour toward a height (sine of its angle). Under a
// strong sun they are raised together, so shade stays a colour and never sinks to black. `sun`: the
// sun's light (Color).
export function softTones(skyAt, sun) {
  const tones = { up: new THREE.Color(0), side: new THREE.Color(0), down: new THREE.Color(0) }
  const color = new THREE.Color()
  const STEPS = 128
  for (let i = 0; i < STEPS; i += 1) {
    const up = ((i + 0.5) / STEPS) * 2 - 1
    const slice = 2 / STEPS
    skyAt(up, color)
    const add = (sum, share) => { sum.r += color.r * share; sum.g += color.g * share; sum.b += color.b * share }
    add(up > 0 ? tones.up : tones.down, 2 * Math.abs(up) * slice)
    add(tones.side, (2 / Math.PI) * Math.sqrt(1 - up * up) * slice)
  }
  const luma = ({ r, g, b }) => r * 0.2126 + g * 0.7152 + b * 0.0722
  const least = (cel.shade.value * luma(sun) * cel.sunFull.value) / Math.PI
  const raise = Math.max(1, least / Math.max(luma(tones.side), 1e-4))
  // What faces down over a dark sea bed would be a hole in the picture.
  tones.down.lerp(tones.side, 0.35)
  for (const key in tones) tones[key].multiplyScalar(raise)
  return tones
}
