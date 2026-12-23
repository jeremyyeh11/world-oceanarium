import * as THREE from 'three'
import { cameraPosition, fwidth, mix, positionWorld, renderGroup, smoothstep, texture, uniform, vec2, vec3 } from 'three/tsl'
import { cel } from '../lighting/cel.js'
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
 * position: the lit point in world space, for a caller that is not shading a surface.
 */
export function sunCaustics(settings, position = positionWorld) {
  if (!settings) return vec3(1)
  const { tile, drift, contrast, blur } = placeNet(settings, position)
  const map = causticMap()
  const small = texture(map, tile.mul(2.3).add(vec2(0.31, 0.57)).sub(drift.mul(vec2(1.2, 1.9)))).toVar()
  const push = small.a.sub(1).mul(vec2(0.022, -0.017))
  const large = texture(map, tile.add(drift.mul(vec2(0.71, 0.43))).add(push)).toVar()
  const net = mix(large.rgb, large.aaa, blur).mul(mix(small.rgb, small.aaa, blur).mul(0.45).add(0.55))
  return net.sub(1).mul(contrast.mul(CONTRAST)).add(1).max(0)
}

// Where a point lies on the net, and how strongly and how softly the net shows there.
function placeNet(settings, position) {
  const [depthLow, depthHigh, depthShare] = settings.depth
  const [fadeStart, fadeEnd] = settings.fade
  // Where this point's sunray came through the surface, in tiles.
  const slant = vec2(-SUN_DIRECTION.x / SUN_DIRECTION.y, -SUN_DIRECTION.z / SUN_DIRECTION.y)
  const tile = position.xz.add(slant.mul(position.y)).div(settings.scale).toVar()
  const drift = CAUSTIC_TIME.mul(settings.speed).toVar()
  const shallow = smoothstep(depthLow, depthHigh, position.y).toVar()
  const distance = position.distance(cameraPosition).toVar()
  const near = smoothstep(fadeStart, fadeEnd, distance).oneMinus()
  const contrast = near.mul(mix(depthShare, 1, shallow)).mul(settings.strength)
  // Deep or far off, the light is out of focus.
  const blur = smoothstep(fadeStart * 0.4, fadeEnd * 0.8, distance).max(shallow.oneMinus().mul(0.55))
  return { tile, drift, contrast, blur }
}

// The cel look's caustics (docs/lighting.md): the same settings, drawn as a net of thin flat lines, 1
// on them and 0 between. The lines run between scattered points, as far from one as from the next, so
// every cell is closed; a slow wobble bends them and swells and thins them. They stop where a line is
// finer than a pixel, before they can shimmer. null settings give none.
export function celCaustics(settings, position = positionWorld) {
  if (!settings) return null
  const { tile, drift, contrast } = placeNet(settings, position)
  const map = lineMap()
  const wobble = texture(map, tile.mul(1.3).sub(drift.mul(vec2(0.9, 1.3)))).gb.sub(0.5).toVar()
  const gap = texture(map, tile.add(drift.mul(vec2(0.71, 0.43))).add(wobble.mul(0.11))).r.toVar()
  const width = cel.causticWidth.mul(wobble.x.mul(1.6).add(1))
  return crisp(gap, width).oneMinus().mul(contrast).mul(smoothstep(0.05, 0.16, fwidth(gap)).oneMinus())
}

// The lines' tile: red, how much farther the second nearest point is than the nearest (0 on a line);
// green and blue, two smooth wobbles.
const LINE_CELLS = 5
let lineTexture = null

function lineMap() {
  if (lineTexture) return lineTexture
  let seed = 7654321
  const rand = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const points = Array.from({ length: LINE_CELLS ** 2 }, () => [0.12 + rand() * 0.76, 0.12 + rand() * 0.76])
  const waves = [0, 1].map(() => [[1, 2], [2, -1], [3, 1], [-1, 3]].map(([x, y]) => [x, y, rand() * Math.PI * 2]))
  const wrap = n => (n + LINE_CELLS) % LINE_CELLS
  const data = new Uint8Array(TEXTURE_SIZE * TEXTURE_SIZE * 4)
  for (let j = 0, at = 0; j < TEXTURE_SIZE; j++) {
    for (let i = 0; i < TEXTURE_SIZE; i++, at += 4) {
      const x = (i / TEXTURE_SIZE) * LINE_CELLS
      const y = (j / TEXTURE_SIZE) * LINE_CELLS
      let first = Infinity
      let second = Infinity
      for (let row = Math.floor(y) - 2; row <= Math.floor(y) + 2; row++) {
        for (let column = Math.floor(x) - 2; column <= Math.floor(x) + 2; column++) {
          const point = points[wrap(row) * LINE_CELLS + wrap(column)]
          const distance = Math.hypot(column + point[0] - x, row + point[1] - y)
          if (distance < first) [first, second] = [distance, first]
          else if (distance < second) second = distance
        }
      }
      data[at] = Math.round(255 * Math.min(second - first, 1))
      waves.forEach((set, channel) => {
        let sum = 0
        for (const [a, b, phase] of set) sum += Math.sin((Math.PI * 2 * (a * i + b * j)) / TEXTURE_SIZE + phase)
        data[at + 1 + channel] = Math.round(127.5 + sum * 31)
      })
      data[at + 3] = 255
    }
  }
  lineTexture = new THREE.DataTexture(data, TEXTURE_SIZE, TEXTURE_SIZE, THREE.RGBAFormat)
  lineTexture.name = 'caustic lines'
  lineTexture.wrapS = lineTexture.wrapT = THREE.RepeatWrapping
  lineTexture.magFilter = THREE.LinearFilter
  lineTexture.minFilter = THREE.LinearMipmapLinearFilter
  lineTexture.generateMipmaps = true
  lineTexture.anisotropy = 4
  lineTexture.needsUpdate = true
  return lineTexture
}
