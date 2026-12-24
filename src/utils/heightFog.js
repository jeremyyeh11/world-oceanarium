import * as THREE from 'three'
import {
  Fn, cameraPosition, clamp, dot, exp, float, floor, fwidth, max, min, mix, normalWorldGeometry, output,
  positionWorld, renderGroup, sin, smoothstep, uniform, vec3, vec4,
} from 'three/tsl'
import { SUN_DIRECTION } from './sun.js'

// The water itself, as a medium every reserve is seen through (docs/lighting.md). Along each line
// of sight it does two things: it takes light away, red first and then green, and it adds its own
// colour, the daylight scattered toward the eye. That colour depends on height: deep near the sea
// bed, bright up by the surface.
//
// One function gives the water's colour for a line of sight, and both the haze over things (scene
// .fogNode) and the empty water behind them (scene.backgroundNode) use it. Far enough off, a rock
// is exactly the colour of the water behind it, so there is no edge where the sand ends.
//
// The nodes are shared by every 3D view. Their numbers come from the scene being drawn
// (`scene.userData.water`, written by SceneLighting.jsx with waterFor()), so another reserve or
// the Atlas needs no new shaders.

// Everything is lost in the haze between these distances, short of the camera's far plane (200)
// and of the sand's edge.
const VANISH = [105, 185]

const fromScene = (key, initial) => uniform(initial).setGroup(renderGroup)
  .onRenderUpdate(({ scene }, self) => scene?.userData.water?.[key] ?? self.value)

const low = fromScene('low', new THREE.Color(0x03204a))
const mid = fromScene('mid', new THREE.Color(0x0d3f92))
const high = fromScene('high', new THREE.Color(0x2f86dd))
const yLow = fromScene('yLow', -34)
const yHigh = fromScene('yHigh', 4.6)
const reach = fromScene('reach', 40)
const density = fromScene('density', 0.03)
const clear = fromScene('clear', 12)
const loss = fromScene('loss', new THREE.Vector3(1.5, 1, 0.8))
const seabedLight = fromScene('seabedLight', 1)
const glow = fromScene('glow', 0)
const sunLow = fromScene('sunLow', new THREE.Color(0xffffff))

// The sun as it is under water: bent toward straight down.
const SUN_BELOW = new THREE.Vector3(SUN_DIRECTION.x / 1.333, 0, SUN_DIRECTION.z / 1.333)
SUN_BELOW.y = Math.sqrt(1 - SUN_BELOW.lengthSq())

// 0 at the low height, 1 at the high one.
const heightShare = y => smoothstep(yLow, yHigh, y)

// The colour of the water seen along `direction` (unit, world space) through `distance` WU of it.
// The light met on the way comes, on average, from `reach` WU off, or from nearer when something
// stands closer; how high that point lies picks the colour.
export const waterColor = /*@__PURE__*/ Fn(([direction, distance]) => {
  const along = cameraPosition.y.add(direction.y.mul(reach).mul(exp(distance.div(reach).negate()).oneMinus())).toVar()
  const t = heightShare(along).toVar()
  const color = mix(mix(low, mid, t), mix(mid, high, t), t)
  // Water scatters mostly forward, so it is brighter toward the sun's side.
  const towardSun = dot(direction, vec3(SUN_BELOW.x, SUN_BELOW.y, SUN_BELOW.z)).mul(0.5).add(0.5)
  return color.mul(towardSun.mul(towardSun).mul(towardSun).mul(glow).add(1))
})

// The open water along `direction` as the painted surface mirrors it (components/WaterCeiling.jsx): how
// light it is, from 0 (`low`) to 1 (`high`). Two sine waves make the tones' edges wander, each by up to
// this many WU.
const WANDER = 0.7
export const waterTone = /*@__PURE__*/ Fn(([direction]) => {
  const wander = sin(direction.x.mul(5.3).add(direction.y.mul(9)).add(1.1)).add(sin(direction.z.mul(7.1).sub(direction.y.mul(13)).add(direction.x.mul(3.7))))
  const towardSun = dot(direction, vec3(SUN_BELOW.x, SUN_BELOW.y, SUN_BELOW.z)).mul(0.5).add(0.5)
  const t = heightShare(cameraPosition.y.add(direction.y.mul(reach)).add(wander.mul(WANDER)))
  return min(t.mul(towardSun.mul(towardSun).mul(towardSun).mul(glow).add(1)), 1)
})

// The colour of such a tone, `paint` of the way (0 to 1) from an even slope to a stair of `tones` soft steps. The
// eye tells dark tones apart more easily, so those lie closer together, and the darkest is a little lifted.
const DARK_TONES = 0.7
const LIFT = 0.1
export const toneColor = /*@__PURE__*/ Fn(([tone, paint, tones]) => {
  const even = max(tone, 1e-4).pow(DARK_TONES).toVar()
  const x = even.mul(tones).toVar()
  // Each step's edge is a ramp, never less than a pixel wide. Where a pixel covers several steps it gives
  // their average, so nothing far off can flicker.
  const wide = max(fwidth(x), paint.oneMinus(), 1e-4).toVar()
  const from = floor(x.sub(wide.mul(0.5))).toVar()
  const stair = from.add(clamp(x.add(wide.mul(0.5)).sub(from).sub(1).div(wide), 0, 1))
  const stepped = mix(stair, x.sub(0.5), smoothstep(0.6, 1, wide)).div(tones.sub(1))
  const t = mix(paint.mul(LIFT), 1, clamp(mix(even, stepped, paint), 0, 1).pow(1 / DARK_TONES)).toVar()
  return mix(mix(low, mid, t), mix(mid, high, t), t)
})

// What is left of each colour of light after `distance` WU of water (red, green, blue). The first
// `clear` WU cost little, so what is close stays crisp.
export const waterTransmittance = /*@__PURE__*/ Fn(([distance]) => {
  const depth = density.mul(distance).mul(distance).div(distance.add(clear))
  return exp(loss.mul(depth).negate()).mul(smoothstep(VANISH[0], VANISH[1], distance).oneMinus())
})

// The share of a surface's light that reaches the eye, from what the water between leaves (`left`).
// Less daylight gets down to the sea bed; that shadow gathers with distance, so the foreground keeps
// its light. The frame's soft light (lighting/framePipeline.js) takes the same share.
export const surfaceShare = /*@__PURE__*/ Fn(([left]) => (
  mix(1, mix(seabedLight, 1, heightShare(positionWorld.y)), left.g.oneMinus()).mul(left)
))

export const waterFogNode = /*@__PURE__*/ Fn(() => {
  const sight = positionWorld.sub(cameraPosition).toVar()
  const distance = sight.length().max(1e-3).toVar()
  const left = waterTransmittance(distance).toVar()
  const water = waterColor(sight.div(distance), distance)
  return vec4(output.rgb.mul(surfaceShare(left)).add(water.mul(left.oneMinus())), output.a)
})()

export const waterBackgroundNode = /*@__PURE__*/ Fn(() => waterColor(normalWorldGeometry.normalize(), float(1e4)))()

// The sunlight that gets down to the lit point, for the sun's colorNode.
export const sunThroughWater = /*@__PURE__*/ Fn(() => mix(vec3(sunLow), vec3(1), heightShare(positionWorld.y)))()

// ACES (three's own fit) backwards, so the water can be given as the colour wanted on the screen.
const ACES_IN = new THREE.Matrix3().set(0.59719, 0.35458, 0.04823, 0.076, 0.90834, 0.01566, 0.0284, 0.13383, 0.83777).invert()
const ACES_OUT = new THREE.Matrix3().set(1.60475, -0.53108, -0.07367, -0.10208, 1.10813, -0.00605, -0.00327, -0.07276, 1.07602).invert()

// The scene light that ends up as `hex` on the screen after tone mapping at `exposure`.
function sceneColorFor(hex, exposure = 1) {
  const { r, g, b } = new THREE.Color(hex)
  const v = new THREE.Vector3(r, g, b).applyMatrix3(ACES_OUT)
  const unfit = y => {
    const x = Math.min(Math.max(y, 0), 0.98)
    const a = 1 - 0.983729 * x
    const h = 0.0245786 - 0.432951 * x
    const c = -0.000090537 - 0.238081 * x
    return (-h + Math.sqrt(h * h - 4 * a * c)) / (2 * a)
  }
  v.set(unfit(v.x), unfit(v.y), unfit(v.z)).applyMatrix3(ACES_IN).multiplyScalar(0.6 / exposure)
  return new THREE.Color(Math.max(v.x, 0), Math.max(v.y, 0), Math.max(v.z, 0))
}

/**
 * A palette's water, for `scene.userData.water`. `heightFog` (all optional; colours are the ones
 * wanted on the screen):
 *   low, mid, high   the water's colour looking at the sea bed, half way up, and by the surface
 *   yLow, yHigh      the heights (WU) of low and high
 *   reach            how far off (WU) the light seen in open water comes from: less is a flatter,
 *                    murkier look, more a steeper gradient up the screen
 *   clear            distance (WU) before the haze really starts
 *   loss             how fast red, green and blue go, against `density`
 *   seabedLight      light left on far things at the sea bed (1 = all)
 *   sunLow           the sun's colour share left at the sea bed
 *   glow             how much brighter the water is on the sun's side
 * Without it the water is made from the palette's fog colour.
 */
export function waterFor({ fog, density: thickness, exposure, heightFog = {} }) {
  const color = (hex, share) => (hex
    ? sceneColorFor(hex, exposure)
    : sceneColorFor(new THREE.Color(fog).multiplyScalar(share), exposure))
  return {
    low: color(heightFog.low, 0.4),
    mid: color(heightFog.mid, 1),
    high: color(heightFog.high, 2.2),
    yLow: heightFog.yLow ?? -34,
    yHigh: heightFog.yHigh ?? 4.6,
    reach: heightFog.reach ?? 40,
    density: thickness,
    clear: heightFog.clear ?? 12,
    loss: new THREE.Vector3(...(heightFog.loss ?? [1.5, 1, 0.8])),
    seabedLight: heightFog.seabedLight ?? 1,
    glow: heightFog.glow ?? 0,
    sunLow: new THREE.Color(heightFog.sunLow ?? '#ffffff'),
  }
}
