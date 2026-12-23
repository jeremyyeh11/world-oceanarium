import * as THREE from 'three'
import { cel } from '../lighting/cel.js'

// A model's picture as the cel look paints it (docs/lighting.md): photos carry pores, scratches, shine
// and the water behind the animal, which flat bands of light would break up on. Only the part the model
// wears is kept. Even areas in it are smoothed out and marked edges stay (a guided filter, He et al.
// 2010), so the shader cuts the picture's brightness into tones (lighting/celLight.js levels) along
// long clean curves. Marks a photo shows too badly are drawn by hand (`paint` below). The shader mixes this
// with the photo itself by `cel.strength`.

// Pixels along the longer side. Only a strong look shows more than half of them.
const SIZE = cel.strength.value > 0.7 ? 512 : 256
// Smaller pictures are flat enough, unless tones are to be read from them (`range`).
const SMALLEST = 200
// How broad the light and shade are that `even` takes out, as a part of the picture.
const EVEN_REACH = 0.06
const flat = new WeakMap()

// How far a cut-out's edge is rounded off, in pixels of the smaller picture, and how full it stays:
// lace becomes clean lobes with holes, where single threads would only speckle.
const LACE_REACH = Math.round(SIZE / 170)
const LACE_GAIN = 1.25

// The average over a square of `reach` pixels each way round every pixel, in place.
function average(plane, width, height, reach) {
  const line = new Float32Array(Math.max(width, height))
  for (let y = 0; y < height; y += 1) {
    const from = y * width
    for (let x = 0; x < width; x += 1) line[x] = plane[from + x]
    let sum = 0
    for (let x = 0; x < Math.min(reach, width); x += 1) sum += line[x]
    for (let x = 0; x < width; x += 1) {
      if (x + reach < width) sum += line[x + reach]
      if (x > reach) sum -= line[x - reach - 1]
      plane[from + x] = sum / (Math.min(x + reach, width - 1) - Math.max(x - reach, 0) + 1)
    }
  }
  // Down the columns, a whole row at a time: several times faster than one by one.
  const before = plane.slice()
  const sums = new Float32Array(width)
  const add = (y, sign) => { for (let x = 0, i = y * width; x < width; x += 1, i += 1) sums[x] += before[i] * sign }
  for (let y = 0; y < Math.min(reach, height); y += 1) add(y, 1)
  for (let y = 0; y < height; y += 1) {
    if (y + reach < height) add(y + reach, 1)
    if (y > reach) add(y - reach - 1, -1)
    const share = 1 / (Math.min(y + reach, height - 1) - Math.max(y - reach, 0) + 1)
    for (let x = 0, i = y * width; x < width; x += 1, i += 1) plane[i] = sums[x] * share
  }
  return plane
}

const canvasOf = (width, height) => {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas.getContext('2d', { willReadFrequently: true })
}

// The part of the picture the model wears, 0 to 1 from its top left corner. The whole of it when that
// is not known, or when the picture is laid out otherwise (repeated, turned or flipped).
const WHOLE = { x: 0, y: 0, width: 1, height: 1 }
function wornPart(texture, worn) {
  if (!worn?.length || texture.flipY || texture.rotation || texture.repeat.x !== 1 || texture.repeat.y !== 1 || texture.offset.x || texture.offset.y) return WHOLE
  let [left, top, right, bottom] = [1, 1, 0, 0]
  for (const { attributes: { uv } } of worn) {
    for (let i = 0; i < (uv?.count ?? 0); i += 1) {
      const [x, y] = [uv.getX(i), uv.getY(i)]
      left = Math.min(left, x); right = Math.max(right, x)
      top = Math.min(top, y); bottom = Math.max(bottom, y)
    }
  }
  if (left < 0 || top < 0 || right > 1 || bottom > 1 || right <= left || bottom <= top) return WHOLE
  // A little room, so nothing beyond is drawn in at the edge.
  const room = 0.02 * Math.max(right - left, bottom - top)
  left = Math.max(0, left - room); top = Math.max(0, top - room)
  return { x: left, y: top, width: Math.min(1, right + room) - left, height: Math.min(1, bottom + room) - top }
}

// Everything the model does not wear takes the colour of the nearest pixel it does (along the row, else
// the row above), so no water or sand runs into the animal, near by or in the smaller copies used far off.
function fillRest(data, width, height, part, worn) {
  const seen = new Uint8Array(width * height)
  for (let i = 0; i < seen.length; i += 1) seen[i] = data[i * 4 + 3] > 127 ? 1 : 0
  if (part !== WHOLE) {
    const context = canvasOf(width, height)
    context.beginPath()
    for (const { attributes: { uv }, index } of worn) {
      const at = i => { const k = index ? index.getX(i) : i; return [(uv.getX(k) - part.x) / part.width * width, (uv.getY(k) - part.y) / part.height * height] }
      for (let i = 0; i < (index ?? uv).count; i += 3) {
        // All wound the same way, or two that overlap would cancel out.
        const [a, b, c] = [at(i), at(i + 1), at(i + 2)]
        const turned = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) < 0
        context.moveTo(...a); context.lineTo(...(turned ? c : b)); context.lineTo(...(turned ? b : c))
      }
    }
    context.fill()
    const mask = context.getImageData(0, 0, width, height).data
    // The outermost pixel is as much background as animal.
    const inside = average(Float32Array.from(seen, (_, i) => mask[i * 4 + 3]), width, height, 1)
    for (let i = 0; i < seen.length; i += 1) if (inside[i] < 250) seen[i] = 0
  }
  const copy = (to, from) => { for (let c = 0; c < 3; c += 1) data[to * 4 + c] = data[from * 4 + c] }
  let rowBefore = -1
  const emptyRows = []
  for (let y = 0; y < height; y += 1) {
    const row = y * width
    let last = -1
    for (let x = 0; x < width; x += 1) {
      if (!seen[row + x]) continue
      const middle = last < 0 ? 0 : (last + x) >> 1
      for (let k = last + 1; k < x; k += 1) copy(row + k, row + (k < middle ? last : x))
      last = x
    }
    if (last < 0) { if (rowBefore < 0) emptyRows.push(y); else for (let x = 0; x < width; x += 1) copy(row + x, rowBefore + x); continue }
    for (let k = last + 1; k < width; k += 1) copy(row + k, row + last)
    rowBefore = row
    while (emptyRows.length) { const y2 = emptyRows.pop(); for (let x = 0; x < width; x += 1) copy(y2 * width + x, row + x) }
  }
}

// Areas filled by hand, over what the photo gave.
function paintOver([tone, yellow], areas, width, height) {
  for (const plane of [tone, yellow]) plane.forEach((value, i) => { plane[i] = Math.min(Math.max(value, 0), 255) })
  const context = canvasOf(width, height)
  for (const [colour, ...shapes] of areas) {
    context.clearRect(0, 0, width, height)
    context.beginPath()
    for (const shape of shapes) shape.split(' ').forEach((corner, nth) => {
      const [x, y, radius] = corner.split(',').map((at, i) => at / 100 * (i === 1 ? height : width))
      if (radius || !nth) context.moveTo(x + (radius ?? 0), y)
      if (radius) context.arc(x, y, radius, 0, 7)
      else context.lineTo(x, y)
    })
    context.fill()
    const { data } = context.getImageData(0, 0, width, height)
    const share = average(Float32Array.from(tone, (_, i) => data[i * 4 + 3] / 255), width, height, 1)
    const fill = (plane, value) => share.forEach((amount, i) => { if (amount) plane[i] += (value - plane[i]) * amount })
    fill(yellow, colour === 'yellow' ? 255 : 0)
    if (colour !== 'yellow') fill(tone, colour * 255)
  }
}

const LUMA = [0.3, 0.59, 0.11]

// The picture as smooth planes of red, green, blue and alpha, 0 to 255.
function flatten({ image }, { part, width, height }, { reach, marks, lace, range = null, weights = LUMA, yellow, even, paint }, worn) {
  const context = canvasOf(width, height)
  context.drawImage(image, part.x * image.width, part.y * image.height, part.width * image.width, part.height * image.height, 0, 0, width, height)
  const { data } = context.getImageData(0, 0, width, height)
  fillRest(data, width, height, part, worn)
  const r = Math.max(1, Math.round((reach * Math.max(width, height)) / 512))
  const kept = marks ** 2

  // In each square, colour is taken as a straight line over brightness: `slope` times it plus `rest`.
  // Where brightness hardly varies the slope is near 0, which leaves the average.
  const count = width * height
  const plane = () => new Float32Array(count)
  const bright = plane()
  for (let i = 0, at = 0; i < count; i += 1, at += 4) bright[i] = data[at] * weights[0] + data[at + 1] * weights[1] + data[at + 2] * weights[2]
  if (even) average(bright.slice(), width, height, Math.round(Math.max(width, height) * EVEN_REACH)).forEach((value, i) => { bright[i] += 128 - value })
  const middle = average(bright.slice(), width, height, r)
  const spread = average(bright.map(value => value * value), width, height, r)
  for (let i = 0; i < count; i += 1) spread[i] = Math.max(spread[i] - middle[i] * middle[i], 0) + kept
  const smooth = pick => {
    const rest = plane()
    const slope = plane()
    for (let i = 0; i < count; i += 1) {
      rest[i] = pick(i)
      slope[i] = rest[i] * bright[i]
    }
    average(rest, width, height, r)
    average(slope, width, height, r)
    for (let i = 0; i < count; i += 1) {
      slope[i] = (slope[i] - rest[i] * middle[i]) / spread[i]
      rest[i] -= slope[i] * middle[i]
    }
    average(rest, width, height, r)
    average(slope, width, height, r)
    for (let i = 0; i < count; i += 1) rest[i] += slope[i] * bright[i]
    // The tones are cut along these, and a cut shows every ragged pixel.
    return average(rest, width, height, reach > 4 ? 2 : 1)
  }
  let planes
  if (range) {
    planes = [smooth(i => bright[i]).map(value => ((value - range[0]) / (range[1] - range[0])) * 255), plane(), plane()]
    if (yellow) planes[1] = smooth(i => (data[i * 4 + 1] - data[i * 4 + 2] - 60) * 6 + 128)
    if (paint) paintOver(planes, paint, width, height)
  } else planes = [0, 1, 2].map(c => smooth(i => data[i * 4 + c]))
  const alpha = plane()
  for (let i = 0; i < count; i += 1) alpha[i] = data[i * 4 + 3]
  if (lace) average(alpha, width, height, LACE_REACH).forEach((value, i) => { alpha[i] = Math.min(value * LACE_GAIN, 255) })
  return [...planes, alpha]
}

// Half floats, a photo's colours as linear light: in the 256 steps of an ordinary picture the edge of a
// tone across a gentle slope is a staircase.
const FINE = 16
let half = null
function toHalf(planes, curved) {
  half ??= [true, false].map(bent => Uint16Array.from({ length: 255 * FINE + 1 }, (_, i) => {
    const value = i / (255 * FINE)
    return THREE.DataUtils.toHalfFloat(!bent ? value : value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
  }))
  const data = new Uint16Array(planes[0].length * 4)
  planes.forEach((plane, c) => {
    const table = half[curved && c < 3 ? 0 : 1]
    for (let i = 0; i < plane.length; i += 1) data[i * 4 + c] = table[Math.round(Math.min(Math.max(plane[i], 0), 255) * FINE)]
  })
  return data
}

// Painting takes some 10 ms a picture, so they are painted one after another with room for a frame
// between. A reserve waits for them behind its loading screen (TankView.jsx WarmScene); an animal that
// comes later wears one even tone for a moment.
const UNPAINTED = THREE.DataUtils.toHalfFloat(0.4)
const waiting = []
let painted = Promise.resolve()
export const picturesPainted = () => painted
function paintLater(paint) {
  waiting.push(paint)
  if (waiting.length > 1) return
  painted = new Promise(done => {
    const next = () => {
      try { waiting[0]() } finally {
        waiting.shift()
        if (waiting.length) setTimeout(next)
        else done()
      }
    }
    setTimeout(next)
  })
}

// The flat copy of a texture, made once for each.
//   reach     how far areas run together, in pixels of a picture 512 across
//   marks     how strong a mark must be to stay, in levels of 255: 15 keeps fine stripes, 60 only the
//             boldest, 1000 none
//   lace      it is cut out by its alpha
//   range     only brightness is kept, in red: 0 at the first of these two (0 to 255) and darker, 1 at the
//             second and lighter; the colours are the shader's to give
//   weights   how much red, green and blue count as brightness
//   yellow    with `range`: green holds how yellow the photo is
//   paint     with `range`: what is drawn by hand on top, in lists of a tone (0 to 1, or 'yellow') and its
//             shapes. A shape is the corners round it, `x,y x,y`, in hundredths of the part the model
//             wears, from its top left; `x,y,radius` is a round spot
//   even      broad light and shade are taken out first, which leaves the marks, round a brightness of 128
//   detail    how many times as many pixels as usual, for a picture of very fine marks
//   worn      geometries that wear it: the rest of the picture is left out
export function flatPicture(texture, options, worn = null) {
  const image = texture?.image
  if (!image?.width || typeof document === 'undefined') return texture
  if (!options?.range && Math.max(image.width, image.height) < SMALLEST) return texture
  if (flat.has(texture)) return flat.get(texture)
  const part = wornPart(texture, worn)
  const [across, down] = [image.width * part.width, image.height * part.height]
  const scale = Math.min(1, (SIZE * (options?.detail ?? 1)) / Math.max(across, down))
  const [width, height] = [across, down].map(side => Math.max(1, Math.round(side * scale)))
  const copy = new THREE.DataTexture(new Uint16Array(width * height * 4).fill(UNPAINTED), width, height, THREE.RGBAFormat, THREE.HalfFloatType)
  for (const key of ['name', 'channel', 'wrapS', 'wrapT', 'flipY', 'anisotropy', 'rotation']) copy[key] = texture[key]
  for (const key of ['offset', 'repeat', 'center']) copy[key].copy(texture[key])
  if (part !== WHOLE) {
    copy.offset.set(-part.x / part.width, -part.y / part.height)
    copy.repeat.set(1 / part.width, 1 / part.height)
  }
  copy.magFilter = THREE.LinearFilter
  copy.generateMipmaps = true
  copy.minFilter = THREE.LinearMipmapLinearFilter
  copy.needsUpdate = true
  paintLater(() => {
    // Its reserve may be gone by now, and the photo with it.
    if (!image.width) return
    copy.image.data = toHalf(flatten(texture, { part, width, height }, { reach: 7, marks: 24, ...options }, worn), !options?.range)
    copy.needsUpdate = true
  })
  // Freed on the graphics card with the picture it came from, and sent again if that is drawn again.
  texture.addEventListener('dispose', () => copy.dispose())
  flat.set(texture, copy)
  return copy
}

// The geometries of a model that wear a picture.
export function wearing(root, map) {
  const worn = []
  if (map) root.traverse(({ isMesh, material, geometry }) => { if (isMesh && [material].flat().some(one => one?.map === map)) worn.push(geometry) })
  return worn
}

// The one colour of a coral's photo, linear: the average, without the black between its pieces. Null while
// there is no picture.
const colours = new WeakMap()
export function pictureColour(texture) {
  const image = texture?.image
  if (!image?.width || typeof document === 'undefined') return null
  if (colours.has(texture)) return colours.get(texture)
  const context = canvasOf(64, 64)
  context.drawImage(image, 0, 0, 64, 64)
  const { data } = context.getImageData(0, 0, 64, 64)
  const sum = [0, 0, 0, 0]
  for (let i = 0; i < data.length; i += 4) {
    const bright = Math.max(data[i], data[i + 1], data[i + 2])
    if (bright < 40 || data[i + 3] < 128) continue
    // Light parts count for more: the dark ones are shade.
    for (let c = 0; c < 3; c += 1) sum[c] += data[i + c] * bright
    sum[3] += bright
  }
  const colour = new THREE.Color().setRGB(...sum.slice(0, 3).map(value => value / Math.max(sum[3], 1) / 255), THREE.SRGBColorSpace)
  colours.set(texture, colour)
  return colour
}
