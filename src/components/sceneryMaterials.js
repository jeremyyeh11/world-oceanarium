import * as THREE from 'three'
import { MeshStandardNodeMaterial } from 'three/webgpu'
import {
  sin, attribute, cameraPosition, cameraViewMatrix, color, mix, normalMap, normalWorldGeometry, positionWorld, smoothstep, texture, uv, vec2, vec3,
} from 'three/tsl'
import { seededRandom } from '../data/landscapes.js'
import { CEL, cel } from '../lighting/cel.js'
import { DrawnNodeMaterial, crisp } from '../lighting/celLight.js'

// The rock and the sand of the tank landscapes. The light on them is all real (the sun with its
// shadows and caustics, the sky, the occlusion passes); what these add is the relief that light
// needs to catch on: pits and cracks on the rock and ripples on the sand, far finer than their
// meshes. Each relief is one small tile worked out once on the CPU and read at two scales, holding
//   r, g   the surface's slope along u and v (0.5 is level)
//   b      its height, 0 to 1
//   a      rock: how deep in a pit; sand: single grains, lighter and darker

const TILE_SIZE = 256

// Smooth noise in [-1, 1] on a grid of `cells` that repeats across the tile.
function tileNoise(cells, seed) {
  const random = seededRandom(seed)
  const grid = Float32Array.from({ length: cells * cells }, () => random() * 2 - 1)
  return (u, v) => {
    const x = u * cells
    const y = v * cells
    const column = Math.floor(x)
    const row = Math.floor(y)
    const fx = x - column
    const fy = y - row
    const sx = fx * fx * (3 - 2 * fx)
    const sy = fy * fy * (3 - 2 * fy)
    const at = (i, j) => grid[(((j % cells) + cells) % cells) * cells + (((i % cells) + cells) % cells)]
    const top = at(column, row) * (1 - sx) + at(column + 1, row) * sx
    const bottom = at(column, row + 1) * (1 - sx) + at(column + 1, row + 1) * sx
    return top * (1 - sy) + bottom * sy
  }
}

// Distance to the nearest of one random point per cell, in cells, repeating across the tile.
function tilePits(cells, seed) {
  const random = seededRandom(seed)
  const points = Array.from({ length: cells * cells }, () => [random(), random(), 0.35 + random() * 0.65])
  return (u, v) => {
    const x = u * cells
    const y = v * cells
    const column = Math.floor(x)
    const row = Math.floor(y)
    let depth = 0
    for (let j = row - 1; j <= row + 1; j++) {
      for (let i = column - 1; i <= column + 1; i++) {
        const point = points[(((j % cells) + cells) % cells) * cells + (((i % cells) + cells) % cells)]
        const reach = point[2] * 0.6
        const distance = Math.hypot(i + point[0] - x, j + point[1] - y)
        if (distance < reach) depth = Math.max(depth, (1 - (distance / reach) ** 2) * point[2])
      }
    }
    return depth
  }
}

// A relief tile from height(u, v, i) (any range) and extra(u, v, i) (0 to 1), `i` being the texel.
// Every height is asked for before the first extra. `steep` is the slope, in heights per tile, that
// fills the texture's range.
function reliefTexture(name, height, extra, steep) {
  const heights = new Float32Array(TILE_SIZE * TILE_SIZE)
  let low = Infinity
  let high = -Infinity
  for (let y = 0, i = 0; y < TILE_SIZE; y++) {
    for (let x = 0; x < TILE_SIZE; x++, i++) {
      const h = height(x / TILE_SIZE, y / TILE_SIZE, i)
      heights[i] = h
      low = Math.min(low, h)
      high = Math.max(high, h)
    }
  }
  const data = new Uint8Array(TILE_SIZE * TILE_SIZE * 4)
  const wrap = TILE_SIZE - 1
  const pack = slope => Math.round(127.5 + 127.5 * Math.min(Math.max((slope * TILE_SIZE) / 2 / steep, -1), 1))
  for (let y = 0, i = 0; y < TILE_SIZE; y++) {
    const row = y * TILE_SIZE
    for (let x = 0; x < TILE_SIZE; x++, i++) {
      data[i * 4] = pack(heights[row + ((x + 1) & wrap)] - heights[row + ((x - 1) & wrap)])
      data[i * 4 + 1] = pack(heights[((y + 1) & wrap) * TILE_SIZE + x] - heights[((y - 1) & wrap) * TILE_SIZE + x])
      data[i * 4 + 2] = Math.round((255 * (heights[i] - low)) / (high - low))
      data[i * 4 + 3] = Math.round(255 * Math.min(Math.max(extra(x / TILE_SIZE, y / TILE_SIZE, i), 0), 1))
    }
  }
  const relief = new THREE.DataTexture(data, TILE_SIZE, TILE_SIZE, THREE.RGBAFormat)
  relief.name = name
  relief.wrapS = relief.wrapT = THREE.RepeatWrapping
  relief.magFilter = THREE.LinearFilter
  relief.minFilter = THREE.LinearMipmapLinearFilter
  relief.generateMipmaps = true
  relief.anisotropy = 8
  relief.needsUpdate = true
  return relief
}

// Built once and kept: a quarter of a megabyte each, shared by every tank.
let rockRelief = null
let sandRelief = null

// Weathered limestone: lumps down to fingernail size, eaten into by rounded pits.
function rockReliefTexture() {
  if (rockRelief) return rockRelief
  const octaves = [[5, 1], [11, 0.55], [23, 0.32], [47, 0.18]].map(([cells, share], i) => [tileNoise(cells, 611 + i), share])
  const pits = tilePits(13, 733)
  const pores = tilePits(37, 739)
  // The pits are the slow part and both passes want them, so the first keeps them for the second.
  const eaten = new Float32Array(TILE_SIZE * TILE_SIZE)
  // The lumps' ridges are creased, the way broken rock is.
  rockRelief = reliefTexture('rock-relief', (u, v, i) => {
    const depth = pits(u, v) * 0.9 + pores(u, v) * 0.35
    eaten[i] = depth
    let lumps = 0
    for (const [noise, share] of octaves) lumps += (0.5 - Math.abs(noise(u, v))) * share
    return lumps - depth * 0.75
  }, (u, v, i) => eaten[i], 48)
  return rockRelief
}

// Sand combed by the swell: about a dozen wandering ripples across the tile, steeper on one side,
// fading in and out, under a scatter of coarse grains.
function sandReliefTexture() {
  if (sandRelief) return sandRelief
  const wander = tileNoise(3, 401)
  const wobble = tileNoise(7, 409)
  const patches = tileNoise(4, 419)
  const lumps = tileNoise(29, 421)
  const grain = tileNoise(128, 431)
  sandRelief = reliefTexture('sand-relief', (u, v) => {
    const phase = (v * 12 + wander(u, v) * 1.1 + wobble(u, v) * 0.22) * Math.PI * 2
    const ripple = Math.sin(phase + Math.sin(phase) * 0.45)
    return ripple * (0.62 + patches(u, v) * 0.38) + lumps(u, v) * 0.16
  }, (u, v) => 0.5 + grain(u, v) * 0.5, 95)
  return sandRelief
}

const slopeOf = relief => relief.xy.mul(2).sub(1)

// Linear mean colour of limestone-color.jpg, to turn a look at it into a factor.
const ROCK_MEAN = [0.287, 0.24, 0.115]

/**
 * Rock, from a kit's photo textures ({ color, roughness }, cube-projected UVs) and a landscape's
 * `rockShade`:
 *   tone   how dark the whole rock is, a share of the photo's own colour
 *   warm   { color, strength, yLow, yHigh }: turf and fine sand settled on what faces up, more
 *          toward the surface (world y)
 * Sunlit tops, dark undersides and shaded feet are left to the light.
 */
export function makeRockMaterial(textures, shade = null) {
  if (CEL) return makeDrawnRock(shade)
  const relief = rockReliefTexture()
  const at = uv()
  const coarse = texture(relief, at.mul(1.7)).toVar()
  // Turned a little, so the two scales never line up into a grid.
  const fine = texture(relief, vec2(at.x.mul(6.1).add(at.y.mul(2.3)), at.y.mul(6.1).sub(at.x.mul(2.3)))).toVar()
  // The photo at its own size blurs into blotches up close. Those are softened, and the photo again
  // at a quarter of the size gives the crisp speckle that belongs there.
  const mean = vec3(...ROCK_MEAN)
  const photo = mix(mean, texture(textures.color, at).rgb, 0.68)
  const speckle = texture(textures.color, vec2(at.y.mul(3.9).add(at.x.mul(1.3)), at.x.mul(3.9).sub(at.y.mul(1.3)))).rgb.div(mean)

  const slope = slopeOf(coarse).mul(0.16).add(slopeOf(fine).mul(0.24))
  const material = new MeshStandardNodeMaterial({ metalness: 0, envMapIntensity: 0.35 })
  material.normalNode = normalMap(vec3(slope.mul(-0.5).add(0.5), 1))

  // Light hardly gets into a pit.
  const open = mix(1.12, 0.55, coarse.a).mul(mix(1.08, 0.68, fine.a)).toVar()
  let surface = photo.mul(shade?.tone ?? 1).mul(mix(vec3(0.35), vec3(1), speckle)).mul(open)
  if (shade?.warm) {
    const { warm } = shade
    // Caught in the hollows' floors and on the flats, never on a wall.
    const settled = smoothstep(0.35, 0.9, normalWorldGeometry.y.add(coarse.b.sub(0.5).mul(0.35)))
      .mul(smoothstep(warm.yLow, warm.yHigh, positionWorld.y)).mul(warm.strength)
    surface = surface.mul(mix(vec3(1), vec3(...warm.color), settled))
  }
  material.colorNode = surface
  // Wet rock: smooth enough for the sun to glint off its small faces, dull in its pits.
  material.roughnessNode = texture(textures.roughness, at).g.mul(0.95).add(coarse.a.mul(0.25)).clamp(0.45, 1)
  return material
}

// The cel look's scenery (docs/lighting.md) is painted from the point's place in the world, not from
// photos: a few flat tones in shapes large enough to read, with edges one pixel wide.

// A slow wander over the world, about -1 to 1, in patches some `size` WU across.
const wander = (p, size) => sin(p.x.mul(2.9 / size).add(sin(p.z.mul(2.3 / size).add(p.y.mul(1.1 / size))).mul(1.6)))
  .add(sin(p.z.mul(3.3 / size).add(p.y.mul(2.1 / size)).add(sin(p.x.mul(1.7 / size)).mul(1.9)))).mul(0.5)

// The photo's mean, less olive: sunlit stone reads warm against the water.
const DRAWN_ROCK = [0.285, 0.205, 0.105]

// Limestone in beds: darker layers of uneven thickness, never quite level, and a warmer tone where
// turf has settled on what faces up (`shade.warm`).
function makeDrawnRock(shade) {
  const p = positionWorld
  const drift = wander(p, 14).toVar()
  const beds = sin(p.y.mul(1.05).add(drift.mul(1.5))).add(sin(p.y.mul(0.43).add(drift).add(1.3)).mul(0.8))
  const dark = crisp(beds, 0.7)
  const grey = DRAWN_ROCK.reduce((sum, value) => sum + value) / 3
  let stone = mix(vec3(grey), vec3(...DRAWN_ROCK), cel.rockWarm).max(0).mul(shade?.tone ?? 1).mul(cel.rockTone).mul(mix(vec3(1), vec3(0.94, 1, 1.12).mul(cel.rockBeds), dark))
  if (shade?.warm) {
    const top = crisp(normalWorldGeometry.y.add(wander(p, 5).mul(0.12)), 0.55)
      .mul(crisp(p.y.add(drift.mul(3)), (shade.warm.yLow + shade.warm.yHigh) / 2))
    stone = stone.mul(mix(vec3(1), vec3(...shade.warm.color), top.mul(cel.rockTurf)))
  }
  const material = new DrawnNodeMaterial({ metalness: 0 })
  material.colorNode = stone
  return material
}

// Sand in two tones, the darker one in the hollows, with a few ripples drawn on it up close.
function makeDrawnFloor(hex, landscape, rimOpacity) {
  const [sand, rim] = [{}, { transparent: true }].map(settings => new DrawnNodeMaterial(settings))
  rim.opacityNode = rimOpacity
  let surface = color(hex).mul(cel.sandTone)
  if (landscape) {
    const p = positionWorld
    const hollow = crisp(attribute('sandGrain', 'float').add(wander(p, 9).mul(0.12)), 0).oneMinus()
    // Combed across the swell; lines come and go in patches.
    const across = p.z.mul(0.93).sub(p.x.mul(0.36))
    const comb = sin(across.mul(6.5).add(wander(p, 7).mul(3.4)))
    const near = smoothstep(10, 34, p.distance(cameraPosition)).oneMinus()
    const lines = crisp(comb.add(wander(p.zyx, 6).mul(0.35)), 0.97).mul(near)
    surface = surface.mul(mix(1, cel.sandHollow, hollow)).mul(mix(1, cel.sandRipple, lines))
  }
  for (const material of [sand, rim]) material.colorNode = surface
  return [sand, rim]
}

// The kit's rocks with each normal leaning to the average of the faces within a fifth of the rock's
// size, so bands of light follow the rock's masses and not every chip. Shapes are untouched.
const BROAD_REACH = 0.2
const BROAD_SHARE = 0.8
const broadened = new WeakMap()

export function broadRocks(rocks) {
  return Object.fromEntries(Object.entries(rocks).map(([name, source]) => {
    if (!broadened.has(source)) broadened.set(source, broadNormals(source))
    return [name, broadened.get(source)]
  }))
}

function broadNormals(source) {
  const { position, normal } = source.attributes
  const index = source.index.array
  const faces = new Float32Array(index.length * 2)
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  for (let t = 0, f = 0; t < index.length; t += 3, f += 6) {
    a.fromBufferAttribute(position, index[t])
    b.fromBufferAttribute(position, index[t + 1])
    c.fromBufferAttribute(position, index[t + 2])
    faces.set([(a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3, (a.z + b.z + c.z) / 3], f)
    b.sub(a).cross(c.sub(a)).toArray(faces, f + 3)
  }
  source.computeBoundingSphere()
  const reach = (source.boundingSphere.radius * 2 * BROAD_REACH) ** 2
  // Corners shared by several faces come up several times.
  const done = new Map()
  const broad = new Float32Array(position.count * 3)
  for (let i = 0; i < position.count; i += 1) {
    a.fromBufferAttribute(position, i)
    const key = `${a.x.toFixed(4)},${a.y.toFixed(4)},${a.z.toFixed(4)}`
    let sum = done.get(key)
    if (!sum) {
      sum = new THREE.Vector3()
      for (let f = 0; f < faces.length; f += 6) {
        const d = (faces[f] - a.x) ** 2 + (faces[f + 1] - a.y) ** 2 + (faces[f + 2] - a.z) ** 2
        if (d >= reach) continue
        const share = (1 - d / reach) ** 2
        sum.x += faces[f + 3] * share
        sum.y += faces[f + 4] * share
        sum.z += faces[f + 5] * share
      }
      done.set(key, sum.normalize())
    }
    b.fromBufferAttribute(normal, i).normalize().lerp(sum, BROAD_SHARE).normalize().toArray(broad, i * 3)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', position)
  geometry.setAttribute('normal', new THREE.BufferAttribute(broad, 3))
  geometry.setIndex(source.index)
  return geometry
}

const FLOOR_FADE = [0.5, 0.94]
const FLOOR_HALF = 180

// The sea bed's two materials: the sand proper, and its rim, which dissolves to nothing so the
// floor ends in water and not at an edge. Only the rim is see-through: a see-through floor would
// be left out of the occlusion passes. `landscape` sand is rippled and carries `sandGrain`.
export function makeFloorMaterials(hex, landscape = false) {
  const settings = { color: hex, roughness: 0.92, envMapIntensity: 0.28 }
  const sand = new MeshStandardNodeMaterial(settings)
  const rim = new MeshStandardNodeMaterial({ ...settings, transparent: true })
  rim.opacityNode = smoothstep(...FLOOR_FADE, positionWorld.xz.length().div(FLOOR_HALF)).oneMinus()
  if (CEL) return makeDrawnFloor(hex, landscape, rim.opacityNode)
  if (!landscape) return [sand, rim]

  const relief = sandReliefTexture()
  const ground = positionWorld.xz
  const ripples = texture(relief, vec2(ground.x.mul(0.93).add(ground.y.mul(0.36)), ground.y.mul(0.93).sub(ground.x.mul(0.36))).div(8.5)).toVar()
  const grains = texture(relief, vec2(ground.y.sub(ground.x.mul(0.4)), ground.x.add(ground.y.mul(0.4))).div(1.9)).toVar()
  // The slopes back in world axes (the look-ups above are turned), less of them far off, where a
  // ripple is thinner than a pixel and would only glitter.
  const distance = positionWorld.distance(cameraPosition)
  const slope = slopeOf(ripples).mul(0.42).add(slopeOf(grains).yx.mul(0.1)).mul(smoothstep(15, 70, distance).oneMinus().mul(0.85).add(0.15))
  const turned = vec2(slope.x.mul(0.93).sub(slope.y.mul(0.36)), slope.x.mul(0.36).add(slope.y.mul(0.93)))
  const up = normalWorldGeometry.sub(vec3(turned.x, 0, turned.y)).normalize()
  // Coarse dark grains gather in the troughs; the dunes' own hollows hold a little more silt.
  const hollow = smoothstep(-1, 1, attribute('sandGrain', 'float'))
  const surface = color(hex)
    .mul(mix(0.8, 1.06, hollow))
    .mul(mix(0.84, 1.06, smoothstep(0.1, 0.7, ripples.b)))
    .mul(mix(0.86, 1.14, grains.a))
  for (const material of [sand, rim]) {
    material.normalNode = cameraViewMatrix.transformDirection(up)
    material.colorNode = surface
  }
  return [sand, rim]
}

// The sea bed: a 360 WU square, flat or following heightAt(x, z), its triangles in two groups for
// makeFloorMaterials' two materials. `grainAt` gives the `sandGrain` attribute.
export function makeFloorGeometry(segments, heightAt, grainAt = null) {
  const geometry = new THREE.PlaneGeometry(FLOOR_HALF * 2, FLOOR_HALF * 2, segments, segments)
  geometry.rotateX(-Math.PI / 2)
  const position = geometry.attributes.position
  const grain = grainAt ? new Float32Array(position.count) : null
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i)
    const z = position.getZ(i)
    position.setY(i, heightAt(x, z))
    if (grain) grain[i] = grainAt(x, z)
  }
  if (grain) geometry.setAttribute('sandGrain', new THREE.BufferAttribute(grain, 1))
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  const solid = FLOOR_HALF * FLOOR_FADE[0]
  const inner = []
  const outer = []
  const index = geometry.index.array
  for (let t = 0; t < index.length; t += 3) {
    const corners = [index[t], index[t + 1], index[t + 2]]
    const list = corners.every(i => Math.hypot(position.getX(i), position.getZ(i)) <= solid) ? inner : outer
    list.push(...corners)
  }
  geometry.setIndex([...inner, ...outer])
  geometry.addGroup(0, inner.length, 0)
  geometry.addGroup(inner.length, outer.length, 1)
  return geometry
}
