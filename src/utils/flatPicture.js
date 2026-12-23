import * as THREE from 'three'

// A model's picture as the cel look paints it (docs/lighting.md): photos carry pores, scratches and
// noise that flat bands of light would break up on. Even areas are smoothed out and marked edges stay
// (a guided filter, He et al. 2010), so the shader cuts the picture's brightness into tones
// (lighting/celLight.js fewTones) along long clean curves.

const LARGEST = 512
// Smaller pictures are flat enough.
const SMALLEST = 200
const flat = new WeakMap()

// How far a cut-out's edge is rounded off, in pixels of the smaller picture, and how full it stays:
// lace becomes clean lobes with holes, where single threads would only speckle.
const LACE_REACH = 3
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

function flatten(image, { reach, marks, lace }) {
  const scale = Math.min(1, LARGEST / Math.max(image.width, image.height))
  const width = Math.round(image.width * scale)
  const height = Math.round(image.height * scale)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  context.drawImage(image, 0, 0, width, height)
  const { data } = context.getImageData(0, 0, width, height)
  // Clear spots hold no colour: they take the picture's average, or a cut-out would get a dark rim, and
  // lace dark clouds.
  const clear = lace ? 128 : 8
  const mean = [0, 0, 0, 0]
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 127) for (let c = 0; c < 4; c += 1) mean[c] += c < 3 ? data[i + c] : 1
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] < clear) for (let c = 0; c < 3; c += 1) data[i + c] = mean[c] / Math.max(mean[3], 1)
  const r = Math.max(1, Math.round((reach * Math.max(width, height)) / 512))
  const kept = marks ** 2

  // In each square, colour is taken as a straight line over brightness: `slope` times it plus `rest`.
  // Where brightness hardly varies the slope is near 0, which leaves the average.
  const count = width * height
  const plane = () => new Float32Array(count)
  const bright = plane()
  for (let i = 0, at = 0; i < count; i += 1, at += 4) bright[i] = data[at] * 0.3 + data[at + 1] * 0.59 + data[at + 2] * 0.11
  const middle = average(bright.slice(), width, height, r)
  const spread = average(bright.map(value => value * value), width, height, r)
  for (let i = 0; i < count; i += 1) spread[i] = Math.max(spread[i] - middle[i] * middle[i], 0) + kept
  for (let c = 0; c < 3; c += 1) {
    const rest = plane()
    const slope = plane()
    for (let i = 0; i < count; i += 1) {
      rest[i] = data[i * 4 + c]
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
    // `data` rounds and keeps within 0 to 255 by itself.
    for (let i = 0; i < count; i += 1) rest[i] += slope[i] * bright[i]
    // Large flat areas show every ragged pixel along their edges.
    if (reach > 4) average(rest, width, height, 1)
    for (let i = 0; i < count; i += 1) data[i * 4 + c] = rest[i]
  }
  if (lace) roundEdges(data, width, height)
  return { data: new Uint8Array(data.buffer), width, height }
}

function roundEdges(data, width, height) {
  const alpha = new Float32Array(width * height)
  for (let i = 0; i < alpha.length; i += 1) alpha[i] = data[i * 4 + 3]
  average(alpha, width, height, LACE_REACH)
  for (let i = 0; i < alpha.length; i += 1) data[i * 4 + 3] = alpha[i] * LACE_GAIN
}

// The flat copy of a texture, made once for each.
//   reach   how far areas run together, in pixels of a picture 512 across
//   marks   how strong a mark must be to stay, in levels of 255: 15 keeps fine stripes, 60 only the
//           boldest, 1000 none
//   lace    it is cut out by its alpha
export function flatPicture(texture, { reach = 7, marks = 24, lace = false } = {}) {
  const image = texture?.image
  if (!image?.width || Math.max(image.width, image.height) < SMALLEST || typeof document === 'undefined') return texture
  if (flat.has(texture)) return flat.get(texture)
  // Raw data, not the canvas, which forgets the colour of see-through spots.
  const { data, width, height } = flatten(image, { reach, marks, lace })
  const copy = new THREE.DataTexture(data, width, height)
  for (const key of ['name', 'channel', 'colorSpace', 'wrapS', 'wrapT', 'flipY', 'anisotropy', 'rotation']) copy[key] = texture[key]
  for (const key of ['offset', 'repeat', 'center']) copy[key].copy(texture[key])
  copy.magFilter = THREE.LinearFilter
  copy.generateMipmaps = true
  copy.minFilter = THREE.LinearMipmapLinearFilter
  copy.needsUpdate = true
  // Freed on the graphics card with the picture it came from, and sent again if that is drawn again.
  texture.addEventListener('dispose', () => copy.dispose())
  flat.set(texture, copy)
  return copy
}
