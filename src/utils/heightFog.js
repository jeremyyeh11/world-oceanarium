import * as THREE from 'three'
import {
  Fn, abs, cameraPosition, clamp, dot, exp, float, floor, fwidth, log, max, min, mix, normalWorldGeometry, output,
  positionWorld, renderGroup, sin, smoothstep, uniform, vec3, vec4,
} from 'three/tsl'
import { CEL, cel, gentle } from '../lighting/cel.js'
import { SUN_DIRECTION } from './sun.js'
import { SURFACE_PLANE_Y } from './waterSurfaceGeometry.js'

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
  // A camera above the surface is the reflection's (utils/waterMirror.js): its line of sight really
  // lies under the water, folded at the surface.
  const seenAt = cameraPosition.y.greaterThan(SURFACE_PLANE_Y).select(float(SURFACE_PLANE_Y).sub(abs(along.sub(SURFACE_PLANE_Y))), along)
  const t = heightShare(seenAt).toVar()
  const color = mix(mix(low, mid, t), mix(mid, high, t), t)
  // Water scatters mostly forward, so it is brighter toward the sun's side.
  const towardSun = dot(direction, vec3(SUN_BELOW.x, SUN_BELOW.y, SUN_BELOW.z)).mul(0.5).add(0.5)
  return color.mul(towardSun.mul(towardSun).mul(towardSun).mul(glow).add(1))
})

// What is left of each colour of light after `distance` WU of water (red, green, blue). The first
// `clear` WU cost little, so what is close stays crisp.
export const smoothTransmittance = /*@__PURE__*/ Fn(([distance]) => {
  const depth = density.mul(distance).mul(distance).div(distance.add(clear))
  return exp(loss.mul(depth).negate()).mul(smoothstep(VANISH[0], VANISH[1], distance).oneMinus())
})

// The cel look (lighting/cel.js) lets both rise in steps. The tones lie on the same scale of colours, so they
// stay the ones a look asks for. The weaker the look, the softer each step and the nearer all of them to
// an even slope: a hint of layers at most.

// `x` rounded down, each step's edge a ramp `width` wide and never less than a pixel. Where a pixel
// covers several steps it gives their average, so nothing far off can flicker or line up.
export const steps = /*@__PURE__*/ Fn(([x, width]) => {
  const w = max(fwidth(x), width, 1e-4).toVar()
  const from = floor(x.sub(w.mul(0.5))).toVar()
  const stair = from.add(clamp(x.add(w.mul(0.5)).sub(from).sub(1).div(w), 0, 1))
  return mix(stair, x.sub(0.5), smoothstep(0.6, 1, w))
})

// How light the open water is along `direction`, 0 (the low colour) to 1 (the high one), before it
// is cut into tones. The edges between tones follow it: they dip on the sun's side, wander a little,
// and hang still in the world as the camera turns. `share`: how much of the water met on the way to
// the open water's colour lies in front, 1 for the open water itself.
export const waterTone = /*@__PURE__*/ Fn(([direction, share]) => {
  const wander = sin(direction.x.mul(5.3).add(direction.y.mul(9)).add(1.1)).add(sin(direction.z.mul(7.1).sub(direction.y.mul(13)).add(direction.x.mul(3.7))))
  const along = cameraPosition.y.add(direction.y.mul(reach).mul(share)).add(wander.mul(cel.waterWave).mul(cel.strength)).toVar()
  const seenAt = cameraPosition.y.greaterThan(SURFACE_PLANE_Y).select(float(SURFACE_PLANE_Y).sub(abs(along.sub(SURFACE_PLANE_Y))), along)
  const towardSun = dot(direction, vec3(SUN_BELOW.x, SUN_BELOW.y, SUN_BELOW.z)).mul(0.5).add(0.5)
  return min(heightShare(seenAt).mul(towardSun.mul(towardSun).mul(towardSun).mul(glow).add(1)), 1)
})

// The colour for such a tone, stepped, or flowing into the next as `soft` nears 1. The eye tells dark
// tones apart more easily, so those lie closer together.
const DARK_TONES = 0.7
export const toneColor = /*@__PURE__*/ Fn(([tone, soft]) => {
  const even = max(tone, 1e-4).pow(DARK_TONES).toVar()
  const stepped = steps(even.mul(cel.waterTones), max(soft, gentle)).div(cel.waterTones.sub(1))
  const level = clamp(mix(even, stepped, cel.strength), 0, 1)
  const t = mix(cel.waterDeep.mul(cel.strength), 1, level.pow(1 / DARK_TONES)).toVar()
  return mix(mix(low, mid, t), mix(mid, high, t), t)
})

// An animal crosses the haze's edges as it swims, and would flash from one layer to the next, and an edge
// across a pale fan looks like a cut, so the haze on both is smooth. (`fishLook` is on every fish,
// `capacity` on a school drawn as one, `wiggle` on the sardines, `isCoral` on corals.)
const isAlive = ({ userData, material }) => userData.fishLook || userData.capacity || material?.userData?.wiggle || material?.userData?.isCoral
const smoothHaze = uniform(0).onObjectUpdate(({ object }) => (object && isAlive(object) ? 1 : 0))

// Where a thing stands in the water. An edge of haze across a stone looks like a fold in it, so each rock
// has the haze, and the sunlight, of one point (`standsAtNode` of its material): the farther rock is the paler
// sheet, and as the camera moves a whole sheet changes slowly. In a weaker look each part of the rock
// stays nearly where it is, or a pillar's foot would be as pale as its middle and look like glass.
const isSheet = material => Boolean(material?.standsAtNode)
const standsAt = /*@__PURE__*/ Fn(({ material }) => (isSheet(material) ? mix(positionWorld, material.standsAtNode, cel.strength.pow(3)) : positionWorld))()

// What the haze leaves, the same for all three colours before each takes its own loss. A little left
// shows more than a little lost, so the far layers lie closer together.
const FAR_LAYERS = 0.65
// The first of them has no edge: close by, it would slide over the sand with every move of the camera.
const FIRST_LAYER = [0.6, 0.8]
const celTransmittance = /*@__PURE__*/ Fn(([distance]) => {
  const depth = density.mul(distance).mul(distance).div(distance.add(clear))
  const clean = exp(depth.negate()).mul(smoothstep(VANISH[0], VANISH[1], distance).oneMinus()).toVar()
  const p = positionWorld
  const wander = sin(p.x.mul(0.19).add(sin(p.z.mul(0.13)).mul(1.7))).add(sin(p.z.mul(0.23).add(p.x.mul(0.07)))).mul(0.5)
  const layer = clean.pow(FAR_LAYERS).oneMinus().mul(cel.hazeSteps).add(wander.mul(cel.hazeWave))
  const stepped = clamp(steps(layer, gentle).div(cel.hazeSteps.sub(1)), 0, 1).oneMinus().pow(1 / FAR_LAYERS)
  const layered = max(smoothHaze, smoothstep(FIRST_LAYER[0], FIRST_LAYER[1], clean)).oneMinus().mul(cel.strength)
  return exp(loss.mul(log(max(mix(clean, stepped, layered), 1e-5))))
})

// The same for a rock, which keeps its own colour until it stands well back.
const sheetTransmittance = distance => smoothTransmittance(distance.mul(mix(1, smoothstep(clear.mul(0.4), clear.mul(1.6), distance), cel.strength)))

// The water in front of a thing. Over the sea bed its tones are stepped too, as contours of the ground.
// Over an animal or coral they flow into each other, and a rock has one tone, or things would look made of
// glass, until in the last layer of haze they are the open water's own.
const celHaze = /*@__PURE__*/ Fn(([direction, distance, left], { material }) => {
  const lost = left.g.oneMinus().toVar()
  const share = mix(exp(distance.div(reach).negate()).oneMinus(), 1, smoothstep(0.5, 0.95, lost))
  const gone = smoothstep(0.95, 0.999, lost).toVar()
  const tone = waterTone(direction, share)
  if (isSheet(material)) return toneColor(mix(tone, waterTone(positionWorld.sub(cameraPosition).normalize(), 1), gone), gone.oneMinus())
  const ground = smoothstep(0.6, 0.8, normalWorldGeometry.y).mul(smoothHaze.oneMinus())
  return toneColor(tone, max(gone, ground).oneMinus())
})

export const waterTransmittance = CEL ? celTransmittance : smoothTransmittance

// The share of a surface's light that reaches the eye, from what the water between leaves (`left`).
// Less daylight gets down to the sea bed; that shadow gathers with distance, so the foreground keeps
// its light. The frame's soft light (lighting/framePipeline.js) takes the same share.
export const surfaceShare = /*@__PURE__*/ Fn(([left]) => (
  mix(1, mix(seabedLight, 1, heightShare(standsAt.y)), left.g.oneMinus()).mul(left)
))

export const waterFogNode = /*@__PURE__*/ Fn(({ material }) => {
  const sight = standsAt.sub(cameraPosition).toVar()
  const distance = sight.length().max(1e-3).toVar()
  const left = (isSheet(material) ? sheetTransmittance : waterTransmittance)(distance).toVar()
  const water = CEL ? celHaze(sight.div(distance), distance, left) : waterColor(sight.div(distance), distance)
  return vec4(output.rgb.mul(surfaceShare(left)).add(water.mul(left.oneMinus())), output.a)
})()

export const waterBackgroundNode = /*@__PURE__*/ Fn(() => {
  const direction = normalWorldGeometry.normalize()
  return CEL ? toneColor(waterTone(direction, 1), 0) : waterColor(direction, float(1e4))
})()

// The sunlight that gets down to the lit point, for the sun's colorNode.
export const sunThroughWater = /*@__PURE__*/ Fn(() => mix(vec3(sunLow), vec3(1), heightShare(standsAt.y)))()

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
