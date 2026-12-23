import * as THREE from 'three'
import { cameraPosition, mix, positionWorld, renderGroup, smoothstep, texture, uniform, vec2, vec3 } from 'three/tsl'
import { gentle } from '../lighting/cel.js'
import { crisp } from '../lighting/celLight.js'
import { SUN_DIRECTION } from './sun.js'

// Sunlight caustics: the bright, shifting net of light that a rippled surface throws into shallow
// water. The net belongs to the sun, not to the things it falls on: SceneLighting multiplies the
// sun's colour by sunCaustics() (its light's `colorNode`), so every lit surface takes it with its
// own angle to the sun and inside the sun's real shadows, and no material mentions it. Projected in
// world space along the sun's rays, so it lies on the rock and stays put as the camera moves.
//
// The pattern is a real one: a tile of rippled surface is traced on the CPU once, its rays bent and
// gathered where they land, which gives the thin branching threads with their bright knots. Red and
// blue bend a little less and a little more than green, so the threads have the faint coloured edges
// real ones do, at no cost when drawing. The texture's alpha holds the same net out of focus.
//
// Two reads per fragment: the net, and the same net smaller and drifting the other way, which
// brightens and dims the large one and pushes it about, so the threads writhe instead of sliding.
// Both average 1, so a tank keeps its brightness whatever the net does. It weakens and goes soft
// with depth and with distance, before it can shimmer.

const TEXTURE_SIZE = 256
// Rays per side; two per texel are enough once each is shared between its four nearest texels.
const RAYS = 512
const RIPPLES = 26
// How far the light has travelled since the surface, as a share of the tile: more is a tighter net
// (red, green, blue, and the soft copy, which has not come to a focus yet).
const FOCUS = [0.0365, 0.0385, 0.0405, 0.016]
// Where the light piles up in a knot, no brighter than this many times the average.
const BRIGHTEST = 6
// A landscape's `strength` of 1 takes this share of the sun off its darkest cells and piles it up in
// the threads.
const CONTRAST = 0.55

// The clock, written once a frame (Environment.jsx). In the per-render group, so it also reaches
// the still rock and corals, whose own uniforms the renderer does not send again every frame.
export const CAUSTIC_TIME = uniform(0).setGroup(renderGroup)

let causticTexture = null

function causticMap() {
  if (causticTexture) return causticTexture
  let seed = 1234567
  const rand = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  // The surface's slope at each ray: ripples with whole numbers of waves across, so the tile repeats.
  const slopeX = new Float32Array(RAYS * RAYS)
  const slopeY = new Float32Array(RAYS * RAYS)
  const cos = new Float32Array(RAYS)
  const sin = new Float32Array(RAYS)
  for (let ripple = 0; ripple < RIPPLES; ripple++) {
    const length = 3 + 7 * rand() ** 1.2
    const angle = rand() * Math.PI * 2
    const phase = rand() * Math.PI * 2
    const wavesX = Math.round(length * Math.cos(angle))
    const wavesY = Math.round(length * Math.sin(angle))
    const height = 1 / (wavesX * wavesX + wavesY * wavesY)
    for (let i = 0; i < RAYS; i++) {
      cos[i] = Math.cos((Math.PI * 2 * wavesX * i) / RAYS)
      sin[i] = Math.sin((Math.PI * 2 * wavesX * i) / RAYS)
    }
    for (let j = 0; j < RAYS; j++) {
      const across = (Math.PI * 2 * wavesY * j) / RAYS + phase
      const c = Math.cos(across) * height
      const s = Math.sin(across) * height
      for (let i = 0, ray = j * RAYS; i < RAYS; i++, ray++) {
        const slope = cos[i] * c - sin[i] * s
        slopeX[ray] += slope * wavesX
        slopeY[ray] += slope * wavesY
      }
    }
  }
  // Each ray lands a little way down its slope and leaves its share of light there.
  const light = new Float32Array(TEXTURE_SIZE * TEXTURE_SIZE * 4)
  const wrap = TEXTURE_SIZE - 1
  const step = TEXTURE_SIZE / RAYS
  const share = step * step
  FOCUS.forEach((focus, channel) => {
    const reach = focus * TEXTURE_SIZE
    for (let j = 0, ray = 0; j < RAYS; j++) {
      for (let i = 0; i < RAYS; i++, ray++) {
        const x = i * step + slopeX[ray] * reach + TEXTURE_SIZE * 4
        const y = j * step + slopeY[ray] * reach + TEXTURE_SIZE * 4
        const column = Math.floor(x)
        const row = Math.floor(y)
        const fx = x - column
        const fy = y - row
        const top = (row & wrap) * TEXTURE_SIZE
        const bottom = ((row + 1) & wrap) * TEXTURE_SIZE
        const left = column & wrap
        const right = (column + 1) & wrap
        light[(top + left) * 4 + channel] += share * (1 - fx) * (1 - fy)
        light[(top + right) * 4 + channel] += share * fx * (1 - fy)
        light[(bottom + left) * 4 + channel] += share * (1 - fx) * fy
        light[(bottom + right) * 4 + channel] += share * fx * fy
      }
    }
  })
  // Half floats: 8 bits band across the smooth dark cells on pale sand.
  const data = new Uint16Array(light.length)
  for (let i = 0; i < light.length; i++) data[i] = THREE.DataUtils.toHalfFloat(Math.min(light[i], BRIGHTEST))
  causticTexture = new THREE.DataTexture(data, TEXTURE_SIZE, TEXTURE_SIZE, THREE.RGBAFormat, THREE.HalfFloatType)
  causticTexture.name = 'caustics'
  causticTexture.wrapS = THREE.RepeatWrapping
  causticTexture.wrapT = THREE.RepeatWrapping
  causticTexture.magFilter = THREE.LinearFilter
  causticTexture.minFilter = THREE.LinearMipmapLinearFilter
  causticTexture.generateMipmaps = true
  causticTexture.anisotropy = 4
  causticTexture.needsUpdate = true
  return causticTexture
}

/**
 * What the ripples do to the sun at a point under water: a colour factor, 1 on average, for the sun
 * light's `colorNode` (sun colour x this). null settings give plain sun. settings (landscapes.js
 * `caustics`):
 *   strength   the net's contrast (0.3 is subtle, 1 is strong)
 *   scale      WU across one tile of the pattern (about six cells)
 *   speed      drift, tiles per second
 *   depth      [yLow, yHigh, share]: at yLow and below only `share` of the contrast is left, blurred
 *   fade       [start, end] camera distance (WU) over which it blurs and fades out
 */
export function sunCaustics(settings) {
  if (!settings) return vec3(1)
  const [depthLow, depthHigh, depthShare] = settings.depth
  const [fadeStart, fadeEnd] = settings.fade
  // Where this point's sunray came through the surface, in tiles.
  const slant = vec2(-SUN_DIRECTION.x / SUN_DIRECTION.y, -SUN_DIRECTION.z / SUN_DIRECTION.y)
  const tile = positionWorld.xz.add(slant.mul(positionWorld.y)).div(settings.scale).toVar()
  const drift = CAUSTIC_TIME.mul(settings.speed).toVar()
  const shallow = smoothstep(depthLow, depthHigh, positionWorld.y).toVar()
  const distance = positionWorld.distance(cameraPosition).toVar()
  const near = smoothstep(fadeStart, fadeEnd, distance).oneMinus()
  const contrast = near.mul(mix(depthShare, 1, shallow)).mul(settings.strength)
  // Deep or far off, the light is out of focus.
  const blur = smoothstep(fadeStart * 0.4, fadeEnd * 0.8, distance).max(shallow.oneMinus().mul(0.55))

  const map = causticMap()
  const small = texture(map, tile.mul(2.3).add(vec2(0.31, 0.57)).sub(drift.mul(vec2(1.2, 1.9)))).toVar()
  const push = small.a.sub(1).mul(vec2(0.022, -0.017))
  const large = texture(map, tile.add(drift.mul(vec2(0.71, 0.43))).add(push)).toVar()
  const net = mix(large.rgb, large.aaa, blur).mul(mix(small.rgb, small.aaa, blur).mul(0.45).add(0.55))
  return net.sub(1).mul(contrast.mul(CONTRAST)).add(1).max(0)
}

// The threads of the net sunCaustics() gave, for the cel look's bands (docs/lighting.md): 1 on them and 0
// between, softer the weaker the look.
const THREAD = 1.25 // where a thread begins, as a colour factor for the sun
export const celCaustics = net => crisp(net.g, THREAD, gentle)
