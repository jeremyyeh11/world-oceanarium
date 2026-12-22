import * as THREE from 'three'
import { cos, float, sin, texture, vec2 } from 'three/tsl'
import { SUN_DIRECTION } from './sun'
import { LITE_GPU } from './lightingMode'

// The sea's ripples, shared by everything that needs moving water: the surface seen from below
// (WaterCeiling.jsx) and the light shafts (UnderwaterFX.jsx).
//
// One small repeating texture holds the slope of a patch of crossing waves at two moments a quarter
// of a period apart. Any moment between is a mix of the two, so the waves really travel, each its
// own way, instead of a picture sliding past. Being a texture it comes with mipmaps: far off, the
// ripples average out to flat water rather than shimmering or lining up into bands.
const SIZE = 256
const WAVES = 56

// Waves per tile, shortest and longest: how wide a range of sizes one layer holds.
const LEAST = 3
const MOST = 9

function random(seed) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Slope x and y at the first moment (r, g) and the second (b, a), each with a spread of 1.
function paintSlopes() {
  const rng = random(9127)
  const slopes = new Float32Array(SIZE * SIZE * 4)
  const table = new Float32Array(SIZE)
  for (let i = 0; i < SIZE; i += 1) table[i] = Math.sin((i / SIZE) * Math.PI * 2)
  let power = 0
  for (let wave = 0; wave < WAVES; wave += 1) {
    // Whole numbers of waves across the tile, so it repeats without a seam. Directions lean one
    // way, as wind drives them, but cover the whole circle: no long parallel crests.
    const angle = (rng() + rng() - 1) * Math.PI + 0.6
    const cycles = LEAST + (MOST - LEAST) * rng()
    const kx = Math.round(Math.cos(angle) * cycles)
    const ky = Math.round(Math.sin(angle) * cycles)
    const k = Math.hypot(kx, ky)
    if (k < LEAST - 0.5) { wave -= 1; continue }
    const phase = Math.floor(rng() * SIZE)
    const strength = (0.6 + 0.8 * rng()) * (LEAST / k) ** 0.35
    const sx = (kx / k) * strength
    const sy = (ky / k) * strength
    power += strength * strength / 4
    for (let y = 0, at = 0; y < SIZE; y += 1) {
      for (let x = 0; x < SIZE; x += 1, at += 4) {
        const step = (kx * x + ky * y + phase) & (SIZE - 1)
        const a = table[step]
        const b = table[(step + SIZE / 4) & (SIZE - 1)]
        slopes[at] += sx * a
        slopes[at + 1] += sy * a
        slopes[at + 2] += sx * b
        slopes[at + 3] += sy * b
      }
    }
  }
  const scale = 1 / Math.sqrt(power)
  for (let i = 0; i < slopes.length; i += 1) slopes[i] *= scale
  return slopes
}

function halve(source, size) {
  const half = size / 2
  const target = new Float32Array(half * half * 4)
  for (let y = 0; y < half; y += 1) {
    for (let x = 0; x < half; x += 1) {
      for (let c = 0; c < 4; c += 1) {
        const at = (y * 2 * size + x * 2) * 4 + c
        target[(y * half + x) * 4 + c] = (source[at] + source[at + 4] + source[at + size * 4] + source[at + size * 4 + 4]) / 4
      }
    }
  }
  return target
}

function toHalf(source) {
  const out = new Uint16Array(source.length)
  for (let i = 0; i < source.length; i += 1) out[i] = THREE.DataUtils.toHalfFloat(source[i])
  return out
}

let shared = null

function waveTexture() {
  if (shared) return shared
  const mipmaps = []
  for (let level = paintSlopes(), size = SIZE; ; level = halve(level, size), size /= 2) {
    mipmaps.push({ data: toHalf(level), width: size, height: size })
    if (size === 1) break
  }
  shared = new THREE.DataTexture(mipmaps[0].data, SIZE, SIZE, THREE.RGBAFormat, THREE.HalfFloatType)
  shared.mipmaps = mipmaps
  shared.generateMipmaps = false
  shared.wrapS = shared.wrapT = THREE.RepeatWrapping
  shared.magFilter = THREE.LinearFilter
  shared.minFilter = THREE.LinearMipmapLinearFilter
  shared.anisotropy = WAVE_ANISOTROPY
  shared.name = 'water waves'
  shared.needsUpdate = true
  return shared
}

export const WAVE_ANISOTROPY = LITE_GPU ? 4 : 12

// The waves at one scale. `position` is a vec2 in WU, `tile` how many WU the pattern covers,
// `turn` its angle, `rate` how fast its waves run (radians a second) and `drift` how the whole
// patch wanders (WU a second). Returns the slope with a spread of 1, along world x and z.
export function waveSlope(position, time, { tile, turn, rate, drift = [0, 0] }) {
  const c = Math.cos(turn)
  const s = Math.sin(turn)
  const p = position.add(time.mul(vec2(drift[0], drift[1])))
  const at = vec2(p.x.mul(c).add(p.y.mul(s)), p.y.mul(c).sub(p.x.mul(s))).div(tile)
  const moments = texture(waveTexture(), at)
  const beat = time.mul(rate)
  const slope = moments.xy.mul(cos(beat)).add(moments.zw.mul(sin(beat)))
  return vec2(slope.x.mul(c).sub(slope.y.mul(s)), slope.x.mul(s).add(slope.y.mul(c)))
}

// Middle wavelength of a layer in WU, for judging when its waves get too small to draw.
export const waveLength = tile => float(tile / 5.5)

// Toward the sun from under water: the surface bends its light nearer to straight down.
export const SUN_IN_WATER = (() => {
  const x = SUN_DIRECTION.x / 1.333
  const z = SUN_DIRECTION.z / 1.333
  return new THREE.Vector3(x, Math.sqrt(1 - x * x - z * z), z)
})()
